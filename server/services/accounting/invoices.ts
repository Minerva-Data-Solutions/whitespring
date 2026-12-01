// Invoice drafts (accounting-invoicing OR-3, accounting 09). Anyone with the accounting flag, agents included, creates,
// edits and deletes drafts directly: a draft has no number and nobody outside sees it. Issuing (`issue.ts`, OR-4)
// numbers and freezes it; until then every save recomputes the totals on the server. Responses carry the client and the issuing
// company as projections (name and fiscal identity), never project content.
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, files, invoiceLines, invoices, INVOICE_STATUSES, legalEntities, monthCloses, quotes, SECOND_LOCALES } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { civilDate } from '../projects'
import { getSettings } from '../settings'
import { fromCents, toCents } from '../../../shared/utils/money'
import { csvList, dateOnly, id, optText } from '../../utils/schemas'
import { requireAccounting } from './access'
import { PAYMENT_FILTERS, paymentFilter, paymentState, paymentStateOf } from './payments'
import {
  calculateDocument, CalculateInput, checkBankAccount, Currency, defaultBankAccount, DiscountInput, discountOf, DocumentLineInput, documentView, loadClient,
  pickEntity, resolveLines, storedTotals, today, totalsOf, type DocumentContext, type ResolvedLine,
} from './documents'

const fields = {
  clientId: id.meta({ description: 'Client (GET /accounting/clients)' }),
  currency: Currency.meta({ description: 'Default the issuing company\'s currency' }),
  issueDate: dateOnly.nullable().meta({ description: 'Optional on a draft (issuing sets today if empty)' }),
  operationDate: dateOnly.nullable().meta({ description: 'When the service was provided, if different' }),
  dueDate: dateOnly.nullable().meta({ description: 'Default the issue (else operation) date + the client\'s days to pay, else the company\'s' }),
  discount: DiscountInput.nullable().meta({ description: 'Global discount before taxes: {kind: percent, value: "10"} or {kind: amount, value: "150.00"}; null = none' }),
  notes: optText(5000).meta({ description: 'Printed on the document; default the company\'s default notes' }),
  secondLocale: z.enum(SECOND_LOCALES).nullable().meta({ description: 'Second language printed next to Catalan; null = none' }),
  bankAccountId: id.nullable().meta({ description: 'Bank account printed on it (of the issuing company); default the company\'s default account' }),
}
export const InvoiceInput = z.object({
  legalEntityId: id.optional().meta({ description: 'Issuing company; default the only active one (400 legal_entity_required when there are several)' }),
  ...fields,
  currency: fields.currency.optional(), issueDate: fields.issueDate.optional(), operationDate: fields.operationDate.optional(),
  dueDate: fields.dueDate.optional(), discount: fields.discount.optional(), secondLocale: fields.secondLocale.optional(),
  bankAccountId: fields.bankAccountId.optional(),
  lines: z.array(DocumentLineInput).max(500).default([]).meta({ description: 'Lines in order. Each is a catalogue item (`catalogItemId`: text, unit and price fill what you omit) or free text with `description`, `quantity` and `unitPrice` (decimal strings). Without `unitPrice` and no catalogue price: 400 price_required. Omit the tax fields to get the proposed tax' }),
})
export const InvoicePatch = z.object(fields).partial().extend({
  lines: z.array(DocumentLineInput).max(500).optional().meta({ description: 'The full list of lines, in order: it replaces the saved ones. Send a saved line\'s `id` to keep it (and its tax); a line left out is removed. Each line is sent whole (its text, quantity, price…): the `id` only keeps its saved tax' }),
  version: z.number().int().positive().meta({ description: 'The current `version` (from the last read); 409 stale if it changed since' }),
})
export const InvoiceListQuery = z.object({
  clientId: id.optional().meta({ description: 'Only this client\'s' }), legalEntityId: id.optional().meta({ description: 'Only this issuing company\'s' }), status: csvList(INVOICE_STATUSES),
  paymentStatus: csvList(PAYMENT_FILTERS).meta({ description: 'Issued invoices whose payment state is any of: unpaid, partial, paid, overdue (something pending past its due date, installation time zone)' }),
  from: dateOnly.optional().meta({ description: 'Document date (issue, else operation, else creation) on or after' }),
  to: dateOnly.optional().meta({ description: 'Document date on or before' }),
  q: z.string().max(100).optional().meta({ description: 'Searches the number, the client\'s name, notes and line text' }),
  limit: z.coerce.number().int().min(1).max(200).optional().meta({ description: 'Page size, 1–200 (default 50)' }),
  cursor: z.string().max(200).optional().meta({ description: '`nextCursor` of the previous page' }),
})

