// Time entries. Invariants live in the database: one open entry per user (partial unique index), no overlaps per
// user (EXCLUDE gist on tstzrange), end > start (CHECK). This module maps their violations to user-facing errors.
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../database'
import { projectHourlyRates, projects, tasks, timeEntries, user } from '../database/schema'
import { addDays, fromZoned, secondsByLocalDay } from '../../shared/utils/tz'
import { requireInternal, requireInternalUser, requirePerson, type Actor } from './access/actor'
import { taskLabels, visibleTaskIds } from './access/scope'
import { audit } from './audit'
import { fail, notFound, pgCode } from './errors'
import { onceByKey } from './idempotency'
import { getSettings } from './settings'
import { assertSessionsOpen, sessionLocked } from './month-lock'
import { timerBank } from './hour-bank'
import { assertTaskForPerson, requireVisibleTask } from './tasks'
import { requireVisibleProject } from './projects'
import { requireFinance, resolveSessionCosts } from './rates'
import { accrueSession, billableSessions } from './hourly'
import { placeRows, type Busy, type PlacementRow } from './time-placement'

/**
 * Entry projection for an actor. Names of tasks/projects the actor can no longer see are redacted (null), even on
 * their own entries: the hours stay, the private names do not leak after access is revoked.
 */
function entryView(actor: Actor) {
  return {
    id: timeEntries.id, userId: timeEntries.userId,
    ...taskLabels(actor, timeEntries.taskId),
    startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt,
    durationSeconds: timeEntries.durationSeconds, source: timeEntries.source, billable: timeEntries.billable,
    note: timeEntries.note, needsReview: timeEntries.needsReview,
    /** In a closed month (month-close 03): it can no longer be changed. No amounts. */
    locked: sessionLocked(),
  }
}

function withTask(db: DbOrTx, actor: Actor) {
  return db.select(entryView(actor)).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
}

async function openEntry(db: DbOrTx, actor: Actor) {
  const [e] = await withTask(db, actor).where(and(eq(timeEntries.userId, actor.userId), isNull(timeEntries.endedAt)))
  return e ?? null
}

/** Current timer state. The browser renders elapsed time from `startedAt` and `serverNow`; nothing ticks server-side. */
export async function getTimer(actor: Actor) {
  const db = getDb()
  const [current, [last], settings, clock] = await Promise.all([
    openEntry(db, actor),
    withTask(db, actor).where(and(eq(timeEntries.userId, actor.userId), isNotNull(timeEntries.endedAt))).orderBy(desc(timeEntries.endedAt)).limit(1),
    getSettings(),
    db.execute<{ now: Date }>(sql`select now() as now`),
  ])
  // Same clock that stamped started_at, so elapsed time never goes negative because of host/DB skew.
  const serverNow = new Date(clock.rows[0]!.now)
  const longRunning = !!current && serverNow.getTime() - current.startedAt.getTime() > settings.longSessionMinutes * 60_000
  // An hour bank (v0.18.0): what is left this month, for the timer bar.
  const hourBank = current?.projectId ? await timerBank(db, current.projectId, serverNow) : null
  return { current, last: last ?? null, longRunning, serverNow, hourBank }
}

async function insertOpen(tx: Tx, userId: string, taskId: string) {
  // Savepoint: a constraint violation must not abort the outer transaction.
  return tx.transaction(async sp => (await sp.insert(timeEntries)
    .values({ userId, taskId, startedAt: sql`now()`, source: 'timer' }).returning({ id: timeEntries.id }))[0]!)
}

async function closeOpen(tx: Tx, userId: string) {
  const { longSessionMinutes } = await getSettings(tx)
  const [closed] = await tx.update(timeEntries)
    .set({ endedAt: sql`now()`, needsReview: sql`now() - ${timeEntries.startedAt} > make_interval(mins => ${longSessionMinutes})`, updatedAt: new Date() })
    .where(and(eq(timeEntries.userId, userId), isNull(timeEntries.endedAt)))
    .returning({ id: timeEntries.id })
  return closed ?? null
}

