// Project updates for the client portal (v0.3.0, OR-6). Any internal person who sees the project can draft; publishing
// and withdrawing need the publish permission, record author and date, and are audited. Published text is immutable.
import { and, desc, eq, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb } from '../database'
import { projectUpdates, user } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { notifyClientsOnPublish } from './notifications'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { renderMarkdown } from './markdown'
import { requireVisibleProject } from './projects'
import { requirePublisher } from './publishing'

export interface UpdateInput { title?: string | null, body: string }

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

/** The update row, if its project is visible to the actor (404 otherwise). */
async function visibleUpdate(actor: Actor, id: string) {
  const [u] = await getDb().select().from(projectUpdates).where(eq(projectUpdates.id, id))
  if (!u) notFound()
  await requireVisibleProject(actor, u!.projectId)
  return u!
}

export async function createUpdate(actor: Actor, projectId: string, input: UpdateInput, key?: string) {
  requireInternal(actor)
  return onceByKey(actor.userId, key, `updates.create:${projectId}`, async (tx) => {
    await requireVisibleProject(actor, projectId, tx)
    const [u] = await tx.insert(projectUpdates).values({ projectId, title: input.title ?? null, body: input.body, authorId: actor.userId }).returning()
    return u!
  })
}

export async function editUpdate(actor: Actor, id: string, input: Partial<UpdateInput> & { version: number }) {
  requireInternal(actor)
  const current = await visibleUpdate(actor, id)
  if (current.status !== 'draft') fail(409, 'not_draft')
  const { version, ...patch } = input
  const [u] = await getDb().update(projectUpdates).set({ ...patch, version: sql`${projectUpdates.version} + 1`, updatedAt: new Date() })
    .where(and(eq(projectUpdates.id, id), eq(projectUpdates.version, version), eq(projectUpdates.status, 'draft'))).returning()
  if (!u) fail(409, 'stale')
  return u!
}

async function transition(actor: Actor, id: string, version: number, from: 'draft' | 'published', to: 'published' | 'withdrawn') {
  requirePublisher(actor)
  const current = await visibleUpdate(actor, id)
  if (current.status !== from) fail(409, from === 'draft' ? 'not_draft' : 'not_published')
  return getDb().transaction(async (tx) => {
    const now = new Date()
    const [u] = await tx.update(projectUpdates).set({
      status: to, version: sql`${projectUpdates.version} + 1`, updatedAt: now,
      ...(to === 'published' ? { publishedAt: now, publishedBy: actor.userId } : { withdrawnAt: now, withdrawnBy: actor.userId }),
    }).where(and(eq(projectUpdates.id, id), eq(projectUpdates.version, version), eq(projectUpdates.status, from))).returning()
    if (!u) fail(409, 'stale')
    await audit(tx, actor, to === 'published' ? 'update.publish' : 'update.withdraw', 'project_update', id, { projectId: current.projectId })
    if (to === 'published') await notifyClientsOnPublish(tx, current.projectId, { kind: 'update', title: u!.title?.trim() || u!.publishedAt!.toISOString().slice(0, 10), resourceId: id })
    return u!
  })
}

export const publishUpdate = (actor: Actor, id: string, version: number) => transition(actor, id, version, 'draft', 'published')
export const withdrawUpdate = (actor: Actor, id: string, version: number) => transition(actor, id, version, 'published', 'withdrawn')

/** Internal list of a project's updates in every state, newest first. */
export async function listUpdates(actor: Actor, projectId: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const author = alias(user, 'author')
  const publisher = alias(user, 'publisher')
  const rows = await getDb().select({
    id: projectUpdates.id, title: projectUpdates.title, body: projectUpdates.body, status: projectUpdates.status, version: projectUpdates.version,
    authorName: author.name, createdAt: projectUpdates.createdAt, publishedAt: projectUpdates.publishedAt, publishedByName: publisher.name,
    withdrawnAt: projectUpdates.withdrawnAt,
  }).from(projectUpdates).innerJoin(author, eq(author.id, projectUpdates.authorId)).leftJoin(publisher, eq(publisher.id, projectUpdates.publishedBy))
    .where(eq(projectUpdates.projectId, projectId)).orderBy(desc(projectUpdates.createdAt))
  // The same rendering as the portal: a draft reads exactly as the client will see it once published.
  return rows.map(({ body, ...r }) => ({ ...r, body, bodyHtml: renderMarkdown(body) }))
}
