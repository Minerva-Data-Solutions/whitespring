// The ONLY read path of the client portal (v0.3.0). Every response is an explicit projection built here: never a
// database row, never an internal field (tasks, hours, amounts, costs, notes, internal ids, drafts). Anything the
// client may not see answers the same 404 as something that does not exist.
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccess, clientDocuments, clientProjectAccess, clientRequests, comments, deliverableVersions, deliverables, files, milestones, projectUpdates, projects, user, versionDecisions, workAreas } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { assertDiskSpace, discard, filePath, MAX_FILE_BYTES, storeStream, type StoredFile } from './files'
import { assertCanUpload, reserveQuota } from './client-quota'
import type { Readable } from 'node:stream'
import { onceByKey } from './idempotency'
import { getNotificationPreferences, listNotifications, markRead, notifyClientComment, notifyClientFiles, notifyRequestEvent, notifyVersionDecision, setNotificationPreference, unreadNotifications } from './notifications'
import { renderMarkdown } from './markdown'
import { emitEvent } from './automations/events'

/** The client user's active grant, or 401 (revoked between requests). */
async function grantOf(actor: Actor) {
  if (actor.role !== 'client') fail(403, 'forbidden')
  const [a] = await getDb().select().from(clientAccess).where(and(eq(clientAccess.userId, actor.userId), isNull(clientAccess.revokedAt)))
  if (!a) fail(401, 'unauthenticated')
  return a!
}

/** Projects this grant may see: same client, portal enabled, business area, and granted when restricted. */
function portalVisible(a: typeof clientAccess.$inferSelect): SQL {
  return and(
    eq(projects.clientId, a.clientAccountId),
    eq(projects.portalEnabled, true),
    sql`${projects.areaId} in (select ${workAreas.id} from ${workAreas} where ${workAreas.kind} = 'business')`,
    a.allProjects ? undefined : sql`${projects.id} in (select ${clientProjectAccess.projectId} from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${a.id})`,
  )!
}

/** A finished project (completed or archived) stays visible to the client, read-only (portal-client 06). */
const isClosed = sql<boolean>`${projects.status} in ('completed', 'archived')`
const projectProjection = {
  id: projects.id, name: projects.name, objective: projects.publishedObjective, status: projects.publishedStatus, publishedAt: projects.publishedAt,
  closed: isClosed,
}

/** Client writes (comments, decisions, …) are refused on finished projects. */
async function requireOpenProject(projectId: string) {
  const [p] = await getDb().select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  if (p?.closed) fail(409, 'project_closed')
}

export type DecisionState = 'pending' | 'approved' | 'changes_requested'
/** Current decision of each version (its latest row). Client-facing: the decider by name only. */
export async function decisionsOf(versionIds: string[]) {
  const out = new Map<string, { state: DecisionState, decidedAt: Date | null, decidedByName: string | null }>()
  if (!versionIds.length) return out
  const rows = await getDb().selectDistinctOn([versionDecisions.versionId], {
    versionId: versionDecisions.versionId, decision: versionDecisions.decision, decidedAt: versionDecisions.decidedAt, name: user.name,
  }).from(versionDecisions).innerJoin(user, eq(user.id, versionDecisions.decidedBy))
    .where(inArray(versionDecisions.versionId, versionIds)).orderBy(versionDecisions.versionId, desc(versionDecisions.decidedAt), desc(versionDecisions.id))
  for (const r of rows) out.set(r.versionId, { state: r.decision, decidedAt: r.decidedAt, decidedByName: r.name })
  return out
}

export async function portalProjects(actor: Actor) {
  const a = await grantOf(actor)
  return getDb().select(projectProjection).from(projects).where(portalVisible(a)).orderBy(asc(projects.name))
}

export async function portalProject(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [p] = await db.select(projectProjection).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
  const ms = await db.select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate, done: sql<boolean>`${milestones.status} = 'done'` })
    .from(milestones).where(and(eq(milestones.projectId, projectId), eq(milestones.sharedWithClient, true)))
    .orderBy(asc(milestones.position), asc(milestones.dueDate))
  return { ...p!, milestones: ms }
}


