// Files of an accounting record (accounting-expenses OR-4, generalised for accounting-assets OR-7): the receipts of an
// expense and the files of an asset (a warranty, a photo of the serial number) are `files` rows owned by the record
// (`owner_type` + `owner_id`). One way of keeping them for both: the bytes are stored exactly as they arrive
// (`files.sha256` keeps the hash of the original), uploaded as multipart with the team type policy and the antivirus,
// listed newest first, downloaded as stored and withdrawn by detaching (`detached_at`): the row and the bytes stay, and
// the audit (`<owner>.file_add`, `<owner>.file_detach`, with the file id only, never its name) says who and when.
// Everything goes through the accounting flag; an archived record takes no new files and loses none (its `open`).
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { getRequestHeaders } from 'h3'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { files, user } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { assertDiskSpace, discard, filePath, MAX_FILE_BYTES, storeStream, type StoredFile } from '../files'
import { readFilePart } from '../multipart'
import { requireAccounting } from './access'

export type FileRow = typeof files.$inferSelect

/** What a kind of record says about its files. */
export interface FileOwner<V> {
  type: 'expense' | 'asset'
  /** The record (`lock`: held `FOR UPDATE`): 404 if missing, 409 if it takes no files (archived). */
  open: (db: DbOrTx, ownerId: string, lock?: boolean) => Promise<unknown>
  /** 404 if missing (an archived record still lists its files). */
  exists: (db: DbOrTx, ownerId: string) => Promise<void>
  /** Record the stored bytes inside `tx` (the form's text fields came with them), usually with `insertOwnedFile`. */
  insert: (tx: Tx, actor: Actor, ownerId: string, stored: StoredFile, fields: Record<string, string>) => Promise<FileRow>
  view: (f: FileRow, createdByName: string) => V
}

/** The common part of a file's view (an owner adds its own fields, e.g. a receipt's origin). */
export const baseFileView = (f: FileRow, createdByName: string) => ({
  id: f.id, name: f.originalName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, sha256: f.sha256, scanStatus: f.scanStatus,
  createdAt: f.createdAt, createdBy: f.createdBy, createdByName, detachedAt: f.detachedAt,
})

/**
 * Record stored bytes as a file of the record (inside the caller's transaction): the record is locked and must still
 * take files. Audited as `<owner>.file_add` with the file id (and `extra`), never the name: it may say what the
 * document is about. The caller discards the bytes if this throws.
 */
export async function insertOwnedFile(tx: DbOrTx, owner: Pick<FileOwner<unknown>, 'type' | 'open'>, actor: Actor | string, ownerId: string, stored: StoredFile, extra: { origin?: FileRow['origin'] } & Record<string, unknown> = {}) {
  await owner.open(tx, ownerId, true)
  const createdBy = typeof actor === 'string' ? actor : actor.userId
  const [f] = await tx.insert(files).values({ ...stored, ownerType: owner.type, ownerId, origin: extra.origin ?? null, createdBy }).returning()
  await audit(tx, actor, `${owner.type}.file_add`, owner.type, ownerId, { fileId: f!.id, ...extra })
  return f!
}

/**
 * POST /<records>/{id}/files: multipart with one `file` part (and the owner's text fields, before or after it).
 * Everything checkable is checked before the body is read (flag, record, archived, declared size, disk); the file is
 * streamed to disk with the team type policy and the antivirus, then recorded. The record's `version` is not involved.
 */
export async function receiveOwnedFile<V>(owner: FileOwner<V>, actor: Actor, ownerId: string, event: H3Event) {
  requireAccounting(actor)
  await owner.open(getDb(), ownerId)
  const headers = getRequestHeaders(event)
  if (!(headers['content-type'] ?? '').toLowerCase().startsWith('multipart/form-data')) fail(415, 'unsupported_media_type')
  if (Number(headers['content-length'] ?? 0) > MAX_FILE_BYTES + 64 * 1024) fail(413, 'file_too_large')
  await assertDiskSpace()
  const { stored, fields } = await readFilePart(event, (stream, name) => storeStream(stream, name, MAX_FILE_BYTES, { policy: 'team', actor }))
  if (!stored) fail(400, 'file_required')
  try {
    const f = await getDb().transaction(tx => owner.insert(tx, actor, ownerId, stored!, fields))
    return owner.view(f, await nameOf(f.createdBy))
  }
  catch (err) {
    await discard(stored!.storageKey).catch(() => undefined)
    throw err
  }
}

const nameOf = async (userId: string) => (await getDb().select({ name: user.name }).from(user).where(eq(user.id, userId)))[0]?.name ?? ''

/** GET /<records>/{id}/files: newest first; withdrawn ones only with `includeDetached`. Archived records too. */
export async function listOwnedFiles<V>(owner: FileOwner<V>, actor: Actor, ownerId: string, q: { includeDetached?: boolean } = {}) {
  requireAccounting(actor)
  const db = getDb()
  await owner.exists(db, ownerId)
  const rows = await db.select({ f: files, createdByName: user.name }).from(files).innerJoin(user, eq(user.id, files.createdBy))
    .where(and(eq(files.ownerType, owner.type), eq(files.ownerId, ownerId), q.includeDetached ? undefined : isNull(files.detachedAt)))
    .orderBy(desc(files.createdAt), desc(files.id)).limit(200)
  return rows.map(r => owner.view(r.f, r.createdByName))
}

/** A file of this kind of record (`lock`: held `FOR UPDATE`); any other file is 404 here. */
async function ownedFileRow(db: DbOrTx, type: FileOwner<unknown>['type'], fileId: string, lock = false) {
  const q = db.select().from(files).where(and(eq(files.id, fileId), eq(files.ownerType, type)))
  return (lock ? await q.for('update') : await q)[0] ?? notFound()
}

/** GET /<record>-files/{id}: the bytes as stored (withdrawn ones too: they are kept). Accounting flag only. */
export async function ownedFile(owner: Pick<FileOwner<unknown>, 'type'>, actor: Actor, fileId: string) {
  requireAccounting(actor)
  const f = await ownedFileRow(getDb(), owner.type, fileId)
  return { path: filePath(f.storageKey), name: f.originalName, type: f.mimeType, size: f.sizeBytes }
}

/**
 * DELETE /<record>-files/{id}: withdraw a file. It is detached (`detached_at`, `detached_by`), never deleted: the row,
 * the bytes and the hash stay. Withdrawing it again changes nothing. An archived record keeps its files (409).
 */
export async function detachOwnedFile(owner: Pick<FileOwner<unknown>, 'type' | 'open'>, actor: Actor, fileId: string) {
  requireAccounting(actor)
  await getDb().transaction(async (tx) => {
    const f = await ownedFileRow(tx, owner.type, fileId, true)
    await owner.open(tx, f.ownerId, true)
    if (f.detachedAt) return
    await tx.update(files).set({ detachedAt: sql`now()`, detachedBy: actor.userId, updatedAt: sql`now()` }).where(eq(files.id, f.id))
    await audit(tx, actor, `${owner.type}.file_detach`, owner.type, f.ownerId, { fileId: f.id, ...(f.origin ? { origin: f.origin } : {}) })
  })
  return { ok: true as const }
}
