// Issuing and rectifying invoices (accounting-invoicing OR-4, accounting 07 and 09). Issuing takes the next number of
// the document's series inside one transaction that holds the invoice row and the series row: two issues at once get
// consecutive numbers, and anything failing rolls the whole thing back, so no number is ever lost. An issued document
// never changes; it is corrected with a credit note (its own series, signed amounts). Agents propose issuing
// (`approval: 'accounting'`); creating a credit-note draft is direct.
import { and, eq, isNotNull, max, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAccounts, invoices, legalEntities, type PartySnapshot } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { discard } from '../files'
import { onceByKey } from '../idempotency'
import { markSentByInvoice } from '../month-close'
import { fromCents, toCents } from '../../../shared/utils/money'
import { id, money } from '../../utils/schemas'
import { requireAccounting } from './access'
import { customerOf, discountOf, documentView, issuerOf, resolvedOf, storedTotals, today, totalsOf, type ResolvedLine } from './documents'
import { creditedCents, dueFrom, linesOf, load, view, writeLines } from './invoices'
import { storeInvoicePdf } from './pdf'
import { numberOn, numberTaken, seriesOf, takeNumber } from './series'

export const IssueInput = z.object({
  version: z.number().int().positive().meta({ description: 'The draft\'s current version: what was reviewed (or proposed) is what gets issued (409 stale otherwise)' }),
  preview: z.boolean().optional().meta({ description: 'Return the invoice as it would be issued (number, date, frozen parties) and write nothing' }),
})
/** One line of the invoice to correct and how much to take off its taxable base (guided partial credit note). */
export const CreditLineInput = z.object({
  invoiceLineId: id.meta({ description: 'A line of the invoice being corrected (`lines[].id` of getInvoice)' }),
  reduceBy: money.refine(v => toCents(v) > 0n, { message: 'more than 0' })
    .meta({ description: 'How much to take off that line\'s taxable base, as a positive amount before taxes (decimal string), at most the line\'s base. The tax of the original line applies to it' }),
})
export const CreditNoteInput = z.object({
  reason: z.string().trim().min(1).max(1000).meta({ description: 'Why the invoice is corrected: printed on the credit note' }),
  full: z.boolean().optional().meta({ description: 'true: every line of the invoice negated (issuing it cancels the invoice)' }),
  lines: z.array(CreditLineInput).min(1).max(500).optional()
    .meta({ description: 'Correct some lines: for each one, a credit-note line with the original text and tax that takes `reduceBy` off its base (POST …/credit-notes/preview shows the effect first). Without `full` or `lines`, the draft starts empty' }),
}).refine(b => !(b.full && b.lines), { message: '`full` or `lines`, not both', path: ['lines'] })
export const CreditNotePreviewInput = z.object({
  lines: z.array(CreditLineInput).min(1).max(500).meta({ description: 'The lines to correct and how much to take off each one\'s base, as for createCreditNote' }),
})

/**
 * Steps run inside the issuing transaction once the number is taken and the invoice and its PDF are stored. A step
 * that throws rolls everything back: the invoice stays a draft, the number is not used and the PDF's bytes are removed.
 */
export const afterIssue: ((tx: Tx, invoiceId: string) => Promise<void>)[] = []

type Invoice = typeof invoices.$inferSelect
type Entity = typeof legalEntities.$inferSelect
type Client = typeof clientAccounts.$inferSelect

/** Fiscal data an issued invoice needs (accounting 07), as `legalEntity.<field>` / `client.<field>` names. */
function missingFiscalData(entity: Entity, client: Client) {
  const missing: string[] = []
  const need = (prefix: string, row: Record<string, unknown>, fields: string[]) => {
    for (const f of fields) if (row[f] == null || (typeof row[f] === 'string' && !(row[f] as string).trim())) missing.push(`${prefix}.${f}`)
  }
  need('legalEntity', entity, ['legalName', 'taxId', 'addressLine1', 'postalCode', 'city', 'country'])
  // A private person has no company name or tax id to print; a business must have both.
  need('client', client, [...(client.isBusiness ? ['legalName', 'taxId'] : []), 'addressLine1', 'postalCode', 'city', 'country'])
  return missing
}

