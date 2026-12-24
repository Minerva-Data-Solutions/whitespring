// Client documents, internal side (v0.6.0, portal-client 03): what clients uploaded to a project, with review state,
// the antivirus verdict, linked tasks and archive. Anyone who sees the project may review, link or archive.
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb, type Tx } from '../database'
import { clientAskAnswers, clientDocumentTasks, clientDocuments, clientRequests, files, tasks, user } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { sentDocument, takenBack } from './portal/sent'
import { requireVisibleProject } from './projects'

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

const reviewer = alias(user, 'reviewer')

export async function listClientDocuments(actor: Actor, projectId: string, f: { archived?: boolean } = {}) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const db = getDb()
  const rows = await db.select({
    id: clientDocuments.id, fileId: files.id, name: files.originalName, size: files.sizeBytes, type: files.mimeType, scanStatus: files.scanStatus,
    uploadedByName: user.name, createdAt: clientDocuments.createdAt, reviewStatus: clientDocuments.reviewStatus, reviewedByName: reviewer.name,
    reviewedAt: clientDocuments.reviewedAt, archivedAt: clientDocuments.archivedAt, withdrawn: takenBack(), requestId: clientDocuments.requestId, requestTitle: clientRequests.title,
  }).from(clientDocuments)
    .innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
    .innerJoin(user, eq(user.id, clientDocuments.uploadedBy)).leftJoin(reviewer, eq(reviewer.id, clientDocuments.reviewedBy))
    .leftJoin(clientRequests, eq(clientRequests.id, clientDocuments.requestId))
    .where(and(eq(clientDocuments.projectId, projectId), sentDocument(), f.archived ? undefined : isNull(clientDocuments.archivedAt)))
    .orderBy(desc(clientDocuments.createdAt))
  const links = rows.length
    ? await db.select({ documentId: clientDocumentTasks.documentId, id: tasks.id, title: tasks.title }).from(clientDocumentTasks)
      .innerJoin(tasks, eq(tasks.id, clientDocumentTasks.taskId)).where(inArray(clientDocumentTasks.documentId, rows.map(r => r.id))).orderBy(asc(clientDocumentTasks.createdAt))
    : []
  return rows.map(r => ({ ...r, tasks: links.filter(l => l.documentId === r.id).map(({ documentId: _d, ...t }) => t) }))
}

async function requireDocument(actor: Actor, id: string) {
  requireInternal(actor)
  const [d] = await getDb().select().from(clientDocuments).where(and(eq(clientDocuments.id, id), sentDocument()))
  if (!d) notFound()
  await requireVisibleProject(actor, d!.projectId).catch(() => notFound())
  return d!
}

export async function reviewClientDocument(actor: Actor, id: string) {
  const d = await requireDocument(actor, id)
  if (d.reviewStatus === 'reviewed') return { ok: true as const }
  await getDb().transaction(async (tx) => {
    await lockKept(tx, d)
    // The response's last file looked at means it all is (B16).
    const mine = { reviewedBy: actor.userId, reviewedAt: new Date(), updatedAt: new Date() }
    await tx.update(clientDocuments).set({ ...mine, reviewStatus: 'reviewed' }).where(eq(clientDocuments.id, id))
    if (d.askAnswerId) await tx.update(clientAskAnswers).set(mine).where(and(eq(clientAskAnswers.id, d.askAnswerId), isNull(clientAskAnswers.reviewedAt),
      sql`not exists (select 1 from ${clientDocuments} where ${clientDocuments.askAnswerId} = ${clientAskAnswers.id} and ${clientDocuments.reviewStatus} = 'pending' and ${clientDocuments.archivedAt} is null)`))
    await audit(tx, actor, 'client_document.review', 'client_document', id, { projectId: d.projectId })
  })
  return { ok: true as const }
}

/**
 * Inside a transaction, before changing what the client sees of a document: the response first (the client taking it
 * back locks it too), then the document; refused if the client has taken it back.
 */
async function lockKept(tx: Tx, d: { id: string, askAnswerId: string | null }) {
  if (d.askAnswerId) await tx.select({ id: clientAskAnswers.id }).from(clientAskAnswers).where(eq(clientAskAnswers.id, d.askAnswerId)).for('update')
  await tx.select({ id: clientDocuments.id }).from(clientDocuments).where(eq(clientDocuments.id, d.id)).for('update')
  const [gone] = await tx.select({ id: clientDocuments.id }).from(clientDocuments).where(and(eq(clientDocuments.id, d.id), takenBack()))
  if (gone) fail(409, 'file_withdrawn')
}

/** Archive (it leaves the portal; kept) or bring back. */
export async function archiveClientDocument(actor: Actor, id: string, archived: boolean) {
  const d = await requireDocument(actor, id)
  await getDb().transaction(async (tx) => {
    await lockKept(tx, d)
    await tx.update(clientDocuments).set(archived ? { archivedAt: new Date(), archivedBy: actor.userId, updatedAt: new Date() } : { archivedAt: null, archivedBy: null, updatedAt: new Date() })
      .where(eq(clientDocuments.id, id))
    await audit(tx, actor, archived ? 'client_document.archive' : 'client_document.unarchive', 'client_document', id, { projectId: d.projectId })
  })
  return { ok: true as const }
}

export async function linkDocumentTask(actor: Actor, id: string, taskId: string) {
  const d = await requireDocument(actor, id)
  const [t] = await getDb().select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, taskId))
  if (!t || t.projectId !== d.projectId) fail(400, 'invalid_relation')
  await getDb().transaction(async (tx) => {
    await tx.insert(clientDocumentTasks).values({ documentId: id, taskId, createdBy: actor.userId }).onConflictDoNothing()
    await audit(tx, actor, 'client_document.task_link', 'client_document', id, { taskId })
  })
  return { ok: true as const }
}

export async function unlinkDocumentTask(actor: Actor, id: string, taskId: string) {
  await requireDocument(actor, id)
  const gone = await getDb().delete(clientDocumentTasks).where(and(eq(clientDocumentTasks.documentId, id), eq(clientDocumentTasks.taskId, taskId))).returning()
  if (!gone.length) notFound()
  return { ok: true as const }
}
