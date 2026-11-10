// Who among client users may be told about a project (us-diari 06, portal-client 05): the same rule as the portal.
// The notices and their emails are built in services/notifications.ts and carry only names and titles.
import { and, eq, isNull, or, sql } from 'drizzle-orm'
import type { DbOrTx } from '../database'
import { clientAccess, clientProjectAccess, projects, user, workAreas } from '../database/schema'

/** Active client users who can see this project in the portal right now (same rule as the portal). */
export async function portalRecipients(db: DbOrTx, projectId: string) {
  return db.selectDistinct({ id: user.id, email: user.email }).from(clientAccess)
    .innerJoin(user, eq(user.id, clientAccess.userId))
    .innerJoin(projects, eq(projects.clientId, clientAccess.clientAccountId))
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(
      eq(projects.id, projectId), eq(projects.portalEnabled, true), eq(workAreas.kind, 'business'),
      isNull(clientAccess.revokedAt), sql`coalesce(${user.banned}, false) = false`, eq(user.role, 'client'),
      or(eq(clientAccess.allProjects, true), sql`exists (select 1 from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${clientAccess.id} and ${clientProjectAccess.projectId} = ${projectId})`),
    ))
}