interface Plan {
  number: string
  issueDate: string
  dueDate: string | null
  issuer: PartySnapshot
  customer: PartySnapshot
  lines: ResolvedLine[]
  totals: ReturnType<typeof totalsOf>
  series: Awaited<ReturnType<typeof seriesOf>>
  /** Credit note: the invoice it rectifies, what was left of it before this one, and whether this one leaves nothing of it (it becomes cancelled). */
  original: { id: string, number: string, remaining: bigint, cancels: boolean } | null
}

/**
 * Everything issuing checks and decides, in order: draft, version, fiscal data, lines and taxes, the credit-note limits,
 * the date against the series' last issued document, and the number. With `lock` (the real issue) the original invoice
 * and the series row are held `FOR UPDATE` until the transaction ends; a preview reads them without locking.
 */
async function planIssue(tx: DbOrTx, inv: Invoice, version: number, lock: boolean): Promise<Plan> {
  if (inv.status !== 'draft') fail(409, 'not_draft')
  if (inv.version !== version) fail(409, 'stale')
  const [entity] = await tx.select().from(legalEntities).where(eq(legalEntities.id, inv.legalEntityId))
  const [client] = await tx.select().from(clientAccounts).where(eq(clientAccounts.id, inv.clientId))
  const missing = missingFiscalData(entity!, client!)
  if (missing.length) fail(409, 'fiscal_data_missing', { missing })

  const lines = (await linesOf(tx, inv.id)).map(resolvedOf)
  if (!lines.length) fail(409, 'no_lines')
  const totals = totalsOf(lines, discountOf(inv.discountKind, inv.discountValue))
  if (!totals.complete) fail(409, 'tax_required', { positions: lines.flatMap((l, i) => (l.taxRateId || l.taxExemptionId ? [] : [i])) })

  let original: Plan['original'] = null
  if (inv.kind === 'credit_note') {
    const o = await load(tx, inv.rectifiesInvoiceId!, lock)
    if (o.status !== 'issued') fail(409, 'not_creditable')
    // A credit note takes something off: a positive correction is a new invoice.
    if (totals.total! >= 0n) fail(409, 'credit_note_not_negative')
    const remaining = toCents(o.total!) - await creditedCents(tx, o.id)
    if (-totals.total! > remaining) fail(409, 'credit_exceeds_invoice', { remainingTotal: fromCents(remaining) })
    original = { id: o.id, number: o.number!, remaining, cancels: -totals.total! === remaining }
  }

  const series = await seriesOf(tx, inv.legalEntityId, inv.kind, lock)
  const issueDate = inv.issueDate ?? await today(tx)
  const [last] = await tx.select({ day: max(invoices.issueDate) }).from(invoices)
    .where(and(eq(invoices.legalEntityId, inv.legalEntityId), eq(invoices.kind, inv.kind), isNotNull(invoices.number)))
  if (last?.day && issueDate < last.day) fail(409, 'date_before_last', { lastIssueDate: last.day })

  // The due date follows the issue date when the draft had none and its due date was not set by hand.
  let dueDate = inv.dueDate
  if (inv.kind === 'invoice' && !inv.issueDate && (inv.dueDate === null || inv.dueDate === dueFrom(inv.operationDate, client!, entity!))) dueDate = dueFrom(issueDate, client!, entity!)
  return { number: numberOn(series, issueDate), issueDate, dueDate, lines, totals, series, original, issuer: issuerOf(entity!), customer: customerOf(client!) }
}

/**
 * POST /invoices/{id}/issue. Numbers the draft from its series and freezes it with a copy of issuer and client. For a
 * credit note that leaves nothing of the invoice it rectifies, that invoice becomes `cancelled`. `preview` answers
 * with the draft as it would be issued (number, dates, frozen parties; still `draft`) and writes nothing; the number
 * shown can still be taken by someone else first.
 */
