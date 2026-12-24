// What reaches the client portal, and when (v0.3.0). Everything starts private; publishing is an explicit act with
// author and date, gated by the publish permission and audited.
import { and, eq, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { milestones, projects, workAreas } from '../database/schema'
import type { CLIENT_STATUSES } from '../database/schema/work'
import { requireInternal, requirePublisher, type Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { requireVisibleProject } from './projects'
import { requireContact } from './portal/contact'
import { publishOne } from './portal/publications'

export type ClientStatus = typeof CLIENT_STATUSES[number]

export interface PortalSettingsInput {
  version: number
  enabled?: boolean
  /** Drafts for the client; private until published. */
  clientObjective?: string | null
  clientStatus?: ClientStatus | null
  contactId?: string | null
}

/**
 * The drafts of «Com va» and the contact person (whoever sees the project), and opening or pausing the portal (publish
 * permission). Only client projects in business areas can be opened.
 */
export async function setProjectPortal(actor: Actor, projectId: string, input: PortalSettingsInput) {
  if (input.enabled === undefined) requireInternal(actor)
  else requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    const p = await requireVisibleProject(actor, projectId, tx)
    if (input.enabled) {
      const [area] = await tx.select({ kind: workAreas.kind }).from(workAreas).where(eq(workAreas.id, p.areaId))
      if (!p.clientId || area!.kind !== 'business') fail(400, 'portal_not_allowed')
    }
    if (input.contactId) await requireContact(tx, projectId, input.contactId)
    const { version, enabled, contactId, ...texts } = input
    const next = { ...texts, ...(contactId === undefined ? {} : { clientContactId: contactId }) }
    const changed = (key: keyof typeof next) => next[key] !== undefined && next[key] !== p[key]
    const reworded = changed('clientObjective') || changed('clientStatus')
    const reassigned = changed('clientContactId')
    const [row] = await tx.update(projects).set({
      ...next,
      // «Com va» and the contact are two drafts: each remembers who last changed it.
      ...(reworded ? { clientInfoBy: actor.userId } : {}),
      ...(reassigned ? { clientContactBy: actor.userId } : {}),
      ...(reworded || reassigned ? { clientInfoRevision: sql`${projects.clientInfoRevision} + 1` } : {}),
      ...(enabled === undefined ? {} : { portalEnabled: enabled }),
      ...(enabled && !p.portalOpenedAt ? { portalOpenedAt: new Date(), portalOpenedBy: actor.userId } : {}),
      version: sql`${projects.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(projects.id, projectId), eq(projects.version, version))).returning({ version: projects.version, portalEnabled: projects.portalEnabled })
    if (!row) fail(409, 'stale')
    if (enabled !== undefined && enabled !== p.portalEnabled) {
      await audit(tx, actor, enabled ? 'portal.enable' : 'portal.disable', 'project', projectId)
    }
    return row!
  })
}

/** Publishes «Com va» alone, without telling anyone. */
export async function publishProjectInfo(actor: Actor, projectId: string, version?: number) {
  await publishOne(actor, projectId, { kind: 'info', id: projectId }, {
    notice: false, staleCode: 'stale',
    async prepare({ project }) { if (version !== undefined && project.version !== version) fail(409, 'stale') },
  })
  const [row] = await getDb().select({ version: projects.version, publishedAt: projects.publishedAt }).from(projects).where(eq(projects.id, projectId))
  return row!
}

/** Shows or hides a milestone at once, without telling anyone. `revision`: the milestone as it was looked at. */
export async function setMilestoneSharing(actor: Actor, projectId: string, milestoneId: string, shared: boolean, revision?: number) {
  await publishOne(actor, projectId, { kind: 'milestone', id: milestoneId, revision }, {
    notice: false, staleCode: 'stale',
    async prepare({ tx }) {
      const [m] = await tx.update(milestones).set({ shareDraft: shared }).where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId))).returning({ id: milestones.id })
      if (!m) notFound()
    },
  })
  return { ok: true as const }
}

/** Prepares showing or hiding a milestone, to go out with the next publication. */
export async function setMilestoneShareDraft(actor: Actor, projectId: string, milestoneId: string, shared: boolean) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  return getDb().transaction(async (tx) => {
    const where = and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId))
    const [m] = await tx.select({ shared: milestones.sharedWithClient }).from(milestones).where(where).for('update')
    if (!m) notFound()
    const change = shared === m!.shared ? null : shared
    await tx.update(milestones).set({ shareDraft: change, shareDraftBy: change === null ? null : actor.userId, updatedAt: new Date() }).where(where)
    return { ok: true as const }
  })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The project is open in the client portal (its name is then visible to the client). Hidden ones read as missing. */
export async function portalOpen(actor: Actor, projectId: string) {
  if (!UUID_RE.test(projectId)) return false
  const [p] = await getDb().select({ open: projects.portalEnabled }).from(projects).where(and(eq(projects.id, projectId), projectVisible(actor)))
  return !!p?.open
}

/** The milestone is shared with the client (shown in the portal). */
export async function milestoneShared(actor: Actor, milestoneId: string) {
  if (!UUID_RE.test(milestoneId)) return false
  const [m] = await getDb().select({ shared: milestones.sharedWithClient }).from(milestones)
    .innerJoin(projects, and(eq(projects.id, milestones.projectId), projectVisible(actor))).where(eq(milestones.id, milestoneId))
  return !!m?.shared
}
