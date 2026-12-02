// Invoicing a quote (accounting-invoicing OR-8, accounting 08): its billing plan and the invoice drafts made from it.
// Both are direct for agents with the accounting flag: a draft is not outward, issuing it is (OR-4).
//
// A plan is a list of milestones, all percentages or all amounts, adding up to 100 % or the quote's net. «Factura» on a
// milestone makes a draft with one line per tax group of the quote for that milestone's share of the net; the last
// milestone takes what the rounding left, so the milestones' bases add up to exactly the quote's bases (each invoice then
// computes its own tax). Without a plan, «Factura» copies every line; `remaining` invoices what is left per tax group.
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import ca from '../../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../../database'
import { invoiceLines, invoices, legalEntities, quoteMilestones, quotes } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { fill } from '../mail'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, id, money } from '../../utils/schemas'
import { requireAccounting } from './access'
import { discountOf, Percent, storedTotals, totalsOf, type ResolvedLine } from './documents'
import { view as invoiceView, writeLines } from './invoices'
import { loadQuote, milestoneNets, milestonesOf, planMatches, quoteInvoices, quoteTotals, quoteView, type Quote } from './quotes'
import { divRound, scaled, spread, unscaled, type TaxGroup, type Totals } from './totals'

export const MilestoneInput = z.object({
  id: id.optional().meta({ description: 'A milestone already in the plan (keeps its invoice link)' }),
  label: z.string().trim().min(1).max(200).meta({ description: 'What it bills, e.g. «Inici» or «Lliurament»: it goes on the invoice line' }),
  percent: Percent.refine(v => scaled(v, 3) > 0n, { message: 'more than 0' }).optional().meta({ description: 'Share of the quote\'s net, more than 0 (all milestones in percentages, adding up to 100)' }),
  amount: money.refine(v => scaled(v, 2) > 0n, { message: 'more than 0' }).optional().meta({ description: 'Net amount, more than 0 (all milestones in amounts, adding up to the quote\'s net)' }),
  expectedOn: dateOnly.nullish().meta({ description: 'When it is expected to be invoiced' }),
}).refine(m => (m.percent === undefined) !== (m.amount === undefined), { message: 'a percent or an amount', path: ['percent'] })
export const BillingPlanInput = z.object({
  version: z.number().int().positive().meta({ description: 'The quote\'s current version (409 stale otherwise)' }),
  milestones: z.array(MilestoneInput).max(50).meta({ description: 'The whole plan, in order; an empty list removes it' }),
})
const PreviewIds = z.array(id.nullable()).max(50).optional()
  .meta({ description: 'The milestone each share belongs to (null for a new one), in plan order: then `issues` says what saving it would refuse about milestones' })
export const BillingPlanPreviewInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('percent'), shares: z.array(Percent.nullable()).max(50).meta({ description: 'Each milestone\'s percentage, in plan order; null for one not filled in yet' }), ids: PreviewIds }),
  z.object({ kind: z.literal('amount'), shares: z.array(money.nullable()).max(50).meta({ description: 'Each milestone\'s net amount, in plan order; null for one not filled in yet' }), ids: PreviewIds }),
]).refine(b => !b.ids || b.ids.length === b.shares.length, { message: 'one id per share', path: ['ids'] })
  .meta({ description: 'A plan being edited: how its milestones are split (all percentages or all amounts)' })
export const QuoteInvoiceInput = z.object({
  milestoneId: id.optional().meta({ description: 'Invoice this milestone of the billing plan' }),
  remaining: z.boolean().optional().meta({ description: 'Invoice what is left of the quote, one line per tax group' }),
}).refine(b => !(b.milestoneId && b.remaining), { message: 'a milestone or the rest, not both', path: ['remaining'] })

type Milestone = typeof quoteMilestones.$inferSelect

/** Invoices made from the quote that are not cancelled (drafts included), oldest first. */
const liveInvoices = async (db: DbOrTx, quoteId: string) => (await quoteInvoices(db, quoteId)).filter(i => i.status !== 'cancelled')

/**
 * PUT /quotes/{id}/billing-plan: the whole plan. A milestone that already has an invoice (not cancelled) stays, with its
 * share; its label and date may change. Not on a rejected quote.
 */
