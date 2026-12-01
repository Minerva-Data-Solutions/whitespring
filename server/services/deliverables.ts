// Deliverables, numbered versions and their files (v0.3.0, OR-7). Internal people who see the project create them;
// publishing and withdrawing a version needs the publish permission, is audited and never touches other versions.
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientDocuments, comments, deliverableVersions, deliverables, files, plannedProjects, user, versionDecisions } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { notifyClientsOnPublish } from './notifications'
import { fail, notFound } from './errors'
import { discard, filePath, storeFile, type StoredFile } from './files'
import { decisionsOf } from './portal'
import { requireVisibleProject } from './projects'
import { requirePublisher } from './publishing'

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

async function visibleDeliverable(actor: Actor, id: string) {
  const [d] = await getDb().select().from(deliverables).where(eq(deliverables.id, id))
  if (!d) notFound()
  await requireVisibleProject(actor, d!.projectId)
  return d!
}

export async function createDeliverable(actor: Actor, projectId: string, input: { title: string, description?: string | null }) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  return db.transaction(async (tx) => {
    const [d] = await tx.insert(deliverables).values({ projectId, title: input.title, description: input.description ?? null, createdBy: actor.userId }).returning()
    await audit(tx, actor, 'deliverable.create', 'deliverable', d!.id, { projectId })
    return d!
  })
}

export async function updateDeliverable(actor: Actor, id: string, patch: { title?: string, description?: string | null, archived?: boolean }) {
  requireInternal(actor)
  await visibleDeliverable(actor, id)
  const { archived, ...fields } = patch
  const [d] = await getDb().update(deliverables).set({ ...fields, ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }), updatedAt: new Date() })
    .where(eq(deliverables.id, id)).returning()
  return d!
}

export interface VersionInput { note?: string | null, file?: { data: Buffer, name: string }, stored?: StoredFile }

/** A new draft version (next number). The file is written first and removed again if the database write fails. */
/** Checks before reading an upload: who may add a version, and to which deliverable (so no bytes are stored for nothing). */
export async function assertCanAddVersion(actor: Actor, deliverableId: string) {
  requireInternal(actor)
  const d = await visibleDeliverable(actor, deliverableId)
  if (d.archivedAt) fail(409, 'deliverable_archived')
}

