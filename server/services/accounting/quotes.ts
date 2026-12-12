// Quotes (accounting-invoicing OR-8, accounting 08): a client's offer, optionally linked to a planned project (the
// proposal text stays the planned project's description; the quote only points to it). Draft → sent → accepted or
// rejected; «expired» is derived from `valid_until` while sent. Lines and totals are an invoice's (`documents.ts`,
// `totals.ts`). The number comes from the company's quote series on the first sending (`quote-actions.ts`) and every
// later revision keeps it: editing a sent quote (`revise: true`) stores the current revision, read only, and brings the
// quote back to draft. Anyone with the accounting flag, agents included, creates and edits drafts directly; sending,
// accepting and rejecting are outward (`approval: 'accounting'`). Responses carry projections only: client name and
// fiscal identity, planned project and project id and name.
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { QUOTE_STATUSES, SECOND_LOCALES, clientAccounts, files, invoices, legalEntities, plannedProjects, projects, projectTemplatePayments, projectTemplates, quoteLines, quoteMilestones, quoteRevisions, quotes, type QuoteSnapshot, workAreas } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { csvList, dateOnly, id, optText } from '../../utils/schemas'
import { requireAccounting } from './access'
import {
  afterCursor, calculateDocument, CalculateInput, Currency, DiscountInput, discountOf, DocumentLineInput, documentView, lineRows, lineSummaries, loadClient, newDraft,
  pageOf, patchDraft, pickEntity, resolvedOf, savedDocument, today, totalsOf, type LineInput, type ResolvedLine,
} from './documents'
import { divRound, scaled, type Totals } from './totals'

export const QUOTE_FILTERS = [...QUOTE_STATUSES, 'expired'] as const

const fields = {
  clientId: id.meta({ description: 'Client (GET /accounting/clients)' }),
  plannedProjectId: id.nullable().meta({ description: 'The planned project it prices (same client). Accepting the quote can win it' }),
  projectId: id.nullable().meta({ description: 'An existing project of the same client it belongs to' }),
  currency: Currency.meta({ description: 'Default the issuing company\'s currency' }),
  issueDate: dateOnly.nullable().meta({ description: 'Date printed on it; sending sets today if empty' }),
  validUntil: dateOnly.nullable().meta({ description: 'Valid until (inclusive); a sent quote past it is `expired`' }),
  discount: DiscountInput.nullable().meta({ description: 'Global discount before taxes: {kind: percent, value: "10"} or {kind: amount, value: "150.00"}; null = none' }),
  notes: optText(5000).meta({ description: 'Printed on the document; default the company\'s default notes' }),
  secondLocale: z.enum(SECOND_LOCALES).nullable().meta({ description: 'Second language printed next to Catalan; null = none' }),
  bankAccountId: id.nullable().meta({ description: 'Bank account printed on it: an active account of the issuing company with `kind: bank` (else 400 invalid_bank_account); default the company\'s default account' }),
}
export const QuoteInput = z.object({
  legalEntityId: id.optional().meta({ description: 'Issuing company; default the only active one (400 legal_entity_required when there are several)' }),
  clientId: fields.clientId,
  plannedProjectId: fields.plannedProjectId.optional(), projectId: fields.projectId.optional(), currency: fields.currency.optional(),
  issueDate: fields.issueDate.optional(), validUntil: fields.validUntil.optional(), discount: fields.discount.optional(), notes: fields.notes,
  secondLocale: fields.secondLocale.optional(), bankAccountId: fields.bankAccountId.optional(),
  lines: z.array(DocumentLineInput).max(500).default([]).meta({ description: 'Lines in order. Each is a catalogue item (`catalogItemId`: text, unit and price fill what you omit) or free text with `description`, `quantity` and `unitPrice` (decimal strings). Without `unitPrice` and no catalogue price: 400 price_required. Omit the tax fields to get the proposed tax' }),
  fromTemplate: z.boolean().optional().meta({ description: 'With `plannedProjectId` of an offer with a service (v0.37.0): the service\'s quote lines (when `lines` is empty, taxes proposed) and its payment plan as the billing plan in percent' }),
})
export const QuotePatch = z.object(fields).partial().extend({
  lines: z.array(DocumentLineInput).max(500).optional().meta({ description: 'The full list of lines, in order: it replaces the saved ones. Send a saved line\'s `id` to keep it (and its tax). Each line is sent whole (its text, quantity, price…): the `id` only keeps its saved tax' }),
  revise: z.boolean().optional().meta({ description: 'Required to edit a sent quote: the current revision is kept (read only, GET …/revisions) and the quote goes back to draft as the next revision, with the same number' }),
  version: z.number().int().positive().meta({ description: 'The current `version` (from the last read); 409 stale if it changed since' }),
})
export const QuoteListQuery = z.object({
  clientId: id.optional().meta({ description: 'Only this client\'s' }), plannedProjectId: id.optional().meta({ description: 'Only the quotes of this planned project' }), legalEntityId: id.optional().meta({ description: 'Only this issuing company\'s' }),
  status: csvList(QUOTE_FILTERS).meta({ description: 'Any of: draft, sent, accepted, rejected, expired (sent and past its validity, installation time zone)' }),
  q: z.string().max(100).optional().meta({ description: 'Searches the number, the client\'s name, notes and line text' }),
  limit: z.coerce.number().int().min(1).max(200).optional().meta({ description: 'Page size, 1–200 (default 50)' }),
  cursor: z.string().max(200).optional().meta({ description: '`nextCursor` of the previous page' }),
})

