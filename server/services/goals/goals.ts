// Goals (v0.11.0, quick-list-goals 04–07). Company goals: the whole internal team (people and agents) sees them, adds to
// their counter and links tasks; the admin or the person responsible edits, closes and carries them. Personal goals:
// private to their owner and the assistants acting as that person — anyone else's id answers like one that does not
// exist. Progress is never invented: no target or nothing linked → «no measure», never 0 %. Nothing closes itself: an
// open goal whose period is over is «to close». Repeating goals get their next period when goals are read.
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql, type SQL } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { goals, projects, quickItems, tasks, user, workAreas, GOAL_MEASURES, GOAL_OUTCOMES, GOAL_PERIODS, GOAL_SCOPES } from '../../database/schema'
import { addDays, mondayOf } from '../../../shared/utils/tz'
import { requireInternalUser, type Actor } from '../access/actor'
import { visibleTaskIds } from '../access/scope'
import { audit } from '../audit'
import { emitEvent } from '../automations/events'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { renderMarkdown } from '../markdown'
import { localNow } from '../pipeline/next-steps'

type Scope = typeof GOAL_SCOPES[number]
type Period = typeof GOAL_PERIODS[number]
type Measure = typeof GOAL_MEASURES[number]
export type Outcome = typeof GOAL_OUTCOMES[number]
type Goal = typeof goals.$inferSelect

export interface GoalInput { scope: Scope, period: Period, startsOn: string, title: string, description?: string | null, measure: Measure, target?: number | null, ownerId?: string | null, repeats?: boolean }
export interface GoalPatch { title?: string, description?: string | null, target?: number | null, ownerId?: string | null, version: number }

// ── Periods ──────────────────────────────────────────────────────────────────────────────────────────────────────

const lastDayOfMonth = (start: string) => { const [y, m] = start.split('-').map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }
export const periodEnd = (p: Period, start: string) => (p === 'week' ? addDays(start, 6) : lastDayOfMonth(start))
export const periodStartOf = (p: Period, day: string) => (p === 'week' ? mondayOf(day) : `${day.slice(0, 7)}-01`)
export const nextStart = (p: Period, start: string) => addDays(periodEnd(p, start), 1)
const validStart = (p: Period, start: string) => periodStartOf(p, start) === start

// ── Who sees and who manages ─────────────────────────────────────────────────────────────────────────────────────

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}
/** Company goals for everyone internal; a personal one only for its owner (a person, or an assistant acting as them). */
export function goalVisible(actor: Actor): SQL {
  if (actor.role === 'client') return sql`false`
  return actor.kind === 'person'
    ? sql`(${goals.scope} = 'company' or (${goals.scope} = 'personal' and ${goals.ownerId} = ${actor.userId}))`
    : sql`${goals.scope} = 'company'`
}
/** Edit, close, carry or archive: the owner of a personal goal; for a company goal, the person responsible or an admin. */
const canManage = (actor: Actor, g: Goal) => actor.kind === 'person' && (g.ownerId === actor.userId || (g.scope === 'company' && actor.role === 'admin'))
function requireManage(actor: Actor, g: Goal) {
  if (!canManage(actor, g)) fail(403, actor.kind === 'person' ? 'forbidden' : 'agent_not_allowed')
}

async function visibleRow(db: DbOrTx, actor: Actor, id: string, lock = false) {
  const q = db.select().from(goals).where(and(eq(goals.id, id), goalVisible(actor)))
  const [g] = lock ? await q.for('update') : await q
  return g ?? notFound()
}
function requireOpen(g: Goal) {
  if (g.status === 'closed' || g.archivedAt) fail(409, 'goal_closed')
}

// ── Progress ─────────────────────────────────────────────────────────────────────────────────────────────────────

interface Tally { itemsDone: number, itemsTotal: number, tasksDone: number, tasksTotal: number }

