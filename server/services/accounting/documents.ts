// What invoices, credit notes and quotes share (accounting-invoicing OR-3, OR-8): their lines and calculation, the
// fiscal parties they print, and their lists. Everything a person or an agent sends for a line is resolved here on the
// server: catalogue item → text, unit and price; the proposed tax for a new line; rate and reason checks; and the totals
// (`totals.ts`). The UI never computes: while editing it calls POST /accounting/calculate with the unsaved document.
import { and, eq, inArray, sql, type Column } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { bankAccounts, catalogItems, clientAccounts, legalEntities, taxExemptions, taxRates, type PartySnapshot } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { civilDate } from '../projects'
import { getSettings } from '../settings'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dayRangeOk } from '../../../shared/utils/tz'
import { dateOnly, id, money } from '../../utils/schemas'
import { requireAccounting } from './access'
import { Unit } from './catalog'
import { computeTotals, scaled, TotalsError, unscaled, type GlobalDiscount, type Totals } from './totals'

// ---- inputs

export const Quantity = z.string().trim().regex(/^-?\d{1,9}(\.\d{1,3})?$/)
  .meta({ description: 'Decimal string, up to 3 decimals; negative to deduct (e.g. "1.5", "-2")' })
export const Percent = z.string().trim().regex(/^\d{1,3}(\.\d{1,3})?$/).refine(v => scaled(v, 3) <= 100_000n, { message: 'at most 100' })
  .meta({ description: 'Percentage as a decimal string, up to 3 decimals, 0–100 (e.g. "10", "12.5")' })
export const Currency = z.string().regex(/^[A-Z]{3}$/).meta({ description: 'ISO 4217 code, e.g. EUR' })

export const DocumentLineInput = z.object({
  id: id.optional().meta({ description: 'A line already saved in this document. It keeps its tax unless `taxRateId` or `taxExemptionId` is sent' }),
  catalogItemId: id.nullish().meta({ description: 'Catalogue item: omitted text, unit and price are taken from it' }),
  description: z.string().trim().min(1).max(2000).optional().meta({ description: 'Line text; default the catalogue item\'s description or name' }),
  quantity: Quantity,
  unit: Unit.optional().meta({ description: 'hour · day · month · unit; default the catalogue item\'s, else unit' }),
  unitPrice: money.optional().meta({ description: 'Net price per unit (decimal string); default the catalogue item\'s when it has one in the document currency' }),
  discountPercent: Percent.nullish().meta({ description: 'Line discount (percentage); null = none' }),
  taxRateId: id.nullish().meta({ description: 'Tax rate of the document\'s company, in force on the document date' }),
  taxExemptionId: id.nullish().meta({ description: '«No tax» reason of the document\'s company. Omit both on a new line to get the proposed tax; send both null for none (the document stays incomplete)' }),
}).refine(l => !(l.taxRateId && l.taxExemptionId), { message: 'a tax rate or a «no tax» reason, not both', path: ['taxExemptionId'] })
export type LineInput = z.output<typeof DocumentLineInput>

export const DiscountInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('percent'), value: Percent }),
  z.object({ kind: z.literal('amount'), value: money.meta({ description: 'Amount (decimal string), at most the sum of the lines' }) }),
]).meta({ description: 'Global discount before taxes, spread over the lines in proportion to their amount' })
export type Discount = z.output<typeof DiscountInput>

export const CalculateInput = z.object({
  invoiceId: id.optional().meta({ description: 'The saved invoice being edited: its lines (by `id`) keep their saved tax, and omitted fields come from it' }),
  quoteId: id.optional().meta({ description: 'The saved quote being edited (instead of `invoiceId`): its lines keep their saved tax, and omitted fields come from it' }),
  legalEntityId: id.optional().meta({ description: 'Issuing company; default the saved document\'s, else the only active one' }),
  clientId: id.nullish().meta({ description: 'The client decides the proposed tax (same country as the company or not)' }),
  currency: Currency.optional(),
  issueDate: dateOnly.nullish().meta({ description: 'Document date: decides which tax rates are in force' }),
  operationDate: dateOnly.nullish().meta({ description: 'When the service was provided (used when there is no issue date)' }),
  discount: DiscountInput.nullish().meta({ description: 'Global discount before taxes: {kind: percent, value: "10"} or {kind: amount, value: "150.00"}' }),
  lines: z.array(DocumentLineInput).max(500).meta({ description: 'The lines to compute, in order (same shape as on a quote or invoice)' }),
})

