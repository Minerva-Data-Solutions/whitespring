// L'arbre de la feina (work-tree, v0.42.0): a person's registered hours at the company, drawn as a tree that grows
// through ten levels. The server decides the totals, the level and the growth, so Today, an agent or the Mac app read
// the same tree. Only the person sees it; hours in their personal area are not company work and do not count.
import { and, eq, ne, sql } from 'drizzle-orm'
import { fromZoned, toZoned } from '../../shared/utils/tz'
import { treeLevel } from '../../shared/utils/work-tree'
import { getDb } from '../database'
import { projects, tasks, timeEntries, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { requirePerson } from './access/actor'
import { fail } from './errors'
import { getSettings } from './settings'

/** A stable number per person, so each one always gets the same tree. Not a secret: it only shapes the drawing. */
export function treeSeed(userId: string) {
  let h = 2166136261
  for (const ch of userId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

export async function getWorkTree(actor: Actor, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  requirePerson(actor)
  const { timezone } = await getSettings()
  const dayStart = fromZoned(toZoned(now, timezone).date, 0, timezone)
  const at = now.toISOString()
  // Each session up to now (an open one runs until now; a manual one in the future does not count yet).
  const until = sql`least(coalesce(${timeEntries.endedAt}, ${at}::timestamptz), ${at}::timestamptz)`
  const [row] = await getDb().select({
    total: sql<number>`coalesce(sum(greatest(0, extract(epoch from (${until} - ${timeEntries.startedAt})))), 0)::float`,
    today: sql<number>`coalesce(sum(greatest(0, extract(epoch from (${until} - greatest(${timeEntries.startedAt}, ${dayStart.toISOString()}::timestamptz))))), 0)::float`,
    growing: sql<boolean>`bool_or(${timeEntries.endedAt} is null)`,
  }).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(eq(timeEntries.userId, actor.userId), ne(workAreas.kind, 'personal')))
  const totalMinutes = Math.floor((row?.total ?? 0) / 60)
  return {
    totalMinutes,
    todayMinutes: Math.floor((row?.today ?? 0) / 60),
    ...treeLevel(totalMinutes),
    growingNow: !!row?.growing,
    seed: treeSeed(actor.userId),
  }
}
