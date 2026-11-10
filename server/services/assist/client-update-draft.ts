// Material for the next client update (agents-actius 04): what happened since the last published update. The
// suggested text only uses what the client can already see in the portal (shared milestones, published versions,
// resolved requests): no hours, amounts, internal tasks or internal comments. Done tasks come apart, as internal
// context for the team to check. Saving the draft is direct (createUpdate); publishing it needs a proposal.
import { and, asc, desc, eq, gt, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { clientRequests, deliverableVersions, deliverables, milestones, projectUpdates, tasks } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail } from '../errors'
import { requireVisibleProject } from '../projects'
import { getSettings } from '../settings'
import { toZoned } from '../../../shared/utils/tz'

export async function clientUpdateDraft(actor: Actor, projectId: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  const project = await requireVisibleProject(actor, projectId)
  const { timezone } = await getSettings()
  const [last] = await db.select({ id: projectUpdates.id, title: projectUpdates.title, publishedAt: projectUpdates.publishedAt }).from(projectUpdates)
    .where(and(eq(projectUpdates.projectId, projectId), eq(projectUpdates.status, 'published'))).orderBy(desc(projectUpdates.publishedAt)).limit(1)
  const since = last?.publishedAt ?? project.createdAt

  const [shared, versions, resolved, done] = await Promise.all([
    db.select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate }).from(milestones)
      .where(and(eq(milestones.projectId, projectId), eq(milestones.sharedWithClient, true), eq(milestones.status, 'done'), gt(milestones.updatedAt, since)))
      .orderBy(asc(milestones.position), asc(milestones.title)),
    db.select({ id: deliverableVersions.id, deliverableId: deliverables.id, deliverable: deliverables.title, number: deliverableVersions.number, publishedAt: deliverableVersions.publishedAt })
      .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
      .where(and(eq(deliverables.projectId, projectId), eq(deliverableVersions.status, 'published'), gt(deliverableVersions.publishedAt, since)))
      .orderBy(asc(deliverableVersions.publishedAt)),
    db.select({ id: clientRequests.id, title: clientRequests.title, kind: clientRequests.kind, closedAt: clientRequests.closedAt }).from(clientRequests)
      .where(and(eq(clientRequests.projectId, projectId), eq(clientRequests.status, 'resolved'), gt(clientRequests.closedAt, since)))
      .orderBy(asc(clientRequests.closedAt)),
    db.select({ id: tasks.id, title: tasks.title }).from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.status, 'done'), gt(tasks.updatedAt, since))).orderBy(asc(tasks.title)).limit(100),
  ])
  const [openReq] = await db.select({ n: sql<number>`count(*)::int` }).from(clientRequests)
    .where(and(eq(clientRequests.projectId, projectId), sql`${clientRequests.status} in ('new', 'in_progress')`))

  const lines = [
    ...shared.map(m => `- Fita assolida: ${m.title}`),
    ...versions.map(v => `- Nova versió per revisar: ${v.deliverable} v${v.number}`),
    ...resolved.map(r => `- Sol·licitud resolta: ${r.title}`),
  ]
  return {
    projectId, projectName: project.name, hasClient: !!project.clientId, portalEnabled: project.portalEnabled,
    lastPublished: last ? { id: last.id, title: last.title, publishedAt: last.publishedAt! } : null,
    since,
    clientVisible: { milestones: shared, versions, resolvedRequests: resolved, openRequests: openReq!.n },
    internalContext: { tasksDone: done },
    suggested: {
      title: `Actualització ${toZoned(new Date(), timezone).date}`,
      body: lines.length ? lines.join('\n') : '',
    },
    next: { save: 'createUpdate', publish: 'publishUpdate (outward: propose it with createProposal)' },
  }
}