/**
 * Start a session. Concurrent or repeated starts never open two sessions: the unique index serializes them and the
 * loser gets the current state (same task) or 409 timer_running (another task — the UI offers switch).
 */
export async function startTimer(actor: Actor, taskId: string, key?: string) {
  requirePerson(actor)
  return onceByKey(actor.userId, key, 'timer.start', async (tx) => {
    await requireVisibleTask(actor, taskId, tx)
    await assertSessionsOpen(tx, [{ taskId, at: new Date() }])
    try {
      await insertOpen(tx, actor.userId, taskId)
    }
    catch (err) {
      const code = pgCode(err)
      if (code !== '23505' && code !== '23P01') throw err
      const current = await openEntry(tx, actor)
      if (current?.taskId === taskId) return current
      fail(409, current ? 'timer_running' : 'overlap', { current })
    }
    return (await openEntry(tx, actor))!
  })
}

/** Stop (and pause) closes the open session at server time. Stopping with nothing open is a no-op, so duplicates never add time. */
export async function stopTimer(actor: Actor, key?: string) {
  requirePerson(actor)
  return onceByKey(actor.userId, key, 'timer.stop', async (tx) => {
    const closed = await closeOpen(tx, actor.userId)
    if (!closed) return { stopped: null }
    const [e] = await withTask(tx, actor).where(eq(timeEntries.id, closed.id))
    return { stopped: e! }
  })
}

/** Close the current session and open one on another task in one transaction, at the same instant: no gap, no overlap. */
export async function switchTimer(actor: Actor, taskId: string, key?: string) {
  requirePerson(actor)
  return onceByKey(actor.userId, key, 'timer.switch', async (tx) => {
    await requireVisibleTask(actor, taskId, tx)
    const current = await openEntry(tx, actor)
    if (current?.taskId === taskId) return current
    await assertSessionsOpen(tx, [{ taskId, at: new Date() }])
    await closeOpen(tx, actor.userId)
    try {
      await insertOpen(tx, actor.userId, taskId)
    }
    catch (err) {
      if (pgCode(err) === '23505' || pgCode(err) === '23P01') fail(409, 'overlap')
      throw err
    }
    return (await openEntry(tx, actor))!
  })
}

/**
 * Closed hours per local day between two civil dates (inclusive start, exclusive end), split at local midnight in the
 * installation time zone. Same visibility as listEntries. Open sessions are not counted.
 */
export async function dailyTotals(actor: Actor, f: { fromDate: string, toDate: string, userId?: string }) {
  const { timezone } = await getSettings()
  const entries = await listEntries(actor, {
    userId: f.userId, from: fromZoned(f.fromDate, 0, timezone), to: fromZoned(f.toDate, 0, timezone), limit: 'all',
  })
  const byDay = secondsByLocalDay(entries, f.fromDate, f.toDate, timezone)
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, seconds]) => ({ date, seconds: Math.round(seconds) }))
  return { timezone, days, totalSeconds: days.reduce((a, d) => a + d.seconds, 0) }
}

export interface EntryFilter { userId?: string, from?: Date, to?: Date, projectId?: string, needsReview?: boolean, limit?: number | 'all', unvalued?: boolean, unpriced?: boolean }

/** Own entries always (names redacted if no longer visible); other people's only on tasks the actor can see. */
export async function listEntries(actor: Actor, f: EntryFilter = {}) {
  // Finance filters (Temps reached from a project's economics): the same rows, only those with that problem.
  if (f.unvalued || f.unpriced) {
    requireFinance(actor)
    const rows = await entriesOf(actor, { ...f, limit: 'all' })
    const issues = await sessionIssues(rows)
    const keep = matches(f)
    return rows.filter(r => keep(issues(r))).slice(0, f.limit === 'all' ? undefined : Math.min(f.limit ?? 500, 2000))
  }
  return entriesOf(actor, f)
}

