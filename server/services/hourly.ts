// Hourly service projects (us-diari 07). Accrued = closed, billable sessions, each rounded up to the project's billing
// increment, × the project's hourly price in force on the session's local start date. No price → "unpriced", never 0.
// Like cost rates, nothing revalues worked sessions silently: a price or rounding change that alters any of them is a
// retroactive correction with a preview, a reason and an audit entry. Finance permission only; never in the portal.
import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { projectHourlyRates, projects, tasks, timeEntries, workAreas } from '../database/schema'
import { costCents, fromCents, toCents } from '../../shared/utils/money'
import { addDays } from '../../shared/utils/tz'
import type { Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound, pgCode } from './errors'
import { onceByKey } from './idempotency'
import { civilDate } from './projects'
import type { Impact } from './rates'
import { requireFinance } from './rates'
import { getSettings } from './settings'
import type { ContractType } from '../database/schema/work'
import { assertBillingOpen, assertPeriodOpen } from './month-lock'

export const BILLING_INCREMENTS = [1, 6, 15, 30] as const
type Price = Pick<typeof projectHourlyRates.$inferSelect, 'id' | 'hourlyAmount' | 'validFrom' | 'validTo'>
interface Billing { contractType: ContractType, incrementMinutes: number }
export interface BillableSession { id: string, projectId: string, seconds: number, date: string }
export type SessionAccrual = { cents: bigint, billedSeconds: number, price: Price } | { cents: null, reason: 'no_price' | 'not_hourly' }

/** Seconds rounded up to the increment, per session. */
export function billedSeconds(seconds: number, incrementMinutes: number) {
  const step = incrementMinutes * 60
  return Math.ceil(seconds / step) * step
}

const covers = (p: Pick<Price, 'validFrom' | 'validTo'>, date: string) => p.validFrom <= date && (p.validTo == null || p.validTo >= date)
/** The price period in force on a civil date, if any. */
export const priceOn = <P extends Pick<Price, 'validFrom' | 'validTo'>>(prices: P[], date: string) => prices.find(p => covers(p, date))

/** Pure: the accrued value of one session. */
export function accrueSession(s: BillableSession, prices: Price[], b: Billing): SessionAccrual {
  if (b.contractType !== 'hourly') return { cents: null, reason: 'not_hourly' }
  const price = priceOn(prices, s.date)
  if (!price) return { cents: null, reason: 'no_price' }
  const billed = billedSeconds(s.seconds, b.incrementMinutes)
  return { cents: costCents(toCents(price.hourlyAmount), billed), billedSeconds: billed, price }
}

/** Closed, billable sessions of the given projects (personal areas excluded), dated by local start day. */
export async function billableSessions(db: DbOrTx, projectIds: string[], tz: string): Promise<BillableSession[]> {
  if (!projectIds.length) return []
  const rows = await db.select({ id: timeEntries.id, projectId: tasks.projectId, seconds: timeEntries.durationSeconds, startedAt: timeEntries.startedAt })
    .from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId)).innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(inArray(tasks.projectId, projectIds), isNotNull(timeEntries.endedAt), eq(timeEntries.billable, true), eq(workAreas.kind, 'business')))
  return rows.map(r => ({ id: r.id, projectId: r.projectId, seconds: r.seconds ?? 0, date: civilDate(tz, r.startedAt) }))
}

export interface Accrued { incrementMinutes: number, accrued: string, billableSeconds: number, billedSeconds: number, unpriced: { sessions: number, seconds: number }, currentRate: string | null }

/** Accrual summary of one hourly project from already loaded sessions and prices. */
export function summariseAccrual(sessions: BillableSession[], prices: Price[], b: Billing, today: string): Accrued {
  let cents = 0n
  let billable = 0
  let billed = 0
  const unpriced = { sessions: 0, seconds: 0 }
  for (const s of sessions) {
    billable += s.seconds
    const v = accrueSession(s, prices, b)
    if (v.cents == null) { unpriced.sessions++; unpriced.seconds += s.seconds; continue }
    cents += v.cents
    billed += v.billedSeconds
  }
  return {
    incrementMinutes: b.incrementMinutes, accrued: fromCents(cents), billableSeconds: billable, billedSeconds: billed, unpriced,
    currentRate: prices.find(p => covers(p, today))?.hourlyAmount ?? null,
  }
}

function compare(currency: string, sessions: BillableSession[], before: { prices: Price[], billing: Billing }, after: { prices: Price[], billing: Billing }): Impact {
  const impact: Impact = { sessions: 0, seconds: 0, before: {}, after: {}, unknownBefore: 0, unknownAfter: 0 }
  let a = 0n
  let b = 0n
  for (const s of sessions) {
    const x = accrueSession(s, before.prices, before.billing)
    const y = accrueSession(s, after.prices, after.billing)
    if (x.cents === y.cents && (x.cents != null || (x as { reason: string }).reason === (y as { reason: string }).reason)) continue
    impact.sessions++
    impact.seconds += s.seconds
    if (x.cents == null) impact.unknownBefore++
    else a += x.cents
    if (y.cents == null) impact.unknownAfter++
    else b += y.cents
  }
  if (impact.sessions) impact.before = { [currency]: fromCents(a) }
  if (impact.sessions) impact.after = { [currency]: fromCents(b) }
  return impact
}