/** Published updates of a project shared with me, newest first. Drafts and withdrawn ones do not exist here. */
export async function portalUpdates(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [p] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
  const rows = await db.select({ id: projectUpdates.id, title: projectUpdates.title, body: projectUpdates.body, publishedAt: projectUpdates.publishedAt })
    .from(projectUpdates).where(and(eq(projectUpdates.projectId, projectId), eq(projectUpdates.status, 'published')))
    .orderBy(desc(projectUpdates.publishedAt))
  return rows.map(r => ({ id: r.id, title: r.title, bodyHtml: renderMarkdown(r.body), publishedAt: r.publishedAt! }))
}

async function visibleProjectOr404(a: typeof clientAccess.$inferSelect, projectId: string) {
  const [p] = await getDb().select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), portalVisible(a)))
  if (!p) notFound()
}

/** Deliverables with at least one published version; only published versions, newest first. No drafts, no authors. */
export async function portalDeliverables(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  const db = getDb()
  const [proj] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  const rows = await db.select({
    deliverableId: deliverables.id, title: deliverables.title, id: deliverableVersions.id, number: deliverableVersions.number,
    note: deliverableVersions.note, publishedAt: deliverableVersions.publishedAt,
  }).from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverables.projectId, projectId), isNull(deliverables.archivedAt), eq(deliverableVersions.status, 'published')))
    .orderBy(asc(deliverables.title), desc(deliverableVersions.number))
  const fs = rows.length
    ? await db.select({ ownerId: files.ownerId, name: files.originalName, size: files.sizeBytes, type: files.mimeType }).from(files)
      .where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, rows.map(r => r.id))))
    : []
  const decided = await decisionsOf(rows.map(r => r.id))
  type Decision = { state: DecisionState, decidedAt: Date | null, decidedByName: string | null }
  const out: { id: string, title: string, versions: { id: string, number: number, noteHtml: string | null, publishedAt: Date, file: { name: string, size: number, type: string } | null, decision: Decision, canDecide: boolean }[] }[] = []
  for (const r of rows) {
    let d = out.find(x => x.id === r.deliverableId)
    if (!d) out.push(d = { id: r.deliverableId, title: r.title, versions: [] })
    const f = fs.find(x => x.ownerId === r.id)
    // Rows are newest first per deliverable: only the latest published version can be decided, and only while open.
    const latest = d.versions.length === 0
    d.versions.push({
      id: r.id, number: r.number, noteHtml: r.note ? renderMarkdown(r.note) : null, publishedAt: r.publishedAt!, file: f ? { name: f.name, size: f.size, type: f.type } : null,
      decision: decided.get(r.id) ?? { state: 'pending', decidedAt: null, decidedByName: null }, canDecide: latest && !proj?.closed,
    })
  }
  return out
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

/** A deliverable the client may discuss: not archived, at least one published version, project shared with them. */
async function discussable(a: typeof clientAccess.$inferSelect, deliverableId: string) {
  const [d] = await getDb().select({ projectId: deliverables.projectId }).from(deliverables)
    .where(and(eq(deliverables.id, deliverableId), isNull(deliverables.archivedAt),
      sql`exists (select 1 from ${deliverableVersions} where ${deliverableVersions.deliverableId} = ${deliverables.id} and ${deliverableVersions.status} = 'published')`))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId)
  return d!.projectId
}

/** The client thread of a deliverable. Internal comments do not exist here. Authors by name, never by id. */
export async function portalComments(actor: Actor, deliverableId: string) {
  const a = await grantOf(actor)
  await discussable(a, deliverableId)
  const rows = await getDb().select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorName: user.name, authorRole: user.role })
    .from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'deliverable'), eq(comments.resourceId, deliverableId), eq(comments.audience, 'client')))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  return rows.map(r => ({ id: r.id, authorName: r.authorName, fromTeam: r.authorRole !== 'client', bodyHtml: renderMarkdown(r.body), createdAt: r.createdAt }))
}

/** A client comment always goes to the client audience. */
export async function portalComment(actor: Actor, deliverableId: string, input: { body: string }, key?: string) {
  const a = await grantOf(actor)
  await requireOpenProject(await discussable(a, deliverableId))
  return onceByKey(actor.userId, key, `portal.comment:${deliverableId}`, async (tx) => {
    const [c] = await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: deliverableId, audience: 'client', authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, createdAt: comments.createdAt })
    const [d] = await tx.select({ projectId: deliverables.projectId, title: deliverables.title }).from(deliverables).where(eq(deliverables.id, deliverableId))
    await emitEvent(tx, actor, 'client_comment.created', d!.projectId, { resourceType: 'deliverable', resourceId: deliverableId, resourceTitle: d!.title, commentId: c!.id })
    return c!
  }).then(async (c) => { await notifyClientComment(deliverableId, actor.userId); return c })
}