function entriesOf(actor: Actor, f: EntryFilter) {
  const targetUser = f.userId ?? actor.userId
  return withTask(getDb(), actor).where(and(
    eq(timeEntries.userId, targetUser),
    targetUser === actor.userId ? undefined : sql`${timeEntries.taskId} in (${visibleTaskIds(actor)})`,
    f.from ? or(isNull(timeEntries.endedAt), gte(timeEntries.endedAt, f.from)) : undefined,
    f.to ? lt(timeEntries.startedAt, f.to) : undefined,
    f.projectId ? eq(tasks.projectId, f.projectId) : undefined,
    f.needsReview ? eq(timeEntries.needsReview, true) : undefined,
  )).orderBy(desc(timeEntries.startedAt), desc(timeEntries.id)).limit(f.limit === 'all' ? Number.MAX_SAFE_INTEGER : Math.min(f.limit ?? 500, 2000))
}

/**
 * For finance readers: per closed session, whether its labour cost is known (`cost`, with the reason when not) and, on an
 * hourly project, whether a billable one has a price on its day (`price`; null where prices do not apply). No amounts.
 */
async function sessionIssues(rows: { id: string, projectId: string | null, endedAt: Date | null }[]) {
  const db = getDb()
  const closed = rows.filter(r => r.endedAt)
  const values = await resolveSessionCosts(closed.map(r => r.id))
  const projectIds = [...new Set(closed.map(r => r.projectId).filter((x): x is string => !!x))]
  const hourly = projectIds.length
    ? await db.select({ id: projects.id, increment: projects.billingIncrementMinutes }).from(projects).where(and(inArray(projects.id, projectIds), eq(projects.contractType, 'hourly')))
    : []
  const priced = new Map<string, boolean>()
  if (hourly.length) {
    const { timezone } = await getSettings(db)
    const ids = hourly.map(h => h.id)
    const [prices, billable] = await Promise.all([
      db.select().from(projectHourlyRates).where(inArray(projectHourlyRates.projectId, ids)),
      billableSessions(db, ids, timezone),
    ])
    for (const b of billable) {
      const increment = hourly.find(h => h.id === b.projectId)!.increment
      priced.set(b.id, accrueSession(b, prices.filter(x => x.projectId === b.projectId), { contractType: 'hourly', incrementMinutes: increment }).cents != null)
    }
  }
  return (r: { id: string, endedAt: Date | null }) => {
    const v = values.get(r.id)
    return {
      cost: !v || !r.endedAt ? null : v.cents == null ? { known: false as const, reason: v.reason } : { known: true as const, reason: null },
      price: priced.has(r.id) ? { known: priced.get(r.id)! } : null,
    }
  }
}
type IssueFilter = { unvalued?: boolean, unpriced?: boolean }
const matches = (f: IssueFilter) => (r: { cost: { known: boolean } | null, price: { known: boolean } | null }) =>
  (!f.unvalued || (!!r.cost && !r.cost.known)) && (!f.unpriced || (!!r.price && !r.price.known))

/**
 * Everyone's sessions on one project, newest first (Hores tab): the same rows `listEntries` returns per person on tasks
 * the actor can see, gathered for the project and with the person's name. Sessions on tasks hidden from the actor stay
 * out. With the finance permission each closed session also says whether its labour cost is known (`cost`) and, on an
 * hourly project, whether a billable one has a price (`price`). Two separate problems, two filters: `unvalued` keeps the
 * sessions with an unknown cost (behind «Cost incomplet»), `unpriced` the billable ones without a price (behind the
 * partial accrued amount). No amounts either way.
 */
