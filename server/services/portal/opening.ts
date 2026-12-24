// Switching a project's portal on and off (client-portal B18, B22, B23): which projects can have one and what the
// switch writes. Callers hold the permission and write the project row.
import { eq } from 'drizzle-orm'
import type { Tx } from '../../database'
import { projects, workAreas } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'

type Project = typeof projects.$inferSelect

/** Only a client's project in a business area has a portal. */
export async function requirePortalAllowed(tx: Tx, project: Project) {
  const [area] = await tx.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, project.areaId))
  if (!project.clientId || area!.kind !== 'business') fail(400, 'portal_not_allowed')
}

export const switchedPortal = (actor: Actor, project: Project, enabled: boolean) => ({
  portalEnabled: enabled,
  ...(enabled && !project.portalOpenedAt ? { portalOpenedAt: new Date(), portalOpenedBy: actor.userId } : {}),
})

export async function auditSwitch(tx: Tx, actor: Actor, project: Project, enabled: boolean) {
  if (enabled !== project.portalEnabled) await audit(tx, actor, enabled ? 'portal.enable' : 'portal.disable', 'project', project.id)
}