type Invoice = typeof invoices.$inferSelect

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** Due date = issue date (else operation date) + the client's days to pay, else the company's. Null without a date. */
export function dueFrom(base: string | null | undefined, client: { dueDays: number | null }, entity: { defaultDueDays: number }) {
  return base ? addDays(base, client.dueDays ?? entity.defaultDueDays) : null
}

/** A stored line (of an invoice or a quote) as a resolved line. */
export const resolvedOf = (l: Omit<ResolvedLine, 'id'> & { id: string }): ResolvedLine => ({
  id: l.id, catalogItemId: l.catalogItemId, description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: l.unitPrice,
  discountPercent: l.discountPercent, taxRateId: l.taxRateId, taxPercent: l.taxPercent, taxExemptionId: l.taxExemptionId,
})

export async function linesOf(db: DbOrTx, invoiceId: string) {
  return db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId)).orderBy(asc(invoiceLines.position))
}

/** Replace the stored lines with `lines` (positions 0…n−1; saved lines keep their id) and their computed amounts. */
export async function writeLines(tx: DbOrTx, invoiceId: string, lines: ResolvedLine[], t: ReturnType<typeof totalsOf>) {
  await tx.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId))
  if (!lines.length) return
  await tx.insert(invoiceLines).values(lines.map((l, i) => {
    const { id: lineId, ...rest } = l
    return { ...(lineId ? { id: lineId } : {}), ...rest, invoiceId, position: i, base: fromCents(t.lines[i]!.base), tax: t.lines[i]!.tax === null ? null : fromCents(t.lines[i]!.tax!) }
  }))
}

const projections = {
  entityName: legalEntities.name,
  clientName: clientAccounts.name, clientLegalName: clientAccounts.legalName, clientTaxId: clientAccounts.taxId, clientCountry: clientAccounts.country,
}

export async function load(db: DbOrTx, invoiceId: string, lock = false) {
  const q = db.select().from(invoices).where(eq(invoices.id, invoiceId))
  const [row] = lock ? await q.for('update') : await q
  return row ?? notFound()
}

/** What issued credit notes have taken off an invoice, as a positive amount in cents (their totals are negative). */
export async function creditedCents(db: DbOrTx, invoiceId: string) {
  const [r] = await db.select({ sum: sql<string | null>`sum(${invoices.total})` }).from(invoices)
    .where(and(eq(invoices.rectifiesInvoiceId, invoiceId), eq(invoices.kind, 'credit_note'), inArray(invoices.status, ['issued'])))
  return r?.sum ? -toCents(r.sum) : 0n
}

/** Credit notes may correct an invoice for 3 years after it was issued (accounting 01): later, a warning, not a block. */
const olderThan3Years = (issueDate: string, on: string) => `${Number(issueDate.slice(0, 4)) + 3}${issueDate.slice(4)}` < on

/**
 * The full invoice: header, client and company projections, lines with amounts, tax groups and totals; once issued,
 * its number and frozen parties; for an invoice, its credit notes and what they took off; for a credit note, the
 * invoice it rectifies (with a warning past the 3-year term).
 */