async function tallies(db: DbOrTx, ids: string[]) {
  const out = new Map<string, Tally>()
  if (!ids.length) return out
  const get = (id: string) => out.get(id) ?? (out.set(id, { itemsDone: 0, itemsTotal: 0, tasksDone: 0, tasksTotal: 0 }), out.get(id)!)
  const items = await db.select({ id: quickItems.goalId, done: sql<number>`count(*) filter (where ${quickItems.status} = 'done')::int`, total: sql<number>`count(*) filter (where ${quickItems.status} <> 'missed')::int` })
    .from(quickItems).where(inArray(quickItems.goalId, ids)).groupBy(quickItems.goalId)
  for (const r of items) Object.assign(get(r.id!), { itemsDone: r.done, itemsTotal: r.total })
  const ts = await db.select({ id: tasks.goalId, done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int`, total: sql<number>`count(*) filter (where ${tasks.status} <> 'cancelled')::int` })
    .from(tasks).where(inArray(tasks.goalId, ids)).groupBy(tasks.goalId)
  for (const r of ts) Object.assign(get(r.id!), { tasksDone: r.done, tasksTotal: r.total })
  return out
}

/** Done of total by the goal's own measure; null = nothing to measure yet (never shown as 0 %). */
function progressOf(g: Goal, t: Tally | undefined) {
  if (g.measure === 'counter') return { done: g.count, total: g.target! }
  if (g.measure === 'binary') return { done: g.doneAt ? 1 : 0, total: 1 }
  const total = (t?.itemsTotal ?? 0) + (t?.tasksTotal ?? 0)
  return total ? { done: (t?.itemsDone ?? 0) + (t?.tasksDone ?? 0), total } : null
}
const reached = (p: { done: number, total: number } | null) => !!p && p.done >= p.total

/** The safe fields of a company goal for its events (quick-list-goals 06): never a description or a linked item. */
const goalEventData = (g: Goal) => ({ goalId: g.id, title: g.title, period: g.period, startsOn: g.startsOn, measure: g.measure, ownerId: g.ownerId })

/**
 * Records the first time a goal reaches its target; for a company goal that is the `goal.target_reached` event, once.
 * Personal goals never fire anything.
 */
export async function checkReached(tx: DbOrTx, goalId: string | null | undefined, actor: Actor | null = null) {
  if (!goalId) return
  const [g] = await tx.select().from(goals).where(eq(goals.id, goalId))
  if (!g || g.reachedAt) return
  if (!reached(progressOf(g, (await tallies(tx, [g.id])).get(g.id)))) return
  const [won] = await tx.update(goals).set({ reachedAt: new Date() }).where(and(eq(goals.id, g.id), isNull(goals.reachedAt))).returning({ id: goals.id })
  if (won && g.scope === 'company') await emitEvent(tx, actor, 'goal.target_reached', null, goalEventData(g))
}

// ── Views ────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function views(db: DbOrTx, actor: Actor, rows: Goal[], today: string) {
  const t = await tallies(db, rows.map(r => r.id))
  const people = rows.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, [...new Set(rows.flatMap(r => [r.ownerId, r.closedBy].filter((x): x is string => !!x)))])) : []
  const name = (id: string | null) => (id ? people.find(p => p.id === id)?.name ?? null : null)
  const carried = rows.length ? await db.select({ id: goals.id, from: goals.carriedFromId }).from(goals).where(inArray(goals.carriedFromId, rows.map(r => r.id))) : []
  return rows.map((g) => {
    const endsOn = periodEnd(g.period, g.startsOn)
    const progress = progressOf(g, t.get(g.id))
    return {
      id: g.id, scope: g.scope, ownerId: g.ownerId, ownerName: name(g.ownerId) ?? '', title: g.title, description: g.description, descriptionHtml: g.description ? renderMarkdown(g.description) : null,
      period: g.period, startsOn: g.startsOn, endsOn, measure: g.measure, target: g.target, count: g.count, doneAt: g.doneAt, progress, reached: reached(progress),
      status: g.status, state: g.status === 'closed' ? 'closed' as const : endsOn < today ? 'to_close' as const : g.startsOn > today ? 'upcoming' as const : 'open' as const,
      outcome: g.outcome, closeNote: g.closeNote, closedAt: g.closedAt, closedByName: name(g.closedBy),
      repeats: g.repeats, carriedFromId: g.carriedFromId, carriedToId: carried.find(c => c.from === g.id)?.id ?? null, archivedAt: g.archivedAt,
      canManage: canManage(actor, g), version: g.version, createdAt: g.createdAt, updatedAt: g.updatedAt,
    }
  })
}
export type GoalView = Awaited<ReturnType<typeof views>>[number]

// ── Repeating goals ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Give each repeating goal the actor can see its current period: a fresh copy (same title, measure, target and owner;
 * nothing counted) of the latest one, once, under a lock per series. The previous one stays, «to close».
 */
export async function materializeGoals(actor: Actor, today: string) {
  const db = getDb()
  const due = (await db.select().from(goals).where(and(eq(goals.repeats, true), isNull(goals.archivedAt), goalVisible(actor))))
    .filter(g => g.startsOn < periodStartOf(g.period, today))
  for (const g of due) {
    const start = periodStartOf(g.period, today)
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`goal-series:${g.repeatRootId}`}))`)
      const [fresh] = await tx.select({ repeats: goals.repeats }).from(goals).where(eq(goals.id, g.id))
      if (!fresh?.repeats) return
      const [row] = await tx.insert(goals).values({
        scope: g.scope, ownerId: g.ownerId, title: g.title, description: g.description, period: g.period, startsOn: start, measure: g.measure,
        target: g.target, repeats: true, repeatRootId: g.repeatRootId, createdBy: g.createdBy,
      }).onConflictDoNothing().returning({ id: goals.id })
      if (row) await tx.update(goals).set({ repeats: false, updatedAt: new Date() }).where(eq(goals.id, g.id))
    })
  }
}

