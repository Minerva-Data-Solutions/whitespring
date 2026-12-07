// The portfolio (v0.30.0, project-health OR-2): every project with a health that the reader sees, read with their
// permissions (B3, B4) and evaluated now, the worst first. A project the reader does not see is not there nor counted.
import { and, asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { clientAccounts, projects, user } from '../../database/schema'
import type { HealthLevel } from '../../database/schema/health'
import type { Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { fail } from '../errors'
import { personReading, type ProjectHealthView } from './check'
import { HEALTH_STATUSES } from './evaluate'

/** The portfolio's order (project-health spec): off track, at risk, not evaluable, on track. */
const ORDER: Record<HealthLevel, number> = { off_track: 0, at_risk: 1, not_evaluable: 2, on_track: 3 }
const PARALLEL = 4

export interface PortfolioFilter { level?: HealthLevel[], ownerId?: string, limit?: number, cursor?: string }

type Key = [rank: number, since: string | null, name: string, id: string]
const keyOf = (r: ProjectHealthView): Key => [ORDER[r.level ?? 'not_evaluable'], r.since ? r.since.toISOString() : null, r.name, r.projectId]
/** Older `since` first; a reading without one (it differs from the team's) after those that have one. */
function compare(a: Key, b: Key) {
  if (a[0] !== b[0]) return a[0] - b[0]
  if (a[1] !== b[1]) return a[1] === null ? 1 : b[1] === null ? -1 : a[1] < b[1] ? -1 : 1
  const byName = a[2].localeCompare(b[2], 'ca')
  if (byName) return byName
  return a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : 0
}
const CursorKey = z.tuple([z.number().int().min(0).max(3), z.string().nullable(), z.string(), z.uuid()])
const encode = (k: Key) => Buffer.from(JSON.stringify(k)).toString('base64url')
function decode(cursor: string): Key {
  try {
    const v = CursorKey.safeParse(JSON.parse(Buffer.from(cursor, 'base64url').toString()))
    if (v.success) return v.data as Key
  }
  catch { /* falls through */ }
  return fail(400, 'invalid_cursor')
}

/** GET /projects/health. `ownerId: 'me'` is the reader. `limit` 50 by default, at most 200; `cursor` continues. */
export async function listPortfolio(actor: Actor, f: PortfolioFilter = {}, now = new Date()) {
  const after = f.cursor ? decode(f.cursor) : null
  const limit = Math.min(f.limit ?? 50, 200)
  const ownerId = f.ownerId === 'me' ? actor.userId : f.ownerId
  const rows = await getDb().select({
    id: projects.id, name: projects.name, ownerId: projects.ownerId, ownerName: user.name, clientId: projects.clientId, clientName: clientAccounts.name,
  }).from(projects)
    .innerJoin(user, eq(user.id, projects.ownerId))
    .leftJoin(clientAccounts, eq(clientAccounts.id, projects.clientId))
    .where(and(projectVisible(actor), inArray(projects.status, [...HEALTH_STATUSES]), ownerId ? eq(projects.ownerId, ownerId) : undefined))
    .orderBy(asc(projects.name))
  const out: (ProjectHealthView & { ownerName: string, clientId: string | null, clientName: string | null })[] = []
  for (let i = 0; i < rows.length; i += PARALLEL) {
    const chunk = rows.slice(i, i + PARALLEL)
    const views = await Promise.all(chunk.map(r => personReading(actor, r, now).then(x => x.view)))
    views.forEach((v, j) => out.push({ ...v, ownerName: chunk[j]!.ownerName, clientId: chunk[j]!.clientId, clientName: chunk[j]!.clientName }))
  }
  const matching = out
    .filter(r => r.level && (!f.level?.length || f.level.includes(r.level)))
    .filter(r => !after || compare(keyOf(r), after) > 0)
    .sort((a, b) => compare(keyOf(a), keyOf(b)))
  const page = matching.slice(0, limit)
  const nextCursor = matching.length > limit ? encode(keyOf(page[page.length - 1]!)) : null
  // A portfolio row is the detail without the elements behind each signal (the detail has them).
  return { items: page.map(r => ({ ...r, signals: r.signals.map(({ items: _items, ...s }) => s) })), nextCursor }
}