// ---- resolved lines

/** A line as stored: every field explicit and normalised (quantity 3 decimals, money 2, percentages 3). */
export interface ResolvedLine {
  id: string | null
  catalogItemId: string | null
  description: string
  quantity: string
  unit: z.output<typeof Unit>
  unitPrice: string
  discountPercent: string | null
  taxRateId: string | null
  taxPercent: string | null
  taxExemptionId: string | null
}
type SavedTax = Pick<ResolvedLine, 'taxRateId' | 'taxPercent' | 'taxExemptionId'>
type Entity = typeof legalEntities.$inferSelect
type Client = typeof clientAccounts.$inferSelect

/** A stored line (of an invoice or a quote) as a resolved line. */
export const resolvedOf = (l: Omit<ResolvedLine, 'id'> & { id: string }): ResolvedLine => ({
  id: l.id, catalogItemId: l.catalogItemId, description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: l.unitPrice,
  discountPercent: l.discountPercent, taxRateId: l.taxRateId, taxPercent: l.taxPercent, taxExemptionId: l.taxExemptionId,
})

/** Rows for a document's line table (positions 0…n−1; saved lines keep their id) with their computed amounts. */
export const lineRows = (lines: ResolvedLine[], t: Totals) => lines.map(({ id: lineId, ...rest }, i) => ({
  ...(lineId ? { id: lineId } : {}), ...rest, position: i, base: fromCents(t.lines[i]!.base), tax: t.lines[i]!.tax === null ? null : fromCents(t.lines[i]!.tax!),
}))

const partyOf = (r: Entity | Client) => ({
  name: r.name, legalName: r.legalName, taxId: r.taxId, addressLine1: r.addressLine1, addressLine2: r.addressLine2,
  postalCode: r.postalCode, city: r.city, region: r.region, country: r.country,
})
/** The company's live fiscal data, as an issued invoice freezes it and a draft or quote prints it. */
export const issuerOf = (e: Entity): PartySnapshot => ({ ...partyOf(e), registryText: e.registryText })
/** The client's live fiscal data: a private person has no company name, so their name goes on the document. */
export const customerOf = (c: Client): PartySnapshot => ({ ...partyOf(c), legalName: c.legalName ?? (c.isBusiness ? null : c.name), isBusiness: c.isBusiness })
export interface DocumentContext {
  entity: Entity
  client: { country: string | null } | null
  currency: string
  /** The day rates must be in force: issue date, else operation date, else today (installation time zone). */
  date: string
}

/** A decimal string with exactly 3 (quantities, percentages) or 2 (money, deductible shares) decimals. */
export const dec3 = (v: string) => unscaled(scaled(v, 3), 3)
export const dec2 = (v: string) => fromCents(toCents(v))
/** An active tax rate whose validity covers `day`. */
export const inForce = (r: typeof taxRates.$inferSelect, day: string) => r.active && (!r.validFrom || r.validFrom <= day) && (!r.validTo || r.validTo >= day)

export async function today(db: DbOrTx) {
  return civilDate((await getSettings(db)).timezone)
}

/** A range of civil days of an export or a list (`from`–`to`, both counted, at most 366 days), else 400 invalid_date_range. */
export function checkDayRange(from: string, to: string) {
  if (!dayRangeOk(from, to)) fail(400, 'invalid_date_range')
}

/** The issuing company: the one asked for (it must exist and be active), else the only active one. */
export async function pickEntity(db: DbOrTx, legalEntityId?: string) {
  if (legalEntityId) {
    const [e] = await db.select().from(legalEntities).where(eq(legalEntities.id, legalEntityId))
    if (!e?.active) fail(400, 'invalid_legal_entity')
    return e!
  }
  const active = await db.select().from(legalEntities).where(eq(legalEntities.active, true)).limit(2)
  if (active.length !== 1) fail(400, 'legal_entity_required')
  return active[0]!
}