// ── Reading ──────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GoalFilter { scope?: Scope, period?: Period, start?: string, state?: ('open' | 'to_close' | 'closed')[], includeArchived?: boolean, limit?: number }

/** Goals I can see: of a period (`period` + `start`), by scope and state; archived ones only when asked. */
export async function listGoals(actor: Actor, f: GoalFilter = {}, now = new Date()) {
  requireInternal(actor)
  const { date: today } = await localNow(now)
  await materializeGoals(actor, today)
  const db = getDb()
  const rows = await db.select().from(goals).where(and(
    goalVisible(actor),
    f.scope ? eq(goals.scope, f.scope) : undefined,
    f.period ? eq(goals.period, f.period) : undefined,
    f.start ? eq(goals.startsOn, f.period ? periodStartOf(f.period, f.start) : f.start) : undefined,
    f.includeArchived ? undefined : isNull(goals.archivedAt),
  )).orderBy(desc(goals.startsOn), sql`${goals.scope} = 'personal'`, goals.createdAt).limit(Math.min(f.limit ?? 200, 500))
  const out = await views(db, actor, rows, today)
  return f.state?.length ? out.filter(g => f.state!.includes(g.state === 'upcoming' ? 'open' : g.state)) : out
}

/**
 * The goals that matter to me today (the strip on Today): open ones of the current period and the ones to close — my
 * personal goals, and company goals I am responsible for or have items or tasks in.
 */
export async function activeGoals(actor: Actor, now = new Date()) {
  requireInternal(actor)
  const { date: today } = await localNow(now)
  await materializeGoals(actor, today)
  const db = getDb()
  const mine = sql`(${goals.ownerId} = ${actor.userId}
    or exists (select 1 from ${quickItems} where ${quickItems.goalId} = ${goals.id} and ${quickItems.ownerId} = ${actor.userId})
    or exists (select 1 from ${tasks} where ${tasks.goalId} = ${goals.id} and ${tasks.assigneeId} = ${actor.userId}))`
  const rows = await db.select().from(goals).where(and(goalVisible(actor), mine, eq(goals.status, 'open'), isNull(goals.archivedAt), sql`${goals.startsOn} <= ${today}`))
    .orderBy(goals.startsOn, sql`${goals.scope} = 'personal'`, goals.createdAt)
  return (await views(db, actor, rows, today)).sort((a, b) => Number(b.state === 'to_close') - Number(a.state === 'to_close'))
}

