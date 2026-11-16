// Hours versus budget. Unknown stays unknown: no zero for missing budget, no division by zero, no progress from hours.
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { budgetRevisions, tasks, timeEntries } from '../database/schema'
import type { Actor } from './access/actor'
import { requireVisibleProject } from './projects'

export async function projectHoursSummary(actor: Actor, projectId: string) {
  const db = getDb()
  const project = await requireVisibleProject(actor, projectId)
  const onProject = sql`${timeEntries.taskId} in (select ${tasks.id} from ${tasks} where ${tasks.projectId} = ${projectId})`
  const [[closed], [open], revs, [work]] = await Promise.all([
    db.select({ s: sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)::int` }).from(timeEntries).where(and(onProject, isNotNull(timeEntries.endedAt))),
    db.select({ s: sql<number>`coalesce(sum(extract(epoch from now() - ${timeEntries.startedAt})), 0)::int`, n: sql<number>`count(*)::int` })
      .from(timeEntries).where(and(onProject, isNull(timeEntries.endedAt))),
    db.select({ revision: budgetRevisions.revision, budgetMinutes: budgetRevisions.budgetMinutes }).from(budgetRevisions)
      .where(eq(budgetRevisions.projectId, projectId)).orderBy(desc(budgetRevisions.revision)),
    db.select({
      open: sql<number>`count(*) filter (where ${tasks.status} not in ('done', 'cancelled'))::int`,
      blocked: sql<number>`count(*) filter (where ${tasks.status} = 'blocked')::int`,
    }).from(tasks).where(eq(tasks.projectId, projectId)),
  ])
  const closedSeconds = closed!.s
  const budgetMinutes = revs[0]?.budgetMinutes ?? null
  const initialBudgetMinutes = revs.at(-1)?.budgetMinutes ?? null
  const remaining = project.estimatedRemainingMinutes
  return {
    closedSeconds,
    provisional: { seconds: open!.s, runningSessions: open!.n },
    budgetMinutes,
    initialBudgetMinutes,
    consumption: budgetMinutes && budgetMinutes > 0 ? closedSeconds / (budgetMinutes * 60) : null,
    deviationSeconds: budgetMinutes == null ? null : closedSeconds - budgetMinutes * 60,
    /** Deviation against revision 1, so a revised budget never hides the original estimate. */
    initialDeviationSeconds: initialBudgetMinutes == null ? null : closedSeconds - initialBudgetMinutes * 60,
    revisions: revs.length,
    estimatedRemainingMinutes: remaining,
    forecastSeconds: remaining == null ? null : closedSeconds + remaining * 60,
    /** Open work in the project: tasks not done or cancelled, and how many of those are blocked. */
    tasks: { open: work!.open, blocked: work!.blocked },
  }
}
