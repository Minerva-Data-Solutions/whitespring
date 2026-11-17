import { and, asc, eq, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { projects, tasks } from '../database/schema'
import type { Actor } from './access/actor'
import { visibleProjectIds } from './access/scope'
import { listBlocks } from './planning'
import { getSettings } from './settings'
import { listTasks, OPEN_STATUSES } from './tasks'
import { getTimer } from './time'
import { listSteps } from './pipeline/next-steps'

/** Today in the installation time zone: own blocks, own due tasks for the next 7 days, relevant blocked tasks, timer. */
export async function getToday(actor: Actor) {
  const db = getDb()
  const { timezone } = await getSettings()
  const [bounds] = (await db.execute<{ start: Date, end: Date, today: string, week: string }>(sql`
    select (date_trunc('day', now() at time zone ${timezone}) at time zone ${timezone}) as start,
           ((date_trunc('day', now() at time zone ${timezone}) + interval '1 day') at time zone ${timezone}) as end,
           (now() at time zone ${timezone})::date::text as today,
           ((now() at time zone ${timezone})::date + 7)::text as week`)).rows
  const { start, end, today, week } = bounds!
  const [blocks, due, blocked, timer, nextSteps] = await Promise.all([
    listBlocks(actor, { from: new Date(start), to: new Date(end) }),
    listTasks(actor, { assigneeId: actor.userId, status: OPEN_STATUSES, dueBefore: week, limit: 50 }),
    db.select({ id: tasks.id, title: tasks.title, projectId: tasks.projectId, projectName: projects.name, assigneeId: tasks.assigneeId })
      .from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(eq(tasks.status, 'blocked'), sql`${tasks.projectId} in (${visibleProjectIds(actor)})`,
        or(eq(tasks.assigneeId, actor.userId), eq(projects.ownerId, actor.userId))))
      .orderBy(asc(tasks.title)).limit(50),
    getTimer(actor),
    actor.role === 'client' ? [] : listSteps(actor, { assigneeId: actor.userId, to: week, limit: 50 }),
  ])
  return { today, timezone, blocks, due: due.filter(t => t.dueDate), blocked, timer, nextSteps }
}

