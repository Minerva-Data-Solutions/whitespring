// What the team asks the client for and what comes back (v0.48.0, client-portal B14–B17). Publishing, discarding and
// withdrawing an ask go through publications.ts like everything else the client sees. A response is a text or a group
// of files; the team sees nothing of it until it is sent.
import { and, asc, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getRequestHeader, type H3Event } from 'h3'
import { createHash } from 'node:crypto'
import type { Readable } from 'node:stream'
import { IMAGE_TYPES } from '../../../shared/utils/viewable'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { clientAskAnswers, clientAsks, clientDocuments, files, projects, user, type AskKind } from '../../database/schema'
import { requireInternal, requirePublisher, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { emitEvent } from '../automations/events'
import { assertCanUpload } from '../client-quota'
import { fail, notFound } from '../errors'
import { assertDiskSpace, discard, MAX_FILE_BYTES, storeStream, type StoredFile } from '../files'
import { onceByKey } from '../idempotency'
import { readFilePart } from '../multipart'
import { notifyAskAnswered } from '../notifications'
import { requireVisibleProject } from '../projects'
import { fromMyAccount, grantOf, isClosed, lockOpenProject, requireOpenProject, visibleProjectOr404, type Grant, type Reader } from './access'
import { recordClientFile } from './client-files'
import { withdrawPortalItem } from './publications'
import { answerLooked, isSent } from './sent'
import type { View } from './view'

export const ANSWER_FILES_MAX = 30
export const UNSENT_ANSWER_HOURS = 24
const takesText = (kind: AskKind) => kind === 'text' || kind === 'answer'
/** Which text a response holds, as a token the person's screen gives back when sending. */
const revisionOf = (body: string | null) => createHash('sha256').update(body ?? '').digest('base64url')

const filesOfAnswers = (db: DbOrTx, answerIds: string[]) => answerIds.length
  ? db.select({
      answerId: clientDocuments.askAnswerId, documentId: clientDocuments.id, fileId: files.id, name: files.originalName, type: files.mimeType, size: files.sizeBytes,
      createdAt: clientDocuments.createdAt,
    }).from(clientDocuments).innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
      .where(and(inArray(clientDocuments.askAnswerId, answerIds), isNull(clientDocuments.archivedAt)))
      .orderBy(asc(clientDocuments.createdAt), asc(clientDocuments.id))
  : Promise.resolve([])

// ---- team side ----------------------------------------------------------------------------------------------------

const author = alias(user, 'ask_author')
const sender = alias(user, 'answer_sender')
const reviewer = alias(user, 'answer_reviewer')

async function teamAsks(db: DbOrTx, where: { projectId: string, id?: string }) {
  const asks = await db.select({ ask: clientAsks, authorName: author.name }).from(clientAsks).innerJoin(author, eq(author.id, clientAsks.authorId))
    .where(and(eq(clientAsks.projectId, where.projectId), where.id ? eq(clientAsks.id, where.id) : undefined))
    .orderBy(desc(clientAsks.createdAt), desc(clientAsks.id))
  const answers = asks.length
    ? await db.select({ answer: clientAskAnswers, sentByName: sender.name, reviewedByName: reviewer.name }).from(clientAskAnswers)
      .innerJoin(sender, eq(sender.id, clientAskAnswers.createdBy)).leftJoin(reviewer, eq(reviewer.id, clientAskAnswers.reviewedBy))
      .where(and(inArray(clientAskAnswers.askId, asks.map(a => a.ask.id)), isSent))
    : []
  const attached = await filesOfAnswers(db, answers.map(a => a.answer.id))
  return asks.map(({ ask: a, authorName }) => {
    const found = answers.find(x => x.answer.askId === a.id)
    const answer = found
      ? {
          id: found.answer.id, body: found.answer.body, sentByName: found.sentByName, sentAt: found.answer.submittedAt!,
          reviewedAt: found.answer.reviewedAt, reviewedByName: found.reviewedByName,
          files: attached.filter(f => f.answerId === found.answer.id).map(({ answerId: _, createdAt: _at, ...f }) => f),
        }
      : null
    const state = a.status !== 'published' ? a.status : !answer ? 'waiting' as const : answer.reviewedAt ? 'reviewed' as const : 'answered' as const
    return {
      id: a.id, kind: a.kind, title: a.title, detail: a.detail, dueDate: a.dueDate, status: a.status, state, version: a.version, authorName,
      createdAt: a.createdAt, publishedAt: a.publishedAt, withdrawnAt: a.withdrawnAt, lastRemindedAt: a.lastRemindedAt, answer,
    }
  })
}

/** 404 when it is gone, as when a creation is repeated after its draft was discarded. */
const teamAsk = async (db: DbOrTx, projectId: string, id: string) => (await teamAsks(db, { projectId, id }))[0] ?? notFound()

/** An ask of a project the actor sees; anything else is the same 404. */
async function findAsk(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireInternal(actor)
  const [a] = await db.select().from(clientAsks).where(eq(clientAsks.id, id))
  if (!a) notFound()
  await requireVisibleProject(actor, a!.projectId, db).catch(() => notFound())
  return a!
}

export async function listClientAsks(actor: Actor, projectId: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  return teamAsks(getDb(), { projectId })
}

export interface AskInput { kind: AskKind, title: string, detail?: string | null, dueDate?: string | null }

/** A new ask is a draft: the client sees it once it is published. */
export async function createClientAsk(actor: Actor, projectId: string, input: AskInput, key?: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  const { id } = await onceByKey(actor.userId, key, `asks.create:${projectId}`, async (tx) => {
    const [a] = await tx.insert(clientAsks).values({ projectId, kind: input.kind, title: input.title, detail: input.detail || null, dueDate: input.dueDate ?? null, authorId: actor.userId })
      .returning({ id: clientAsks.id })
    await audit(tx, actor, 'client_ask.create', 'client_ask', a!.id, { projectId, kind: input.kind })
    return a!
  })
  return teamAsk(getDb(), projectId, id)
}

/** A draft can change in full; of a published ask only the day it is wanted by. */
export async function updateClientAsk(actor: Actor, id: string, input: Partial<AskInput> & { version: number }) {
  const a = await findAsk(actor, id)
  const { version, ...changes } = input
  const fields = Object.entries(changes).filter(([, v]) => v !== undefined).map(([k]) => k)
  if (a.status === 'withdrawn' || (a.status === 'published' && fields.some(f => f !== 'dueDate'))) fail(409, 'not_draft')
  if (a.status === 'published') requirePublisher(actor)
  await getDb().transaction(async (tx) => {
    const rows = await tx.update(clientAsks).set({ ...changes, ...(changes.detail === undefined ? {} : { detail: changes.detail || null }), version: version + 1, updatedAt: new Date() })
      .where(and(eq(clientAsks.id, id), eq(clientAsks.version, version), eq(clientAsks.status, a.status))).returning({ id: clientAsks.id })
    if (!rows.length) fail(409, 'stale')
    await audit(tx, actor, 'client_ask.update', 'client_ask', id, { projectId: a.projectId, fields })
  })
  return teamAsk(getDb(), a.projectId, id)
}

/** The client already sees this ask, so changing it changes what the client sees. A hidden one reads as missing. */
export async function isPublishedAsk(actor: Actor, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false
  const [a] = await getDb().select({ status: clientAsks.status }).from(clientAsks)
    .innerJoin(projects, and(eq(projects.id, clientAsks.projectId), projectVisible(actor))).where(eq(clientAsks.id, id))
  return a?.status === 'published'
}

export async function withdrawClientAsk(actor: Actor, id: string) {
  const a = await findAsk(actor, id)
  return withdrawPortalItem(actor, a.projectId, { kind: 'ask', id })
}

/** «Looked at»: the text or the whole group of files. From then on the client cannot take it back. */
export async function reviewAskAnswer(actor: Actor, answerId: string) {
  requireInternal(actor)
  const [found] = await getDb().select({ askId: clientAskAnswers.askId }).from(clientAskAnswers).where(and(eq(clientAskAnswers.id, answerId), isSent))
  if (!found) notFound()
  const ask = await findAsk(actor, found!.askId)
  await getDb().transaction(async (tx) => {
    const [answer] = await tx.select().from(clientAskAnswers).where(and(eq(clientAskAnswers.id, answerId), isSent)).for('update')
    if (!answer) notFound() // taken back in the meantime
    if (answer!.reviewedAt) return
    const now = new Date()
    const mine = { reviewedBy: actor.userId, reviewedAt: now, updatedAt: now }
    await tx.update(clientAskAnswers).set(mine).where(eq(clientAskAnswers.id, answerId))
    await tx.update(clientDocuments).set({ ...mine, reviewStatus: 'reviewed' })
      .where(and(eq(clientDocuments.askAnswerId, answerId), eq(clientDocuments.reviewStatus, 'pending'), isNull(clientDocuments.archivedAt)))
    await audit(tx, actor, 'client_ask.review', 'client_ask', ask.id, { projectId: ask.projectId, answerId })
  })
  return { ok: true as const }
}

// ---- client side --------------------------------------------------------------------------------------------------

/** Published asks of a project shared with me, the soonest first, with what my account sent and what I am preparing. */
export async function portalAsks(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  const db = getDb()
  return asksOf(db, projectId, a, 'live')
}

/** The asks of a project already authorised, as one person of the client reads them. */
export async function asksOf(db: DbOrTx, projectId: string, reader: Reader, view: View) {
  const [project] = await db.select({ closed: isClosed }).from(projects).where(eq(projects.id, projectId))
  const asks = await db.select().from(clientAsks)
    .where(and(eq(clientAsks.projectId, projectId), inArray(clientAsks.status, view === 'live' ? ['published'] : ['published', 'draft'])))
    .orderBy(sql`${clientAsks.dueDate} asc nulls last`, sql`${clientAsks.publishedAt} asc nulls last`, asc(clientAsks.id))
  return clientAskViews(db, reader, asks, project!.closed)
}

/** What a client user sees of published asks, in the order given. `closed`: their project is finished. */
export async function clientAskViews(db: DbOrTx, a: Reader, asks: (typeof clientAsks.$inferSelect)[], closed: boolean) {
  const { userId } = a
  const answers = asks.length
    ? await db.select({ answer: clientAskAnswers, sentByName: user.name, looked: answerLooked(clientAskAnswers.id) }).from(clientAskAnswers)
      .innerJoin(user, eq(user.id, clientAskAnswers.createdBy))
      .where(and(inArray(clientAskAnswers.askId, asks.map(x => x.id)), fromMyAccount(a, clientAskAnswers.createdBy),
        or(isSent, and(isNull(clientAskAnswers.submittedAt), eq(clientAskAnswers.createdBy, userId)))))
    : []
  const attached = await filesOfAnswers(db, answers.map(x => x.answer.id))
  const filesOf = (answerId: string) => attached.filter(f => f.answerId === answerId).map(f => ({ id: f.documentId, name: f.name, type: f.type, size: f.size, createdAt: f.createdAt }))
  return asks.map((ask) => {
    const sent = answers.find(x => x.answer.askId === ask.id && x.answer.submittedAt)
    const open = sent ? undefined : answers.find(x => x.answer.askId === ask.id && !x.answer.submittedAt)
    const mine = sent?.answer.createdBy === userId
    return {
      // Only the preview reads a draft: it dates from the publication that has not happened yet.
      id: ask.id, kind: ask.kind, title: ask.title, detail: ask.detail, dueDate: ask.dueDate, publishedAt: ask.publishedAt ?? new Date(),
      state: !sent ? 'waiting' as const : sent.looked ? 'reviewed' as const : 'sent' as const,
      canAnswer: !sent && !closed,
      draft: open ? { id: open.answer.id, body: open.answer.body, files: filesOf(open.answer.id) } : null,
      answer: sent
        ? { id: sent.answer.id, body: sent.answer.body, sentByName: sent.sentByName, sentAt: sent.answer.submittedAt!, mine, canWithdraw: mine && !sent.looked && !closed, files: filesOf(sent.answer.id) }
        : null,
    }
  })
}

/** An ask that reached the portal, in a project shared with me; a draft does not exist here. */
async function clientAsk(a: Grant, askId: string) {
  const [ask] = await getDb().select().from(clientAsks).where(and(eq(clientAsks.id, askId), sql`${clientAsks.status} <> 'draft'`))
  if (!ask) notFound()
  await visibleProjectOr404(a, ask!.projectId)
  return ask!
}

/** A response I opened; someone else's is the same 404. */
async function myAnswer(actor: Actor, a: Grant, answerId: string) {
  const [answer] = await getDb().select().from(clientAskAnswers).where(and(eq(clientAskAnswers.id, answerId), eq(clientAskAnswers.createdBy, actor.userId)))
  if (!answer) notFound()
  const ask = await clientAsk(a, answer!.askId)
  return { answer: answer!, ask }
}

/** Takes turns on the ask: it must still be waiting for the client. */
async function lockWaiting(tx: Tx, askId: string) {
  const [ask] = await tx.select({ status: clientAsks.status }).from(clientAsks).where(eq(clientAsks.id, askId)).for('update')
  const [sent] = await tx.select({ id: clientAskAnswers.id }).from(clientAskAnswers).where(and(eq(clientAskAnswers.askId, askId), isSent))
  if (ask?.status !== 'published' || sent) fail(409, 'ask_closed')
}

/** Takes turns on a response; `submittedAt` says which side of sending it is on. */
async function lockAnswer(tx: Tx, answerId: string) {
  const [answer] = await tx.select().from(clientAskAnswers).where(eq(clientAskAnswers.id, answerId)).for('update')
  if (!answer) notFound()
  return answer!
}

const liveFiles = async (db: DbOrTx, answerId: string) => (await filesOfAnswers(db, [answerId])).length
const sameItems = (a: string[], b: string[]) => a.length === b.length && b.every(x => a.includes(x))

/**
 * Opens my response (one per person and ask until it is sent); for a text it also keeps what is written and says which
 * revision of it that is.
 */
export async function portalOpenAnswer(actor: Actor, askId: string, input: { body?: string }, key?: string) {
  const a = await grantOf(actor)
  const ask = await clientAsk(a, askId)
  return onceByKey(actor.userId, key, `portal.ask_answer:${askId}`, async (tx) => {
    await lockOpenProject(tx, actor, ask.projectId)
    await lockWaiting(tx, askId)
    const body = takesText(ask.kind) && input.body !== undefined ? { body: input.body.trim() || null } : {}
    const columns = { id: clientAskAnswers.id, body: clientAskAnswers.body }
    let [answer] = await tx.select(columns).from(clientAskAnswers)
      .where(and(eq(clientAskAnswers.askId, askId), eq(clientAskAnswers.createdBy, actor.userId), isNull(clientAskAnswers.submittedAt))).for('update')
    if (!answer) [answer] = await tx.insert(clientAskAnswers).values({ askId, createdBy: actor.userId, ...body }).returning(columns)
    else if (body.body !== undefined) [answer] = await tx.update(clientAskAnswers).set({ ...body, updatedAt: new Date() }).where(eq(clientAskAnswers.id, answer.id)).returning(columns)
    return { id: answer!.id, revision: revisionOf(answer!.body) }
  })
}

export interface AskUpload { askId: string, answerId: string, kind: AskKind, projectId: string }

/** Everything that can be checked before reading a file's bytes. */
export async function portalBeginAskUpload(actor: Actor, answerId: string, declaredBytes: number): Promise<AskUpload> {
  const a = await grantOf(actor)
  const { answer, ask } = await myAnswer(actor, a, answerId)
  await requireOpenProject(ask.projectId)
  if (takesText(ask.kind)) fail(400, 'file_type_not_allowed')
  if (answer.submittedAt) fail(409, 'ask_closed')
  await getDb().transaction(tx => lockWaiting(tx, ask.id))
  if (await liveFiles(getDb(), answerId) >= ANSWER_FILES_MAX) fail(409, 'group_full')
  await assertCanUpload(actor, a.clientAccountId, Math.min(declaredBytes, MAX_FILE_BYTES))
  await assertDiskSpace()
  return { askId: ask.id, answerId, kind: ask.kind, projectId: ask.projectId }
}

export const storeAskFile = (actor: Actor, stream: Readable, filename: string) => storeStream(stream, filename, MAX_FILE_BYTES, { policy: 'client', actor })

/** Records a stored file into the response; refused ones leave nothing on disk. Nobody is told until it is sent. */
export async function portalAddAskFile(actor: Actor, upload: AskUpload, stored: StoredFile) {
  try {
    if (upload.kind === 'photos' && !IMAGE_TYPES.includes(stored.mimeType)) fail(400, 'file_type_not_allowed')
    const d = await getDb().transaction(async (tx) => {
      // The file took a while to arrive: everything is asked again.
      const { clientAccountId } = await lockOpenProject(tx, actor, upload.projectId)
      await lockWaiting(tx, upload.askId)
      if ((await lockAnswer(tx, upload.answerId)).submittedAt) fail(409, 'ask_closed')
      if (await liveFiles(tx, upload.answerId) >= ANSWER_FILES_MAX) fail(409, 'group_full')
      // The day before cleanup counts from the last file.
      await tx.update(clientAskAnswers).set({ updatedAt: new Date() }).where(eq(clientAskAnswers.id, upload.answerId))
      return recordClientFile(tx, actor, { projectId: upload.projectId, clientAccountId, askAnswerId: upload.answerId }, stored)
    })
    return { id: d.id, name: stored.originalName, size: stored.sizeBytes, type: stored.mimeType }
  }
  catch (err) {
    await discard(stored.storageKey)
    throw err
  }
}

/** One file of my response, from a multipart request: everything checkable is checked before its body is read. */
export async function portalUploadAskFile(actor: Actor, answerId: string, event: H3Event) {
  const upload = await portalBeginAskUpload(actor, answerId, Number(getRequestHeader(event, 'content-length') ?? 0))
  const { stored } = await readFilePart(event, (stream, filename) => storeAskFile(actor, stream, filename))
  if (!stored) fail(400, 'file_required')
  return portalAddAskFile(actor, upload, stored!)
}

/**
 * Sends what has arrived: from now on the team sees it and the ask is no longer the client's turn. `seen` is what the
 * person has on screen, its files or the revision of its text; if the response holds something else, nothing is sent.
 */
export async function portalSubmitAnswer(actor: Actor, answerId: string, key?: string, seen: { fileIds?: string[], revision?: string } = {}) {
  const a = await grantOf(actor)
  const { ask } = await myAnswer(actor, a, answerId)
  return onceByKey(actor.userId, key, `portal.ask_submit:${answerId}`, async (tx) => {
    await lockOpenProject(tx, actor, ask.projectId)
    await lockWaiting(tx, ask.id)
    const answer = await lockAnswer(tx, answerId)
    // Sent and still there would have closed the ask: this one was taken back.
    if (answer.submittedAt) fail(409, 'answer_changed')
    const held = (await filesOfAnswers(tx, [answerId])).map(f => f.documentId)
    if ((seen.fileIds && !sameItems(seen.fileIds, held)) || (seen.revision !== undefined && seen.revision !== revisionOf(answer.body))) fail(409, 'answer_changed')
    if (takesText(ask.kind) ? !answer.body : !held.length) fail(409, 'answer_empty')
    const now = new Date()
    await tx.update(clientAskAnswers).set({ submittedAt: now, updatedAt: now }).where(eq(clientAskAnswers.id, answerId))
    await audit(tx, actor, 'client_ask.answer', 'client_ask', ask.id, { projectId: ask.projectId, answerId, files: held.length })
    await emitEvent(tx, actor, 'client_ask.answered', ask.projectId, { askId: ask.id, answerId, kind: ask.kind, title: ask.title })
    await notifyAskAnswered(tx, ask.id, answerId, actor.userId)
    return { id: answerId, sentAt: now, files: held.length }
  })
}

/** Deletes a response never sent, with its files. Returns the bytes to remove once that is committed. */
async function deleteUnsent(tx: Tx, answerId: string) {
  const mine = tx.select({ id: clientDocuments.id }).from(clientDocuments).where(eq(clientDocuments.askAnswerId, answerId))
  const gone = await tx.delete(files).where(and(eq(files.ownerType, 'client_document'), inArray(files.ownerId, mine))).returning({ key: files.storageKey })
  await tx.delete(clientDocuments).where(eq(clientDocuments.askAnswerId, answerId))
  await tx.delete(clientAskAnswers).where(eq(clientAskAnswers.id, answerId))
  return gone.map(f => f.key)
}

const archivedBy = (actor: Actor) => ({ archivedAt: new Date(), archivedBy: actor.userId, updatedAt: new Date() })

/** Takes a whole response back while the team has not looked at it; the ask is the client's turn again (B16). */
export async function portalWithdrawAnswer(actor: Actor, answerId: string) {
  const a = await grantOf(actor)
  const { ask } = await myAnswer(actor, a, answerId)
  const keys = await getDb().transaction(async (tx) => {
    await lockOpenProject(tx, actor, ask.projectId)
    const answer = await lockAnswer(tx, answerId)
    if (!answer.submittedAt) return deleteUnsent(tx, answerId)
    if (answer.withdrawnAt) return []
    await requireUnseen(tx, answerId)
    await tx.update(clientAskAnswers).set({ withdrawnAt: new Date(), updatedAt: new Date() }).where(eq(clientAskAnswers.id, answerId))
    await tx.update(clientDocuments).set(archivedBy(actor)).where(and(eq(clientDocuments.askAnswerId, answerId), isNull(clientDocuments.archivedAt)))
    await audit(tx, actor, 'client_ask.answer_withdraw', 'client_ask', ask.id, { projectId: ask.projectId, answerId })
    return []
  })
  for (const key of keys) await discard(key)
  return { ok: true as const }
}

async function requireUnseen(tx: Tx, answerId: string) {
  const { rows } = await tx.execute<{ looked: boolean }>(sql`select ${answerLooked(answerId)} as looked`)
  if (rows[0]!.looked) fail(409, 'answer_reviewed')
}

/**
 * One file taken back, by its uploader (the caller has checked). Before sending it is simply removed; after, only while
 * the team has not looked, and with no file left the whole response counts as taken back.
 */
export async function withdrawAnswerFile(actor: Actor, projectId: string, answerId: string, documentId: string) {
  const keys = await getDb().transaction(async (tx) => {
    await lockOpenProject(tx, actor, projectId)
    const answer = await lockAnswer(tx, answerId)
    if (!answer.submittedAt) {
      const gone = await tx.delete(files).where(and(eq(files.ownerType, 'client_document'), eq(files.ownerId, documentId))).returning({ key: files.storageKey })
      await tx.delete(clientDocuments).where(eq(clientDocuments.id, documentId))
      return gone.map(f => f.key)
    }
    await requireUnseen(tx, answerId)
    await tx.update(clientDocuments).set(archivedBy(actor)).where(eq(clientDocuments.id, documentId))
    if (!await liveFiles(tx, answerId)) await tx.update(clientAskAnswers).set({ withdrawnAt: new Date(), updatedAt: new Date() }).where(eq(clientAskAnswers.id, answerId))
    await audit(tx, actor, 'client_document.withdraw', 'client_document', documentId, { answerId })
    return []
  })
  for (const key of keys) await discard(key)
  return { ok: true as const }
}

// ---- daily cleanup ------------------------------------------------------------------------------------------------

/** Responses never sent and untouched for a day leave nothing behind (B14). */
export async function runUnsentAnswerCleanup(now = new Date()) {
  const stale = and(isNull(clientAskAnswers.submittedAt), lt(clientAskAnswers.updatedAt, new Date(now.getTime() - UNSENT_ANSWER_HOURS * 3_600_000)))
  for (const { id } of await getDb().select({ id: clientAskAnswers.id }).from(clientAskAnswers).where(stale)) {
    const keys = await getDb().transaction(async (tx) => {
      // Skipped while someone is sending it; checked again under the lock.
      const [still] = await tx.select({ id: clientAskAnswers.id }).from(clientAskAnswers).where(and(eq(clientAskAnswers.id, id), stale)).for('update', { skipLocked: true })
      return still ? deleteUnsent(tx, id) : []
    })
    for (const key of keys) await discard(key)
  }
}
