// The task board (v0.13.0, task-board 02/03): tasks by status for a project or for everyone's visible work, computed on
// the server with the same visibility as the lists. Seven columns in workflow order; done and cancelled hold the last
// 14 days. Fixed order — priority, then due date, then last update — and at most 200 cards per column. Moving a card is
// the ordinary PATCH /tasks/{id} with `version`.
import { and, eq, gt, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { goals, projects, tasks, timeEntries, user } from '../database/schema'
import { TASK_STATUSES, type TASK_PRIORITIES } from '../database/schema/work'
import type { Actor } from './access/actor'
import { visibleProjectIds } from './access/scope'
import { containsWords } from './text-match'
import { fail } from './errors'
import { goalVisible } from './goals/goals'
import { localNow } from './pipeline/next-steps'
import { requireVisibleProject } from './projects'

export const BOARD_LIMIT = 200
export const CLOSED_DAYS = 14
type Priority = typeof TASK_PRIORITIES[number]
const CLOSED = new Set(['done', 'cancelled'])
/** Since when a done or cancelled task is on the board (by its last update): the CSV of «the board» uses it too. */
export const boardSince = (now: Date) => new Date(now.getTime() - CLOSED_DAYS * 86_400_000)

// `involved`, `dueFrom` and `dueBefore` as in the list (`listTasks`): a set opened from Today is the same on the board.
export interface BoardFilter { projectId?: string, assigneeId?: string, mine?: boolean, involved?: 'me', q?: string, dueFrom?: string, dueBefore?: string, priority?: Priority[] }

export async function taskBoard(actor: Actor, f: BoardFilter, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  if (f.projectId) await requireVisibleProject(actor, f.projectId, db)
  const { date: today } = await localNow(now)
  const since = boardSince(now)
  const assignee = f.involved ? undefined : f.mine ? actor.userId : f.assigneeId
  const base = and(
    sql`${tasks.projectId} in (${visibleProjectIds(actor)})`,
    f.projectId ? eq(tasks.projectId, f.projectId) : undefined,
    // `none`: tasks nobody is assigned to (the project list's «Sense responsable» filter).
    assignee === 'none' ? isNull(tasks.assigneeId) : assignee ? eq(tasks.assigneeId, assignee) : undefined,
    // Mine or on a project I own (Today's blocked tasks): the same set as the list.
    f.involved === 'me' ? or(eq(tasks.assigneeId, actor.userId), eq(projects.ownerId, actor.userId)) : undefined,
    containsWords(tasks.title, f.q),
    f.dueFrom ? gte(tasks.dueDate, f.dueFrom) : undefined,
    f.dueBefore ? lte(tasks.dueDate, f.dueBefore) : undefined,
    f.priority?.length ? inArray(tasks.priority, f.priority) : undefined,
  )
  const inWindow = (status: string) => (CLOSED.has(status) ? gt(tasks.updatedAt, since) : undefined)
  const priority = sql`case ${tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`

  const columns = await Promise.all(TASK_STATUSES.map(async (status) => {
    const where = and(base, eq(tasks.status, status), inWindow(status))
    const [[counted], rows] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(where),
      db.select({
        id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate,
        assigneeId: tasks.assigneeId, assigneeName: user.name, projectId: tasks.projectId, projectName: projects.name,
        estimateMinutes: tasks.estimateMinutes, goalId: tasks.goalId, version: tasks.version,
      }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).leftJoin(user, eq(user.id, tasks.assigneeId))
        .where(where)
        .orderBy(priority, sql`${tasks.dueDate} asc nulls last`, sql`${tasks.updatedAt} desc`, tasks.id)
        .limit(BOARD_LIMIT),
    ])
    const n = counted?.n ?? 0
    return { status, count: n, truncated: n > rows.length, rows }
  }))

  const ids = columns.flatMap(c => c.rows.map(r => r.id))
  const goalIds = [...new Set(columns.flatMap(c => c.rows.map(r => r.goalId).filter((x): x is string => !!x)))]
  const [minutes, subtasks, seenGoals] = ids.length
    ? await Promise.all([
        db.select({ id: timeEntries.taskId, seconds: sql<string>`sum(${timeEntries.durationSeconds})` }).from(timeEntries)
          .where(and(inArray(timeEntries.taskId, ids), isNotNull(timeEntries.endedAt))).groupBy(timeEntries.taskId),
        db.select({ id: tasks.parentId, total: sql<number>`count(*)::int`, done: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int` })
          .from(tasks).where(inArray(tasks.parentId, ids)).groupBy(tasks.parentId),
        goalIds.length ? db.select({ id: goals.id, title: goals.title }).from(goals).where(and(inArray(goals.id, goalIds), goalVisible(actor))) : Promise.resolve([]),
      ])
    : [[], [], []]
  const logged = new Map(minutes.map(m => [m.id, Math.floor(Number(m.seconds ?? 0) / 60)]))
  const subs = new Map(subtasks.map(s => [s.id!, { done: s.done, total: s.total }]))
  const goalTitle = new Map(seenGoals.map(g => [g.id, g.title]))

  return {
    columns: columns.map(({ rows, ...c }) => ({
      ...c,
      tasks: rows.map(({ goalId, ...r }) => ({
        ...r,
        overdue: !!r.dueDate && r.dueDate < today && !CLOSED.has(r.status),
        loggedMinutes: logged.get(r.id) ?? 0,
        // Without an estimate nothing is «over» (unknown is not zero).
        overEstimate: r.estimateMinutes != null && (logged.get(r.id) ?? 0) > r.estimateMinutes,
        subtasks: subs.get(r.id) ?? null,
        goal: goalId && goalTitle.has(goalId) ? { id: goalId, title: goalTitle.get(goalId)! } : null,
      })),
    })),
  }
}