export async function loadClient(db: DbOrTx, clientId: string) {
  const [c] = await db.select({ id: clientAccounts.id, country: clientAccounts.country, dueDays: clientAccounts.dueDays }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
  return c ?? fail(400, 'invalid_client')
}

/**
 * Resolve the lines as sent into stored lines. `saved` (the document's current lines by id) is given when editing a
 * saved document: a line with an `id` must be one of them and keeps its tax (and its copy of the percentage) unless
 * a different one is sent. A new line without any tax field gets the proposed tax; an explicit null stays empty.
 */
export async function resolveLines(db: DbOrTx, ctx: DocumentContext, input: LineInput[], saved: Map<string, SavedTax> | null): Promise<ResolvedLine[]> {
  const ids = (pick: (l: LineInput) => string | null | undefined) => [...new Set(input.map(pick).filter((v): v is string => !!v))]
  const itemIds = ids(l => l.catalogItemId)
  const rateIds = ids(l => l.taxRateId)
  const exemptionIds = ids(l => l.taxExemptionId)
  const proposing = input.some(l => l.taxRateId === undefined && l.taxExemptionId === undefined && !(l.id && saved?.has(l.id)))
  if (proposing && ctx.entity.defaultTaxRateId) rateIds.push(ctx.entity.defaultTaxRateId)
  if (proposing && ctx.entity.foreignExemptionId) exemptionIds.push(ctx.entity.foreignExemptionId)
  // One after the other: `db` may be a transaction (a single connection).
  const items = itemIds.length ? await db.select().from(catalogItems).where(inArray(catalogItems.id, itemIds)) : []
  const rates = rateIds.length ? await db.select().from(taxRates).where(inArray(taxRates.id, rateIds)) : []
  const exemptions = exemptionIds.length ? await db.select().from(taxExemptions).where(inArray(taxExemptions.id, exemptionIds)) : []
  const item = new Map(items.map(i => [i.id, i]))
  const rate = new Map(rates.map(r => [r.id, r]))
  const exemption = new Map(exemptions.map(e => [e.id, e]))

  // Proposed tax (spec «Impost proposat»): same country → the company's default rate if in force that day; another
  // country → «no tax» with the company's reason for foreign clients; an unknown country on either side → nothing.
  const proposal = (): SavedTax => {
    const none = { taxRateId: null, taxPercent: null, taxExemptionId: null }
    const { entity, client, date } = ctx
    if (!entity.country || !client?.country) return none
    if (entity.country === client.country) {
      const r = entity.defaultTaxRateId ? rate.get(entity.defaultTaxRateId) : undefined
      return r && inForce(r, date) ? { taxRateId: r.id, taxPercent: r.percent, taxExemptionId: null } : none
    }
    const e = entity.foreignExemptionId ? exemption.get(entity.foreignExemptionId) : undefined
    return e?.active ? { taxRateId: null, taxPercent: null, taxExemptionId: e.id } : none
  }

  const seen = new Set<string>()
  return input.map((l) => {
    if (l.id && saved) {
      if (!saved.has(l.id) || seen.has(l.id)) fail(400, 'invalid_line', { lineId: l.id })
      seen.add(l.id)
    }
    const kept = l.id ? saved?.get(l.id) : undefined
    const prev = kept && { taxRateId: kept.taxRateId, taxPercent: kept.taxPercent, taxExemptionId: kept.taxExemptionId }
    let tax: SavedTax
    if (l.taxRateId === undefined && l.taxExemptionId === undefined) tax = prev ?? proposal()
    else if (l.taxRateId) {
      const r = rate.get(l.taxRateId)
      if (prev?.taxRateId === l.taxRateId) tax = prev
      else if (r && r.legalEntityId === ctx.entity.id && inForce(r, ctx.date)) tax = { taxRateId: r.id, taxPercent: r.percent, taxExemptionId: null }
      else fail(400, 'invalid_tax_rate', { taxRateId: l.taxRateId })
    }
    else if (l.taxExemptionId) {
      const e = exemption.get(l.taxExemptionId)
      if (prev?.taxExemptionId === l.taxExemptionId) tax = prev
      else if (e && e.legalEntityId === ctx.entity.id && e.active) tax = { taxRateId: null, taxPercent: null, taxExemptionId: e.id }
      else fail(400, 'invalid_exemption', { taxExemptionId: l.taxExemptionId })
    }
    else tax = { taxRateId: null, taxPercent: null, taxExemptionId: null }

    const it = l.catalogItemId ? item.get(l.catalogItemId) ?? fail(400, 'invalid_catalog_item', { catalogItemId: l.catalogItemId }) : null
    const description = l.description ?? it?.description ?? it?.name ?? fail(400, 'description_required')
    const price = l.unitPrice ?? (it?.unitPrice != null && it.currency === ctx.currency ? it.unitPrice : fail(400, 'price_required'))
    const discountPercent = l.discountPercent && scaled(l.discountPercent, 3) !== 0n ? dec3(l.discountPercent) : null
    return {
      id: l.id ?? null, catalogItemId: it?.id ?? null, description, quantity: dec3(l.quantity), unit: l.unit ?? it?.unit ?? 'unit',
      unitPrice: dec2(price), discountPercent, ...tax, taxPercent: tax.taxPercent === null ? null : dec3(tax.taxPercent),
    }
  })
}

/**
 * A bank account of the company, active and of kind `bank` (cash and cards are never printed on a document: v0.29.0,
 * accounting-treasury), else 400 invalid_bank_account; null stays null.
 */
export async function checkBankAccount(db: DbOrTx, legalEntityId: string, bankAccountId: string | null) {
  if (!bankAccountId) return null
  const [b] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, bankAccountId))
  if (!b || b.legalEntityId !== legalEntityId || !b.active || b.kind !== 'bank') fail(400, 'invalid_bank_account')
  return b!.id
}