/** One goal with its breakdown: the items linked to it (shared by linking) and the tasks the actor can see. */
export async function getGoal(actor: Actor, id: string, now = new Date()) {
  requireInternal(actor)
  const { date: today } = await localNow(now)
  const db = getDb()
  const g = await visibleRow(db, actor, id)
  const [view] = await views(db, actor, [g], today)
  const items = await db.select({ id: quickItems.id, title: quickItems.title, status: quickItems.status, day: quickItems.day, ownerId: quickItems.ownerId, ownerName: user.name })
    .from(quickItems).innerJoin(user, eq(user.id, quickItems.ownerId)).where(and(eq(quickItems.goalId, id), ne(quickItems.status, 'missed')))
    .orderBy(sql`${quickItems.status} = 'done'`, quickItems.createdAt)
  const linked = await db.select({ id: tasks.id, title: tasks.title, status: tasks.status, projectId: tasks.projectId, projectName: projects.name, assigneeId: tasks.assigneeId, dueDate: tasks.dueDate })
    .from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(and(eq(tasks.goalId, id), sql`${tasks.id} in (${visibleTaskIds(actor)})`))
    .orderBy(sql`${tasks.status} in ('done', 'cancelled')`, tasks.createdAt)
  return { ...view!, items, tasks: linked }
}

// ── Writing ──────────────────────────────────────────────────────────────────────────────────────────────────────

export async function createGoal(actor: Actor, input: GoalInput, key?: string) {
  requireInternal(actor)
  if (!validStart(input.period, input.startsOn)) fail(400, 'invalid_period_start')
  if ((input.measure === 'counter') !== (input.target != null)) fail(400, 'validation_error', { issues: [{ path: 'target', code: input.measure === 'counter' ? 'required' : 'not_allowed' }] })
  let ownerId = input.ownerId ?? (actor.kind === 'person' ? actor.userId : null)
  if (input.scope === 'personal') {
    if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
    ownerId = actor.userId
  }
  if (!ownerId) fail(400, 'validation_error', { issues: [{ path: 'ownerId', code: 'required' }] })
  const db = getDb()
  await requireInternalUser(db, ownerId!, { personOnly: true })
  const id = await onceByKey(actor.userId, key, 'goals.create', async (tx) => {
    const [row] = await tx.insert(goals).values({
      scope: input.scope, ownerId: ownerId!, title: input.title.trim(), description: input.description?.trim() || null, period: input.period, startsOn: input.startsOn,
      measure: input.measure, target: input.measure === 'counter' ? input.target! : null, repeats: !!input.repeats, createdBy: actor.userId,
    }).returning({ id: goals.id })
    if (input.repeats) await tx.update(goals).set({ repeatRootId: row!.id }).where(eq(goals.id, row!.id))
    if (input.scope === 'company') await audit(tx, actor, 'goal.create', 'goal', row!.id, { ownerId, period: input.period, startsOn: input.startsOn, measure: input.measure })
    return row!.id
  })
  return getGoal(actor, id)
}

export async function updateGoal(actor: Actor, id: string, patch: GoalPatch) {
  requireInternal(actor)
  const db = getDb()
  if (patch.ownerId) await requireInternalUser(db, patch.ownerId, { personOnly: true })
  await db.transaction(async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireManage(actor, g)
    requireOpen(g)
    if (g.version !== patch.version) fail(409, 'stale')
    if (patch.target !== undefined && (g.measure === 'counter') !== (patch.target != null)) fail(409, 'goal_measure_mismatch')
    if (patch.ownerId && g.scope === 'personal' && patch.ownerId !== g.ownerId) fail(400, 'invalid_user')
    await tx.update(goals).set({
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}),
      ...(patch.target !== undefined ? { target: patch.target } : {}),
      ...(patch.ownerId ? { ownerId: patch.ownerId } : {}),
      version: sql`${goals.version} + 1`, updatedAt: new Date(),
    }).where(eq(goals.id, id))
    if (g.scope === 'company') await audit(tx, actor, 'goal.update', 'goal', id, { fields: Object.keys(patch).filter(k => k !== 'version'), ...(patch.ownerId && patch.ownerId !== g.ownerId ? { owner: { from: g.ownerId, to: patch.ownerId } } : {}) })
    await checkReached(tx, id, actor)
  })
  return getGoal(actor, id)
}

