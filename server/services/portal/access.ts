// Who a client user is and what they may look at or write to. Shared by every client-facing portal service.
import { and, eq, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAccess, clientProjectAccess, clientRequests, deliverableVersions, deliverables, projects } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { portalIsOn } from './readers'
import { seenVersion, type View } from './view'

export type Grant = typeof clientAccess.$inferSelect
/** Whose eyes a projection is read through: a client user's grant, or in the team's preview somebody who can come in. */
export type Reader = Pick<Grant, 'userId' | 'clientAccountId'>

/** The client user's active grant, or 401 (revoked between requests). */
export async function grantOf(actor: Actor, db: DbOrTx = getDb()): Promise<Grant> {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const [a] = await db.select().from(clientAccess).where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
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

/**
 * For a `where`: not written, sent or uploaded by a client user of another account. A project's client is fixed once
 * it has something of theirs; this keeps what was moved before that rule out of the new client's sight.
 */
export const fromMyAccount = (a: { clientAccountId: string | AnyColumn }, author: AnyColumn): SQL => sql`not exists (select 1 from ${clientAccess}
  where ${clientAccess.userId} = ${author} and ${clientAccess.clientAccountId} <> ${a.clientAccountId})`

export async function visibleProjectOr404(a: Grant, projectId: string, db: DbOrTx = getDb()) {
  const [p] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
}

/** A file the client sees: not archived, with a version they see. Its project still has to be shared with them. */
export const sharedFile = (view: View = 'live') => and(
  isNull(deliverables.archivedAt),
  sql`exists (select 1 from ${deliverableVersions} where ${deliverableVersions.deliverableId} = ${deliverables.id} and ${seenVersion(view)})`,
)!

/** A shared file of a project I see, or the same 404. Returns its project. */
export async function visibleFileOr404(a: Grant, deliverableId: string, db: DbOrTx = getDb()) {
  const [d] = await db.select({ projectId: deliverables.projectId }).from(deliverables).where(and(eq(deliverables.id, deliverableId), sharedFile()))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId, db)
  return d!.projectId
}

export async function visibleRequestOr404(a: Grant, id: string) {
  const [r] = await getDb().select({ projectId: clientRequests.projectId, status: clientRequests.status }).from(clientRequests)
    .where(and(eq(clientRequests.id, id), fromMyAccount(a, clientRequests.createdBy)))
  if (!r) notFound()
  await visibleProjectOr404(a, r!.projectId)
  return r!
}

/** A finished project (completed or archived) stays visible to the client, read-only (portal-client 06). */
export const isClosed = sql<boolean>`${projects.status} in ('completed', 'archived')`

/** Client writes (comments, decisions, …) are refused on finished projects. */
export async function requireOpenProject(projectId: string, db: DbOrTx = getDb()) {
  const [p] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  if (p?.closed) fail(409, 'project_closed')
}

/**
 * First thing inside the transaction of a client's write: it takes turns on the project's row with publishing and with
 * changes to the project, then checks again what may have changed since the request came in (access, portal, finished).
 * `no key update` still waits for publishing's `for update`, without blocking the rows that only reference the project.
 * Lock order everywhere: project, then the element, then what hangs from it.
 */
export async function lockOpenProject(tx: Tx, actor: Actor, projectId: string): Promise<Grant> {
  await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('no key update')
  const a = await grantOf(actor, tx)
  await visibleProjectOr404(a, projectId, tx)
  await requireOpenProject(projectId, tx)
  return a
}
