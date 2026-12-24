// The ONLY read path of the client portal (v0.3.0). Every response is an explicit projection built here: never a
// database row, never an internal field (tasks, hours, amounts, costs, notes, internal ids, drafts). Anything the
// client may not see answers the same 404 as something that does not exist.
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb, type DbOrTx } from '../../database'
import { clientDocuments, clientRequests, comments, deliverableVersions, deliverables, files, projectUpdates, projects, user, versionDecisions } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { assertDiskSpace, discard, filePath, MAX_FILE_BYTES, storeStream, type StoredFile } from '../files'
import { assertCanUpload } from '../client-quota'
import type { Readable } from 'node:stream'
import { onceByKey } from '../idempotency'
import { getNotificationPreferences, listNotifications, markRead, notifyClientComment, notifyClientFiles, notifyRequestEvent, notifyVersionDecision, setNotificationPreference, unreadConversations, unreadNotifications, type NotificationKind } from '../notifications'
import { renderMarkdown } from '../markdown'
import { fromMyAccount, grantOf, isClosed, lockOpenProject, portalVisible, requireOpenProject, visibleFileOr404, visibleProjectOr404, visibleRequestOr404, type Grant, type Reader } from './access'
import { withdrawAnswerFile } from './asks'
import { recordClientFile } from './client-files'
import { outwardTitle, titleFrom, writer } from './conversations'
import { answerLooked, sentDocument, takenBack } from './sent'
import { decisionsOf, versionFiles, type DecisionState } from './versions'
import { seenVersion, type View } from './view'
import { viewableAs } from '../../../shared/utils/viewable'
import type { RequestKind } from '../client-requests'
import { emitEvent } from '../automations/events'

// Portal routes import this module only.
export { portalAsks, portalOpenAnswer, portalSubmitAnswer, portalUploadAskFile, portalWithdrawAnswer } from './asks'
export { portalFilesArchive } from './archive'
export { portalComments, portalConversations, portalReadConversation } from './conversations'
export { portalHome, portalProject, portalProjects } from './home'

/** Published updates of a project shared with me, newest first. Drafts and withdrawn ones do not exist here. */
export async function portalUpdates(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return updatesOf(getDb(), projectId, 'live')
}

export async function updatesOf(db: DbOrTx, projectId: string, view: View) {
  const now = new Date()
  const rows = await db.select({ id: projectUpdates.id, title: projectUpdates.title, body: projectUpdates.body, publishedAt: projectUpdates.publishedAt })
    .from(projectUpdates).where(and(eq(projectUpdates.projectId, projectId), inArray(projectUpdates.status, view === 'live' ? ['published'] : ['published', 'draft'])))
    .orderBy(sql`${projectUpdates.publishedAt} desc nulls first`, desc(projectUpdates.createdAt))
  return rows.map(r => ({ id: r.id, title: r.title, bodyHtml: renderMarkdown(r.body), publishedAt: r.publishedAt ?? now }))
}

/** Deliverables with at least one published version; only published versions, newest first. No drafts, no authors. */
export async function portalDeliverables(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return deliverablesOf(getDb(), projectId, actor.userId, 'live')
}