/** Add to (or take from) a counter. Anyone who sees a company goal may count; atomic, never below zero. */
export async function countGoal(actor: Actor, id: string, input: { delta: number }, key?: string) {
  requireInternal(actor)
  await onceByKey(actor.userId, key, `goals.count:${id}`, async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireOpen(g)
    if (g.measure !== 'counter') fail(409, 'goal_measure_mismatch')
    await tx.update(goals).set({ count: sql`greatest(0, ${goals.count} + ${input.delta})`, version: sql`${goals.version} + 1`, updatedAt: new Date() }).where(eq(goals.id, id))
    await checkReached(tx, id, actor)
    return null
  })
  return getGoal(actor, id)
}

/** Mark a done / not done goal done, or undo it. */
export async function setGoalDone(actor: Actor, id: string, done: boolean) {
  requireInternal(actor)
  await getDb().transaction(async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireOpen(g)
    if (g.measure !== 'binary') fail(409, 'goal_measure_mismatch')
    await tx.update(goals).set({ doneAt: done ? (g.doneAt ?? new Date()) : null, version: sql`${goals.version} + 1`, updatedAt: new Date() }).where(eq(goals.id, id))
    await checkReached(tx, id, actor)
  })
  return getGoal(actor, id)
}

/** Close by hand (people only): achieved, partial, missed or dropped, with an optional note. No verdict is automatic. */
export async function closeGoal(actor: Actor, id: string, input: { outcome: Outcome, note?: string | null, version: number }) {
  requireInternal(actor)
  await getDb().transaction(async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireManage(actor, g)
    requireOpen(g)
    if (g.version !== input.version) fail(409, 'stale')
    await tx.update(goals).set({ status: 'closed', outcome: input.outcome, closeNote: input.note?.trim() || null, closedAt: new Date(), closedBy: actor.userId, version: sql`${goals.version} + 1`, updatedAt: new Date() }).where(eq(goals.id, id))
    if (g.scope === 'company') {
      await audit(tx, actor, 'goal.close', 'goal', id, { outcome: input.outcome })
      await emitEvent(tx, actor, 'goal.closed', null, { ...goalEventData(g), outcome: input.outcome })
      await (await import('./notices')).notifyGoalClosed(tx, actor.userId, { id, title: g.title, outcome: input.outcome })
    }
  })
  return getGoal(actor, id)
}

/**
 * «Carry it to the next period» (people only): a new goal for the next period, linked to this one, with the same title,
 * measure, target and owner; the open items and unfinished tasks move to it. Once per goal.
 */
export async function carryGoal(actor: Actor, id: string, key?: string) {
  requireInternal(actor)
  const newId = await onceByKey(actor.userId, key, `goals.carry:${id}`, async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireManage(actor, g)
    if (g.archivedAt) fail(409, 'goal_closed')
    const [already] = await tx.select({ id: goals.id }).from(goals).where(eq(goals.carriedFromId, id))
    if (already) fail(409, 'goal_already_carried')
    const [row] = await tx.insert(goals).values({
      scope: g.scope, ownerId: g.ownerId, title: g.title, description: g.description, period: g.period, startsOn: nextStart(g.period, g.startsOn),
      measure: g.measure, target: g.target, carriedFromId: g.id, createdBy: actor.userId,
    }).returning({ id: goals.id })
    await tx.update(quickItems).set({ goalId: row!.id, updatedAt: new Date() }).where(and(eq(quickItems.goalId, id), eq(quickItems.status, 'open')))
    await tx.update(tasks).set({ goalId: row!.id, updatedAt: new Date() }).where(and(eq(tasks.goalId, id), sql`${tasks.status} not in ('done', 'cancelled')`))
    if (g.scope === 'company') await audit(tx, actor, 'goal.carry', 'goal', id, { to: row!.id })
    return row!.id
  })
  return getGoal(actor, newId)
}

