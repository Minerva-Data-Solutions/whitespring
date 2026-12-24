// Reminding the client of something published and still waiting for them (v0.48.0, client-portal B17): an ask or a
// version that asks for approval. At most once a day each, counted under the element's row lock.
import { and, desc, eq } from 'drizzle-orm'
import { toZoned } from '../../../shared/utils/tz'
import { getDb, type Tx } from '../../database'
import { clientAskAnswers, clientAsks, deliverableVersions, deliverables, projects, versionDecisions } from '../../database/schema'
import { requirePublisher, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { notifyPortalReminder } from '../notifications'
import { requireVisibleProject } from '../projects'
import { getSettings } from '../settings'
import { portalRecipients, portalState } from './readers'

export type Remindable = 'ask' | 'version'

/** The element, locked, with where the client finds it. It fails unless the client can still act on it. */
const waiting: Record<Remindable, (tx: Tx, id: string) => Promise<{ projectId: string, title: string, path: (projectId: string) => string, lastRemindedAt: Date | null, check: () => Promise<void> }>> = {
  async ask(tx, id) {
    const [a] = await tx.select().from(clientAsks).where(eq(clientAsks.id, id)).for('update')
    if (!a) notFound()
    return {
      projectId: a!.projectId, title: a!.title, lastRemindedAt: a!.lastRemindedAt, path: projectId => `/portal/projects/${projectId}`,
      async check() {
        if (a!.status !== 'published') fail(409, 'not_published')
        const answered = await tx.select({ sentAt: clientAskAnswers.submittedAt, withdrawnAt: clientAskAnswers.withdrawnAt }).from(clientAskAnswers).where(eq(clientAskAnswers.askId, id))
        if (answered.some(x => x.sentAt && !x.withdrawnAt)) fail(409, 'ask_closed')
      },
    }
  },
  async version(tx, id) {
    const [row] = await tx.select({ v: deliverableVersions, projectId: deliverables.projectId, title: deliverables.title, archivedAt: deliverables.archivedAt })
      .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
      .where(eq(deliverableVersions.id, id)).for('update', { of: deliverableVersions })
    if (!row) notFound()
    const { v, projectId, title, archivedAt } = row!
    return {
      projectId, title, lastRemindedAt: v.lastRemindedAt, path: p => `/portal/projects/${p}/files/${v.deliverableId}`,
      async check() {
        if (v.status !== 'published' || archivedAt) fail(409, 'not_published')
        const [latest] = await tx.select({ id: deliverableVersions.id }).from(deliverableVersions)
          .where(and(eq(deliverableVersions.deliverableId, v.deliverableId), eq(deliverableVersions.status, 'published'))).orderBy(desc(deliverableVersions.number)).limit(1)
        if (latest!.id !== id) fail(409, 'not_latest_version')
        if (!v.approvalRequested) fail(409, 'approval_not_requested')
        const [decided] = await tx.select({ id: versionDecisions.id }).from(versionDecisions).where(eq(versionDecisions.versionId, id)).limit(1)
        if (decided) fail(409, 'ask_closed')
      },
    }
  },
}

const table = { ask: clientAsks, version: deliverableVersions } as const
const resourceType = { ask: 'client_ask', version: 'deliverable_version' } as const

/** Sends the reminder to everyone who can see the project now and says who that was; with nobody to tell, nothing is recorded. */
export async function remindClient(actor: Actor, kind: Remindable, id: string) {
  requirePublisher(actor)
  return getDb().transaction(async (tx) => {
    const element = await waiting[kind](tx, id)
    await requireVisibleProject(actor, element.projectId, tx).catch(() => notFound())
    await element.check()
    const [project] = await tx.select().from(projects).where(eq(projects.id, element.projectId))
    if (project!.status === 'completed' || project!.status === 'archived') fail(409, 'project_closed')
    if (portalState(project!) === 'paused') fail(409, 'portal_paused')
    const { timezone } = await getSettings(tx)
    const now = new Date()
    const day = toZoned(now, timezone).date
    if (element.lastRemindedAt && toZoned(element.lastRemindedAt, timezone).date === day) fail(409, 'reminded_today')
    const readers = await portalRecipients(tx, project!.id)
    if (!readers.length) fail(409, 'no_readers')
    await tx.update(table[kind]).set({ lastRemindedAt: now, lastRemindedBy: actor.userId }).where(eq(table[kind].id, id))
    await notifyPortalReminder(tx, { resourceType: resourceType[kind], resourceId: id, title: element.title, path: element.path(project!.id), day, projectId: project!.id, project: project!.name }, readers)
    await audit(tx, actor, 'portal.remind', resourceType[kind], id, { projectId: project!.id, readers: readers.length })
    return { readers: readers.map(r => r.name), lastRemindedAt: now }
  })
}
