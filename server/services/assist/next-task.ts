// What should this person do now (agents-actius 04)? A deterministic order over their open, visible tasks: a block
// planned right now, work already in progress, blocks later today, overdue, earliest due date, priority, title.
// Blocked tasks are listed apart. Read-only.
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { plannedBlocks, projects, tasks } from '../../database/schema'
import { addDays, fromZoned, toZoned } from '../../../shared/utils/tz'
import type { Actor } from '../access/actor'
import { visibleProjectIds } from '../access/scope'
import { fail } from '../errors'
import { getSettings } from '../settings'
import { overlapsBusy } from '../calendar-sync/busy'
import { PRIORITY_RANK, targetPerson } from './common'

type Reason = 'planned_now' | 'in_progress' | 'planned_today' | 'overdue' | 'due_soon' | 'high_priority'

export async function nextTask(actor: Actor, q: { userId?: string }, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  const userId = await targetPerson(actor, q.userId)
  const { timezone } = await getSettings()
  const today = toZoned(now, timezone).date
  const endOfDay = fromZoned(addDays(today, 1), 0, timezone)
  const rows = await db.select({
    id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate, estimateMinutes: tasks.estimateMinutes,
    projectId: tasks.projectId, projectName: projects.name, version: tasks.version,
  }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(sql`${tasks.projectId} in (${visibleProjectIds(actor)})`, eq(tasks.assigneeId, userId), inArray(tasks.status, ['pending', 'ready', 'in_progress', 'blocked', 'in_review'])))
  const blocks = await db.select({ taskId: plannedBlocks.taskId, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt }).from(plannedBlocks)
    .where(and(eq(plannedBlocks.userId, userId), lt(plannedBlocks.startsAt, endOfDay), gt(plannedBlocks.endsAt, now)))
  // A block planned right now on top of a meeting (busy time of the connected calendar) is not "planned now".
  const inMeeting = await overlapsBusy(userId, now, new Date(now.getTime() + 1000))
  const nowIds = new Set(inMeeting ? [] : blocks.filter(b => b.startsAt <= now).map(b => b.taskId))
  const todayStart = new Map<string, number>()
  for (const b of blocks) if (!todayStart.has(b.taskId) || b.startsAt.getTime() < todayStart.get(b.taskId)!) todayStart.set(b.taskId, b.startsAt.getTime())
  const soon = addDays(today, 3)

  const reasons = (t: typeof rows[number]): Reason[] => [
    ...(nowIds.has(t.id) ? ['planned_now' as const] : []),
    ...(t.status === 'in_progress' ? ['in_progress' as const] : []),
    ...(!nowIds.has(t.id) && todayStart.has(t.id) ? ['planned_today' as const] : []),
    ...(t.dueDate && t.dueDate < today ? ['overdue' as const] : t.dueDate && t.dueDate <= soon ? ['due_soon' as const] : []),
    ...(t.priority === 'urgent' || t.priority === 'high' ? ['high_priority' as const] : []),
  ]
  const key = (t: typeof rows[number]) => [
    nowIds.has(t.id) ? 0 : 1, t.status === 'in_progress' ? 0 : 1, todayStart.get(t.id) ?? Number.MAX_SAFE_INTEGER,
    t.dueDate && t.dueDate < today ? 0 : 1, t.dueDate ?? '9999-12-31', PRIORITY_RANK[t.priority], t.title, t.id,
  ] as const
  const cmp = (a: typeof rows[number], b: typeof rows[number]) => {
    const ka = key(a), kb = key(b)
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i]! < kb[i]! ? -1 : 1
    return 0
  }
  const ready = rows.filter(t => t.status !== 'blocked').sort(cmp).map(t => ({ ...t, reasons: reasons(t) }))
  return {
    userId, today, timezone,
    task: ready[0] ?? null,
    alternatives: ready.slice(1, 5),
    blocked: rows.filter(t => t.status === 'blocked').sort(cmp).map(t => ({ ...t, reasons: reasons(t) })),
  }
}