export async function archiveGoal(actor: Actor, id: string, input: { version: number }) {
  requireInternal(actor)
  await getDb().transaction(async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireManage(actor, g)
    if (g.version !== input.version) fail(409, 'stale')
    await tx.update(goals).set({ archivedAt: new Date(), repeats: false, version: sql`${goals.version} + 1`, updatedAt: new Date() }).where(eq(goals.id, id))
    if (g.scope === 'company') await audit(tx, actor, 'goal.archive', 'goal', id, {})
  })
  return getGoal(actor, id)
}

/** No more periods for a repeating goal; this one stays as it is. */
export async function stopGoalRepeat(actor: Actor, id: string, input: { version: number }) {
  requireInternal(actor)
  await getDb().transaction(async (tx) => {
    const g = await visibleRow(tx, actor, id, true)
    requireManage(actor, g)
    if (g.version !== input.version) fail(409, 'stale')
    await tx.update(goals).set({ repeats: false, version: sql`${goals.version} + 1`, updatedAt: new Date() }).where(eq(goals.id, id))
  })
  return getGoal(actor, id)
}

// ── Links (quick-list-goals 04) ──────────────────────────────────────────────────────────────────────────────────

/**
 * A quick-list item may help with an open goal the person sees: their own personal goal, or a company goal (which then
 * shares the item's title and state inside that goal).
 */
export async function requireItemGoal(db: DbOrTx, actor: Actor, goalId: string) {
  const g = await visibleRow(db, actor, goalId)
  requireOpen(g)
  if (g.scope === 'personal' && g.ownerId !== actor.userId) notFound()
}

/**
 * A task may help with an open goal the actor sees. A company goal only takes tasks of a business area visible to the
 * whole internal team (nobody ever counts work of an area they cannot see); a personal goal, tasks its owner sees.
 */
export async function requireTaskGoal(db: DbOrTx, actor: Actor, projectId: string, goalId: string) {
  const g = await visibleRow(db, actor, goalId)
  requireOpen(g)
  if (g.scope !== 'company') return
  const [a] = await db.select({ kind: workAreas.kind, visibility: workAreas.visibility }).from(projects).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).where(eq(projects.id, projectId))
  if (a?.kind !== 'business' || a.visibility !== 'all_internal') fail(400, 'goal_link_forbidden')
}

/**
 * After a project moves or an area stops being visible to everyone: tasks no longer in a business area open to the
 * whole team lose their link to company goals (audited), so a company goal never counts work some people cannot see.
 */
export async function unlinkHiddenTasks(tx: DbOrTx, actor: Actor, where: { projectId?: string, areaId?: string }) {
  const hidden = await tx.select({ id: tasks.id, goalId: tasks.goalId }).from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId)).innerJoin(workAreas, eq(workAreas.id, projects.areaId)).innerJoin(goals, eq(goals.id, tasks.goalId))
    .where(and(
      isNotNull(tasks.goalId), eq(goals.scope, 'company'),
      where.projectId ? eq(projects.id, where.projectId) : undefined, where.areaId ? eq(projects.areaId, where.areaId) : undefined,
      or(ne(workAreas.kind, 'business'), ne(workAreas.visibility, 'all_internal')),
    ))
  if (!hidden.length) return
  await tx.update(tasks).set({ goalId: null }).where(inArray(tasks.id, hidden.map(h => h.id)))
  for (const h of hidden) await audit(tx, actor, 'goal.unlink_task', 'task', h.id, { goalId: h.goalId, reason: 'area_not_visible_to_all' })
}