export async function deliverablesOf(db: DbOrTx, projectId: string, userId: string, view: View) {
  const now = new Date()
  const [proj] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  const rows = await db.select({
    deliverableId: deliverables.id, title: deliverables.title, id: deliverableVersions.id, number: deliverableVersions.number,
    note: deliverableVersions.note, url: deliverableVersions.url, approvalRequested: deliverableVersions.approvalRequested,
    dueDate: deliverableVersions.dueDate, publishedAt: deliverableVersions.publishedAt,
  }).from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverables.projectId, projectId), isNull(deliverables.archivedAt), seenVersion(view)))
    .orderBy(asc(deliverables.title), desc(deliverableVersions.number))
  const attached = await versionFiles(db, rows.map(r => r.id))
  const decided = await decisionsOf(db, rows.map(r => r.id))
  const out: { id: string, title: string, versions: PortalVersion[] }[] = []
  for (const r of rows) {
    let d = out.find(x => x.id === r.deliverableId)
    if (!d) out.push(d = { id: r.deliverableId, title: r.title, versions: [] })
    const f = attached.get(r.id)
    const file = f ? { name: f.name, size: f.size, type: f.type } : null
    const answer = decided.get(r.id)
    // Rows are newest first per deliverable: only the latest published version can be decided, and only while open.
    const latest = d.versions.length === 0
    d.versions.push({
      id: r.id, number: r.number, noteHtml: r.note ? renderMarkdown(r.note) : null, publishedAt: r.publishedAt ?? now,
      file, url: r.url, view: file ? viewableAs(file) : null, approvalRequested: r.approvalRequested, dueDate: r.dueDate,
      decision: answer
        ? { state: answer.state, decidedAt: answer.decidedAt, decidedByName: answer.decidedByName, mine: answer.decidedBy === userId }
        : { state: 'pending', decidedAt: null, decidedByName: null, mine: false },
      canDecide: latest && !proj?.closed && r.approvalRequested,
    })
  }
  return out
}

interface PortalVersion {
  id: string
  number: number
  noteHtml: string | null
  publishedAt: Date
  file: { name: string, size: number, type: string } | null
  /** The website this version is, when it is not a file. */
  url: string | null
  /** How the file can be looked at on screen; null = download only. */
  view: 'image' | 'pdf' | null
  approvalRequested: boolean
  dueDate: string | null
  decision: { state: DecisionState, decidedAt: Date | null, decidedByName: string | null, mine: boolean }
  canDecide: boolean
}

/** What is new on a project: published updates and published versions together, newest first (client-portal OR-4). */
export async function portalNews(actor: Actor, projectId: string) {
  const [updates, published] = await Promise.all([portalUpdates(actor, projectId), portalDeliverables(actor, projectId)])
  return newsOf(updates, published)
}

export function newsOf(updates: Awaited<ReturnType<typeof updatesOf>>, published: Awaited<ReturnType<typeof deliverablesOf>>) {
  return [
    ...updates.map(u => ({ kind: 'update' as const, ...u })),
    ...published.flatMap(d => d.versions.map((v, i) => ({
      kind: 'version' as const, id: v.id, deliverableId: d.id, title: d.title, number: v.number, bodyHtml: v.noteHtml, publishedAt: v.publishedAt, latest: i === 0,
    }))),
  ].sort((a, b) => +b.publishedAt - +a.publishedAt)
}

/** The file of a published version of a project shared with me; anything else is the same 404. */
export async function portalVersionFile(actor: Actor, versionId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [v] = await db.select({ projectId: deliverables.projectId }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, 'published'), isNull(deliverables.archivedAt)))
  if (!v) notFound()
  await visibleProjectOr404(a, v!.projectId)
  const [f] = await db.select().from(files).where(and(eq(files.ownerType, 'deliverable_version'), eq(files.ownerId, versionId)))
  if (!f) notFound()
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

/** A client comment always goes to the client audience. */
export async function portalComment(actor: Actor, deliverableId: string, input: { body: string }, key?: string) {
  const projectId = await visibleFileOr404(await grantOf(actor), deliverableId)
  return onceByKey(actor.userId, key, `portal.comment:${deliverableId}`, async (tx) => {
    await visibleFileOr404(await lockOpenProject(tx, actor, projectId), deliverableId, tx)
    const [c] = await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: deliverableId, audience: 'client', authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, createdAt: comments.createdAt })
    const [d] = await tx.select({ projectId: deliverables.projectId, title: deliverables.title }).from(deliverables).where(eq(deliverables.id, deliverableId))
    await emitEvent(tx, actor, 'client_comment.created', d!.projectId, { resourceType: 'deliverable', resourceId: deliverableId, resourceTitle: d!.title, commentId: c!.id })
    await notifyClientComment(tx, deliverableId, actor.userId)
    return c!
  })
}