export async function setBillingPlan(actor: Actor, quoteId: string, input: z.output<typeof BillingPlanInput>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const q = await loadQuote(tx, quoteId, true)
    if (q.status === 'rejected') fail(409, 'quote_locked')
    if (q.version !== input.version) fail(409, 'stale')
    const ms = input.milestones
    if (ms.length && !ms.every(m => m.percent !== undefined) && !ms.every(m => m.amount !== undefined)) fail(400, 'plan_mixed')
    const shares = ms.map(m => ({ percent: m.percent ?? null, amount: m.amount ?? null }))
    if (!planMatches(shares, toCents(q.netTotal))) fail(409, 'plan_mismatch', { netTotal: q.netTotal })

    const saved = await milestonesOf(tx, quoteId)
    const byId = new Map(saved.map(m => [m.id, m]))
    const seen = new Set<string>()
    for (const m of ms) {
      if (!m.id) continue
      if (!byId.has(m.id) || seen.has(m.id)) fail(400, 'invalid_milestone', { milestoneId: m.id })
      seen.add(m.id)
    }
    // An invoiced milestone keeps its place in the plan and its share.
    const invoiced = new Set((await liveInvoices(tx, quoteId)).map(i => i.milestoneId).filter((x): x is string => !!x))
    for (const mid of invoiced) {
      const kept = ms.find(m => m.id === mid)
      const s = byId.get(mid)!
      if (!kept || !sameShare(s, kept)) fail(409, 'milestone_invoiced', { milestoneId: mid })
    }

    const removed = saved.filter(m => !seen.has(m.id)).map(m => m.id)
    if (removed.length) await tx.delete(quoteMilestones).where(inArray(quoteMilestones.id, removed))
    // Positions are unique: move the kept ones out of the way first.
    for (const m of saved.filter(x => seen.has(x.id))) await tx.update(quoteMilestones).set({ position: -1 - m.position }).where(eq(quoteMilestones.id, m.id))
    const now = new Date()
    for (const [i, m] of ms.entries()) {
      const values = { label: m.label, percent: m.percent ?? null, amount: m.amount ?? null, expectedOn: m.expectedOn ?? null, position: i, updatedAt: now }
      if (m.id) await tx.update(quoteMilestones).set(values).where(eq(quoteMilestones.id, m.id))
      else await tx.insert(quoteMilestones).values({ ...values, quoteId })
    }
    const [row] = await tx.update(quotes).set({ version: q.version + 1, updatedAt: now }).where(eq(quotes.id, quoteId)).returning()
    await audit(tx, actor, 'quote.billing_plan', 'quote', quoteId, { milestones: ms.length, kind: ms.length ? (ms[0]!.percent !== undefined ? 'percent' : 'amount') : null })
    return quoteView(tx, row!)
  })
}

/**
 * POST /quotes/{id}/billing-plan/preview: how a plan being edited splits the quote's saved net — what is assigned and
 * what is missing (negative when over), in the plan's unit and as an amount, and the net each milestone would invoice
 * (once it adds up, the last one takes the rounding, as when invoicing). Writes nothing.
 */
export async function previewBillingPlan(actor: Actor, quoteId: string, input: z.output<typeof BillingPlanPreviewInput>) {
  requireAccounting(actor)
  const q = await loadQuote(getDb(), quoteId)
  const net = toCents(q.netTotal)
  const percent = input.kind === 'percent'
  const filled = input.shares.filter((v): v is string => v !== null)
  const units = (v: string) => (percent ? scaled(v, 3) : toCents(v))
  const show = (n: bigint) => (percent ? unscaled(n, 3) : fromCents(n))
  const assigned = filled.reduce((a, v) => a + units(v), 0n)
  const target = percent ? 100_000n : net
  const shares = input.shares.map(v => ({ percent: percent ? v : null, amount: percent ? null : v }))
  const matches = filled.length > 0 && filled.length === input.shares.length && planMatches(shares, net)
  const full = matches ? milestoneNets(shares, net) : null
  const nets = input.shares.map((v, i) => (v === null ? null : full ? full[i]! : percent ? divRound(net * scaled(v, 3), 100_000n) : toCents(v)))
  const assignedNet = nets.reduce<bigint>((a, n) => a + (n ?? 0n), 0n)
  return {
    quoteId: q.id, version: q.version, kind: input.kind, currency: q.currency, netTotal: fromCents(net),
    assigned: show(assigned), remaining: show(target - assigned), assignedNet: fromCents(assignedNet), remainingNet: fromCents(net - assignedNet),
    matches, nets: nets.map(n => (n === null ? null : fromCents(n))), issues: input.ids ? await planIssues(getDb(), quoteId, input.kind, input.shares, input.ids) : [],
  }
}

