// The ONLY read path of the client portal (v0.3.0). Every response is an explicit projection built here: never a
// database row, never an internal field (tasks, hours, amounts, costs, notes, internal ids, drafts). Anything the
// client may not see answers the same 404 as something that does not exist.
import { and, asc, eq, isNull, sql, type SQL } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccess, clientProjectAccess, milestones, projects, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { fail, notFound } from './errors'

/** The client user's active grant, or 401 (revoked between requests). */
async function grantOf(actor: Actor) {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const [a] = await getDb().select().from(clientAccess).where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
  if (!a) fail(401, 'unauthenticated')
  return a!
}

/** Projects this grant may see: same client, portal enabled, business area, and granted when restricted. */
function portalVisible(a: typeof clientAccess.$inferSelect): SQL {
  return and(
    eq(projects.clientId, a.clientAccountId),
    eq(projects.portalEnabled, true),
    sql`${projects.areaId} in (select ${workAreas.id} from ${workAreas} where ${workAreas.kind} = 'business')`,
    a.allProjects ? undefined : sql`${projects.id} in (select ${clientProjectAccess.projectId} from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${a.id})`,
  )!
}

const projectProjection = {
  id: projects.id, name: projects.name, objective: projects.publishedObjective, status: projects.publishedStatus, publishedAt: projects.publishedAt,
}

export async function portalProjects(actor: Actor) {
  const a = await grantOf(actor)
  return getDb().select(projectProjection).from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
}

export async function portalProject(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [p] = await db.select(projectProjection).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
  const ms = await db.select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, done: sql<boolean>`${milestones.status} = 'done'` })
    .from(milestones).where(and(eq(milestones.projectId, projectId), eq(milestones.sharedWithClient, true)))
    .orderBy(asc(milestones.position), asc(milestones.dueDate))
  return { ...p!, milestones: ms }
}