/** A published version of a file still on the portal, with what deciding on it depends on. */
const publishedVersion = (db: DbOrTx, versionId: string) =>
  db.select({ deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number, approvalRequested: deliverableVersions.approvalRequested, projectId: deliverables.projectId, title: deliverables.title })
    .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, 'published'), isNull(deliverables.archivedAt)))

/**
 * Approve or request changes on the latest published version of a deliverable shared with me (portal-client 01).
 * One state per version (the latest decision); every decision is kept. Requesting changes needs a comment, which is
 * written to the deliverable's client thread so the team sees it where it already talks to the client. Not a legal
 * signature.
 */
export async function portalDecide(actor: Actor, versionId: string, input: { decision: 'approved' | 'changes_requested', comment?: string | null }, key?: string) {
  const a = await grantOf(actor)
  const [found] = await publishedVersion(getDb(), versionId)
  if (!found) notFound()
  await visibleProjectOr404(a, found!.projectId)
  const comment = input.comment?.trim() || null
  if (input.decision === 'changes_requested' && !comment) fail(400, 'comment_required')
  return onceByKey(actor.userId, key, `portal.decide:${versionId}`, async (tx) => {
    // Judged under the lock publishing takes, so the version decided is still the one the client sees.
    await lockOpenProject(tx, actor, found!.projectId)
    const [v] = await publishedVersion(tx, versionId)
    if (!v) notFound()
    const [latest] = await tx.select({ id: deliverableVersions.id }).from(deliverableVersions)
      .where(and(eq(deliverableVersions.deliverableId, v!.deliverableId), eq(deliverableVersions.status, 'published')))
      .orderBy(desc(deliverableVersions.number)).limit(1)
    if (latest?.id !== versionId) fail(409, 'not_latest_version')
    if (!v!.approvalRequested) fail(409, 'approval_not_requested')
    const [c] = comment
      ? await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: v!.deliverableId, audience: 'client', authorId: actor.userId, body: comment }).returning({ id: comments.id })
      : [undefined]
    const [d] = await tx.insert(versionDecisions).values({ versionId, decision: input.decision, commentId: c?.id ?? null, decidedBy: actor.userId })
      .returning({ id: versionDecisions.id, decidedAt: versionDecisions.decidedAt })
    await audit(tx, actor, 'deliverable_version.decision', 'deliverable_version', versionId, { decision: input.decision, deliverableId: v!.deliverableId, withComment: !!c })
    // The comment written with a decision travels as part of the decision, not as a separate client comment event.
    await emitEvent(tx, actor, `deliverable.version.${input.decision}`, v!.projectId, { deliverableId: v!.deliverableId, deliverableTitle: v!.title, versionId, versionNumber: v!.number })
    await notifyVersionDecision(tx, versionId, input.decision, d!.id, actor.userId)
    return { id: d!.id, versionId, decision: input.decision, decidedAt: d!.decidedAt }
  })
}

// ---- client requests (portal-client 02) ---------------------------------------------------------------------------

const requestProjection = {
  id: clientRequests.id, kind: clientRequests.kind, title: clientRequests.title, status: clientRequests.status,
  createdByName: user.name, createdAt: clientRequests.createdAt, updatedAt: clientRequests.updatedAt, closedReason: clientRequests.closedReason,
}

/** Requests of a project shared with me (every user of the account who sees it). Never tasks or internal notes. */
export async function portalRequests(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return getDb().select(requestProjection).from(clientRequests).innerJoin(user, eq(user.id, clientRequests.createdBy))
    .where(and(eq(clientRequests.projectId, projectId), fromMyAccount(a, clientRequests.createdBy)))
    .orderBy(sql`${clientRequests.status} in ('resolved', 'discarded')`, desc(clientRequests.updatedAt))
}

