// L'arbre de la feina (work-tree, v0.42.0): a person's registered hours at the company, drawn as a tree that grows
// through ten levels. The server decides the totals, the level and the growth, so Today, an agent or the Mac app read
// the same tree. Hours in a personal area are not company work and do not count. The team sees the species and the
// level of whoever shares theirs (v0.44.0); the hours, only the person.
import { and, desc, eq, ne, sql } from 'drizzle-orm'
import { fromZoned, toZoned } from '../../shared/utils/tz'
import { treeLevel, type SharedTree } from '../../shared/utils/work-tree'
import { getDb } from '../database'
import { projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { activePeople, requireInternal, requirePerson } from './access/actor'
import { notFound } from './errors'
import { getSettings } from './settings'

/** A stable number per person, so each one always gets the same tree. Not a secret: it only shapes the drawing. */
export function treeSeed(userId: string) {
  let h = 2166136261
  for (const ch of userId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Every session of company work: whatever is not in somebody's personal area. */
const companyEntries = () => getDb().select({ userId: timeEntries.userId, startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt }).from(timeEntries)
  .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
  .innerJoin(projects, eq(projects.id, tasks.projectId))
  .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
  .where(ne(workAreas.kind, 'personal')).as('company_entries')

/** Seconds registered from `since` (always, by default) to `now`: an open session runs until now, a later one does not count yet. */
function secondsUntil(now: Date, entries: ReturnType<typeof companyEntries>, since?: Date) {
  const at = sql`${now.toISOString()}::timestamptz`
  const from = since ? sql`greatest(${entries.startedAt}, ${since.toISOString()}::timestamptz)` : entries.startedAt
  return sql<number>`coalesce(sum(greatest(0, extract(epoch from (least(coalesce(${entries.endedAt}, ${at}), ${at}) - ${from})))) filter (where ${entries.userId} is not null), 0)::float`
}

const wholeMinutes = (seconds: number) => Math.floor(seconds / 60)

export async function getWorkTree(actor: Actor, now = new Date()) {
  requireInternal(actor)
  requirePerson(actor)
  const { timezone } = await getSettings()
  const dayStart = fromZoned(toZoned(now, timezone).date, 0, timezone)
  const entries = companyEntries()
  const [row] = await getDb().select({
    species: user.treeSpecies,
    total: secondsUntil(now, entries),
    today: secondsUntil(now, entries, dayStart),
    growing: sql<boolean>`coalesce(bool_or(${entries.userId} is not null and ${entries.endedAt} is null), false)`,
  }).from(user)
    .leftJoin(entries, eq(entries.userId, user.id))
    .where(eq(user.id, actor.userId)).groupBy(user.id)
  if (!row) return notFound()
  const totalMinutes = wholeMinutes(row.total)
  return {
    species: row.species,
    totalMinutes,
    todayMinutes: wholeMinutes(row.today),
    ...treeLevel(totalMinutes),
    growingNow: row.growing,
    seed: treeSeed(actor.userId),
  }
}

/** The trees people share with the team, from more to fewer hours. */
export async function listSharedTrees(now = new Date()) {
  const entries = companyEntries()
  const total = secondsUntil(now, entries)
  const rows = await getDb().select({ id: user.id, name: user.name, species: user.treeSpecies, total }).from(user)
    .leftJoin(entries, eq(entries.userId, user.id))
    .where(and(activePeople(), eq(user.shareWorkTree, true))).groupBy(user.id).orderBy(desc(total), user.name)
  return rows.map(({ id, name, species, total }) => {
    const tree: SharedTree = { species, level: treeLevel(wholeMinutes(total)).level, seed: treeSeed(id) }
    return { person: { id, name }, tree }
  })
}

export async function listTeamTrees(actor: Actor, now = new Date()) {
  requireInternal(actor)
  requirePerson(actor)
  return (await listSharedTrees(now)).map(shared => ({ ...shared, me: shared.person.id === actor.userId }))
}
