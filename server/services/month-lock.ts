// Closed periods (month-close 03): a closed (or sent) month close freezes, for the projects of its client × issuing
// company × currency, everything that month: sessions, costs, hourly prices, billing rules and the month's fixed
// amount. Every write that would change it answers 409 `period_locked`.
//
// Serialisation with the close: closing takes the group's lock and then the month's lock. Writes to one month
// (sessions, costs, fixed amounts) take that month's lock; writes that touch every month of a group (prices, billing
// rules, moving a project between groups) take the group's lock. Locks of one call are taken in one global order, so
// two writers never wait for each other in a cycle. Sessions are matched against the instants a close covered (stored
// with it), never against the current time zone. Kept apart from month-close.ts so time, rates, hourly and projects can
// import it without a cycle.
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { DbOrTx } from '../database'
import { directCosts, monthCloseFixedAmounts, monthCloses, projects, tasks, timeEntries, workAreas } from '../database/schema'
import { toZoned } from '../../shared/utils/tz'
import { fail } from './errors'
import { getSettings } from './settings'

export interface GroupKey { clientId: string, legalEntityId: string | null, currency: string }
export const groupKeyString = (k: GroupKey) => `${k.clientId}|${k.legalEntityId ?? ''}|${k.currency}`

const advisory = (db: DbOrTx, name: string) => db.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`)
/** Takes advisory locks in one global order (transaction-scoped). */
async function lockAll(db: DbOrTx, names: string[]) {
  for (const n of [...new Set(names)].sort()) await advisory(db, n)
}
const groupLock = (key: GroupKey) => `whitespring.month_close:${groupKeyString(key)}`
const monthLock = (key: GroupKey, month: string) => `whitespring.month_close:${groupKeyString(key)}|${month}`

/** The close takes both: the group's lock (against price, billing and group changes) and the month's. */
export async function lockGroupMonth(db: DbOrTx, key: GroupKey, month: string) {
  await lockAll(db, [groupLock(key), monthLock(key, month)])
}

/** The closes of a group (no issuing company is a group of its own). */
const ofGroup = (key: GroupKey) => and(
  eq(monthCloses.clientId, key.clientId), eq(monthCloses.currency, key.currency),
  key.legalEntityId ? eq(monthCloses.legalEntityId, key.legalEntityId) : isNull(monthCloses.legalEntityId),
)

export async function groupClosed(db: DbOrTx, month: string, key: GroupKey) {
  const [row] = await db.select({ id: monthCloses.id }).from(monthCloses).where(and(eq(monthCloses.month, month), ofGroup(key)))
  return row != null
}

export const groupOf = (p: { clientId: string | null, legalEntityId: string | null, currency: string, kind: string }): GroupKey | null =>
  p.clientId && p.kind === 'business' ? { clientId: p.clientId, legalEntityId: p.legalEntityId, currency: p.currency } : null

/** The group a project belongs to, or null when it can never be closed (no client, or a personal area). */
export async function projectGroup(db: DbOrTx, projectId: string): Promise<GroupKey | null> {
  const [p] = await db.select({ clientId: projects.clientId, legalEntityId: projects.legalEntityId, currency: projects.currency, kind: workAreas.kind })
    .from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(eq(projects.id, projectId))
  return p ? groupOf(p) : null
}

/** 409 `period_locked` if any of these civil months is closed for the group (costs, fixed amounts). */
export async function assertMonthsOpen(db: DbOrTx, key: GroupKey | null, months: string[]) {
  if (!key) return
  await lockAll(db, months.map(m => monthLock(key, m)))
  for (const month of [...new Set(months)].sort()) {
    if (await groupClosed(db, month, key)) fail(409, 'period_locked', { month })
  }
}

/** For writes to a project's data on these civil dates (costs). */
export async function assertProjectOpen(db: DbOrTx, projectId: string, dates: string[]) {
  await assertMonthsOpen(db, await projectGroup(db, projectId), dates.map(d => d.slice(0, 7)))
}

/**
 * The same for writes that touch several projects at once (an expense's direct cost moving between projects): every
 * month lock of the call is taken together, in the global order, before any check.
 */
export async function assertProjectsOpen(db: DbOrTx, items: { projectId: string, date: string }[]) {
  const resolved: { key: GroupKey, month: string }[] = []
  for (const i of items) {
    const key = await projectGroup(db, i.projectId)
    if (key) resolved.push({ key, month: i.date.slice(0, 7) })
  }
  await lockAll(db, resolved.map(r => monthLock(r.key, r.month)))
  for (const r of resolved) {
    if (await groupClosed(db, r.month, r.key)) fail(409, 'period_locked', { month: r.month })
  }
}

/**
 * For writes to sessions: each (task, instant or civil date) must fall outside every close of the task's group. All
 * the month locks of the call are taken together, in order; an instant is matched against the period the close
 * covered, a civil date (time added at once) against the close's month.
 */
export async function assertSessionsOpen(db: DbOrTx, items: { taskId: string, at: Date | string }[]) {
  const { timezone } = await getSettings(db)
  const resolved: { key: GroupKey, at: Date | string, month: string }[] = []
  for (const i of items) {
    const [t] = await db.select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, i.taskId))
    const key = t ? await projectGroup(db, t.projectId) : null
    if (!key) continue
    resolved.push({ key, at: i.at, month: (typeof i.at === 'string' ? i.at : toZoned(i.at, timezone).date).slice(0, 7) })
  }
  await lockAll(db, resolved.map(r => monthLock(r.key, r.month)))
  for (const r of resolved) {
    const [hit] = typeof r.at === 'string'
      ? await db.select({ month: monthCloses.month }).from(monthCloses).where(and(ofGroup(r.key), eq(monthCloses.month, r.month)))
      : await db.select({ month: monthCloses.month }).from(monthCloses).where(and(ofGroup(r.key), lte(monthCloses.startsAt, r.at), gt(monthCloses.endsAt, r.at)))
    if (hit) fail(409, 'period_locked', { month: hit.month })
  }
}

/** Closes of a group with the period each covered. */
async function closesOf(db: DbOrTx, key: GroupKey) {
  return db.select({ month: monthCloses.month, startsAt: monthCloses.startsAt, endsAt: monthCloses.endsAt }).from(monthCloses).where(ofGroup(key))
}

/** A price period [from, to] (to null = open) that touches a closed month of the project's group is frozen. */
export async function assertPeriodOpen(db: DbOrTx, projectId: string, periods: { validFrom: string, validTo: string | null }[]) {
  const key = await projectGroup(db, projectId)
  if (!key) return
  await lockAll(db, [groupLock(key)])
  const hit = (await closesOf(db, key)).map(c => c.month).sort()
    .find(m => periods.some(p => p.validFrom.slice(0, 7) <= m && (p.validTo == null || p.validTo.slice(0, 7) >= m)))
  if (hit) fail(409, 'period_locked', { month: hit })
}

/** Billing rules (contract type, rounding) of a project with work in a closed month of its group are frozen. */
export async function assertBillingOpen(db: DbOrTx, projectId: string) {
  const key = await projectGroup(db, projectId)
  if (!key) return
  await lockAll(db, [groupLock(key)])
  const hit = await closedMonthWithData(db, projectId, key)
  if (hit) fail(409, 'period_locked', { month: hit })
}

/** The first closed month of `key` in which the project has sessions, costs or a fixed amount, if any. */
async function closedMonthWithData(db: DbOrTx, projectId: string, key: GroupKey) {
  const closes = (await closesOf(db, key)).sort((a, b) => a.month.localeCompare(b.month))
  if (!closes.length) return null
  const [sessions, costs, fixed] = await Promise.all([
    db.select({ startedAt: timeEntries.startedAt }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).where(eq(tasks.projectId, projectId)),
    db.select({ on: directCosts.incurredOn }).from(directCosts).where(and(eq(directCosts.projectId, projectId), isNull(directCosts.deletedAt))),
    db.select({ month: monthCloseFixedAmounts.month }).from(monthCloseFixedAmounts).where(eq(monthCloseFixedAmounts.projectId, projectId)),
  ])
  const hit = closes.find(c => sessions.some(s => s.startedAt >= c.startsAt && s.startedAt < c.endsAt)
    || costs.some(x => x.on.slice(0, 7) === c.month) || fixed.some(f => f.month === c.month))
  return hit?.month ?? null
}

/**
 * A project changing group (client, issuing company, currency, or between a personal and a company area): it may not
 * take work out of a closed month of its group, nor bring work into a closed month of the new one.
 */
export async function assertGroupChange(db: DbOrTx, projectId: string, next: GroupKey | null) {
  const current = await projectGroup(db, projectId)
  if ((current ? groupKeyString(current) : null) === (next ? groupKeyString(next) : null)) return
  await lockAll(db, [current, next].filter((k): k is GroupKey => k != null).map(groupLock))
  for (const key of [current, next]) {
    if (!key) continue
    const hit = await closedMonthWithData(db, projectId, key)
    if (hit) fail(409, 'period_locked', { month: hit })
  }
}

/** SQL: whether a session (joined with its task's project) falls in a closed period. Needs `projects` and `time_entries`. */
export function sessionLocked(): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${monthCloses}
    join ${workAreas} on ${workAreas.id} = ${projects.areaId} and ${workAreas.kind} = 'business'
    where ${monthCloses.clientId} = ${projects.clientId} and ${monthCloses.currency} = ${projects.currency}
      and ${monthCloses.legalEntityId} is not distinct from ${projects.legalEntityId}
      and ${timeEntries.startedAt} >= ${monthCloses.startsAt} and ${timeEntries.startedAt} < ${monthCloses.endsAt})`
}