export type Quote = typeof quotes.$inferSelect

// ---- lines

export async function quoteLinesOf(db: DbOrTx, quoteId: string) {
  return db.select().from(quoteLines).where(eq(quoteLines.quoteId, quoteId)).orderBy(asc(quoteLines.position))
}

/** Replace the stored lines with `lines` (positions 0…n−1; saved lines keep their id) and their computed amounts. */
export async function writeQuoteLines(tx: DbOrTx, quoteId: string, lines: ResolvedLine[], t: Totals) {
  await tx.delete(quoteLines).where(eq(quoteLines.quoteId, quoteId))
  if (lines.length) await tx.insert(quoteLines).values(lineRows(lines, t).map(r => ({ ...r, quoteId })))
}

/** The quote row (`lock`: held `FOR UPDATE`), or undefined; `loadQuote` answers 404 instead. */
export async function findQuote(db: DbOrTx, quoteId: string, lock = false): Promise<Quote | undefined> {
  const q = db.select().from(quotes).where(eq(quotes.id, quoteId))
  return (lock ? await q.for('update') : await q)[0]
}
export const loadQuote = async (db: DbOrTx, quoteId: string, lock = false) => (await findQuote(db, quoteId, lock)) ?? notFound()

export const quoteTotals = async (db: DbOrTx, q: Quote) => {
  const lines = (await quoteLinesOf(db, q.id)).map(resolvedOf)
  return { lines, totals: totalsOf(lines, discountOf(q.discountKind, q.discountValue)) }
}

// ---- billing plan (read side; writes in `quote-billing.ts`)

type Milestone = typeof quoteMilestones.$inferSelect

/** Whether the plan adds up: 100 % or exactly the quote's net. An empty plan is no plan. */
export function planMatches(milestones: Pick<Milestone, 'percent' | 'amount'>[], net: bigint) {
  if (!milestones.length) return true
  if (milestones.every(m => m.percent !== null)) return milestones.reduce((a, m) => a + scaled(m.percent!, 3), 0n) === 100_000n
  if (milestones.every(m => m.amount !== null)) return milestones.reduce((a, m) => a + toCents(m.amount!), 0n) === net
  return false
}

/**
 * Pure: the net each milestone invoices (cents), in plan order. A percentage is rounded to the cent; the last milestone
 * takes what is left, so the milestones always add up to exactly `net`.
 */