export async function view(db: DbOrTx, inv: Invoice) {
  const [p] = await db.select(projections).from(invoices)
    .innerJoin(legalEntities, eq(legalEntities.id, invoices.legalEntityId)).innerJoin(clientAccounts, eq(clientAccounts.id, invoices.clientId))
    .where(eq(invoices.id, inv.id))
  const lines = (await linesOf(db, inv.id)).map(resolvedOf)
  const discount = discountOf(inv.discountKind, inv.discountValue)
  const doc = await documentView(db, lines, totalsOf(lines, discount))
  let rectifies = null
  const warnings: 'original_older_than_3_years'[] = []
  if (inv.rectifiesInvoiceId) {
    const [o] = await db.select({ id: invoices.id, number: invoices.number, issueDate: invoices.issueDate, total: invoices.total }).from(invoices).where(eq(invoices.id, inv.rectifiesInvoiceId))
    rectifies = o!
    if (o?.issueDate && olderThan3Years(o.issueDate, inv.issueDate ?? await today(db))) warnings.push('original_older_than_3_years')
  }
  let credit = null
  if (inv.kind === 'invoice' && inv.status !== 'draft') {
    const notes = await db.select({ id: invoices.id, number: invoices.number, status: invoices.status, issueDate: invoices.issueDate, total: invoices.total })
      .from(invoices).where(eq(invoices.rectifiesInvoiceId, inv.id)).orderBy(asc(invoices.createdAt), asc(invoices.id))
    const credited = await creditedCents(db, inv.id)
    credit = { creditNotes: notes, creditedTotal: fromCents(credited), remainingTotal: fromCents(toCents(inv.total!) - credited) }
  }
  const payment = await paymentStateOf(db, inv.id)
  const [pdf] = inv.pdfFileId ? await db.select({ sha256: files.sha256 }).from(files).where(eq(files.id, inv.pdfFileId)) : []
  const [quote] = inv.quoteId ? await db.select({ id: quotes.id, number: quotes.number }).from(quotes).where(eq(quotes.id, inv.quoteId)) : []
  const [monthClose] = inv.monthCloseId ? await db.select({ id: monthCloses.id, month: monthCloses.month }).from(monthCloses).where(eq(monthCloses.id, inv.monthCloseId)) : []
  return {
    id: inv.id, kind: inv.kind, status: inv.status, number: inv.number,
    legalEntity: { id: inv.legalEntityId, name: p!.entityName },
    client: { id: inv.clientId, name: p!.clientName, legalName: p!.clientLegalName, taxId: p!.clientTaxId, country: p!.clientCountry },
    currency: inv.currency, issueDate: inv.issueDate, operationDate: inv.operationDate, dueDate: inv.dueDate, discount,
    notes: inv.notes, secondLocale: inv.secondLocale, bankAccountId: inv.bankAccountId,
    ...doc,
    issuedAt: inv.issuedAt, issuedBy: inv.issuedBy, issuer: inv.issuerSnapshot, customer: inv.clientSnapshot,
    rectifies, rectifyReason: inv.rectifyReason, pdfSha256: pdf?.sha256 ?? null,
    sentAt: inv.sentAt, sentTo: inv.sentTo, sentVia: inv.sentVia,
    quote: quote ? { ...quote, milestoneId: inv.quoteMilestoneId } : null,
    monthClose: monthClose ?? null,
    creditNotes: credit?.creditNotes ?? [], creditedTotal: credit?.creditedTotal ?? null, remainingTotal: credit?.remainingTotal ?? null,
    ...payment,
    warnings,
    createdBy: inv.createdBy, version: inv.version, createdAt: inv.createdAt, updatedAt: inv.updatedAt,
  }
}

export async function getInvoice(actor: Actor, invoiceId: string) {
  requireAccounting(actor)
  const db = getDb()
  return view(db, await load(db, invoiceId))
}

export async function createInvoice(actor: Actor, input: z.output<typeof InvoiceInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'invoices.create', tx => insertInvoice(tx, actor, input))
}

/** A new draft from `input` (lines resolved and taxes proposed as in createInvoice); `links` says where it came from. */
export async function insertInvoice(tx: DbOrTx, actor: Actor, input: z.output<typeof InvoiceInput>, links: { monthCloseId?: string } = {}) {
  const entity = await pickEntity(tx, input.legalEntityId)
  const client = await loadClient(tx, input.clientId)
  const currency = input.currency ?? entity.currency
  const issueDate = input.issueDate ?? null
  const operationDate = input.operationDate ?? null
  const ctx: DocumentContext = { entity, client, currency, date: issueDate ?? operationDate ?? await today(tx) }
  const lines = await resolveLines(tx, ctx, input.lines, null)
  const discount = input.discount ?? null
  const t = totalsOf(lines, discount)
  const [row] = await tx.insert(invoices).values({
    legalEntityId: entity.id, clientId: client.id, currency, issueDate, operationDate,
    dueDate: input.dueDate !== undefined ? input.dueDate : dueFrom(issueDate ?? operationDate, client, entity),
    discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
    notes: input.notes !== undefined ? input.notes ?? null : entity.defaultNotes,
    secondLocale: input.secondLocale ?? null,
    bankAccountId: input.bankAccountId !== undefined ? await checkBankAccount(tx, entity.id, input.bankAccountId) : await defaultBankAccount(tx, entity.id),
    ...storedTotals(t), monthCloseId: links.monthCloseId ?? null, createdBy: actor.userId,
  }).returning()
  await writeLines(tx, row!.id, lines, t)
  await audit(tx, actor, 'invoice.create', 'invoice', row!.id, { legalEntityId: entity.id, clientId: client.id, ...links })
  return view(tx, row!)
}

