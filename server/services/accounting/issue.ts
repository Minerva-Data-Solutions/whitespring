// Issuing and rectifying invoices (accounting-invoicing OR-4, accounting 07 and 09). Issuing takes the next number of
// the document's series inside one transaction that holds the invoice row and the series row: two issues at once get
// consecutive numbers, and anything failing rolls the whole thing back, so no number is ever lost. An issued document
// never changes; it is corrected with a credit note (its own series, signed amounts). Agents propose issuing
// (`approval: 'accounting'`); creating a credit-note draft is direct.
import { and, eq, isNotNull, max, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAccounts, invoices, legalEntities, numberSeries, type PartySnapshot } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { discard } from '../files'
import { onceByKey } from '../idempotency'
import { markSentByInvoice } from '../month-close'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { discountOf, storedTotals, today, totalsOf, type ResolvedLine } from './documents'
import { creditedCents, dueFrom, linesOf, load, resolvedOf, view, writeLines } from './invoices'
import { storeInvoicePdf } from './pdf'
import { upcomingNumber } from './series'

export const IssueInput = z.object({
  version: z.number().int().positive().meta({ description: 'The draft\'s current version: what was reviewed (or proposed) is what gets issued (409 stale otherwise)' }),
  preview: z.boolean().optional().meta({ description: 'Return the invoice as it would be issued (number, date, frozen parties) and write nothing' }),
})
export const CreditNoteInput = z.object({
  reason: z.string().trim().min(1).max(1000).meta({ description: 'Why the invoice is corrected: printed on the credit note' }),
  full: z.boolean().optional().meta({ description: 'true: every line of the invoice negated (issuing it cancels the invoice). false (default): an empty draft for the difference, with negative quantities' }),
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

const party = (r: Entity | Client) => ({
  name: r.name, legalName: r.legalName, taxId: r.taxId, addressLine1: r.addressLine1, addressLine2: r.addressLine2,
  postalCode: r.postalCode, city: r.city, region: r.region, country: r.country,
})

interface Plan {
  number: string
  counter: number
  year: number
  issueDate: string
  dueDate: string | null
  issuer: PartySnapshot
  customer: PartySnapshot
  lines: ResolvedLine[]
  totals: ReturnType<typeof totalsOf>
  seriesId: string
  /** Credit note: the invoice it rectifies, and whether this one leaves nothing of it (it becomes cancelled). */
  original: { id: string, cancels: boolean } | null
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
    original = { id: o.id, cancels: -totals.total! === remaining }
  }

  const q = tx.select().from(numberSeries).where(and(eq(numberSeries.legalEntityId, inv.legalEntityId), eq(numberSeries.kind, inv.kind)))
  const [series] = lock ? await q.for('update') : await q
  if (!series) fail(409, 'series_missing')
  const issueDate = inv.issueDate ?? await today(tx)
  const [last] = await tx.select({ day: max(invoices.issueDate) }).from(invoices)
    .where(and(eq(invoices.legalEntityId, inv.legalEntityId), eq(invoices.kind, inv.kind), isNotNull(invoices.number)))
  if (last?.day && issueDate < last.day) fail(409, 'date_before_last', { lastIssueDate: last.day })
  const year = Number(issueDate.slice(0, 4))
  const { n, number } = upcomingNumber(series!, year)

  // The due date follows the issue date when the draft had none and its due date was not set by hand.
  let dueDate = inv.dueDate
  if (inv.kind === 'invoice' && !inv.issueDate && (inv.dueDate === null || inv.dueDate === dueFrom(inv.operationDate, client!, entity!))) dueDate = dueFrom(issueDate, client!, entity!)
  return {
    number, counter: n, year, issueDate, dueDate, lines, totals, seriesId: series!.id, original,
    issuer: { ...party(entity!), registryText: entity!.registryText },
    customer: { ...party(client!), legalName: client!.legalName ?? (client!.isBusiness ? null : client!.name), isBusiness: client!.isBusiness },
  }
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
    return { ...shown, number: plan.number, issuer: plan.issuer, customer: plan.customer }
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
  await tx.update(numberSeries).set({ nextNumber: plan.counter + 1, issuedCount: sqlInc(), lastYear: plan.year, updatedAt: now }).where(eq(numberSeries.id, plan.seriesId))
  // Lines are written again with the computed amounts, so what is stored is exactly what was checked.
  await writeLines(tx, inv.id, plan.lines, plan.totals)
  await tx.update(invoices).set({
    status: 'issued', number: plan.number, issueDate: plan.issueDate, dueDate: plan.dueDate, issuedAt: now, issuedBy: actor.userId,
    issuerSnapshot: plan.issuer, clientSnapshot: plan.customer, ...storedTotals(plan.totals), version: inv.version + 1, updatedAt: now,
  }).where(eq(invoices.id, inv.id))
    .catch((err: unknown) => (isUniqueViolation(err) ? fail(409, 'number_taken', { number: plan.number }) : Promise.reject(err)))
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
 * POST /invoices/{id}/credit-notes: a credit-note draft for an issued invoice, to the same client, company and
 * currency. `full` copies every line negated (with the same discount, so the totals are exactly the invoice's,
 * negated); otherwise it starts empty. Issuing it (same route as an invoice) checks it does not take off more than
 * what is left of the invoice.
 */
export async function createCreditNote(actor: Actor, invoiceId: string, input: z.output<typeof CreditNoteInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'invoices.credit_note', async (tx) => {
    const o = await load(tx, invoiceId)
    if (o.kind !== 'invoice' || o.status !== 'issued') fail(409, 'not_creditable')
    let lines: ResolvedLine[] = []
    let discount = null
    if (input.full) {
      // Something was already credited: the full amount no longer fits.
      const credited = await creditedCents(tx, o.id)
      if (credited > 0n) fail(409, 'credit_exceeds_invoice', { remainingTotal: fromCents(toCents(o.total!) - credited) })
      lines = (await linesOf(tx, o.id)).map(l => ({ ...resolvedOf(l), id: null, quantity: negate(l.quantity) }))
      discount = discountOf(o.discountKind, o.discountValue)
    }
    const t = totalsOf(lines, discount)
    const [row] = await tx.insert(invoices).values({
      legalEntityId: o.legalEntityId, clientId: o.clientId, kind: 'credit_note', currency: o.currency,
      discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
      secondLocale: o.secondLocale, bankAccountId: o.bankAccountId, rectifiesInvoiceId: o.id, rectifyReason: input.reason,
      ...storedTotals(t), createdBy: actor.userId,
    }).returning()
    await writeLines(tx, row!.id, lines, t)
    await audit(tx, actor, 'invoice.credit_note', 'invoice', row!.id, { rectifiesInvoiceId: o.id, full: !!input.full })
    return view(tx, row!)
  })
}

const negate = (q: string) => (/^-/.test(q) ? q.slice(1) : /^0(\.0+)?$/.test(q) ? q : `-${q}`)

const sqlInc = () => sql`${numberSeries.issuedCount} + 1`
const sqlVersionInc = () => sql`${invoices.version} + 1`
const isUniqueViolation = (err: unknown) => (err as { code?: string, cause?: { code?: string } })?.code === '23505' || (err as { cause?: { code?: string } })?.cause?.code === '23505'