export function milestoneNets(milestones: Pick<Milestone, 'percent' | 'amount'>[], net: bigint) {
  const nets = milestones.map(m => (m.percent !== null ? divRound(net * scaled(m.percent, 3), 100_000n) : toCents(m.amount!)))
  if (nets.length) nets[nets.length - 1] = net - nets.slice(0, -1).reduce((a, n) => a + n, 0n)
  return nets
}

export async function milestonesOf(db: DbOrTx, quoteId: string) {
  return db.select().from(quoteMilestones).where(eq(quoteMilestones.quoteId, quoteId)).orderBy(asc(quoteMilestones.position))
}

/** Invoices made from a quote (drafts included), oldest first. */
export async function quoteInvoices(db: DbOrTx, quoteId: string) {
  return db.select({
    id: invoices.id, number: invoices.number, status: invoices.status, issueDate: invoices.issueDate, netTotal: invoices.netTotal, total: invoices.total,
    milestoneId: invoices.quoteMilestoneId,
  }).from(invoices).where(and(eq(invoices.quoteId, quoteId), eq(invoices.kind, 'invoice'))).orderBy(asc(invoices.createdAt), asc(invoices.id))
}

/**
 * What the quote has invoiced (net): issued invoices made from it (cancelled ones too) minus the issued credit notes
 * that correct them. Drafts do not count yet.
 */
export async function invoicedCents(db: DbOrTx, quoteId: string) {
  const [r] = await db.select({ sum: sql<string | null>`sum(${invoices.netTotal})` }).from(invoices).where(or(
    and(eq(invoices.quoteId, quoteId), eq(invoices.kind, 'invoice'), inArray(invoices.status, ['issued', 'cancelled'])),
    and(eq(invoices.kind, 'credit_note'), eq(invoices.status, 'issued'), sql`${invoices.rectifiesInvoiceId} in (select i.id from invoices i where i.quote_id = ${quoteId})`),
  ))
  return r?.sum ? toCents(r.sum) : 0n
}

async function billingOf(db: DbOrTx, q: Quote) {
  const net = toCents(q.netTotal)
  const milestones = await milestonesOf(db, q.id)
  const linked = await quoteInvoices(db, q.id)
  const matches = planMatches(milestones, net)
  const nets = matches ? milestoneNets(milestones, net) : null
  const invoiced = await invoicedCents(db, q.id)
  return {
    billingPlan: {
      kind: milestones.length ? (milestones[0]!.percent !== null ? 'percent' as const : 'amount' as const) : null,
      matches,
      milestones: milestones.map((m, i) => {
        const inv = linked.find(x => x.milestoneId === m.id && x.status !== 'cancelled')
        return {
          id: m.id, position: m.position, label: m.label, percent: m.percent, amount: m.amount, expectedOn: m.expectedOn,
          net: nets ? fromCents(nets[i]!) : null, invoice: inv ? { id: inv.id, number: inv.number, status: inv.status } : null,
        }
      }),
    },
    invoices: linked,
    invoiced: fromCents(invoiced),
    pending: fromCents(net - invoiced),
  }
}

// ---- views

const isExpired = (q: Pick<Quote, 'status' | 'validUntil'>, day: string) => q.status === 'sent' && q.validUntil !== null && q.validUntil < day