/**
 * Approve or request changes on the latest published version of a deliverable shared with me (portal-client 01).
 * One state per version (the latest decision); every decision is kept. Requesting changes needs a comment, which is
 * written to the deliverable's client thread so the team sees it where it already talks to the client. Not a legal
 * signature.
 */
export async function portalDecide(actor: Actor, versionId: string, input: { decision: 'approved' | 'changes_requested', comment?: string | null }, key?: string) {
  const a = await grantOf(actor)
  const db = getDb()
  const [v] = await db.select({ deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number, projectId: deliverables.projectId, title: deliverables.title })
    .from(deliverableVersions).innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId))
    .where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, 'published'), isNull(deliverables.archivedAt)))
  if (!v) notFound()
  await visibleProjectOr404(a, v!.projectId)
  await requireOpenProject(v!.projectId)
  const [latest] = await db.select({ id: deliverableVersions.id }).from(deliverableVersions)
    .where(and(eq(deliverableVersions.deliverableId, v!.deliverableId), eq(deliverableVersions.status, 'published')))
    .orderBy(desc(deliverableVersions.number)).limit(1)
  if (latest?.id !== versionId) fail(409, 'not_latest_version')
  const comment = input.comment?.trim() || null
  if (input.decision === 'changes_requested' && !comment) fail(400, 'comment_required')
  const result = await onceByKey(actor.userId, key, `portal.decide:${versionId}`, async (tx) => {
    const [c] = comment
      ? await tx.insert(comments).values({ resourceType: 'deliverable', resourceId: v!.deliverableId, audience: 'client', authorId: actor.userId, body: comment }).returning({ id: comments.id })
      : [undefined]
    const [d] = await tx.insert(versionDecisions).values({ versionId, decision: input.decision, commentId: c?.id ?? null, decidedBy: actor.userId })
      .returning({ id: versionDecisions.id, decidedAt: versionDecisions.decidedAt })
    await audit(tx, actor, 'deliverable_version.decision', 'deliverable_version', versionId, { decision: input.decision, deliverableId: v!.deliverableId, withComment: !!c })
    // The comment written with a decision travels as part of the decision, not as a separate client comment event.
    await emitEvent(tx, actor, `deliverable.version.${input.decision}`, v!.projectId, { deliverableId: v!.deliverableId, deliverableTitle: v!.title, versionId, versionNumber: v!.number })
    return { id: d!.id, versionId, decision: input.decision, decidedAt: d!.decidedAt }
  })
  await notifyVersionDecision(versionId, input.decision, result.id, actor.userId)
  return result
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
    .where(eq(clientRequests.projectId, projectId))
    .orderBy(sql`${clientRequests.status} in ('resolved', 'discarded')`, desc(clientRequests.updatedAt))
}

async function visibleRequest(a: typeof clientAccess.$inferSelect, id: string) {
  const [r] = await getDb().select({ projectId: clientRequests.projectId, status: clientRequests.status }).from(clientRequests).where(eq(clientRequests.id, id))
  if (!r) notFound()
  await visibleProjectOr404(a, r!.projectId)
  return r!
}

/** One request with its client thread only (sanitised HTML; team members by name). */
export async function portalRequest(actor: Actor, id: string) {
  const a = await grantOf(actor)
  const r0 = await visibleRequest(a, id)
  const db = getDb()
  const [r] = await db.select({ ...requestProjection, body: clientRequests.body, projectId: clientRequests.projectId }).from(clientRequests)
    .innerJoin(user, eq(user.id, clientRequests.createdBy)).where(eq(clientRequests.id, id))
  const [proj] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, r0.projectId))
  const thread = await db.select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorName: user.name, authorRole: user.role })
    .from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'client_request'), eq(comments.resourceId, id), eq(comments.audience, 'client')))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  const { body, ...rest } = r!
  const attachments = (await documentsOf(actor, { requestId: id })).map(({ requestId: _r, ...d }) => d)
  return {
    ...rest, bodyHtml: renderMarkdown(body), canReply: (r!.status === 'new' || r!.status === 'in_progress') && !proj?.closed, attachments,
    comments: thread.map(c => ({ id: c.id, authorName: c.authorName, fromTeam: c.authorRole !== 'client', bodyHtml: renderMarkdown(c.body), createdAt: c.createdAt })),
  }
}