export async function listProjectEntries(actor: Actor, projectId: string, f: { limit?: number } & IssueFilter = {}) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const filtered = !!(f.unvalued || f.unpriced)
  if (filtered) requireFinance(actor)
  const limit = Math.min(f.limit ?? 100, 500)
  const rows = await getDb().select({ ...entryView(actor), userName: user.name }).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(user, eq(user.id, timeEntries.userId))
    .where(and(eq(tasks.projectId, projectId), sql`${timeEntries.taskId} in (${visibleTaskIds(actor)})`, filtered ? isNotNull(timeEntries.endedAt) : undefined))
    .orderBy(desc(timeEntries.startedAt), desc(timeEntries.id))
    // Filtered: checked in code, so every closed session is read before keeping the first `limit` matching ones.
    .limit(filtered ? Number.MAX_SAFE_INTEGER : limit)
  if (!actor.canViewFinance) return rows
  const issues = await sessionIssues(rows.map(r => ({ id: r.id, projectId, endedAt: r.endedAt })))
  const out = rows.map(r => ({ ...r, ...issues(r) }))
  return filtered ? out.filter(matches(f)).slice(0, limit) : out
}

/** Locks the row (FOR UPDATE): a concurrent stop or edit waits, so validation runs on the state that gets written. */
async function requireEditableEntry(actor: Actor, id: string, db: DbOrTx) {
  const [e] = await db.select().from(timeEntries).where(and(
    eq(timeEntries.id, id),
    or(eq(timeEntries.userId, actor.userId), sql`${timeEntries.taskId} in (${visibleTaskIds(actor)})`),
  )).for('update')
  if (!e) notFound()
  if (e!.userId !== actor.userId && !actor.canEditOthersTime) notFound()
  return e!
}

/** 409 with the conflicting sessions the actor may see; hidden ones (e.g. someone's personal area) are never described. */
async function overlapError(db: DbOrTx, actor: Actor, userId: string, start: Date, end: Date | null, exceptId?: string): Promise<never> {
  const conflicts = await db.select({ id: timeEntries.id, startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt }).from(timeEntries)
    .where(and(
      eq(timeEntries.userId, userId),
      or(eq(timeEntries.userId, actor.userId), sql`${timeEntries.taskId} in (${visibleTaskIds(actor)})`),
      exceptId ? sql`${timeEntries.id} <> ${exceptId}` : undefined,
      sql`tstzrange(${timeEntries.startedAt}, coalesce(${timeEntries.endedAt}, 'infinity'::timestamptz), '[)') && tstzrange(${start.toISOString()}::timestamptz, coalesce(${end?.toISOString() ?? null}::timestamptz, 'infinity'::timestamptz), '[)')`,
    ))
  fail(409, 'overlap', { conflicts })
}

function assertInterval(start: Date, end: Date | null) {
  if (Number.isNaN(start.getTime()) || (end && Number.isNaN(end.getTime()))) fail(400, 'invalid_interval')
  if (end && end <= start) fail(400, 'invalid_interval')
  const limit = Date.now() + 60_000
  if (start.getTime() > limit || (end && end.getTime() > limit)) fail(400, 'future_interval')
}

export interface ManualEntryInput { userId?: string, taskId: string, startedAt: Date, endedAt: Date, note?: string | null, billable?: boolean, reason?: string }

/** Manual entry. Other people's time needs the permission and a reason, and is audited. */
export async function createEntry(actor: Actor, input: ManualEntryInput) {
  const userId = input.userId ?? actor.userId
  const forOther = userId !== actor.userId
  if (!forOther) requirePerson(actor)
  if (forOther && !actor.canEditOthersTime) fail(403, 'forbidden')
  if (forOther && !input.reason?.trim()) fail(400, 'reason_required')
  assertInterval(input.startedAt, input.endedAt)
  const db = getDb()
  return db.transaction(async (tx) => {
    await requireVisibleTask(actor, input.taskId, tx)
    await assertTaskForPerson(tx, input.taskId, userId)
    if (forOther) await requireInternalUser(tx, userId, { allowInactive: true, personOnly: true })
    await assertSessionsOpen(tx, [{ taskId: input.taskId, at: input.startedAt }])
    let id: string
    try {
      id = await tx.transaction(async sp => (await sp.insert(timeEntries).values({
        userId, taskId: input.taskId, startedAt: input.startedAt, endedAt: input.endedAt, source: 'manual',
        note: input.note ?? null, billable: input.billable ?? true,
      }).returning({ id: timeEntries.id }))[0]!.id)
    }
    catch (err) {
      if (pgCode(err) === '23P01') return overlapError(tx, actor, userId, input.startedAt, input.endedAt)
      throw err
    }
    await audit(tx, actor, 'time.create', 'time_entry', id, {
      userId, start: input.startedAt.toISOString(), end: input.endedAt.toISOString(), ...(forOther ? { reason: input.reason } : {}),
    })
    const [e] = await withTask(tx, actor).where(eq(timeEntries.id, id))
    return e!
  })
}