export async function issueInvoice(actor: Actor, invoiceId: string, input: z.output<typeof IssueInput>, key?: string) {
  requireAccounting(actor)
  if (input.preview) {
    const db = getDb()
    const inv = await load(db, invoiceId)
    const plan = await planIssue(db, inv, input.version, false)
    const shown = await view(db, { ...inv, issueDate: plan.issueDate, dueDate: plan.dueDate })
    // A credit note's preview also says what it leaves of its invoice (the issue confirmation shows it).
    const o = plan.original
    const rectifiesAfter = o ? { remainingBefore: fromCents(o.remaining), remainingAfter: fromCents(o.remaining + plan.totals.total!), cancels: o.cancels } : null
    return { ...shown, number: plan.number, issuer: plan.issuer, customer: plan.customer, rectifiesAfter }
  }
  // Bytes written for the PDF, removed again if the transaction does not commit.
  const written: string[] = []
  try {
    return await onceByKey(actor.userId, key, 'invoices.issue', async tx => issueIn(tx, actor, invoiceId, input.version, written))
  }
  catch (err) {
    await Promise.all(written.map(discard))
    throw err
  }
}

/** The issue itself, inside `onceByKey`'s transaction; `written` collects the PDF bytes stored on disk. */
async function issueIn(tx: Tx, actor: Actor, invoiceId: string, version: number, written: string[]) {
  const inv = await load(tx, invoiceId, true)
  const plan = await planIssue(tx, inv, version, true)
  const now = new Date()
  await takeNumber(tx, plan.series, plan.issueDate)
  // Lines are written again with the computed amounts, so what is stored is exactly what was checked.
  await writeLines(tx, inv.id, plan.lines, plan.totals)
  await tx.update(invoices).set({
    status: 'issued', number: plan.number, issueDate: plan.issueDate, dueDate: plan.dueDate, issuedAt: now, issuedBy: actor.userId,
    issuerSnapshot: plan.issuer, clientSnapshot: plan.customer, ...storedTotals(plan.totals), version: inv.version + 1, updatedAt: now,
  }).where(eq(invoices.id, inv.id))
    .catch(numberTaken(plan.number))
  await audit(tx, actor, 'invoice.issue', 'invoice', inv.id, { kind: inv.kind, number: plan.number, legalEntityId: inv.legalEntityId, ...(plan.original ? { rectifiesInvoiceId: plan.original.id } : {}) })
  if (plan.original?.cancels) {
    await tx.update(invoices).set({ status: 'cancelled', version: sqlVersionInc(), updatedAt: now }).where(eq(invoices.id, plan.original.id))
    await audit(tx, actor, 'invoice.cancel', 'invoice', plan.original.id, { creditNoteId: inv.id, creditNoteNumber: plan.number })
  }
  // Made from a closed month (OR-9): the close becomes «sent» with this number, in the same transaction.
  if (inv.kind === 'invoice' && inv.monthCloseId) await markSentByInvoice(tx, actor, inv.monthCloseId, { id: inv.id, number: plan.number, issueDate: plan.issueDate })
  // The legal copy (OR-5), generated and stored inside the transaction. Without Typst (503 pdf_unavailable) or if it
  // fails, nothing is issued and the number is not used.
  written.push(await storeInvoicePdf(tx, actor, inv.id))
  for (const step of afterIssue) await step(tx, inv.id)
  return view(tx, await load(tx, inv.id))
}

/**
 * The credit-note lines for a guided partial correction: for each chosen line of the invoice, one line with its text and
 * tax, quantity −1 and the reduction as the price (so its base is exactly −reduceBy, with no discount). Each reduction
 * is at most the line's base (409 credit_exceeds_line); together, with their tax, at most what is left of the invoice
 * (409 credit_exceeds_invoice). Returns the lines, their totals and what was left of the invoice before them.
 */