export async function portalCreateRequest(actor: Actor, projectId: string, input: { kind: 'question' | 'change' | 'issue', title: string, body: string }, key?: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  await requireOpenProject(projectId)
  const r = await onceByKey(actor.userId, key, `portal.request:${projectId}`, async (tx) => {
    const [row] = await tx.insert(clientRequests).values({ projectId, ...input, createdBy: actor.userId }).returning({ id: clientRequests.id, createdAt: clientRequests.createdAt })
    await audit(tx, actor, 'client_request.create', 'client_request', row!.id, { projectId, kind: input.kind })
    await emitEvent(tx, actor, 'client_request.created', projectId, { requestId: row!.id, kind: input.kind, title: input.title, status: 'new', createdByTeam: false })
    return { id: row!.id, status: 'new' as const, createdAt: row!.createdAt }
  })
  await notifyRequestEvent(r.id, 'client_request', `request:${r.id}`, actor.userId)
  return r
}

/** Reply while the request is open (new or in progress) and the project is not finished. */
export async function portalReplyRequest(actor: Actor, id: string, input: { body: string }, key?: string) {
  const a = await grantOf(actor)
  const r = await visibleRequest(a, id)
  await requireOpenProject(r.projectId)
  if (r.status === 'resolved' || r.status === 'discarded') fail(409, 'request_closed')
  const c = await onceByKey(actor.userId, key, `portal.request_reply:${id}`, async (tx) => {
    const [row] = await tx.insert(comments).values({ resourceType: 'client_request', resourceId: id, audience: 'client', authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, createdAt: comments.createdAt })
    const [req] = await tx.update(clientRequests).set({ updatedAt: new Date() }).where(eq(clientRequests.id, id)).returning({ title: clientRequests.title })
    await emitEvent(tx, actor, 'client_comment.created', r.projectId, { resourceType: 'client_request', resourceId: id, resourceTitle: req!.title, commentId: row!.id })
    return row!
  })
  await notifyRequestEvent(id, 'client_request_reply', `reply:${c.id}`, actor.userId)
  return c
}

// ---- client documents (portal-client 03) --------------------------------------------------------------------------

export interface UploadContext { projectId: string, requestId: string | null, clientAccountId: string }

/**
 * Everything that can be checked before reading an upload's body: access, an open project (and an open request of
 * that project when attaching), the account's quota against the declared size, the user's hourly rate and disk space.
 */
export async function portalBeginUpload(actor: Actor, projectId: string, requestId: string | null, declaredBytes: number): Promise<UploadContext> {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  await requireOpenProject(projectId)
  if (requestId) {
    const [r] = await getDb().select({ projectId: clientRequests.projectId, status: clientRequests.status }).from(clientRequests).where(eq(clientRequests.id, requestId))
    if (!r || r.projectId !== projectId) notFound()
    if (r!.status === 'resolved' || r!.status === 'discarded') fail(409, 'request_closed')
  }
  await assertCanUpload(actor, a.clientAccountId, Math.min(declaredBytes, MAX_FILE_BYTES))
  await assertDiskSpace()
  return { projectId, requestId, clientAccountId: a.clientAccountId }
}

/** Stream the file (strict client policy, antivirus if configured), then record it within the quota, atomically. */
export async function portalStoreDocument(actor: Actor, ctx: UploadContext, stream: Readable, filename: string) {
  const stored: StoredFile = await storeStream(stream, filename, MAX_FILE_BYTES, { policy: 'client', actor })
  try {
    const doc = await getDb().transaction(async (tx) => {
      await reserveQuota(tx, ctx.clientAccountId, stored.sizeBytes)
      const [d] = await tx.insert(clientDocuments).values({ projectId: ctx.projectId, requestId: ctx.requestId, uploadedBy: actor.userId })
        .returning({ id: clientDocuments.id, createdAt: clientDocuments.createdAt })
      await tx.insert(files).values({ ...stored, ownerType: 'client_document', ownerId: d!.id, createdBy: actor.userId, clientAccountId: ctx.clientAccountId })
      if (ctx.requestId) await tx.update(clientRequests).set({ updatedAt: new Date() }).where(eq(clientRequests.id, ctx.requestId))
      await audit(tx, actor, 'client_document.upload', 'client_document', d!.id, { projectId: ctx.projectId, requestId: ctx.requestId, type: stored.mimeType, size: stored.sizeBytes, scan: stored.scanStatus })
      await emitEvent(tx, actor, 'client_document.uploaded', ctx.projectId, { documentId: d!.id, requestId: ctx.requestId })
      return d!
    })
    await notifyClientFiles(ctx.projectId, actor.userId)
    return { id: doc.id, name: stored.originalName, size: stored.sizeBytes, type: stored.mimeType, reviewStatus: 'pending' as const, createdAt: doc.createdAt }
  }
  catch (err) {
    await discard(stored.storageKey)
    throw err
  }
}