export interface WorkedTimeInput {
  taskId: string, userId?: string, reason?: string, note?: string | null, billable?: boolean, preview?: boolean
  rows: PlacementRow[]
}

/**
 * Forgotten time added at once (task-hours-by-day 06–08): one row per day with minutes and an optional start time.
 * Times are placed on the server (`placeRows`); `preview` returns them and each row's error without writing. Saving
 * places them again inside the transaction and adds every row or none (409 `batch_rejected` with the rows). Someone
 * else's time needs the permission and a reason, and each session is audited as a manual entry.
 */
export async function addWorkedTime(actor: Actor, input: WorkedTimeInput, key?: string, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const userId = input.userId ?? actor.userId
  const forOther = userId !== actor.userId
  if (!forOther) requirePerson(actor)
  if (forOther && !actor.canEditOthersTime) fail(403, 'forbidden')
  if (forOther && !input.reason?.trim()) fail(400, 'reason_required')

  const place = async (tx: DbOrTx) => {
    const settings = await getSettings(tx)
    const [person] = await tx.select({ workdayStart: user.workdayStart }).from(user).where(eq(user.id, userId))
    const dates = input.rows.map(r => r.date).sort()
    const from = fromZoned(dates[0]!, 0, settings.timezone)
    const to = fromZoned(addDays(dates.at(-1)!, 1), 0, settings.timezone)
    // Every session of the person occupies its time, also on tasks the actor cannot see: only times are used.
    const busy: Busy[] = (await tx.select({ startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt }).from(timeEntries)
      .where(and(eq(timeEntries.userId, userId), lt(timeEntries.startedAt, to), or(isNull(timeEntries.endedAt), sql`${timeEntries.endedAt} > ${from.toISOString()}::timestamptz`))))
      .map(e => ({ start: e.startedAt.getTime(), end: (e.endedAt ?? now).getTime() }))
    const placed = placeRows(input.rows, busy, person?.workdayStart ?? settings.workdayStart, settings.timezone, now)
    const rows = placed.map((p, index) => ({
      index, date: input.rows[index]!.date, minutes: input.rows[index]!.minutes,
      startedAt: p.start, endedAt: p.end, error: p.error,
    }))
    return { rows, totalMinutes: input.rows.reduce((n, r) => n + r.minutes, 0), ok: placed.every(p => !p.error) }
  }
  const check = async (tx: DbOrTx) => {
    await requireVisibleTask(actor, input.taskId, tx)
    await assertTaskForPerson(tx, input.taskId, userId)
    if (forOther) await requireInternalUser(tx, userId, { allowInactive: true, personOnly: true })
  }

  if (input.preview) {
    const db = getDb()
    await check(db)
    const { rows, totalMinutes } = await place(db)
    return { preview: true, totalMinutes, rows, entries: [] }
  }

  return onceByKey(actor.userId, key, 'time.batch', async (tx) => {
    await check(tx)
    await assertSessionsOpen(tx, input.rows.map(r => ({ taskId: input.taskId, at: r.date })))
    let { rows, totalMinutes, ok } = await place(tx)
    if (!ok) fail(409, 'batch_rejected', { rows })
    let ids: string[]
    try {
      ids = await tx.transaction(async sp => (await sp.insert(timeEntries).values(rows.map(r => ({
        userId, taskId: input.taskId, startedAt: r.startedAt!, endedAt: r.endedAt!, source: 'manual' as const,
        note: input.note ?? null, billable: input.billable ?? true,
      }))).returning({ id: timeEntries.id })).map(r => r.id))
    }
    catch (err) {
      // Someone added time in between: place again and say which rows no longer fit.
      if (pgCode(err) !== '23P01') throw err
      ;({ rows } = await place(tx))
      fail(409, 'batch_rejected', { rows })
    }
    for (const [i, id] of ids!.entries()) {
      await audit(tx, actor, 'time.create', 'time_entry', id, {
        userId, start: rows[i]!.startedAt!.toISOString(), end: rows[i]!.endedAt!.toISOString(), batch: true, ...(forOther ? { reason: input.reason } : {}),
      })
    }
    const entries = await withTask(tx, actor).where(inArray(timeEntries.id, ids!)).orderBy(timeEntries.startedAt)
    return { preview: false, totalMinutes, rows, entries }
  })
}