export async function quoteView(db: DbOrTx, q: Quote) {
  const [p] = await db.select({
    entityName: legalEntities.name, clientName: clientAccounts.name, clientLegalName: clientAccounts.legalName, clientTaxId: clientAccounts.taxId,
    clientCountry: clientAccounts.country, plannedName: plannedProjects.name, plannedTemplateId: plannedProjects.templateId, projectName: projects.name, projectAreaKind: workAreas.kind,
  }).from(quotes)
    .innerJoin(legalEntities, eq(legalEntities.id, quotes.legalEntityId)).innerJoin(clientAccounts, eq(clientAccounts.id, quotes.clientId))
    .leftJoin(plannedProjects, eq(plannedProjects.id, quotes.plannedProjectId)).leftJoin(projects, eq(projects.id, quotes.projectId))
    .leftJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(eq(quotes.id, q.id))
  const { lines, totals } = await quoteTotals(db, q)
  const doc = await documentView(db, lines, totals)
  const [pdf] = q.pdfFileId ? await db.select({ sha256: files.sha256 }).from(files).where(eq(files.id, q.pdfFileId)) : []
  const [revisions] = await db.select({ n: count() }).from(quoteRevisions).where(eq(quoteRevisions.quoteId, q.id))
  return {
    id: q.id, status: q.status, expired: isExpired(q, await today(db)), number: q.number, revision: q.revision, previousRevisions: revisions?.n ?? 0,
    legalEntity: { id: q.legalEntityId, name: p!.entityName },
    client: { id: q.clientId, name: p!.clientName, legalName: p!.clientLegalName, taxId: p!.clientTaxId, country: p!.clientCountry },
    plannedProject: q.plannedProjectId ? { id: q.plannedProjectId, name: p!.plannedName!, withService: !!p!.plannedTemplateId } : null,
    // A project moved to a personal area later keeps the link but is never named (personal areas are invisible).
    project: q.projectId && p!.projectAreaKind === 'business' ? { id: q.projectId, name: p!.projectName! } : null,
    currency: q.currency, issueDate: q.issueDate, validUntil: q.validUntil, discount: discountOf(q.discountKind, q.discountValue),
    notes: q.notes, secondLocale: q.secondLocale, bankAccountId: q.bankAccountId,
    ...doc,
    pdfSha256: pdf?.sha256 ?? null, sentAt: q.sentAt, sentTo: q.sentTo, sentVia: q.sentVia, decidedAt: q.decidedAt, rejectReason: q.rejectReason,
    ...await billingOf(db, q),
    createdBy: q.createdBy, version: q.version, createdAt: q.createdAt, updatedAt: q.updatedAt,
  }
}

export async function getQuote(actor: Actor, quoteId: string) {
  requireAccounting(actor)
  const db = getDb()
  return quoteView(db, await loadQuote(db, quoteId))
}

// ---- create, edit, delete

/** The planned project and the project must be the quote's client's. */
async function checkLinks(db: DbOrTx, clientId: string, plannedProjectId: string | null, projectId: string | null) {
  if (plannedProjectId) {
    const [p] = await db.select({ clientId: plannedProjects.clientId }).from(plannedProjects).where(eq(plannedProjects.id, plannedProjectId))
    if (p?.clientId !== clientId) fail(400, 'invalid_planned_project')
  }
  if (projectId) {
    // Only business projects: a personal area is invisible to everyone but its owner, accountants included.
    const [p] = await db.select({ clientId: projects.clientId, kind: workAreas.kind }).from(projects)
      .innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(eq(projects.id, projectId))
    if (p?.clientId !== clientId || p.kind !== 'business') fail(400, 'invalid_project')
  }
}

const checkValidity = (issueDate: string | null, validUntil: string | null) => {
  if (issueDate && validUntil && validUntil < issueDate) fail(400, 'invalid_interval')
}

export async function createQuote(actor: Actor, input: z.output<typeof QuoteInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'quotes.create', async (tx) => {
    const entity = await pickEntity(tx, input.legalEntityId)
    const client = await loadClient(tx, input.clientId)
    await checkLinks(tx, client.id, input.plannedProjectId ?? null, input.projectId ?? null)
    const issueDate = input.issueDate ?? null
    const validUntil = input.validUntil ?? null
    checkValidity(issueDate, validUntil)
    const service = input.fromTemplate && input.plannedProjectId ? await serviceOf(tx, input.plannedProjectId) : null
    // The service's prices are in its own currency: never reread as another one (no conversion here).
    if (service && !input.lines.length && service.lines.length && service.currency && service.currency !== (input.currency ?? entity.currency)) fail(400, 'currency_mismatch')
    const fromService = service && !input.lines.length ? (service.lines as LineInput[]) : input.lines
    const { lines, totals, columns } = await newDraft(tx, entity, client, { ...input, lines: fromService }, issueDate)
    const [row] = await tx.insert(quotes).values({
      ...columns, plannedProjectId: input.plannedProjectId ?? null, projectId: input.projectId ?? null, issueDate, validUntil, createdBy: actor.userId,
    }).returning()
    await writeQuoteLines(tx, row!.id, lines, totals)
    if (service?.payments.length) await tx.insert(quoteMilestones).values(service.payments.map((p, i) => ({ quoteId: row!.id, position: i, label: p.label, percent: p.percent })))
    await audit(tx, actor, 'quote.create', 'quote', row!.id, { legalEntityId: entity.id, clientId: client.id, plannedProjectId: row!.plannedProjectId, ...(service ? { fromTemplate: service.templateId } : {}) })
    return quoteView(tx, row!)
  })
}