/** Live (not archived) documents of a project or a request, as the client sees them. */
async function documentsOf(actor: Actor, where: { projectId?: string, requestId?: string }) {
  const rows = await getDb().select({
    id: clientDocuments.id, name: files.originalName, size: files.sizeBytes, type: files.mimeType, uploadedBy: clientDocuments.uploadedBy,
    uploadedByName: user.name, createdAt: clientDocuments.createdAt, reviewStatus: clientDocuments.reviewStatus, requestId: clientDocuments.requestId,
    closed: isClosed,
  }).from(clientDocuments).innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
    .innerJoin(user, eq(user.id, clientDocuments.uploadedBy)).innerJoin(projects, eq(projects.id, clientDocuments.projectId))
    .where(and(isNull(clientDocuments.archivedAt), where.projectId ? eq(clientDocuments.projectId, where.projectId) : undefined, where.requestId ? eq(clientDocuments.requestId, where.requestId) : undefined))
    .orderBy(desc(clientDocuments.createdAt))
  return rows.map(({ uploadedBy, closed, ...d }) => ({ ...d, canWithdraw: uploadedBy === actor.userId && !closed }))
}

export async function portalDocuments(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return (await documentsOf(actor, { projectId })).map(({ requestId: _r, ...d }) => d)
}

async function liveDocument(a: typeof clientAccess.$inferSelect, id: string) {
  const [d] = await getDb().select({ projectId: clientDocuments.projectId, uploadedBy: clientDocuments.uploadedBy }).from(clientDocuments)
    .where(and(eq(clientDocuments.id, id), isNull(clientDocuments.archivedAt)))
  if (!d) notFound()
  await visibleProjectOr404(a, d!.projectId)
  return d!
}

export async function portalDocumentFile(actor: Actor, id: string) {
  const a = await grantOf(actor)
  await liveDocument(a, id)
  const [f] = await getDb().select().from(files).where(and(eq(files.ownerType, 'client_document'), eq(files.ownerId, id)))
  if (!f) notFound()
  return { path: filePath(f!.storageKey), name: f!.originalName, type: f!.mimeType, size: f!.sizeBytes }
}

/** The uploader withdraws their own document: it leaves the portal and is kept (archived), audited. */
export async function portalWithdrawDocument(actor: Actor, id: string) {
  const a = await grantOf(actor)
  const d = await liveDocument(a, id)
  if (d.uploadedBy !== actor.userId) notFound()
  await requireOpenProject(d.projectId)
  await getDb().transaction(async (tx) => {
    await tx.update(clientDocuments).set({ archivedAt: new Date(), archivedBy: actor.userId, updatedAt: new Date() }).where(eq(clientDocuments.id, id))
    await audit(tx, actor, 'client_document.withdraw', 'client_document', id, { projectId: d.projectId })
  })
  return { ok: true as const }
}

// ---- portal notices (portal-client 05) ----------------------------------------------------------------------------

export async function portalNotifications(actor: Actor, f: Parameters<typeof listNotifications>[1]) {
  await grantOf(actor)
  // Who published or answered stays inside: the portal shows the company, never a person of the team.
  return (await listNotifications(actor, f)).map(({ actor: _by, ...notice }) => notice)
}
export async function portalUnreadNotifications(actor: Actor) {
  await grantOf(actor)
  return unreadNotifications(actor)
}
export async function portalMarkRead(actor: Actor, input: { ids?: string[], all?: boolean }) {
  await grantOf(actor)
  return markRead(actor, input)
}
export async function portalNotificationPreferences(actor: Actor) {
  await grantOf(actor)
  return getNotificationPreferences(actor)
}
export async function portalSetNotificationPreference(actor: Actor, kind: 'update_published' | 'version_published' | 'request_reply', input: { email: boolean }) {
  await grantOf(actor)
  return setNotificationPreference(actor, kind, input)
}