/**
 * What `setBillingPlan` would refuse about the milestones of a plan being edited (the same codes): an id that is not
 * one of the quote's milestones, or appears twice (`invalid_milestone`, at its position), and a milestone with an invoice
 * that the plan leaves out or whose share it changes (`milestone_invoiced`; `index` null when it is left out).
 */
async function planIssues(db: DbOrTx, quoteId: string, kind: 'percent' | 'amount', shares: (string | null)[], ids: (string | null)[]) {
  const saved = await milestonesOf(db, quoteId)
  const byId = new Map(saved.map(m => [m.id, m]))
  const issues: { code: 'invalid_milestone' | 'milestone_invoiced', milestoneId: string, index: number | null }[] = []
  const seen = new Set<string>()
  ids.forEach((mid, index) => {
    if (!mid) return
    if (!byId.has(mid) || seen.has(mid)) issues.push({ code: 'invalid_milestone', milestoneId: mid, index })
    seen.add(mid)
  })
  const invoiced = new Set((await liveInvoices(db, quoteId)).map(i => i.milestoneId).filter((x): x is string => !!x))
  for (const m of saved) {
    if (!invoiced.has(m.id)) continue
    const index = ids.indexOf(m.id)
    const share = index < 0 ? null : shares[index] ?? null
    const kept = share !== null && sameShare(m, { label: m.label, ...(kind === 'percent' ? { percent: share } : { amount: share }) })
    if (!kept) issues.push({ code: 'milestone_invoiced', milestoneId: m.id, index: index < 0 ? null : index })
  }
  return issues
}

const sameShare = (s: Milestone, m: z.output<typeof MilestoneInput>) =>
  (s.percent !== null ? m.percent !== undefined && scaled(s.percent, 3) === scaled(m.percent, 3) : m.amount !== undefined && toCents(s.amount!) === toCents(m.amount))

// ---- invoices from a quote

type RateOrExempt = Exclude<TaxGroup, { kind: 'missing' }>
const groupKey = (g: { taxRateId: string | null, taxPercent: string | null, taxExemptionId: string | null }) =>
  (g.taxRateId ? `r:${g.taxRateId}:${Number(g.taxPercent)}` : `e:${g.taxExemptionId}`)
const keyOf = (g: RateOrExempt) => (g.kind === 'rate' ? `r:${g.key}:${Number(g.percent)}` : `e:${g.key}`)

/** One line per tax group: «description», quantity 1 (−1 for a negative amount), the group's tax. Zero amounts are left out. */
function groupLines(groups: RateOrExempt[], amounts: bigint[], description: string): ResolvedLine[] {
  return groups.flatMap((g, i) => {
    const a = amounts[i]!
    if (a === 0n) return []
    return [{
      id: null, catalogItemId: null, description, quantity: a < 0n ? '-1.000' : '1.000', unit: 'unit' as const, unitPrice: fromCents(a < 0n ? -a : a),
      discountPercent: null, taxRateId: g.kind === 'rate' ? g.key : null, taxPercent: g.kind === 'rate' ? g.percent : null, taxExemptionId: g.kind === 'exempt' ? g.key : null,
    }]
  })
}

/** Each tax group's share of a milestone's net: the plan's nets spread over the groups, the last milestone taking the rest. */
function milestoneGroupShares(totals: Totals, milestones: Milestone[], index: number, groups: RateOrExempt[]) {
  const nets = milestoneNets(milestones, totals.net)
  const bases = groups.map(g => g.base)
  const shares = nets.map(n => spread(n, bases))
  if (index < milestones.length - 1) return shares[index]!
  return bases.map((b, gi) => b - shares.slice(0, -1).reduce((a, s) => a + s[gi]!, 0n))
}

/** Bases per tax group already taken by invoices of the quote (drafts included) less the issued credit notes on them. */
async function usedByGroup(db: DbOrTx, quoteId: string) {
  const rows = await db.select({ taxRateId: invoiceLines.taxRateId, taxPercent: invoiceLines.taxPercent, taxExemptionId: invoiceLines.taxExemptionId, base: invoiceLines.base })
    .from(invoiceLines).innerJoin(invoices, eq(invoices.id, invoiceLines.invoiceId)).where(or(
      and(eq(invoices.quoteId, quoteId), eq(invoices.kind, 'invoice')),
      and(eq(invoices.kind, 'credit_note'), eq(invoices.status, 'issued'), sql`${invoices.rectifiesInvoiceId} in (select i.id from invoices i where i.quote_id = ${quoteId})`),
    ))
  const used = new Map<string, bigint>()
  for (const r of rows) used.set(groupKey(r), (used.get(groupKey(r)) ?? 0n) + toCents(r.base))
  return used
}