/** One request with its client thread only (sanitised HTML; team members by name). */
export async function portalRequest(actor: Actor, id: string) {
  const a = await grantOf(actor)
  await visibleRequestOr404(a, id)
  return requestOf(getDb(), id, a)
}

/** A request already authorised, with its client thread only. */
export async function requestOf(db: DbOrTx, id: string, a: Reader) {
  const earlier = alias(clientRequests, 'earlier')
  const [r] = await db.select({
    ...requestProjection, body: clientRequests.body, projectId: clientRequests.projectId, follows: { id: earlier.id, title: earlier.title },
    authorId: clientRequests.createdBy, authorRole: user.role,
  })
    .from(clientRequests).innerJoin(user, eq(user.id, clientRequests.createdBy))
    .leftJoin(earlier, eq(earlier.id, clientRequests.followsId)).where(eq(clientRequests.id, id))
  const [proj] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, r!.projectId))
  const thread = await db.select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorId: comments.authorId, authorName: user.name, authorRole: user.role })
    .from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'client_request'), eq(comments.resourceId, id), eq(comments.audience, 'client'), fromMyAccount(a, comments.authorId)))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  const { body, authorId, authorRole, ...rest } = r!
  const { fromTeam, mine } = writer(a.userId, { authorId, authorName: rest.createdByName, authorRole })
  const attachments = (await documentsOf(a, { requestId: id })).map(({ requestId: _r, ...d }) => d)
  return {
    ...rest, fromTeam, mine, bodyHtml: renderMarkdown(body), canReply: (r!.status === 'new' || r!.status === 'in_progress') && !proj?.closed, attachments,
    comments: thread.map((c) => {
      const { name: authorName, fromTeam, mine } = writer(a.userId, c)
      return { id: c.id, authorName, fromTeam, mine, bodyHtml: renderMarkdown(c.body), createdAt: c.createdAt }
    }),
  }
}

/** A message of the client's own. Written in one field it takes its first line as title; `followsId` takes up an earlier one. */
export async function portalCreateRequest(actor: Actor, projectId: string, input: { body: string, kind?: RequestKind, title?: string, followsId?: string }, key?: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  await requireOpenProject(projectId)
  if (input.followsId) {
    const [earlier] = await getDb().select({ id: clientRequests.id }).from(clientRequests).where(and(eq(clientRequests.id, input.followsId), eq(clientRequests.projectId, projectId)))
    if (!earlier) notFound()
  }
  const { kind = 'question', title = titleFrom(input.body), body, followsId } = input
  return onceByKey(actor.userId, key, `portal.request:${projectId}`, async (tx) => {
    await lockOpenProject(tx, actor, projectId)
    const [row] = await tx.insert(clientRequests).values({ projectId, kind, title, body, followsId, createdBy: actor.userId }).returning({ id: clientRequests.id, createdAt: clientRequests.createdAt })
    await audit(tx, actor, 'client_request.create', 'client_request', row!.id, { projectId, kind })
    await emitEvent(tx, actor, 'client_request.created', projectId, { requestId: row!.id, kind, title: outwardTitle({ kind, title, body }), status: 'new', createdByTeam: false })
    await notifyRequestEvent(tx, row!.id, 'client_request', `request:${row!.id}`, actor.userId)
    return { id: row!.id, status: 'new' as const, createdAt: row!.createdAt }
  })
}

/** A request of that project still taking messages and files; inside a transaction it stays so until the end. */
async function requireOpenRequest(db: DbOrTx, projectId: string, id: string) {
  const [r] = await db.select({ projectId: clientRequests.projectId, status: clientRequests.status }).from(clientRequests)
    .where(eq(clientRequests.id, id)).for('no key update')
  if (!r || r.projectId !== projectId) notFound()
  if (r!.status === 'resolved' || r!.status === 'discarded') fail(409, 'request_closed')
}

