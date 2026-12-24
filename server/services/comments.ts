// Comments on deliverables (v0.3.0, OR-8), internal side. Two audiences that never mix: `internal` (team only) and
// `client` (the portal thread). Writing to the client thread exposes text to the client: publish permission.
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { comments, deliverables, projects, user } from '../database/schema'
import { requirePublisher, type Actor } from './access/actor'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { notifyFileReplyToClient } from './notifications'
import { sharedFile } from './portal/access'
import { recordDelivery } from './portal/deliveries'
import { requireVisibleProject } from './projects'

async function visibleDeliverable(actor: Actor, id: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const [d] = await getDb().select({ projectId: deliverables.projectId }).from(deliverables).where(eq(deliverables.id, id))
  if (!d) notFound()
  await requireVisibleProject(actor, d!.projectId)
  return d!.projectId
}

export async function listComments(actor: Actor, deliverableId: string, audience?: 'internal' | 'client') {
  await visibleDeliverable(actor, deliverableId)
  return getDb().select({
    id: comments.id, audience: comments.audience, body: comments.body, createdAt: comments.createdAt,
    authorName: user.name, fromClient: sql<boolean>`${user.role} = 'client'`,
  }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'deliverable'), eq(comments.resourceId, deliverableId), audience ? eq(comments.audience, audience) : undefined))
    .orderBy(asc(comments.createdAt), asc(comments.id))
}

export async function createComment(actor: Actor, deliverableId: string, input: { audience: 'internal' | 'client', body: string }, key?: string) {
  const projectId = await visibleDeliverable(actor, deliverableId)
  if (input.audience === 'client') requirePublisher(actor)
  return onceByKey(actor.userId, key, `comments.create:${deliverableId}`, async (tx) => {
    // Takes turns with archiving and restoring the file: whether the client sees it is asked once, for good.
    if (input.audience === 'client') await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('share')
    const [row] = await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: deliverableId, audience: input.audience, authorId: actor.userId, body: input.body }).returning()
    if (input.audience === 'client') {
      const [shared] = await tx.select({ projectId: deliverables.projectId }).from(deliverables).where(and(eq(deliverables.id, deliverableId), sharedFile()))
      const readers = await recordDelivery(tx, row!.id, shared?.projectId)
      await notifyFileReplyToClient(tx, deliverableId, row!.id, readers)
    }
    return row!
  })
}
