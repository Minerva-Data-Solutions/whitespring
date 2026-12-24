// Who a client user is and what they may look at or write to. Shared by every client-facing portal service.
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientAccess, clientProjectAccess, clientRequests, deliverableVersions, deliverables, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { portalIsOn } from './readers'
import { seenVersion, type View } from './view'

export type Grant = typeof clientAccess.$inferSelect

/** The client user's active grant, or 401 (revoked between requests). */
export async function grantOf(actor: Actor): Promise<Grant> {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const [a] = await getDb().select().from(clientAccess).where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
  if (!a) fail(401, 'unauthenticated')
  return a!
}

/** Projects this grant may see: same client, portal enabled, business area, and granted when restricted. */
export function portalVisible(a: Grant): SQL {
  return and(
    eq(projects.clientId, a.clientAccountId),
    portalIsOn(),
    a.allProjects ? undefined : sql`${projects.id} in (select ${clientProjectAccess.projectId} from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${a.id})`,
  )!
}

export async function visibleProjectOr404(a: Grant, projectId: string) {
  const [p] = await getDb().select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
}

/** A file the client sees: not archived, with a version they see. Its project still has to be shared with them. */
export const sharedFile = (view: View = 'live') => and(
  isNull(deliverables.archivedAt),
  sql`exists (select 1 from ${deliverableVersions} where ${deliverableVersions.deliverableId} = ${deliverables.id} and ${seenVersion(view)})`,
)!

/** A shared file of a project I see, or the same 404. Returns its project. */
export async function visibleFileOr404(a: Grant, deliverableId: string) {
  const [d] = await getDb().select({ projectId: deliverables.projectId }).from(deliverables).where(and(eq(deliverables.id, deliverableId), sharedFile()))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId)
  return d!.projectId
}

export async function visibleRequestOr404(a: Grant, id: string) {
  const [r] = await getDb().select({ projectId: clientRequests.projectId, status: clientRequests.status }).from(clientRequests).where(eq(clientRequests.id, id))
  if (!r) notFound()
  await visibleProjectOr404(a, r!.projectId)
  return r!
}

/** A finished project (completed or archived) stays visible to the client, read-only (portal-client 06). */
export const isClosed = sql<boolean>`${projects.status} in ('completed', 'archived')`

/** Client writes (comments, decisions, …) are refused on finished projects. */
export async function requireOpenProject(projectId: string) {
  const [p] = await getDb().select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  if (p?.closed) fail(409, 'project_closed')
}