/** Reply while the request is open (new or in progress) and the project is not finished. */
export async function portalReplyRequest(actor: Actor, id: string, input: { body: string }, key?: string) {
  const a = await grantOf(actor)
  const { projectId } = await visibleRequestOr404(a, id)
  return onceByKey(actor.userId, key, `portal.request_reply:${id}`, async (tx) => {
    await lockOpenProject(tx, actor, projectId)
    await requireOpenRequest(tx, projectId, id)
    const [row] = await tx.insert(comments).values({ resourceType: 'client_request', resourceId: id, audience: 'client', authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, createdAt: comments.createdAt })
    const [req] = await tx.update(clientRequests).set({ updatedAt: new Date() }).where(eq(clientRequests.id, id))
      .returning({ kind: clientRequests.kind, title: clientRequests.title, body: clientRequests.body })
    await emitEvent(tx, actor, 'client_comment.created', projectId, { resourceType: 'client_request', resourceId: id, resourceTitle: outwardTitle(req!), commentId: row!.id })
    await notifyRequestEvent(tx, id, 'client_request_reply', `reply:${row!.id}`, actor.userId)
    return row!
  })
}

// ---- client documents (portal-client 03) --------------------------------------------------------------------------

export interface UploadContext { projectId: string, requestId: string | null }

/**
 * Everything that can be checked before reading an upload's body: access, an open project (and an open request of
 * that project when attaching), the account's quota against the declared size, the user's hourly rate and disk space.
 */
export async function portalBeginUpload(actor: Actor, projectId: string, requestId: string | null, declaredBytes: number): Promise<UploadContext> {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  await requireOpenProject(projectId)
  if (requestId) await requireOpenRequest(getDb(), projectId, requestId)
  await assertCanUpload(actor, a.clientAccountId, Math.min(declaredBytes, MAX_FILE_BYTES))
  await assertDiskSpace()
  return { projectId, requestId }
}

/** Stream the file (strict client policy, antivirus if configured), then record it within the quota, atomically. */
export async function portalStoreDocument(actor: Actor, ctx: UploadContext, stream: Readable, filename: string) {
  const stored: StoredFile = await storeStream(stream, filename, MAX_FILE_BYTES, { policy: 'client', actor })
  try {
    const doc = await getDb().transaction(async (tx) => {
      // The file took a while to arrive: everything is asked again.
      const { clientAccountId } = await lockOpenProject(tx, actor, ctx.projectId)
      if (ctx.requestId) await requireOpenRequest(tx, ctx.projectId, ctx.requestId)
      const d = await recordClientFile(tx, actor, { ...ctx, clientAccountId }, stored)
      if (ctx.requestId) await tx.update(clientRequests).set({ updatedAt: new Date() }).where(eq(clientRequests.id, ctx.requestId))
      await emitEvent(tx, actor, 'client_document.uploaded', ctx.projectId, { documentId: d.id, requestId: ctx.requestId })
      await notifyClientFiles(tx, ctx.projectId, actor.userId)
      return d
    })
    return { id: doc.id, name: stored.originalName, size: stored.sizeBytes, type: stored.mimeType, reviewStatus: 'pending' as const, createdAt: doc.createdAt }
  }
  catch (err) {
    await discard(stored.storageKey)
    throw err
  }
}

/** Live (not archived) documents of a project or a request, as the client sees them. */
export async function documentsOf(a: Reader, where: { projectId?: string, requestId?: string }) {
  const rows = await getDb().select({
    id: clientDocuments.id, name: files.originalName, size: files.sizeBytes, type: files.mimeType, uploadedBy: clientDocuments.uploadedBy,
    uploadedByName: user.name, createdAt: clientDocuments.createdAt, reviewStatus: clientDocuments.reviewStatus, requestId: clientDocuments.requestId,
    closed: isClosed,
    locked: sql<boolean>`${clientDocuments.askAnswerId} is not null and ${answerLooked(clientDocuments.askAnswerId)}`,
  }).from(clientDocuments).innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
    .innerJoin(user, eq(user.id, clientDocuments.uploadedBy)).innerJoin(projects, eq(projects.id, clientDocuments.projectId))
    .where(and(isNull(clientDocuments.archivedAt), sentDocument(), sql`not ${takenBack()}`, fromMyAccount(a, clientDocuments.uploadedBy), where.projectId ? eq(clientDocuments.projectId, where.projectId) : undefined, where.requestId ? eq(clientDocuments.requestId, where.requestId) : undefined))
    .orderBy(desc(clientDocuments.createdAt))
  return rows.map(({ uploadedBy, closed, locked, ...d }) => ({ ...d, mine: uploadedBy === a.userId, canWithdraw: uploadedBy === a.userId && !closed && !locked }))
}