/** The company's default active bank account, printed on new documents (a default is always a bank). */
export async function defaultBankAccount(db: DbOrTx, legalEntityId: string) {
  const [b] = await db.select({ id: bankAccounts.id }).from(bankAccounts).where(and(eq(bankAccounts.legalEntityId, legalEntityId), eq(bankAccounts.isDefault, true), eq(bankAccounts.active, true), eq(bankAccounts.kind, 'bank')))
  return b?.id ?? null
}

// ---- the header every draft shares (company, client, currency, discount, notes, second language, bank account)

type SecondLocale = 'es' | 'en'
interface DraftInput {
  currency?: string
  discount?: Discount | null
  notes?: string | null
  secondLocale?: SecondLocale | null
  bankAccountId?: string | null
}
type DraftRow = { legalEntityId: string, currency: string, bankAccountId: string | null, discountKind: string | null, discountValue: string | null }

/**
 * A new draft's lines (taxes proposed for the day `date`, else today), totals and shared columns, with the company's
 * defaults for what `input` omits: currency, notes and default bank account.
 */
export async function newDraft(tx: DbOrTx, entity: Entity, client: { id: string, country: string | null }, input: DraftInput & { lines: LineInput[] }, date: string | null) {
  const currency = input.currency ?? entity.currency
  const lines = await resolveLines(tx, { entity, client, currency, date: date ?? await today(tx) }, input.lines, null)
  const discount = input.discount ?? null
  const totals = totalsOf(lines, discount)
  return {
    lines, totals,
    columns: {
      legalEntityId: entity.id, clientId: client.id, currency, discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
      notes: input.notes !== undefined ? input.notes ?? null : entity.defaultNotes,
      secondLocale: input.secondLocale ?? null,
      bankAccountId: input.bankAccountId !== undefined ? await checkBankAccount(tx, entity.id, input.bankAccountId) : await defaultBankAccount(tx, entity.id),
      ...storedTotals(totals),
    },
  }
}

/**
 * A saved draft after a patch: `lineInput` (the full list, in order) resolved against the stored lines, which keep their
 * tax, for the day `date` (else today); without it, the stored lines as they are. Returns the lines, the totals and the
 * shared columns to write (notes and second language only when sent).
 */
