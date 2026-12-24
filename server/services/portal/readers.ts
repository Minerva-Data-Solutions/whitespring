// Who can see a project's portal: the one rule behind the portal itself, its notices and the team's screen
// (client-portal B19). The notices and their emails are built in services/notifications.ts.
import { and, asc, eq, gt, isNull, or, sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { clientAccess, clientProjectAccess, invitations, projects, user, workAreas } from '../../database/schema'

export type PortalState = 'not_open' | 'open' | 'paused'
export const portalState = (p: { portalEnabled: boolean, portalOpenedAt: Date | null }): PortalState =>
  p.portalEnabled ? 'open' : p.portalOpenedAt ? 'paused' : 'not_open'

/** A project whose portal a client may look at: switched on, in a business area. */
export const portalIsOn = () => and(eq(projects.portalEnabled, true), sql`${projects.areaId} in (select ${workAreas.id} from ${workAreas} where ${workAreas.kind} = 'business')`)!

/** Active client users whose access covers this project, whether or not its portal is open right now. */
export function portalReaders(db: DbOrTx, projectId: string) {
  return db.selectDistinct({ id: user.id, name: user.name, email: user.email }).from(clientAccess)
    .innerJoin(user, eq(user.id, clientAccess.userId))
    .innerJoin(projects, eq(projects.clientId, clientAccess.clientAccountId))
    .where(and(
      eq(projects.id, projectId), isNull(clientAccess.revokedAt), sql`coalesce(${user.banned}, false) = false`, eq(user.role, 'client'),
      or(eq(clientAccess.allProjects, true), sql`exists (select 1 from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${clientAccess.id} and ${clientProjectAccess.projectId} = ${projectId})`),
    )).orderBy(asc(user.name), asc(user.id))
}

/** Who is told of this project now: its readers, only while the portal is on. */
export async function portalRecipients(db: DbOrTx, projectId: string) {
  const [on] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalIsOn()))
  return on ? portalReaders(db, projectId) : []
}

/** Invitations not accepted yet that will reach this project when they are. */
export function pendingInvitations(db: DbOrTx, projectId: string) {
  return db.select({ email: invitations.email }).from(invitations)
    .innerJoin(projects, eq(projects.clientId, invitations.clientAccountId))
    .where(and(
      eq(projects.id, projectId), eq(invitations.scope, 'client'), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date()),
      or(isNull(invitations.projectIds), sql`${projectId}::uuid = any(${invitations.projectIds})`),
    )).orderBy(asc(invitations.createdAt))
}