/**
 * Edit a draft (optimistic `version`). `lines`, when sent, is the full list in order. Changing the issue or operation
 * date recomputes the due date unless `dueDate` is sent too. The issuing company is fixed once the draft exists.
 */
export async function updateInvoice(actor: Actor, invoiceId: string, patch: z.output<typeof InvoicePatch>) {
  requireAccounting(actor)
  const { version, lines: lineInput, ...set } = patch
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, invoiceId, true)
    if (cur.status !== 'draft') fail(409, 'invoice_locked')
    if (cur.version !== version) fail(409, 'stale')
    // A credit note goes to the client of the invoice it rectifies, in its currency.
    if (cur.kind === 'credit_note' && ((set.clientId && set.clientId !== cur.clientId) || (set.currency && set.currency !== cur.currency))) fail(400, 'credit_note_fixed')
    const [entity] = await tx.select().from(legalEntities).where(eq(legalEntities.id, cur.legalEntityId))
    const client = await loadClient(tx, set.clientId ?? cur.clientId)
    const issueDate = set.issueDate === undefined ? cur.issueDate : set.issueDate
    const operationDate = set.operationDate === undefined ? cur.operationDate : set.operationDate
    const currency = set.currency ?? cur.currency
    const stored = await linesOf(tx, invoiceId)
    let lines = stored.map(resolvedOf)
    if (lineInput) {
      const ctx: DocumentContext = { entity: entity!, client, currency, date: issueDate ?? operationDate ?? await today(tx) }
      lines = await resolveLines(tx, ctx, lineInput, new Map(stored.map(l => [l.id, resolvedOf(l)])))
    }
    const discount = set.discount === undefined ? discountOf(cur.discountKind, cur.discountValue) : set.discount
    const t = totalsOf(lines, discount)
    const datesMoved = issueDate !== cur.issueDate || operationDate !== cur.operationDate
    const dueDate = set.dueDate !== undefined ? set.dueDate : datesMoved && (issueDate ?? operationDate) ? dueFrom(issueDate ?? operationDate, client, entity!) : cur.dueDate
    const bankAccountId = set.bankAccountId === undefined || set.bankAccountId === cur.bankAccountId ? cur.bankAccountId : await checkBankAccount(tx, cur.legalEntityId, set.bankAccountId)
    const [row] = await tx.update(invoices).set({
      clientId: client.id, currency, issueDate, operationDate, dueDate, bankAccountId,
      discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
      ...(set.notes !== undefined ? { notes: set.notes ?? null } : {}),
      ...(set.secondLocale !== undefined ? { secondLocale: set.secondLocale } : {}),
      ...storedTotals(t), version: version + 1, updatedAt: new Date(),
    }).where(eq(invoices.id, invoiceId)).returning()
    await writeLines(tx, invoiceId, lines, t)
    return view(tx, row!)
  })
}

/** Delete a draft (it has no number, nothing is lost); an issued invoice never (409 invoice_locked). */
export async function deleteInvoice(actor: Actor, invoiceId: string, version?: number) {
  requireAccounting(actor)
  await getDb().transaction(async (tx) => {
    const cur = await load(tx, invoiceId, true)
    if (cur.status !== 'draft') fail(409, 'invoice_locked')
    if (version !== undefined && cur.version !== version) fail(409, 'stale')
    // A draft made from a closed month frees it (`month_closes.invoice_id` is set to null by its foreign key).
    await tx.delete(invoices).where(eq(invoices.id, invoiceId))
    await audit(tx, actor, 'invoice.delete', 'invoice', invoiceId, { legalEntityId: cur.legalEntityId, clientId: cur.clientId, ...(cur.monthCloseId ? { monthCloseId: cur.monthCloseId } : {}) })
  })
}

/** POST /accounting/calculate: with `invoiceId` (or `quoteId`), the saved document fills what the body omits. */
export async function calculate(actor: Actor, input: z.output<typeof CalculateInput>) {
  requireAccounting(actor)
  // Loaded on demand: quotes.ts builds on this module.
  if (input.quoteId && !input.invoiceId) return (await import('./quotes')).calculateQuote(actor, { ...input, quoteId: input.quoteId })
  if (!input.invoiceId) return calculateDocument(actor, input, null)
  const db = getDb()
  const inv = await load(db, input.invoiceId)
  const lines = (await linesOf(db, inv.id)).map(resolvedOf)
  return calculateDocument(actor, input, {
    legalEntityId: inv.legalEntityId, clientId: inv.clientId, currency: inv.currency, issueDate: inv.issueDate, operationDate: inv.operationDate,
    discount: discountOf(inv.discountKind, inv.discountValue), lines: new Map(lines.map(l => [l.id!, l])),
  })
}