export async function patchDraft(
  tx: DbOrTx, cur: DraftRow, entity: Entity, client: { id: string, country: string | null }, stored: (Omit<ResolvedLine, 'id'> & { id: string })[],
  set: DraftInput, lineInput: LineInput[] | undefined, date: string | null,
) {
  const currency = set.currency ?? cur.currency
  let lines = stored.map(resolvedOf)
  if (lineInput) lines = await resolveLines(tx, { entity, client, currency, date: date ?? await today(tx) }, lineInput, new Map(lines.map(l => [l.id!, l])))
  const discount = set.discount === undefined ? discountOf(cur.discountKind, cur.discountValue) : set.discount
  const totals = totalsOf(lines, discount)
  const bankAccountId = set.bankAccountId === undefined || set.bankAccountId === cur.bankAccountId ? cur.bankAccountId : await checkBankAccount(tx, cur.legalEntityId, set.bankAccountId)
  return {
    lines, totals,
    columns: {
      clientId: client.id, currency, bankAccountId, discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
      ...(set.notes !== undefined ? { notes: set.notes ?? null } : {}),
      ...(set.secondLocale !== undefined ? { secondLocale: set.secondLocale } : {}),
      ...storedTotals(totals),
    },
  }
}

// ---- totals and the wire shape

export function discountOf(kind: string | null, value: string | null): Discount | null {
  if (!kind || value === null) return null
  return kind === 'percent' ? { kind: 'percent', value: dec3(value) } : { kind: 'amount', value: fromCents(scaled(value, 3) / 10n) }
}

/** The server's totals for resolved lines; a refused discount becomes a 400 with the stable code. */
export function totalsOf(lines: ResolvedLine[], discount: Discount | null | undefined): Totals {
  try {
    return computeTotals(lines.map(l => ({
      quantity: l.quantity, unitPrice: l.unitPrice, discountPercent: l.discountPercent,
      tax: l.taxRateId ? { kind: 'rate', key: l.taxRateId, percent: l.taxPercent! } : l.taxExemptionId ? { kind: 'exempt', key: l.taxExemptionId } : null,
    })), discount as GlobalDiscount | null | undefined)
  }
  catch (err) {
    if (err instanceof TotalsError) fail(400, err.code)
    throw err
  }
}

/** Lines with their amounts, tax groups (named) and totals, everything as decimal strings. */
export async function documentView(db: DbOrTx, lines: ResolvedLine[], t: Totals) {
  const rateIds = [...new Set(lines.map(l => l.taxRateId).filter((v): v is string => !!v))]
  const exemptionIds = [...new Set(lines.map(l => l.taxExemptionId).filter((v): v is string => !!v))]
  const rates = rateIds.length ? await db.select({ id: taxRates.id, name: taxRates.name }).from(taxRates).where(inArray(taxRates.id, rateIds)) : []
  const exemptions = exemptionIds.length ? await db.select({ id: taxExemptions.id, label: taxExemptions.label }).from(taxExemptions).where(inArray(taxExemptions.id, exemptionIds)) : []
  const rateName = new Map(rates.map(r => [r.id, r.name]))
  const exemptionName = new Map(exemptions.map(e => [e.id, e.label]))
  const s = (c: bigint | null) => (c === null ? null : fromCents(c))
  return {
    lines: lines.map((l, i) => {
      const x = t.lines[i]!
      return { ...l, amount: s(x.amount)!, net: s(x.net)!, base: s(x.base)!, tax: s(x.tax) }
    }),
    taxGroups: t.groups.map(g => ({
      kind: g.kind,
      taxRateId: g.kind === 'rate' ? g.key : null,
      taxExemptionId: g.kind === 'exempt' ? g.key : null,
      name: g.kind === 'rate' ? rateName.get(g.key) ?? null : g.kind === 'exempt' ? exemptionName.get(g.key) ?? null : null,
      percent: g.kind === 'rate' ? g.percent : null,
      base: s(g.base)!,
      tax: s(g.tax),
    })),
    subtotal: s(t.subtotal)!, discountAmount: s(t.discount)!, netTotal: s(t.net)!, taxTotal: s(t.tax), total: s(t.total), complete: t.complete,
  }
}

/** Stored columns of the document totals. */
export const storedTotals = (t: Totals) => ({
  subtotal: fromCents(t.subtotal), discountAmount: fromCents(t.discount), netTotal: fromCents(t.net),
  taxTotal: t.tax === null ? null : fromCents(t.tax), total: t.total === null ? null : fromCents(t.total),
})

// ---- POST /accounting/calculate

export interface SavedDocument {
  legalEntityId: string
  clientId: string | null
  currency: string
  issueDate: string | null
  operationDate: string | null
  discount: Discount | null
  lines: Map<string, SavedTax>
}

