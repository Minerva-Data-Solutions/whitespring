import { notifyTaskAssigned } from './notifications'
import { queuePublishForTask } from './calendar-sync/publish'
import { and, asc, eq, gt, gte, ilike, inArray, isNotNull, lte, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../database'
import { plannedBlocks, projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import type { TASK_PRIORITIES, TASK_STATUSES } from '../database/schema/work'
import { requireInternalUser, type Actor } from './access/actor'
import { visibleProjectIds } from './access/scope'
import { fail, notFound, pgCode } from './errors'
import { renderDescription } from './markdown'
import { onceByKey } from './idempotency'
import { audit } from './audit'
import { taskTitlesFromLines } from '../../shared/utils/task-lines'
import { requireVisibleProject } from './projects'
import { emitEvent, taskEventData } from './automations/events'

type Status = typeof TASK_STATUSES[number]
type Priority = typeof TASK_PRIORITIES[number]

export const OPEN_STATUSES: Status[] = ['pending', 'ready', 'in_progress', 'blocked', 'in_review']

/** Loads a task the actor can see (through its project), or 404. */
export async function requireVisibleTask(actor: Actor, id: string, db: DbOrTx = getDb()) {
  const [t] = await db.select().from(tasks).where(and(eq(tasks.id, id), sql`${tasks.projectId} in (${visibleProjectIds(actor)})`))
  return t ?? notFound()
}

/** A task in a personal area only ever holds its owner's time entries and planned blocks. */
export async function assertTaskForPerson(db: DbOrTx, taskId: string, userId: string) {
  const [row] = await db.select({ kind: workAreas.kind, owner: workAreas.ownerUserId }).from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(eq(tasks.id, taskId))
  if (row?.kind === 'personal' && row.owner !== userId) fail(400, 'personal_area_private')
}

export interface TaskFilter { ids?: string[], projectId?: string, assigneeId?: string, involved?: 'me', status?: Status[], q?: string, dueFrom?: string, dueBefore?: string, limit?: number | 'all' }

export async function listTasks(actor: Actor, f: TaskFilter = {}) {
  return getDb().select({
    id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate,
    estimateMinutes: tasks.estimateMinutes, assigneeId: tasks.assigneeId, assigneeName: user.name,
    projectId: tasks.projectId, projectName: projects.name, milestoneId: tasks.milestoneId, parentId: tasks.parentId, version: tasks.version,
  }).from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(user, eq(user.id, tasks.assigneeId))
    .where(and(
      sql`${tasks.projectId} in (${visibleProjectIds(actor)})`,
      f.ids ? inArray(tasks.id, f.ids.length ? f.ids : ['00000000-0000-0000-0000-000000000000']) : undefined,
      f.projectId ? eq(tasks.projectId, f.projectId) : undefined,
      f.assigneeId ? eq(tasks.assigneeId, f.assigneeId) : undefined,
      // Mine or on a project I own (Today's blocked tasks): the same set Today counts.
      f.involved === 'me' ? or(eq(tasks.assigneeId, actor.userId), eq(projects.ownerId, actor.userId)) : undefined,
      f.status?.length ? inArray(tasks.status, f.status) : undefined,
      f.q ? ilike(tasks.title, `%${f.q}%`) : undefined,
      f.dueFrom ? gte(tasks.dueDate, f.dueFrom) : undefined,
      f.dueBefore ? lte(tasks.dueDate, f.dueBefore) : undefined,
    ))
    .orderBy(sql`${tasks.dueDate} asc nulls last`, asc(tasks.title), asc(tasks.id))
    .limit(f.limit === 'all' ? Number.MAX_SAFE_INTEGER : Math.min(f.limit ?? 500, 1000))
}

/**
 * The task sheet (block-editor 05): the task, its description as HTML, its subtasks, the minutes logged in closed
 * sessions (everyone's: whoever sees the task sees its time, as in the project summary) and the next planned blocks.
 * Without an estimate no share is computed here or in the UI.
 */
export async function getTask(actor: Actor, id: string, now = new Date()) {
  const db = getDb()
  const t = await requireVisibleTask(actor, id, db)
  const [[p], subtasks, [logged], upcomingBlocks] = await Promise.all([
    db.select({ name: projects.name }).from(projects).where(eq(projects.id, t.projectId)),
    db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(eq(tasks.parentId, id)).orderBy(asc(tasks.createdAt)),
    db.select({ seconds: sql<string | null>`sum(${timeEntries.durationSeconds})` }).from(timeEntries).where(and(eq(timeEntries.taskId, id), isNotNull(timeEntries.endedAt))),
    db.select({ id: plannedBlocks.id, userId: plannedBlocks.userId, userName: user.name, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt })
      .from(plannedBlocks).innerJoin(user, eq(user.id, plannedBlocks.userId))
      .where(and(eq(plannedBlocks.taskId, id), gt(plannedBlocks.endsAt, now))).orderBy(asc(plannedBlocks.startsAt)).limit(5),
  ])
  return {
    ...t, projectName: p!.name, descriptionHtml: renderDescription(t.description, t.descriptionFormat),
    subtasks, loggedMinutes: Math.floor(Number(logged?.seconds ?? 0) / 60), upcomingBlocks,
    ...(await (await import('./description-suggestions')).descriptionActivity(db, 'task', id, now)),
  }
}

export interface TaskInput {
  title: string
  description?: string | null
  status?: Status
  priority?: Priority
  assigneeId?: string | null
  milestoneId?: string | null
  parentId?: string | null
  estimateMinutes?: number | null
  dueDate?: string | null
}

/** Milestone and parent must belong to the same project: enforced by composite foreign keys, reported as 400. */
function mapRelationError(err: unknown): never {
  if (pgCode(err) === '23503') fail(400, 'invalid_relation')
  throw err
}

export async function createTask(actor: Actor, projectId: string, input: TaskInput) {
  const db = getDb()
  await requireVisibleProject(actor, projectId)
  if (input.assigneeId) await requireInternalUser(db, input.assigneeId)
  let t: typeof tasks.$inferSelect
  try {
    t = await db.transaction(async (tx) => {
      const [row] = await tx.insert(tasks).values({ ...input, projectId }).returning()
      await emitEvent(tx, actor, 'task.created', projectId, taskEventData(row!))
      await audit(tx, actor, 'task.create', 'task', row!.id)
      return row!
    })
  }
  catch (err) { return mapRelationError(err) }
  await notifyTaskAssigned(actor, t)
  return t
}

/** Paste-a-list: one pending task per non-empty line. Idempotent per key so a resubmitted form never duplicates. */
export async function createTasksFromLines(actor: Actor, projectId: string, lines: string[], key?: string) {
  await requireVisibleProject(actor, projectId)
  const titles = taskTitlesFromLines(lines)
  if (!titles.length) fail(400, 'empty_list')
  return onceByKey(actor.userId, key, `tasks.bulk:${projectId}`, async (tx) => {
    const rows = await tx.insert(tasks).values(titles.map(title => ({ projectId, title }))).returning()
    for (const row of rows) {
      await emitEvent(tx, actor, 'task.created', projectId, taskEventData(row))
      await audit(tx, actor, 'task.create', 'task', row.id)
    }
    return rows.map(r => ({ id: r.id, title: r.title }))
  })
}

export type TaskPatch = Partial<TaskInput> & { goalId?: string | null }

/** Fields a task change records in the audit trail: names only, never values (a title or description is content). */
const changedFields = (patch: TaskPatch) => Object.keys(patch).filter(k => (patch as Record<string, unknown>)[k] !== undefined).sort()

/**
 * One task change, inside `tx`: the checks, the update (optimistic `version`), its automation events, its audit row
 * and the goal check. What reaches outside the database (notifying the new assignee, republishing calendar blocks)
 * comes back as `after`, to run once the transaction has committed. `PATCH /tasks/{id}` and every item of
 * `PATCH /tasks` go through here, so permissions and trail are the same.
 */
async function changeTask(tx: Tx, actor: Actor, id: string, version: number, patch: TaskPatch) {
  const current = await requireVisibleTask(actor, id, tx)
  if (patch.assigneeId) await requireInternalUser(tx, patch.assigneeId)
  const goalsService = patch.goalId !== undefined || patch.status ? await import('./goals/goals') : null
  if (patch.goalId) await goalsService!.requireTaskGoal(tx, actor, current.projectId, patch.goalId)
  // A real status change restarts «since when» (project-health: blocked for how many working days).
  const statusChangedAt = patch.status !== undefined ? { statusChangedAt: sql`case when ${tasks.status} = ${patch.status} then ${tasks.statusChangedAt} else now() end` } : {}
  const [row] = await tx.update(tasks).set({ ...patch, ...statusChangedAt, ...(patch.description !== undefined ? { descriptionFormat: 'markdown' as const } : {}), version: sql`${tasks.version} + 1`, updatedAt: new Date() })
    .where(and(eq(tasks.id, id), eq(tasks.version, version))).returning()
  if (!row) fail(409, 'stale', { current })
  // Only real changes are events (automatitzacions 04).
  if (row!.status !== current.status) await emitEvent(tx, actor, 'task.status_changed', row!.projectId, { ...taskEventData(row!), from: current.status, to: row!.status })
  if (row!.assigneeId !== current.assigneeId) await emitEvent(tx, actor, 'task.assignee_changed', row!.projectId, { ...taskEventData(row!), from: current.assigneeId, to: row!.assigneeId })
  if (goalsService && row!.goalId && (row!.status !== current.status || row!.goalId !== current.goalId)) await goalsService.checkReached(tx, row!.goalId, actor)
  await audit(tx, actor, 'task.update', 'task', id, { fields: changedFields(patch) })
  const after = async () => {
    if (patch.assigneeId && patch.assigneeId !== current.assigneeId) await notifyTaskAssigned(actor, row!)
    // Published blocks carry the task title (calendari-real 02).
    if (patch.title && patch.title !== current.title) await queuePublishForTask(getDb(), id)
  }
  return { row: row!, after }
}

/** Status changes never create or alter time entries. Optimistic concurrency via `version`. */
/** `goalId` links the task to a goal (quick-list-goals 04): see `requireTaskGoal` for which tasks a goal takes. */
export async function updateTask(actor: Actor, id: string, version: number, patch: TaskPatch) {
  try {
    const { row, after } = await getDb().transaction(tx => changeTask(tx, actor, id, version, patch))
    await after()
    return row
  }
  catch (err) { return mapRelationError(err) }
}

export interface BulkTaskChange {
  items: { id: string, version: number }[]
  set: Pick<TaskPatch, 'status' | 'assigneeId' | 'dueDate' | 'priority'>
}
export type BulkTaskResult = { id: string, ok: true, version: number } | { id: string, ok: false, code: 'stale' | 'not_found' | 'forbidden' | 'invalid_user' }

/** What a refused task change becomes in a bulk answer; anything else is not about that task and fails the request. */
function bulkCode(err: unknown): Extract<BulkTaskResult, { ok: false }>['code'] | null {
  const e = err as { statusCode?: number, data?: { code?: string } }
  if (e?.statusCode === 404) return 'not_found'
  if (e?.statusCode === 409 && e.data?.code === 'stale') return 'stale'
  if (e?.statusCode === 400 && e.data?.code === 'invalid_user') return 'invalid_user'
  if (e?.statusCode === 403) return 'forbidden'
  return null
}

/**
 * The same change on up to 100 tasks (keyboard-first, v0.33.0), each with the `version` the caller saw. Every task is
 * the single-task change (`changeTask`) in its own savepoint: a stale, hidden or refused task is reported and the
 * others go on; nothing is retried. Tasks are changed in id order (two overlapping bulk calls lock rows in the same
 * order) and answered in request order. With an `Idempotency-Key` a repeat returns the stored answer and changes,
 * notifies and emits nothing again: notifications go out only after the first commit.
 */
export async function bulkUpdateTasks(actor: Actor, input: BulkTaskChange, key?: string) {
  const after: (() => Promise<void>)[] = []
  const answer = await onceByKey(actor.userId, key, 'tasks.bulk_update', async (tx) => {
    const byId = new Map<string, BulkTaskResult>()
    for (const item of [...input.items].sort((a, b) => a.id.localeCompare(b.id))) {
      try {
        const done = await tx.transaction(sp => changeTask(sp, actor, item.id, item.version, input.set))
        byId.set(item.id, { id: item.id, ok: true, version: done.row.version })
        after.push(done.after)
      }
      catch (err) {
        const code = bulkCode(err)
        if (!code) throw err
        byId.set(item.id, { id: item.id, ok: false, code })
      }
    }
    return { results: input.items.map(i => byId.get(i.id)!) }
  })
  for (const run of after) await run()
  return answer
}