/** The service of an offer (v0.37.0): its quote lines and payment plan, for a quote made from it; null without one. */
async function serviceOf(db: DbOrTx, plannedProjectId: string) {
  const [o] = await db.select({ templateId: plannedProjects.templateId }).from(plannedProjects).where(eq(plannedProjects.id, plannedProjectId))
  if (!o?.templateId) return null
  const [[t], payments] = await Promise.all([
    db.select({ lines: projectTemplates.quoteLines, currency: projectTemplates.currency }).from(projectTemplates).where(eq(projectTemplates.id, o.templateId)),
    db.select({ label: projectTemplatePayments.label, percent: projectTemplatePayments.percent }).from(projectTemplatePayments).where(eq(projectTemplatePayments.templateId, o.templateId)).orderBy(asc(projectTemplatePayments.position)),
  ])
  return { templateId: o.templateId, lines: t?.lines ?? [], currency: t?.currency ?? null, payments }
}

/** The current revision as it stands, for `quote_revisions` (amounts included, as stored). */
async function snapshotOf(db: DbOrTx, q: Quote): Promise<QuoteSnapshot> {
  const lines = await quoteLinesOf(db, q.id)
  return {
    revision: q.revision, number: q.number, status: q.status, clientId: q.clientId, currency: q.currency, issueDate: q.issueDate, validUntil: q.validUntil,
    discountKind: q.discountKind, discountValue: q.discountValue, notes: q.notes, secondLocale: q.secondLocale, bankAccountId: q.bankAccountId,
    subtotal: q.subtotal, discountAmount: q.discountAmount, netTotal: q.netTotal, taxTotal: q.taxTotal, total: q.total,
    sentAt: q.sentAt?.toISOString() ?? null, sentTo: q.sentTo, sentVia: q.sentVia, pdfFileId: q.pdfFileId,
    lines: lines.map(l => ({
      catalogItemId: l.catalogItemId, description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: l.unitPrice, discountPercent: l.discountPercent,
      taxRateId: l.taxRateId, taxPercent: l.taxPercent, taxExemptionId: l.taxExemptionId, base: l.base, tax: l.tax,
    })),
  }
}

/**
 * Edit a quote (optimistic `version`). A draft changes in place. A sent one only with `revise: true`: the current
 * revision is stored as it was (read only), and the quote goes back to draft as the next revision with the same number
 * and no date (sending it sets today), then the patch applies. Accepted and rejected quotes never change.
 */