async function guidedCredit(db: DbOrTx, o: Invoice, chosen: z.output<typeof CreditLineInput>[]) {
  const byId = new Map((await linesOf(db, o.id)).map(l => [l.id, l]))
  const seen = new Set<string>()
  const lines: ResolvedLine[] = chosen.map(({ invoiceLineId, reduceBy }) => {
    const l = byId.get(invoiceLineId)
    if (!l || seen.has(invoiceLineId)) fail(400, 'invalid_line', { lineId: invoiceLineId })
    seen.add(invoiceLineId)
    if (toCents(reduceBy) > toCents(l!.base)) fail(409, 'credit_exceeds_line', { invoiceLineId, lineBase: l!.base })
    return {
      ...resolvedOf(l!), id: null, quantity: '-1.000', unit: 'unit', unitPrice: fromCents(toCents(reduceBy)), discountPercent: null,
    }
  })
  const totals = totalsOf(lines, null)
  const remaining = toCents(o.total!) - await creditedCents(db, o.id)
  if (-totals.total! > remaining) fail(409, 'credit_exceeds_invoice', { remainingTotal: fromCents(remaining) })
  return { lines, totals, remaining }
}

/** An invoice that can be corrected: issued (a draft, a cancelled invoice or a credit note cannot). */
async function creditable(db: DbOrTx, invoiceId: string) {
  const o = await load(db, invoiceId)
  if (o.kind !== 'invoice' || o.status !== 'issued') fail(409, 'not_creditable')
  return o
}

/**
 * POST /invoices/{id}/credit-notes/preview: what a guided partial credit note would be — its lines, taxes and total —
 * and what it would leave of the invoice. Writes nothing; the same checks as creating it.
 */
export async function previewCreditNote(actor: Actor, invoiceId: string, input: z.output<typeof CreditNotePreviewInput>) {
  requireAccounting(actor)
  const db = getDb()
  const o = await creditable(db, invoiceId)
  const { lines, totals, remaining } = await guidedCredit(db, o, input.lines)
  const after = remaining + totals.total!
  return {
    invoiceId: o.id, currency: o.currency, ...await documentView(db, lines, totals),
    reduction: fromCents(-totals.total!), remainingBefore: fromCents(remaining), remainingAfter: fromCents(after), cancels: after === 0n,
  }
}

/**
 * POST /invoices/{id}/credit-notes: a credit-note draft for an issued invoice, to the same client, company and
 * currency. `full` copies every line negated (with the same discount, so the totals are exactly the invoice's,
 * negated); `lines` takes the given amounts off the chosen lines' bases (guided partial correction); otherwise it
 * starts empty. The draft stays editable. Issuing it (same route as an invoice) checks it does not take off more than
 * what is left of the invoice.
 */
export async function createCreditNote(actor: Actor, invoiceId: string, input: z.output<typeof CreditNoteInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'invoices.credit_note', async (tx) => {
    const o = await creditable(tx, invoiceId)
    let lines: ResolvedLine[] = []
    let discount = null
    if (input.full) {
      // Something was already credited: the full amount no longer fits.
      const credited = await creditedCents(tx, o.id)
      if (credited > 0n) fail(409, 'credit_exceeds_invoice', { remainingTotal: fromCents(toCents(o.total!) - credited) })
      lines = (await linesOf(tx, o.id)).map(l => ({ ...resolvedOf(l), id: null, quantity: negate(l.quantity) }))
      discount = discountOf(o.discountKind, o.discountValue)
    }
    else if (input.lines) lines = (await guidedCredit(tx, o, input.lines)).lines
    const t = totalsOf(lines, discount)
    const [row] = await tx.insert(invoices).values({
      legalEntityId: o.legalEntityId, clientId: o.clientId, kind: 'credit_note', currency: o.currency,
      discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
      secondLocale: o.secondLocale, bankAccountId: o.bankAccountId, rectifiesInvoiceId: o.id, rectifyReason: input.reason,
      ...storedTotals(t), createdBy: actor.userId,
    }).returning()
    await writeLines(tx, row!.id, lines, t)
    await audit(tx, actor, 'invoice.credit_note', 'invoice', row!.id, { rectifiesInvoiceId: o.id, full: !!input.full, ...(input.lines ? { lines: input.lines.length } : {}) })
    return view(tx, row!)
  })
}

const negate = (q: string) => (/^-/.test(q) ? q.slice(1) : /^0(\.0+)?$/.test(q) ? q : `-${q}`)

const sqlVersionInc = () => sql`${invoices.version} + 1`