function requireReason(impact: Impact, reason: string | undefined) {
  if (impact.sessions > 0 && !reason?.trim()) fail(409, 'retroactive_reason_required', { impact })
}

async function loadProject(actor: Actor, db: DbOrTx, projectId: string) {
  requireFinance(actor)
  const [p] = await db.select({
    id: projects.id, currency: projects.currency, contractType: projects.contractType, incrementMinutes: projects.billingIncrementMinutes,
    version: projects.version, areaKind: workAreas.kind,
  }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(and(eq(projects.id, projectId), projectVisible(actor)))
  return p ?? notFound()
}

const lock = (db: DbOrTx, projectId: string) => db.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.hourly:${projectId}`}))`)
const pricesOf = (db: DbOrTx, projectId: string) => db.select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, projectId)).orderBy(asc(projectHourlyRates.validFrom))

export interface PriceInput { hourlyAmount: string, validFrom: string, validTo?: string | null }
export interface PricePatch { hourlyAmount?: string, validFrom?: string, validTo?: string | null }

/** Same rule as cost rates: an open-ended period closes the open one that started earlier; nothing else may overlap. */
function planCreate(prices: Price[], input: PriceInput) {
  const predecessor = input.validTo == null ? prices.find(p => p.validTo == null && p.validFrom < input.validFrom) : undefined
  const created = { id: 'new', hourlyAmount: input.hourlyAmount, validFrom: input.validFrom, validTo: input.validTo ?? null }
  if (created.validTo != null && created.validTo < created.validFrom) fail(400, 'invalid_interval')
  const after = prices.map(p => (p === predecessor ? { ...p, validTo: addDays(input.validFrom, -1) } : p))
  if (after.some(p => p.validFrom <= (created.validTo ?? '9999-12-31') && (p.validTo ?? '9999-12-31') >= created.validFrom)) fail(409, 'rate_overlap')
  return { predecessor, after: [...after, created] }
}

function planUpdate(prices: Price[], current: Price, patch: PricePatch) {
  const next = { ...current, ...patch, validTo: patch.validTo === undefined ? current.validTo : patch.validTo }
  if (next.validTo != null && next.validTo < next.validFrom) fail(400, 'invalid_interval')
  const others = prices.filter(p => p.id !== current.id)
  if (others.some(p => p.validFrom <= (next.validTo ?? '9999-12-31') && (p.validTo ?? '9999-12-31') >= next.validFrom)) fail(409, 'rate_overlap')
  return { after: [...others, next] }
}

/** Hourly prices exist for hourly projects and for hour banks (the price of the hours over the bank). */
function requireHourly(p: { contractType: string }) {
  if (p.contractType === 'fixed_price') fail(409, 'not_hourly')
}

const mapOverlap = (err: unknown): never => {
  if (pgCode(err) === '23P01') fail(409, 'rate_overlap')
  throw err
}

export async function listHourlyRates(actor: Actor, projectId: string) {
  const db = getDb()
  await loadProject(actor, db, projectId)
  return (await pricesOf(db, projectId)).map(({ id, hourlyAmount, validFrom, validTo, version }) => ({ id, hourlyAmount, validFrom, validTo, version }))
}

/** Preview of a price change or a billing change: which worked sessions would change value, and by how much. */
export async function hourlyImpact(actor: Actor, projectId: string, change: { price?: PriceInput | (PricePatch & { id: string }), billing?: Partial<Billing> }) {
  const db = getDb()
  const p = await loadProject(actor, db, projectId)
  return impactOf(db, p, await pricesOf(db, projectId), change)
}

async function impactOf(db: DbOrTx, p: Awaited<ReturnType<typeof loadProject>>, prices: Price[], change: { price?: PriceInput | (PricePatch & { id: string }), billing?: Partial<Billing> }) {
  const before = { prices, billing: { contractType: p.contractType, incrementMinutes: p.incrementMinutes } as Billing }
  let after = { prices, billing: { ...before.billing, ...change.billing } }
  if (change.price && 'id' in change.price && change.price.id) {
    const current = prices.find(x => x.id === (change.price as { id: string }).id) ?? notFound()
    after = { ...after, prices: planUpdate(prices, current, change.price).after }
  }
  else if (change.price) after = { ...after, prices: planCreate(prices, change.price as PriceInput).after }
  const { timezone } = await getSettings(db)
  return compare(p.currency, await billableSessions(db, [p.id], timezone), before, after)
}