export interface EntryPatch { taskId?: string, startedAt?: Date, endedAt?: Date | null, note?: string | null, billable?: boolean, reason?: string }

/** Correction of a session. Clears the review flag. Never silently trims: overlaps come back as 409 with the conflicts. */
export async function updateEntry(actor: Actor, id: string, patch: EntryPatch) {
  return getDb().transaction(async (tx) => {
    const before = await requireEditableEntry(actor, id, tx)
    const forOther = before.userId !== actor.userId
    if (forOther && !patch.reason?.trim()) fail(400, 'reason_required')
    if (patch.taskId) {
      await requireVisibleTask(actor, patch.taskId, tx)
      await assertTaskForPerson(tx, patch.taskId, before.userId)
    }
    const start = patch.startedAt ?? before.startedAt
    const end = patch.endedAt === undefined ? before.endedAt : patch.endedAt
    if (before.endedAt && end === null) fail(400, 'invalid_interval')
    if (!before.endedAt && patch.endedAt) fail(400, 'use_stop')
    assertInterval(start, end)
    // Neither where it was nor where it goes may be a closed month.
    await assertSessionsOpen(tx, [{ taskId: before.taskId, at: before.startedAt }, { taskId: patch.taskId ?? before.taskId, at: start }])
    const { reason: _reason, ...fields } = patch
    try {
      await tx.transaction(sp => sp.update(timeEntries).set({ ...fields, needsReview: false, updatedAt: new Date() }).where(eq(timeEntries.id, id)))
    }
    catch (err) {
      if (pgCode(err) === '23P01') return overlapError(tx, actor, before.userId, start, end, id)
      throw err
    }
    await audit(tx, actor, forOther ? 'time.edit_other' : 'time.edit', 'time_entry', id, {
      userId: before.userId,
      before: { taskId: before.taskId, start: before.startedAt.toISOString(), end: before.endedAt?.toISOString() ?? null },
      after: { taskId: patch.taskId ?? before.taskId, start: start.toISOString(), end: end?.toISOString() ?? null },
      ...(forOther ? { reason: patch.reason } : {}),
    })
    const [e] = await withTask(tx, actor).where(eq(timeEntries.id, id))
    return e!
  })
}

export async function deleteEntry(actor: Actor, id: string, reason?: string) {
  await getDb().transaction(async (tx) => {
    const before = await requireEditableEntry(actor, id, tx)
    const forOther = before.userId !== actor.userId
    if (forOther && !reason?.trim()) fail(400, 'reason_required')
    await assertSessionsOpen(tx, [{ taskId: before.taskId, at: before.startedAt }])
    await tx.delete(timeEntries).where(eq(timeEntries.id, id))
    await audit(tx, actor, forOther ? 'time.delete_other' : 'time.delete', 'time_entry', id, {
      userId: before.userId, start: before.startedAt.toISOString(), end: before.endedAt?.toISOString() ?? null, ...(forOther ? { reason } : {}),
    })
  })
}