export async function portalDocuments(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return (await documentsOf(a, { projectId })).map(({ requestId: _r, ...d }) => d)
}

/** A live document of a project shared with me; a file not sent yet is its uploader's alone. */
async function liveDocument(actor: Actor, a: Grant, id: string) {
  const [d] = await getDb().select({ projectId: clientDocuments.projectId, uploadedBy: clientDocuments.uploadedBy, askAnswerId: clientDocuments.askAnswerId }).from(clientDocuments)
    .where(and(eq(clientDocuments.id, id), isNull(clientDocuments.archivedAt), sql`not ${takenBack()}`, fromMyAccount(a, clientDocuments.uploadedBy),
      or(sentDocument(), eq(clientDocuments.uploadedBy, actor.userId))))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId)
  return d!
}

export async function portalDocumentFile(actor: Actor, id: string) {
  const a = await grantOf(actor)
  await liveDocument(actor, a, id)
  const [f] = await getDb().select().from(files).where(and(eq(files.ownerType, 'client_document'), eq(files.ownerId, id)))
  if (!f) notFound()
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

/**
 * The uploader withdraws their own document: it leaves the portal and is kept (archived), audited. A file of a response
 * to an ask follows the response: see `withdrawAnswerFile`.
 */
export async function portalWithdrawDocument(actor: Actor, id: string) {
  const a = await grantOf(actor)
  const d = await liveDocument(actor, a, id)
  if (d.uploadedBy !== actor.userId) notFound()
  if (d.askAnswerId) return withdrawAnswerFile(actor, d.projectId, d.askAnswerId, id)
  await getDb().transaction(async (tx) => {
    await lockOpenProject(tx, actor, d.projectId)
    await tx.update(clientDocuments).set({ archivedAt: new Date(), archivedBy: actor.userId, updatedAt: new Date() }).where(eq(clientDocuments.id, id))
    await audit(tx, actor, 'client_document.withdraw', 'client_document', id, { projectId: d.projectId })
  })
  return { ok: true as const }
}

// ---- portal notices (portal-client 05) ----------------------------------------------------------------------------

export async function portalNotifications(actor: Actor, f: Parameters<typeof listNotifications>[1]) {
  await grantOf(actor)
  // Who published or answered stays inside: the portal shows the company, never a person of the team.
  // Nor any internal key: some are built from a person's id.
  return (await listNotifications(actor, f)).map(n => ({
    id: n.id, kind: n.kind, title: n.title, resourceType: n.resourceType, resourceId: n.resourceId, path: n.path, dedupeKey: null, readAt: n.readAt, createdAt: n.createdAt,
  }))
}
export async function portalUnreadNotifications(actor: Actor) {
  await grantOf(actor)
  return { ...await unreadNotifications(actor), conversations: await unreadConversations(actor.userId) }
}
export async function portalMarkRead(actor: Actor, input: { ids?: string[], all?: boolean }) {
  await grantOf(actor)
  return markRead(actor, input)
}
export async function portalNotificationPreferences(actor: Actor) {
  await grantOf(actor)
  return getNotificationPreferences(actor)
}
export async function portalSetNotificationPreference(actor: Actor, kind: NotificationKind, input: { email: boolean }) {
  await grantOf(actor)
  return setNotificationPreference(actor, kind, input)
}