/**
 * POST /quotes/{id}/invoices: an invoice draft made from an accepted quote, to the same client, company and currency,
 * linked to it (and to the milestone). `milestoneId`: that milestone's share, one line per tax group (409
 * already_invoiced while it has an invoice that is not cancelled; 409 exceeds_pending when its share is more than what is left
 * per tax group, e.g. after a `remaining` invoice). `remaining`: what is left per tax group. Neither:
 * every line of the quote, only when it has no plan and no invoice yet.
 */
export async function createQuoteInvoice(actor: Actor, quoteId: string, input: z.output<typeof QuoteInvoiceInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'quotes.invoice', async (tx) => {
    const q = await loadQuote(tx, quoteId, true)
    if (q.status !== 'accepted') fail(409, 'not_accepted')
    const { lines, totals } = await quoteTotals(tx, q)
    const groups = totals.groups.filter((g): g is RateOrExempt => g.kind !== 'missing')
    const milestones = await milestonesOf(tx, quoteId)
    const live = await liveInvoices(tx, quoteId)
    const words = ca.quoteInvoice
    let newLines: ResolvedLine[]
    let discount: { kind: 'percent' | 'amount', value: string } | null = null
    let milestoneId: string | null = null
    if (input.milestoneId) {
      const index = milestones.findIndex(m => m.id === input.milestoneId)
      if (index < 0) notFound()
      const m = milestones[index]!
      const taken = live.find(i => i.milestoneId === m.id)
      if (taken) fail(409, 'already_invoiced', { invoiceId: taken.id })
      if (!planMatches(milestones, totals.net)) fail(409, 'plan_mismatch', { netTotal: fromCents(totals.net) })
      const shares = milestoneGroupShares(totals, milestones, index, groups)
      // Never more than what is left per tax group: a `remaining` invoice (no milestone) may already have taken it.
      const used = await usedByGroup(tx, quoteId)
      const left = groups.map(g => g.base - (used.get(keyOf(g)) ?? 0n))
      if (shares.some((a, gi) => a > 0n && a > left[gi]!)) fail(409, 'exceeds_pending', { pending: fromCents(left.reduce((a, b) => a + (b > 0n ? b : 0n), 0n)) })
      newLines = groupLines(groups, shares, fill(words.milestone, { label: m.label, number: q.number ?? '' }))
      milestoneId = m.id
    }
    else if (input.remaining) {
      const used = await usedByGroup(tx, quoteId)
      const left = groups.map(g => g.base - (used.get(keyOf(g)) ?? 0n))
      if (!left.some(a => a > 0n)) fail(409, 'nothing_pending')
      newLines = groupLines(groups, left, fill(words.remaining, { number: q.number ?? '' }))
    }
    else {
      if (milestones.length) fail(400, 'milestone_required')
      if (live.length) fail(409, 'already_invoiced', { invoiceId: live[0]!.id })
      newLines = lines.map(l => ({ ...l, id: null }))
      discount = discountOf(q.discountKind, q.discountValue)
    }
    if (!newLines.length) fail(409, 'nothing_pending')
    return insertDraft(tx, actor, q, newLines, discount, milestoneId)
  })
}

async function insertDraft(tx: DbOrTx, actor: Actor, q: Quote, lines: ResolvedLine[], discount: { kind: 'percent' | 'amount', value: string } | null, milestoneId: string | null) {
  const [entity] = await tx.select({ defaultNotes: legalEntities.defaultNotes }).from(legalEntities).where(eq(legalEntities.id, q.legalEntityId))
  const t = totalsOf(lines, discount)
  const [row] = await tx.insert(invoices).values({
    legalEntityId: q.legalEntityId, clientId: q.clientId, currency: q.currency, discountKind: discount?.kind ?? null, discountValue: discount?.value ?? null,
    notes: entity?.defaultNotes ?? null, secondLocale: q.secondLocale, bankAccountId: q.bankAccountId, quoteId: q.id, quoteMilestoneId: milestoneId,
    ...storedTotals(t), createdBy: actor.userId,
  }).returning()
  await writeLines(tx, row!.id, lines, t)
  await audit(tx, actor, 'invoice.create', 'invoice', row!.id, { legalEntityId: q.legalEntityId, clientId: q.clientId, quoteId: q.id, ...(milestoneId ? { milestoneId } : {}) })
  return invoiceView(tx, row!)
}