/** `stored`: a file already streamed to disk by the upload handler; it is removed again if anything fails here. */
export async function addVersion(actor: Actor, deliverableId: string, input: VersionInput) {
  let stored: StoredFile | undefined = input.stored
  try {
    await assertCanAddVersion(actor, deliverableId)
    if (!input.file && !stored && !input.note?.trim()) fail(400, 'version_empty')
    if (input.file) stored = await storeFile(input.file.data, input.file.name, { actor })
  }
  catch (err) {
    if (input.stored) await discard(input.stored.storageKey)
    throw err
  }
  try {
    return await getDb().transaction(async (tx) => {
      // Serialise numbering per deliverable.
      await tx.execute(sql`select 1 from ${deliverables} where ${deliverables.id} = ${deliverableId} for update`)
      const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${deliverableVersions.number}), 0) + 1` }).from(deliverableVersions)
        .where(eq(deliverableVersions.deliverableId, deliverableId)) as [{ next: number }]
      const [v] = await tx.insert(deliverableVersions).values({ deliverableId, number: next, note: input.note?.trim() || null, authorId: actor.userId }).returning()
      if (stored) await tx.insert(files).values({ ...stored, ownerType: 'deliverable_version', ownerId: v!.id, createdBy: actor.userId })
      await audit(tx, actor, 'deliverable_version.create', 'deliverable_version', v!.id, { deliverableId, number: next, file: stored ? { type: stored.mimeType, size: stored.sizeBytes, scan: stored.scanStatus } : null })
      return v!
    })
  }
  catch (err) {
    if (stored) await discard(stored.storageKey)
    throw err
  }
}

async function transition(actor: Actor, versionId: string, from: 'draft' | 'published', to: 'published' | 'withdrawn') {
  requirePublisher(actor)
  const [v] = await getDb().select().from(deliverableVersions).where(eq(deliverableVersions.id, versionId))
  if (!v) notFound()
  await visibleDeliverable(actor, v!.deliverableId)
  return getDb().transaction(async (tx) => {
    const now = new Date()
    const [u] = await tx.update(deliverableVersions).set({
      status: to, updatedAt: now,
      ...(to === 'published' ? { publishedAt: now, publishedBy: actor.userId } : { withdrawnAt: now, withdrawnBy: actor.userId }),
    }).where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, from))).returning()
    if (!u) fail(409, from === 'draft' ? 'not_draft' : 'not_published')
    await audit(tx, actor, to === 'published' ? 'deliverable_version.publish' : 'deliverable_version.withdraw', 'deliverable_version', versionId, { deliverableId: v!.deliverableId })
    if (to === 'published') {
      const [d] = await tx.select({ projectId: deliverables.projectId, title: deliverables.title }).from(deliverables).where(eq(deliverables.id, v!.deliverableId))
      await notifyClientsOnPublish(tx, d!.projectId, { kind: 'version', title: `${d!.title} (v${u!.number})`, resourceId: versionId })
    }
    return u!
  })
}

export const publishVersion = (actor: Actor, versionId: string) => transition(actor, versionId, 'draft', 'published')
export const withdrawVersion = (actor: Actor, versionId: string) => transition(actor, versionId, 'published', 'withdrawn')

/** Internal view: every deliverable of the project with its versions (newest first) and file metadata. */
export async function listDeliverables(actor: Actor, projectId: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  const ds = await db.select().from(deliverables).where(eq(deliverables.projectId, projectId)).orderBy(desc(deliverables.createdAt))
  if (!ds.length) return []
  const vs = await db.select({
    id: deliverableVersions.id, deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number, note: deliverableVersions.note,
    status: deliverableVersions.status, authorName: user.name, createdAt: deliverableVersions.createdAt, publishedAt: deliverableVersions.publishedAt, withdrawnAt: deliverableVersions.withdrawnAt,
  }).from(deliverableVersions).innerJoin(user, eq(user.id, deliverableVersions.authorId))
    .where(inArray(deliverableVersions.deliverableId, ds.map(d => d.id))).orderBy(desc(deliverableVersions.number))
  const fs = vs.length
    ? await db.select({ id: files.id, ownerId: files.ownerId, name: files.originalName, type: files.mimeType, size: files.sizeBytes }).from(files)
      .where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, vs.map(v => v.id))))
    : []
  const decided = await decisionsOf(vs.filter(v => v.status !== 'draft').map(v => v.id))
  return ds.map(d => ({
    id: d.id, title: d.title, description: d.description, archivedAt: d.archivedAt, createdAt: d.createdAt,
    versions: vs.filter(v => v.deliverableId === d.id).map(({ deliverableId: _d, ...v }) => {
      const f = fs.find(x => x.ownerId === v.id)
      const decision = v.status === 'draft' ? null : decided.get(v.id) ?? { state: 'pending' as const, decidedAt: null, decidedByName: null }
      return { ...v, file: f ? { id: f.id, name: f.name, type: f.type, size: f.size } : null, decision }
    }),
  }))
}

/** Every client decision on a deliverable's versions, newest first, with the comment written with it. */
export async function listDecisions(actor: Actor, deliverableId: string) {
  requireInternal(actor)
  await visibleDeliverable(actor, deliverableId)
  return getDb().select({
    id: versionDecisions.id, versionId: versionDecisions.versionId, number: deliverableVersions.number, decision: versionDecisions.decision,
    decidedAt: versionDecisions.decidedAt, decidedByName: user.name, comment: comments.body,
  }).from(versionDecisions).innerJoin(deliverableVersions, eq(deliverableVersions.id, versionDecisions.versionId))
    .innerJoin(user, eq(user.id, versionDecisions.decidedBy)).leftJoin(comments, eq(comments.id, versionDecisions.commentId))
    .where(eq(deliverableVersions.deliverableId, deliverableId)).orderBy(desc(versionDecisions.decidedAt), desc(versionDecisions.id))
}

/** Internal download: the file of a version or client document whose project the actor can see, or of a planned project (404 otherwise). */
export async function internalFile(actor: Actor, fileId: string) {
  requireInternal(actor)
  const db = getDb()
  const [f] = await db.select().from(files).where(eq(files.id, fileId))
  if (!f) notFound()
  if (f!.ownerType === 'client_document') {
    // A client's upload: whoever sees the project (archived ones included, they are kept).
    const [d] = await db.select({ projectId: clientDocuments.projectId }).from(clientDocuments).where(eq(clientDocuments.id, f!.ownerId))
    if (!d) notFound()
    await requireVisibleProject(actor, d!.projectId).catch(() => notFound())
  }
  else if (f!.ownerType === 'planned_project') {
    // A proposal document (accounting-invoicing OR-10): whoever sees planned projects (the whole internal team).
    const [p] = await db.select({ id: plannedProjects.id }).from(plannedProjects).where(eq(plannedProjects.id, f!.ownerId))
    if (!p) notFound()
  }
  else {
    const [v] = await db.select({ deliverableId: deliverableVersions.deliverableId }).from(deliverableVersions).where(eq(deliverableVersions.id, f!.ownerId))
    if (!v) notFound()
    await visibleDeliverable(actor, v!.deliverableId).catch(() => notFound())
  }
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

/** A version of this deliverable reached the portal (its title and state are then visible to the client). */
export async function hasPublishedVersion(deliverableId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(deliverableId)) return false
  const [v] = await getDb().select({ id: deliverableVersions.id }).from(deliverableVersions)
    .where(and(eq(deliverableVersions.deliverableId, deliverableId), eq(deliverableVersions.status, 'published'))).limit(1)
  return !!v
}