// ---- list

export const encodeCursor = (at: string, rowId: string) => Buffer.from(JSON.stringify([at, rowId])).toString('base64url')
export function decodeCursor(cursor: string): [string, string] {
  try {
    const v = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && z.uuid().safeParse(v[1]).success && !Number.isNaN(Date.parse(v[0]))) return v as [string, string]
  }
  catch { /* falls through */ }
  return fail(400, 'invalid_cursor')
}

/** Newest first; `nextCursor` continues the list (null on the last page). */
export async function listInvoices(actor: Actor, f: Partial<z.output<typeof InvoiceListQuery>> = {}) {
  requireAccounting(actor)
  const db = getDb()
  const limit = f.limit ?? 50
  const { timezone } = await getSettings(db)
  const day = civilDate(timezone)
  const docDate = sql`coalesce(${invoices.issueDate}, ${invoices.operationDate}, (${invoices.createdAt} at time zone ${timezone})::date)`
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  const where: (SQL | undefined)[] = [
    f.clientId ? eq(invoices.clientId, f.clientId) : undefined,
    f.legalEntityId ? eq(invoices.legalEntityId, f.legalEntityId) : undefined,
    f.status?.length ? inArray(invoices.status, f.status) : undefined,
    f.paymentStatus?.length ? paymentFilter(day, f.paymentStatus) : undefined,
    f.from ? sql`${docDate} >= ${f.from}::date` : undefined,
    f.to ? sql`${docDate} <= ${f.to}::date` : undefined,
    q ? or(
      ilike(invoices.number, `%${q}%`), ilike(clientAccounts.name, `%${q}%`), ilike(clientAccounts.legalName, `%${q}%`), ilike(invoices.notes, `%${q}%`),
      sql`exists (select 1 from ${invoiceLines} where ${invoiceLines.invoiceId} = ${invoices.id} and ${invoiceLines.description} ilike ${`%${q}%`})`,
    ) : undefined,
  ]
  if (f.cursor) {
    const [at, rowId] = decodeCursor(f.cursor)
    where.push(sql`(${invoices.createdAt}, ${invoices.id}) < (${at}::timestamptz, ${rowId}::uuid)`)
  }
  const rows = await db.select({
    id: invoices.id, kind: invoices.kind, status: invoices.status, number: invoices.number, rectifiesInvoiceId: invoices.rectifiesInvoiceId,
    legalEntityId: invoices.legalEntityId, clientId: invoices.clientId, ...projections,
    currency: invoices.currency, issueDate: invoices.issueDate, operationDate: invoices.operationDate, dueDate: invoices.dueDate,
    netTotal: invoices.netTotal, taxTotal: invoices.taxTotal, total: invoices.total, ...paymentState(day), version: invoices.version,
    createdAt: invoices.createdAt, updatedAt: invoices.updatedAt, at: sql<string>`${invoices.createdAt}::text`,
  }).from(invoices)
    .innerJoin(legalEntities, eq(legalEntities.id, invoices.legalEntityId)).innerJoin(clientAccounts, eq(clientAccounts.id, invoices.clientId))
    .where(and(...where)).orderBy(desc(invoices.createdAt), desc(invoices.id)).limit(limit + 1)
  const page = rows.slice(0, limit)
  const last = rows.length > limit ? page[page.length - 1] : undefined
  return {
    items: page.map(r => ({
      id: r.id, kind: r.kind, status: r.status, number: r.number, rectifiesInvoiceId: r.rectifiesInvoiceId, legalEntity: { id: r.legalEntityId, name: r.entityName }, client: { id: r.clientId, name: r.clientName },
      currency: r.currency, issueDate: r.issueDate, operationDate: r.operationDate, dueDate: r.dueDate,
      netTotal: r.netTotal, taxTotal: r.taxTotal, total: r.total, complete: r.total !== null,
      paidTotal: r.paidTotal, pendingTotal: r.pendingTotal, paymentStatus: r.paymentStatus, overdue: r.overdue,
      version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })),
    nextCursor: last ? encodeCursor(last.at, last.id) : null,
  }
}