export async function createHourlyRate(actor: Actor, projectId: string, input: PriceInput & { reason?: string }, key?: string) {
  return onceByKey(actor.userId, key, `hourly_rates.create:${projectId}`, async (tx) => {
    await lock(tx, projectId)
    const p = await loadProject(actor, tx, projectId)
    requireHourly(p)
    const prices = await pricesOf(tx, projectId)
    const plan = planCreate(prices, input)
    await assertPeriodOpen(tx, projectId, [{ validFrom: input.validFrom, validTo: input.validTo ?? null }])
    const impact = await impactOf(tx, p, prices, { price: input })
    requireReason(impact, input.reason)
    try {
      if (plan.predecessor) {
        await tx.update(projectHourlyRates).set({ validTo: addDays(input.validFrom, -1), version: sql`${projectHourlyRates.version} + 1`, updatedAt: new Date() })
          .where(eq(projectHourlyRates.id, plan.predecessor.id))
      }
      const [row] = await tx.insert(projectHourlyRates).values({ projectId, hourlyAmount: input.hourlyAmount, validFrom: input.validFrom, validTo: input.validTo ?? null, createdBy: actor.userId }).returning()
      await audit(tx, actor, impact.sessions ? 'hourly_rate.retroactive_correction' : 'hourly_rate.create', 'project', projectId, {
        hourlyRateId: row!.id, hourlyAmount: row!.hourlyAmount, validFrom: row!.validFrom, validTo: row!.validTo, closedPrevious: plan.predecessor?.id ?? null,
        ...(impact.sessions ? { ...impact, reason: input.reason!.trim() } : {}),
      })
      return { id: row!.id, hourlyAmount: row!.hourlyAmount, validFrom: row!.validFrom, validTo: row!.validTo, version: row!.version }
    }
    catch (err) { return mapOverlap(err) }
  })
}

export async function updateHourlyRate(actor: Actor, projectId: string, id: string, input: PricePatch & { version: number, reason?: string }) {
  const { version, reason, ...patch } = input
  return getDb().transaction(async (tx) => {
    await lock(tx, projectId)
    const p = await loadProject(actor, tx, projectId)
    const prices = await pricesOf(tx, projectId)
    const current = prices.find(x => x.id === id) ?? notFound()
    if (current.version !== version) fail(409, 'stale')
    await assertPeriodOpen(tx, projectId, [current, { validFrom: patch.validFrom ?? current.validFrom, validTo: patch.validTo === undefined ? current.validTo : patch.validTo }])
    const impact = await impactOf(tx, p, prices, { price: { ...patch, id } })
    requireReason(impact, reason)
    try {
      const [row] = await tx.update(projectHourlyRates).set({ ...patch, version: sql`${projectHourlyRates.version} + 1`, updatedAt: new Date() })
        .where(eq(projectHourlyRates.id, id)).returning()
      await audit(tx, actor, impact.sessions ? 'hourly_rate.retroactive_correction' : 'hourly_rate.update', 'project', projectId, {
        hourlyRateId: id, before: { hourlyAmount: current.hourlyAmount, validFrom: current.validFrom, validTo: current.validTo }, after: patch,
        ...(impact.sessions ? { ...impact, reason: reason!.trim() } : {}),
      })
      return { id: row!.id, hourlyAmount: row!.hourlyAmount, validFrom: row!.validFrom, validTo: row!.validTo, version: row!.version }
    }
    catch (err) { return mapOverlap(err) }
  })
}

/** Contract type and rounding. Changing either when it revalues worked sessions needs a reason (audited). */
export async function setBilling(actor: Actor, projectId: string, input: Partial<Billing> & { version: number, reason?: string }) {
  const { version, reason, ...billing } = input
  return getDb().transaction(async (tx) => {
    await lock(tx, projectId)
    const p = await loadProject(actor, tx, projectId)
    if (p.version !== version) fail(409, 'stale')
    if (p.areaKind === 'personal' && billing.contractType && billing.contractType !== 'fixed_price') fail(409, 'not_hourly')
    if ((billing.contractType && billing.contractType !== p.contractType) || (billing.incrementMinutes && billing.incrementMinutes !== p.incrementMinutes)) await assertBillingOpen(tx, projectId)
    const impact = await impactOf(tx, p, await pricesOf(tx, projectId), { billing })
    requireReason(impact, reason)
    const [row] = await tx.update(projects).set({
      ...(billing.contractType ? { contractType: billing.contractType } : {}),
      ...(billing.incrementMinutes ? { billingIncrementMinutes: billing.incrementMinutes } : {}),
      version: sql`${projects.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(projects.id, projectId), eq(projects.version, version))).returning({ version: projects.version, contractType: projects.contractType, incrementMinutes: projects.billingIncrementMinutes })
    if (!row) fail(409, 'stale')
    await audit(tx, actor, impact.sessions ? 'project.billing_retroactive_correction' : 'project.billing', 'project', projectId, {
      before: { contractType: p.contractType, incrementMinutes: p.incrementMinutes }, after: billing,
      ...(impact.sessions ? { ...impact, reason: reason!.trim() } : {}),
    })
    return row!
  })
}