export async function updateQuote(actor: Actor, quoteId: string, patch: z.output<typeof QuotePatch>) {
  requireAccounting(actor)
  const { version, lines: lineInput, revise, ...set } = patch
  return getDb().transaction(async (tx) => {
    let cur = await loadQuote(tx, quoteId, true)
    if (cur.status === 'accepted' || cur.status === 'rejected') fail(409, 'quote_locked')
    if (cur.version !== version) fail(409, 'stale')
    if (cur.status === 'sent') {
      if (!revise) fail(409, 'revise_required')
      await tx.insert(quoteRevisions).values({ quoteId, revision: cur.revision, snapshot: await snapshotOf(tx, cur), createdBy: actor.userId })
      cur = { ...cur, status: 'draft', revision: cur.revision + 1, issueDate: null, sentAt: null, sentTo: null, sentVia: null, pdfFileId: null }
      await audit(tx, actor, 'quote.revise', 'quote', quoteId, { number: cur.number, from: cur.revision - 1, to: cur.revision })
    }
    // Sent once (it has a number), a quote stays with its client: its share links must never open another client's data.
    if (cur.number !== null && set.clientId && set.clientId !== cur.clientId) fail(400, 'client_fixed')
    const [entity] = await tx.select().from(legalEntities).where(eq(legalEntities.id, cur.legalEntityId))
    const client = await loadClient(tx, set.clientId ?? cur.clientId)
    const plannedProjectId = set.plannedProjectId === undefined ? cur.plannedProjectId : set.plannedProjectId
    const projectId = set.projectId === undefined ? cur.projectId : set.projectId
    await checkLinks(tx, client.id, plannedProjectId, projectId)
    const issueDate = set.issueDate === undefined ? cur.issueDate : set.issueDate
    const validUntil = set.validUntil === undefined ? cur.validUntil : set.validUntil
    checkValidity(issueDate, validUntil)
    const { lines, totals, columns } = await patchDraft(tx, cur, entity!, client, await quoteLinesOf(tx, quoteId), set, lineInput, issueDate)
    const [row] = await tx.update(quotes).set({
      status: cur.status, revision: cur.revision, sentAt: cur.sentAt, sentTo: cur.sentTo, sentVia: cur.sentVia, pdfFileId: cur.pdfFileId,
      ...columns, plannedProjectId, projectId, issueDate, validUntil, version: version + 1, updatedAt: new Date(),
    }).where(eq(quotes.id, quoteId)).returning()
    await writeQuoteLines(tx, quoteId, lines, totals)
    return quoteView(tx, row!)
  })
}

/** Delete a draft that was never sent (it has no number). Sent once, a quote stays (revise it, or reject it). */
export async function deleteQuote(actor: Actor, quoteId: string, version?: number) {
  requireAccounting(actor)
  await getDb().transaction(async (tx) => {
    const cur = await loadQuote(tx, quoteId, true)
    if (cur.status !== 'draft' || cur.number !== null) fail(409, 'quote_locked')
    if (version !== undefined && cur.version !== version) fail(409, 'stale')
    await tx.delete(quotes).where(eq(quotes.id, quoteId))
    await audit(tx, actor, 'quote.delete', 'quote', quoteId, { legalEntityId: cur.legalEntityId, clientId: cur.clientId })
  })
}

/** POST /accounting/calculate with `quoteId`: the saved quote fills what the body omits. */
export async function calculateQuote(actor: Actor, input: z.output<typeof CalculateInput> & { quoteId: string }) {
  requireAccounting(actor)
  const db = getDb()
  const q = await loadQuote(db, input.quoteId)
  return calculateDocument(actor, input, savedDocument(q, (await quoteLinesOf(db, q.id)).map(resolvedOf)))
}

/** GET /quotes/{id}/revisions: the earlier revisions, newest first, as they were sent. Read only. */
export async function listQuoteRevisions(actor: Actor, quoteId: string) {
  requireAccounting(actor)
  const db = getDb()
  await loadQuote(db, quoteId)
  const rows = await db.select().from(quoteRevisions).where(eq(quoteRevisions.quoteId, quoteId)).orderBy(desc(quoteRevisions.revision))
  const pdfIds = rows.map(r => r.snapshot.pdfFileId).filter((x): x is string => !!x)
  const shas = pdfIds.length ? await db.select({ id: files.id, sha256: files.sha256 }).from(files).where(inArray(files.id, pdfIds)) : []
  return rows.map(({ snapshot: s, ...r }) => ({
    revision: r.revision, revisedAt: r.createdAt, revisedBy: r.createdBy,
    number: s.number, status: s.status, currency: s.currency, issueDate: s.issueDate, validUntil: s.validUntil,
    discount: discountOf(s.discountKind, s.discountValue), notes: s.notes, secondLocale: s.secondLocale, bankAccountId: s.bankAccountId,
    subtotal: s.subtotal, discountAmount: s.discountAmount, netTotal: s.netTotal, taxTotal: s.taxTotal, total: s.total,
    sentAt: s.sentAt, sentTo: s.sentTo, sentVia: s.sentVia, pdfSha256: shas.find(f => f.id === s.pdfFileId)?.sha256 ?? null,
    lines: s.lines.map(l => ({ description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: l.unitPrice, discountPercent: l.discountPercent, taxPercent: l.taxPercent, taxExemptionId: l.taxExemptionId, base: l.base, tax: l.tax })),
  }))
}