/** A saved invoice or quote (a quote has no operation date) and its lines, as the calculation's starting point. */
export const savedDocument = (
  d: Pick<SavedDocument, 'legalEntityId' | 'clientId' | 'currency' | 'issueDate'> & { operationDate?: string | null, discountKind: string | null, discountValue: string | null },
  lines: ResolvedLine[],
): SavedDocument => ({
  legalEntityId: d.legalEntityId, clientId: d.clientId, currency: d.currency, issueDate: d.issueDate, operationDate: d.operationDate ?? null,
  discount: discountOf(d.discountKind, d.discountValue), lines: new Map(lines.map(l => [l.id!, l])),
})

/**
 * Totals and proposed taxes of a document that is not saved (yet): nothing is written. `saved` is the document being
 * edited (already checked by the caller), whose values fill what the body omits.
 */
export async function calculateDocument(actor: Actor, input: z.output<typeof CalculateInput>, saved: SavedDocument | null) {
  requireAccounting(actor)
  const db = getDb()
  let entity: Entity
  if (input.legalEntityId && input.legalEntityId !== saved?.legalEntityId) entity = await pickEntity(db, input.legalEntityId)
  else if (saved) {
    const [e] = await db.select().from(legalEntities).where(eq(legalEntities.id, saved.legalEntityId))
    entity = e ?? notFound()
  }
  else entity = await pickEntity(db)
  const clientId = input.clientId === undefined ? saved?.clientId ?? null : input.clientId
  const client = clientId ? await loadClient(db, clientId) : null
  const currency = input.currency ?? saved?.currency ?? entity.currency
  const issueDate = input.issueDate === undefined ? saved?.issueDate : input.issueDate
  const operationDate = input.operationDate === undefined ? saved?.operationDate : input.operationDate
  const date = issueDate ?? operationDate ?? await today(db)
  const lines = await resolveLines(db, { entity, client, currency, date }, input.lines, saved?.lines ?? null)
  const discount = input.discount === undefined ? saved?.discount : input.discount
  return { legalEntityId: entity.id, currency, ...await documentView(db, lines, totalsOf(lines, discount)) }
}

// ---- lists: newest first, keyset cursor over (created_at, id)

const encodeCursor = (at: string, rowId: string) => Buffer.from(JSON.stringify([at, rowId])).toString('base64url')
function decodeCursor(cursor: string): [string, string] {
  try {
    const v = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as unknown
    if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && z.uuid().safeParse(v[1]).success && !Number.isNaN(Date.parse(v[0]))) return v as [string, string]
  }
  catch { /* falls through */ }
  return fail(400, 'invalid_cursor')
}

/** The rows after `cursor` (400 invalid_cursor when it is not one of ours). */
export function afterCursor(createdAt: Column, rowId: Column, cursor: string) {
  const [at, id] = decodeCursor(cursor)
  return sql`(${createdAt}, ${rowId}) < (${at}::timestamptz, ${id}::uuid)`
}

/** `limit + 1` rows read → the page and the cursor that continues it (null on the last page). */
/** How long the first line's concept can be in a list (it tells documents of the same client apart; the editor has it whole). */
const FIRST_LINE_MAX = 100
/**
 * For a list page: each document's first line's concept (whitespace collapsed, cut to 100 characters with «…») and its
 * number of lines, from the rows of one `DISTINCT ON` query (first line by position, count over the document's lines).
 */
export function lineSummaries(rows: { owner: string, description: string, lines: number }[]) {
  const out = new Map<string, { firstLine: string, lineCount: number }>()
  for (const r of rows) {
    const text = r.description.replace(/\s+/g, ' ').trim()
    out.set(r.owner, { firstLine: text.length > FIRST_LINE_MAX ? `${text.slice(0, FIRST_LINE_MAX - 1).trimEnd()}…` : text, lineCount: r.lines })
  }
  return out
}

export function pageOf<R>(rows: R[], limit: number, key: (r: R) => [at: string, id: string]) {
  const page = rows.slice(0, limit)
  const last = rows.length > limit ? page[page.length - 1] : undefined
  return { page, nextCursor: last ? encodeCursor(...key(last)) : null }
}

