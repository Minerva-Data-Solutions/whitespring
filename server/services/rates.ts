// Internal cost rates by validity period and direct project costs (v0.3.0, decision primer-llancament 06).
// A session is valued with the rate in force on its local start date (installation time zone): the person's own rate,
// else the general one (labelled), else unknown. Never 0, never a silent recalculation of history: any change that
// alters the value of worked sessions is a retroactive correction with a preview, a reason and an audit entry.
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { costRates, directCosts, projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import { costCents, fromCents, toCents } from '../../shared/utils/money'
import { addDays } from '../../shared/utils/tz'
import { requireInternalUser, type Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound, pgCode } from './errors'
import { onceByKey } from './idempotency'
import { civilDate, requireVisibleProject } from './projects'
import { getSettings } from './settings'
import { assertProjectOpen } from './month-lock'

type Rate = typeof costRates.$inferSelect
type RateFields = Pick<Rate, 'userId' | 'hourlyAmount' | 'currency' | 'validFrom' | 'validTo'>
export type SessionValue =
  | { cents: bigint, currency: string, general: boolean, rateId: string }
  | { cents: null, reason: 'no_rate' | 'currency_mismatch' | 'personal' | 'open' }

export interface Session { id: string, projectId: string, userId: string, seconds: number | null, date: string, currency: string, personal: boolean }

export function requireFinance(actor: Actor) {
  if (!actor.canViewFinance) fail(403, 'finance_forbidden')
}

const covers = (r: RateFields, date: string) => r.validFrom <= date && (r.validTo == null || r.validTo >= date)

/** Pure: the value of one session under a set of rates. */
export function valueSession(s: Session, rates: (RateFields & { id: string })[]): SessionValue {
  if (s.personal) return { cents: null, reason: 'personal' }
  if (s.seconds == null) return { cents: null, reason: 'open' }
  const own = rates.find(r => r.userId === s.userId && covers(r, s.date))
  const rate = own ?? rates.find(r => r.userId == null && covers(r, s.date))
  if (!rate) return { cents: null, reason: 'no_rate' }
  if (rate.currency !== s.currency) return { cents: null, reason: 'currency_mismatch' }
  return { cents: costCents(toCents(rate.hourlyAmount), s.seconds), currency: rate.currency, general: !own, rateId: rate.id }
}

const sessionColumns = {
  id: timeEntries.id, userId: timeEntries.userId, seconds: timeEntries.durationSeconds, startedAt: timeEntries.startedAt,
  currency: projects.currency, areaKind: workAreas.kind, projectId: tasks.projectId,
}
export function sessionsQuery(db: DbOrTx) {
  return db.select(sessionColumns).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
}
export const toSession = (tz: string) => (r: Awaited<ReturnType<ReturnType<typeof sessionsQuery>['where']>>[number]): Session => ({
  id: r.id, projectId: r.projectId, userId: r.userId, seconds: r.seconds, date: civilDate(tz, r.startedAt), currency: r.currency, personal: r.areaKind === 'personal',
})

/** Values of the given sessions under the current rates (used by summaries and tests). */
export async function resolveSessionCosts(entryIds: string[], db: DbOrTx = getDb()) {
  const out = new Map<string, SessionValue>()
  if (!entryIds.length) return out
  const [{ timezone }, rates, rows] = await Promise.all([
    getSettings(db), db.select().from(costRates), sessionsQuery(db).where(inArray(timeEntries.id, entryIds)),
  ])
  for (const s of rows.map(toSession(timezone))) out.set(s.id, valueSession(s, rates))
  return out
}

// ---- impact of a change -------------------------------------------------------------------------------------------

export interface Impact { sessions: number, seconds: number, before: Record<string, string>, after: Record<string, string>, unknownBefore: number, unknownAfter: number }

/** Closed business sessions whose local start date falls in [from, to] (to = null: up to today), optionally one user. */
async function sessionsIn(db: DbOrTx, tz: string, from: string, to: string | null, userId: string | null) {
  const last = to ?? civilDate(tz)
  // UTC margin of a day on each side, then filter on the exact local date.
  const rows = await sessionsQuery(db).where(and(
    isNotNull(timeEntries.endedAt),
    gte(timeEntries.startedAt, new Date(`${addDays(from, -1)}T00:00:00Z`)),
    lte(timeEntries.startedAt, new Date(`${addDays(last, 2)}T00:00:00Z`)),
    userId ? eq(timeEntries.userId, userId) : undefined,
  ))
  return rows.map(toSession(tz)).filter(s => s.date >= from && s.date <= last && !s.personal)
}

function compare(sessions: Session[], before: Rate[], after: (RateFields & { id: string })[]): Impact {
  const totals = { before: new Map<string, bigint>(), after: new Map<string, bigint>() }
  const impact: Impact = { sessions: 0, seconds: 0, before: {}, after: {}, unknownBefore: 0, unknownAfter: 0 }
  const seen = new Set<string>()
  for (const s of sessions) {
    if (seen.has(s.id)) continue
    seen.add(s.id)
    const a = valueSession(s, before)
    const b = valueSession(s, after)
    const same = a.cents === b.cents && (a.cents == null ? (b.cents == null && a.reason === b.reason) : b.cents != null && a.currency === b.currency)
    if (same) continue
    impact.sessions++
    impact.seconds += s.seconds ?? 0
    for (const [v, map, key] of [[a, totals.before, 'unknownBefore'], [b, totals.after, 'unknownAfter']] as const) {
      if (v.cents == null) impact[key]++
      else map.set(v.currency, (map.get(v.currency) ?? 0n) + v.cents)
    }
  }
  impact.before = Object.fromEntries([...totals.before].map(([c, v]) => [c, fromCents(v)]))
  impact.after = Object.fromEntries([...totals.after].map(([c, v]) => [c, fromCents(v)]))
  return impact
}

export interface RateInput { userId: string | null, hourlyAmount: string, currency: string, validFrom: string, validTo?: string | null }
export interface RatePatch { hourlyAmount?: string, currency?: string, validFrom?: string, validTo?: string | null }

/**
 * The rate set after creating `input`. An open-ended new period closes the open period of the same scope that started
 * earlier (the day before); a bounded period never splits another one (that would leave a gap): it must not overlap.
 */
function planCreate(rates: Rate[], input: RateInput) {
  const scope = rates.filter(r => r.userId === input.userId)
  const predecessor = input.validTo == null ? scope.find(r => r.validTo == null && r.validFrom < input.validFrom) : undefined
  const created = { id: 'new', userId: input.userId, hourlyAmount: input.hourlyAmount, currency: input.currency, validFrom: input.validFrom, validTo: input.validTo ?? null }
  const after = rates.map(r => (r === predecessor ? { ...r, validTo: addDays(input.validFrom, -1) } : r))
  const overlaps = after.filter(r => r.userId === input.userId && r.validFrom <= (created.validTo ?? '9999-12-31') && (r.validTo ?? '9999-12-31') >= created.validFrom)
  if (overlaps.length) fail(409, 'rate_overlap')
  return { predecessor, after: [...after, created], window: [input.validFrom, created.validTo] as const }
}

function planUpdate(rates: Rate[], current: Rate, patch: RatePatch) {
  const next = { ...current, ...patch, validTo: patch.validTo === undefined ? current.validTo : patch.validTo }
  if (next.validTo != null && next.validTo < next.validFrom) fail(400, 'invalid_interval')
  const others = rates.filter(r => r.id !== current.id)
  if (others.some(r => r.userId === current.userId && r.validFrom <= (next.validTo ?? '9999-12-31') && (r.validTo ?? '9999-12-31') >= next.validFrom)) fail(409, 'rate_overlap')
  const from = current.validFrom < next.validFrom ? current.validFrom : next.validFrom
  const to = current.validTo == null || next.validTo == null ? null : (current.validTo > next.validTo ? current.validTo : next.validTo)
  return { after: [...others, next], window: [from, to] as const }
}

async function impactOf(db: DbOrTx, rates: Rate[], plan: { after: (RateFields & { id: string })[], window: readonly [string, string | null] }, userId: string | null) {
  const { timezone } = await getSettings(db)
  return compare(await sessionsIn(db, timezone, plan.window[0], plan.window[1], userId), rates, plan.after)
}

/** Preview: how many worked sessions (and how much cost) a create (`id` absent) or a correction (`id`) would change. */
export async function rateImpact(actor: Actor, change: (RateInput & { id?: undefined }) | (RatePatch & { id: string })) {
  requireFinance(actor)
  const db = getDb()
  const rates = await db.select().from(costRates)
  if (change.id) {
    const current = rates.find(r => r.id === change.id) ?? notFound()
    return impactOf(db, rates, planUpdate(rates, current, change), current.userId)
  }
  return impactOf(db, rates, planCreate(rates, change as RateInput), (change as RateInput).userId)
}

const lockRates = (db: DbOrTx) => db.execute(sql`select pg_advisory_xact_lock(hashtext('whitespring.cost_rates'))`)

function requireReason(impact: Impact, reason: string | undefined) {
  if (impact.sessions > 0 && !reason?.trim()) fail(409, 'retroactive_reason_required', { impact })
}

function mapOverlap(err: unknown): never {
  if (pgCode(err) === '23P01') fail(409, 'rate_overlap')
  throw err
}

export async function createRate(actor: Actor, input: RateInput & { reason?: string }, key?: string) {
  requireFinance(actor)
  if (input.userId) await requireInternalUser(getDb(), input.userId, { allowInactive: true, personOnly: true })
  return onceByKey(actor.userId, key, 'cost_rates.create', async (tx) => {
    await lockRates(tx)
    const rates = await tx.select().from(costRates)
    const plan = planCreate(rates, input)
    const impact = await impactOf(tx, rates, plan, input.userId)
    requireReason(impact, input.reason)
    try {
      if (plan.predecessor) {
        await tx.update(costRates).set({ validTo: addDays(input.validFrom, -1), version: sql`${costRates.version} + 1`, updatedAt: new Date() })
          .where(eq(costRates.id, plan.predecessor.id))
      }
      const [row] = await tx.insert(costRates).values({
        userId: input.userId, hourlyAmount: input.hourlyAmount, currency: input.currency, validFrom: input.validFrom,
        validTo: input.validTo ?? null, createdBy: actor.userId,
      }).returning()
      await audit(tx, actor, impact.sessions ? 'cost_rate.retroactive_correction' : 'cost_rate.create', 'cost_rate', row!.id, {
        userId: input.userId, validFrom: input.validFrom, validTo: input.validTo ?? null, closedPrevious: plan.predecessor?.id ?? null,
        ...(impact.sessions ? { ...impact, reason: input.reason!.trim() } : {}),
      })
      return row!
    }
    catch (err) { return mapOverlap(err) }
  })
}

export async function updateRate(actor: Actor, id: string, input: RatePatch & { version: number, reason?: string }) {
  requireFinance(actor)
  const { version, reason, ...patch } = input
  return getDb().transaction(async (tx) => {
    await lockRates(tx)
    const rates = await tx.select().from(costRates)
    const current = rates.find(r => r.id === id) ?? notFound()
    if (current.version !== version) fail(409, 'stale')
    const plan = planUpdate(rates, current, patch)
    const impact = await impactOf(tx, rates, plan, current.userId)
    requireReason(impact, reason)
    try {
      const [row] = await tx.update(costRates).set({ ...patch, version: sql`${costRates.version} + 1`, updatedAt: new Date() })
        .where(eq(costRates.id, id)).returning()
      await audit(tx, actor, impact.sessions ? 'cost_rate.retroactive_correction' : 'cost_rate.update', 'cost_rate', id, {
        before: { hourlyAmount: current.hourlyAmount, currency: current.currency, validFrom: current.validFrom, validTo: current.validTo },
        after: patch,
        ...(impact.sessions ? { ...impact, reason: reason!.trim() } : {}),
      })
      return row!
    }
    catch (err) { return mapOverlap(err) }
  })
}

/** Every period, general first, then by person and date. Finance permission only. */
export async function listRates(actor: Actor) {
  requireFinance(actor)
  return getDb().select({
    id: costRates.id, userId: costRates.userId, userName: user.name, hourlyAmount: costRates.hourlyAmount, currency: costRates.currency,
    validFrom: costRates.validFrom, validTo: costRates.validTo, version: costRates.version,
  }).from(costRates).leftJoin(user, eq(user.id, costRates.userId))
    .orderBy(sql`${costRates.userId} is not null`, asc(user.name), asc(costRates.validFrom))
}

// ---- direct costs -------------------------------------------------------------------------------------------------
// A cost with `expense_id` belongs to an expense of the accounting module (accounting-expenses OR-5): the expenses
// service writes it; here it is listed (with `expenseId`) but never edited nor withdrawn (409 managed_by_expense).

export interface DirectCostInput { description: string, amount: string, currency: string, incurredOn: string, rebillable?: boolean }

export async function listDirectCosts(actor: Actor, projectId: string) {
  requireFinance(actor)
  await requireVisibleProject(actor, projectId)
  return getDb().select({
    id: directCosts.id, description: directCosts.description, amount: directCosts.amount, currency: directCosts.currency,
    incurredOn: directCosts.incurredOn, rebillable: directCosts.rebillable, createdAt: directCosts.createdAt, expenseId: directCosts.expenseId,
  }).from(directCosts).where(and(eq(directCosts.projectId, projectId), isNull(directCosts.deletedAt))).orderBy(asc(directCosts.incurredOn), asc(directCosts.createdAt))
}

const costColumns = {
  id: directCosts.id, description: directCosts.description, amount: directCosts.amount, currency: directCosts.currency, incurredOn: directCosts.incurredOn, rebillable: directCosts.rebillable,
  expenseId: directCosts.expenseId,
}

/** A live cost of the project, 404 otherwise; one that comes from an expense changes only with it (accounting-expenses OR-5). */
async function editableCost(tx: DbOrTx, projectId: string, id: string) {
  const [cost] = await tx.select({ on: directCosts.incurredOn, expenseId: directCosts.expenseId }).from(directCosts)
    .where(and(eq(directCosts.id, id), eq(directCosts.projectId, projectId), isNull(directCosts.deletedAt)))
  if (!cost) notFound()
  if (cost!.expenseId) fail(409, 'managed_by_expense', { expenseId: cost!.expenseId })
  return cost!
}

/** Rebillable or not: whether the cost enters the month close of its month (month-close 02). */
export async function updateDirectCost(actor: Actor, projectId: string, id: string, input: { rebillable: boolean }) {
  requireFinance(actor)
  await requireVisibleProject(actor, projectId)
  return getDb().transaction(async (tx) => {
    const cost = await editableCost(tx, projectId, id)
    await assertProjectOpen(tx, projectId, [cost.on])
    const [row] = await tx.update(directCosts).set({ rebillable: input.rebillable, updatedAt: new Date() })
      .where(and(eq(directCosts.id, id), eq(directCosts.projectId, projectId), isNull(directCosts.deletedAt))).returning(costColumns)
    if (!row) notFound()
    await audit(tx, actor, 'direct_cost.rebillable', 'project', projectId, { directCostId: id, rebillable: input.rebillable })
    return row!
  })
}

export async function addDirectCost(actor: Actor, projectId: string, input: DirectCostInput, key?: string) {
  requireFinance(actor)
  return onceByKey(actor.userId, key, `direct_costs.create:${projectId}`, async (tx) => {
    const p = await requireVisibleProject(actor, projectId, tx)
    // Same currency as the project: no conversion in this version (decision primer-llancament 06).
    if (input.currency !== p.currency) fail(400, 'currency_mismatch')
    await assertProjectOpen(tx, projectId, [input.incurredOn])
    const [row] = await tx.insert(directCosts).values({ projectId, ...input, rebillable: input.rebillable ?? false, createdBy: actor.userId }).returning(costColumns)
    await audit(tx, actor, 'direct_cost.create', 'project', projectId, { directCostId: row!.id, amount: row!.amount, currency: row!.currency, rebillable: row!.rebillable })
    return row!
  })
}

/** Withdraws a mistaken cost: kept for the audit trail, excluded from every sum. */
export async function deleteDirectCost(actor: Actor, projectId: string, id: string) {
  requireFinance(actor)
  await requireVisibleProject(actor, projectId)
  await getDb().transaction(async (tx) => {
    const cost = await editableCost(tx, projectId, id)
    await assertProjectOpen(tx, projectId, [cost.on])
    const done = await tx.update(directCosts).set({ deletedAt: new Date(), deletedBy: actor.userId, updatedAt: new Date() })
      .where(and(eq(directCosts.id, id), eq(directCosts.projectId, projectId), isNull(directCosts.deletedAt))).returning({ amount: directCosts.amount })
    if (!done.length) notFound()
    await audit(tx, actor, 'direct_cost.delete', 'project', projectId, { directCostId: id, amount: done[0]!.amount })
  })
  return { ok: true as const }
}
