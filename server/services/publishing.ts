// What reaches the client portal, and when (v0.3.0). Everything starts private; publishing is an explicit act with
// author and date, gated by the publish permission and audited.
import { and, eq, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { milestones, projects, workAreas } from '../database/schema'
import type { CLIENT_STATUSES } from '../database/schema/work'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { requireVisibleProject } from './projects'

export type ClientStatus = typeof CLIENT_STATUSES[number]

export function requirePublisher(actor: Actor) {
  if (actor.role === 'client' || !actor.canPublish) fail(403, 'forbidden')
}

export interface PortalSettingsInput {
  version: number
  enabled?: boolean
  /** Draft text for the client; private until published. */
  clientObjective?: string | null
  clientStatus?: ClientStatus | null
}

/** Enable or disable the portal for a project and edit the client-facing drafts. Only client projects in business areas. */
export async function setProjectPortal(actor: Actor, projectId: string, input: PortalSettingsInput) {
  requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    const p = await requireVisibleProject(actor, projectId, tx)
    if (input.enabled) {
      const [area] = await tx.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId))
      if (!p.clientId || area!.kind !== 'business') fail(400, 'portal_not_allowed')
    }
    const { version, enabled, ...drafts } = input
    const [row] = await tx.update(projects).set({ ...drafts, ...(enabled === undefined ? {} : { portalEnabled: enabled }), version: sql`${projects.version} + 1`, updatedAt: new Date() })
      .where(and(eq(projects.id, projectId), eq(projects.version, version))).returning({ version: projects.version, portalEnabled: projects.portalEnabled })
    if (!row) fail(409, 'stale')
    if (input.enabled !== undefined && input.enabled !== p.portalEnabled) {
      await audit(tx, actor, input.enabled ? 'portal.enable' : 'portal.disable', 'project', projectId)
    }
    return row!
  })
}

/** Copy the current drafts to the published fields the portal reads. */
export async function publishProjectInfo(actor: Actor, projectId: string, version: number) {
  requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    await requireVisibleProject(actor, projectId, tx)
    const [row] = await tx.update(projects).set({
      publishedObjective: sql`${projects.clientObjective}`, publishedStatus: sql`${projects.clientStatus}`,
      publishedAt: new Date(), publishedBy: actor.userId, version: sql`${projects.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(projects.id, projectId), eq(projects.version, version))).returning({ version: projects.version, publishedAt: projects.publishedAt })
    if (!row) fail(409, 'stale')
    await audit(tx, actor, 'portal.publish_info', 'project', projectId)
    return row!
  })
}

export async function setMilestoneSharing(actor: Actor, projectId: string, milestoneId: string, shared: boolean) {
  requirePublisher(actor)
  await requireVisibleProject(actor, projectId)
  return getDb().transaction(async (tx) => {
    const [m] = await tx.update(milestones).set({ sharedWithClient: shared, updatedAt: new Date() })
      .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId))).returning({ id: milestones.id })
    if (!m) notFound()
    await audit(tx, actor, shared ? 'portal.milestone_share' : 'portal.milestone_unshare', 'project', projectId, { milestoneId })
    return { ok: true as const }
  })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The project is open in the client portal (its name is then visible to the client). */
export async function portalOpen(projectId: string) {
  if (!UUID_RE.test(projectId)) return false
  const [p] = await getDb().select({ open: projects.portalEnabled }).from(projects).where(eq(projects.id, projectId))
  return !!p?.open
}

/** The milestone is shared with the client (shown in the portal). */
export async function milestoneShared(milestoneId: string) {
  if (!UUID_RE.test(milestoneId)) return false
  const [m] = await getDb().select({ shared: milestones.sharedWithClient }).from(milestones).where(eq(milestones.id, milestoneId))
  return !!m?.shared
}