// ---- list

/** Newest first; `nextCursor` continues the list (null on the last page). */
export async function listQuotes(actor: Actor, f: Partial<z.output<typeof QuoteListQuery>> = {}) {
  requireAccounting(actor)
  const db = getDb()
  const limit = f.limit ?? 50
  const day = await today(db)
  const expired = sql`(${quotes.status} = 'sent' and ${quotes.validUntil} < ${day}::date)`
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  const statuses = (f.status ?? []).filter((s): s is typeof QUOTE_STATUSES[number] => s !== 'expired')
  const where: (SQL | undefined)[] = [
    f.clientId ? eq(quotes.clientId, f.clientId) : undefined,
    f.plannedProjectId ? eq(quotes.plannedProjectId, f.plannedProjectId) : undefined,
    f.legalEntityId ? eq(quotes.legalEntityId, f.legalEntityId) : undefined,
    f.status?.length ? or(statuses.length ? inArray(quotes.status, statuses) : undefined, f.status.includes('expired') ? expired : undefined) : undefined,
    q ? or(
      ilike(quotes.number, `%${q}%`), ilike(clientAccounts.name, `%${q}%`), ilike(clientAccounts.legalName, `%${q}%`), ilike(quotes.notes, `%${q}%`),
      sql`exists (select 1 from ${quoteLines} where ${quoteLines.quoteId} = ${quotes.id} and ${quoteLines.description} ilike ${`%${q}%`})`,
    ) : undefined,
  ]
  if (f.cursor) where.push(afterCursor(quotes.createdAt, quotes.id, f.cursor))
  const rows = await db.select({
    quote: quotes, entityName: legalEntities.name, clientName: clientAccounts.name, plannedName: plannedProjects.name, at: sql<string>`${quotes.createdAt}::text`,
  }).from(quotes)
    .innerJoin(legalEntities, eq(legalEntities.id, quotes.legalEntityId)).innerJoin(clientAccounts, eq(clientAccounts.id, quotes.clientId))
    .leftJoin(plannedProjects, eq(plannedProjects.id, quotes.plannedProjectId))
    .where(and(...where)).orderBy(desc(quotes.createdAt), desc(quotes.id)).limit(limit + 1)
  const { page, nextCursor } = pageOf(rows, limit, r => [r.at, r.quote.id])
  // The first line's concept and the number of lines: one query for the page, never one per row.
  const firsts = lineSummaries(page.length
    ? await db.selectDistinctOn([quoteLines.quoteId], {
      owner: quoteLines.quoteId, description: quoteLines.description, lines: sql<number>`(count(*) over (partition by ${quoteLines.quoteId}))::int`,
    }).from(quoteLines).where(inArray(quoteLines.quoteId, page.map(r => r.quote.id))).orderBy(quoteLines.quoteId, asc(quoteLines.position))
    : [])
  return {
    items: page.map(({ quote: r, ...x }) => ({
      id: r.id, status: r.status, expired: isExpired(r, day), number: r.number, revision: r.revision,
      legalEntity: { id: r.legalEntityId, name: x.entityName }, client: { id: r.clientId, name: x.clientName },
      plannedProject: r.plannedProjectId ? { id: r.plannedProjectId, name: x.plannedName! } : null,
      currency: r.currency, issueDate: r.issueDate, validUntil: r.validUntil, netTotal: r.netTotal, taxTotal: r.taxTotal, total: r.total, complete: r.total !== null,
      firstLine: firsts.get(r.id)?.firstLine ?? null, lineCount: firsts.get(r.id)?.lineCount ?? 0,
      sentAt: r.sentAt, decidedAt: r.decidedAt, version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })),
    nextCursor,
  }
}
