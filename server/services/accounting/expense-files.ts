// Receipts of an expense (accounting-expenses OR-4, accounting 16): photos, scans and electronic originals, several per
// expense, as `files` rows with `owner_type = 'expense'` and an `origin`. The bytes are stored exactly as they arrive
// (`files.sha256` keeps the hash of the original). Three ways in, one record: the multipart route (UI and API tokens,
// team type policy), and the one-time upload link (`upload-links.ts`, for agents that cannot carry a file over MCP).
// Withdrawing a receipt detaches it (`detached_at`): the row and the bytes stay, and the audit says who and when.
// Everything goes through the accounting flag; an archived expense takes no new receipts and loses none.
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { getRequestHeaders } from 'h3'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { expenses, FILE_ORIGINS, files, user, type FileOrigin } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { assertDiskSpace, discard, filePath, MAX_FILE_BYTES, storeStream, type StoredFile } from '../files'
import { readFilePart } from '../multipart'
import { asValidationError } from '../validation'
import { requireAccounting } from './access'

export const ExpenseFileOrigin = z.enum(FILE_ORIGINS)
  .meta({ description: 'photo: a picture of the paper (a working copy: keep the original) · scan · electronic_original: the file as the supplier sent it. Default: photo for images, electronic_original for anything else' })
const UploadFields = z.object({ origin: ExpenseFileOrigin.optional() })
export const ExpenseFilesQuery = z.object({
  includeDetached: z.enum(['true', 'false']).optional().transform(v => v === 'true').meta({ description: 'true: withdrawn receipts too (marked `detachedAt`)' }),
})

/** What a file is when nobody says: a picture is a photo of the paper; a PDF (or anything else) is the original as received. */
export const defaultOrigin = (mimeType: string): FileOrigin => (mimeType.startsWith('image/') ? 'photo' : 'electronic_original')

/** The expense row (`lock`: held `FOR UPDATE`): 404 if missing, 409 expense_archived if archived. */
export async function openExpense(db: DbOrTx, expenseId: string, lock = false) {
  const q = db.select({ id: expenses.id, archivedAt: expenses.archivedAt }).from(expenses).where(eq(expenses.id, expenseId))
  const [e] = lock ? await q.for('update') : await q
  if (!e) notFound()
  if (e!.archivedAt) fail(409, 'expense_archived')
  return e!
}

/**
 * Record stored bytes as a receipt of the expense (inside the caller's transaction): the expense is locked and must
 * still be active. Audited as `expense.file_add` with the file id and origin only (never the name: it may say what the
 * document is about). The caller discards the bytes if this throws.
 */
export async function insertExpenseFile(tx: DbOrTx, actor: Actor | string, expenseId: string, stored: StoredFile, origin: FileOrigin | undefined, extra: Record<string, unknown> = {}) {
  await openExpense(tx, expenseId, true)
  const chosen = origin ?? defaultOrigin(stored.mimeType)
  const createdBy = typeof actor === 'string' ? actor : actor.userId
  const [f] = await tx.insert(files).values({ ...stored, ownerType: 'expense', ownerId: expenseId, origin: chosen, createdBy }).returning()
  await audit(tx, actor, 'expense.file_add', 'expense', expenseId, { fileId: f!.id, origin: chosen, ...extra })
  return f!
}

/**
 * POST /expenses/{id}/files: multipart with one `file` part and an optional `origin` field (before or after the file).
 * Everything checkable is checked before the body is read (flag, expense, archived, declared size, disk); the file is
 * streamed to disk with the team type policy and the antivirus, then recorded. The expense `version` is not involved.
 */
export async function receiveExpenseFile(actor: Actor, expenseId: string, event: H3Event) {
  requireAccounting(actor)
  await openExpense(getDb(), expenseId)
  const headers = getRequestHeaders(event)
  if (!(headers['content-type'] ?? '').toLowerCase().startsWith('multipart/form-data')) fail(415, 'unsupported_media_type')
  if (Number(headers['content-length'] ?? 0) > MAX_FILE_BYTES + 64 * 1024) fail(413, 'file_too_large')
  await assertDiskSpace()
  const { stored, fields } = await readFilePart(event, (stream, name) => storeStream(stream, name, MAX_FILE_BYTES, { policy: 'team', actor }))
  if (!stored) fail(400, 'file_required')
  try {
    const parsed = UploadFields.safeParse({ origin: fields.origin || undefined })
    if (!parsed.success) throw asValidationError(parsed.error)
    const f = await getDb().transaction(tx => insertExpenseFile(tx, actor, expenseId, stored!, parsed.data.origin))
    return fileView(f, await nameOf(f.createdBy))
  }
  catch (err) {
    await discard(stored!.storageKey).catch(() => undefined)
    throw err
  }
}

const nameOf = async (userId: string) => (await getDb().select({ name: user.name }).from(user).where(eq(user.id, userId)))[0]?.name ?? ''

type FileRow = typeof files.$inferSelect
const fileView = (f: FileRow, createdByName: string) => ({
  id: f.id, name: f.originalName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, origin: f.origin!, sha256: f.sha256, scanStatus: f.scanStatus,
  createdAt: f.createdAt, createdBy: f.createdBy, createdByName, detachedAt: f.detachedAt,
})

/** GET /expenses/{id}/files: the receipts, newest first; withdrawn ones only with `includeDetached`. Archived expenses too. */
export async function listExpenseFiles(actor: Actor, expenseId: string, q: { includeDetached?: boolean } = {}) {
  requireAccounting(actor)
  const db = getDb()
  const [e] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.id, expenseId))
  if (!e) notFound()
  const rows = await db.select({ f: files, createdByName: user.name }).from(files).innerJoin(user, eq(user.id, files.createdBy))
    .where(and(eq(files.ownerType, 'expense'), eq(files.ownerId, expenseId), q.includeDetached ? undefined : isNull(files.detachedAt)))
    .orderBy(desc(files.createdAt), desc(files.id)).limit(200)
  return rows.map(r => fileView(r.f, r.createdByName))
}

async function expenseFileRow(db: DbOrTx, fileId: string, lock = false) {
  const q = db.select().from(files).where(and(eq(files.id, fileId), eq(files.ownerType, 'expense')))
  return (lock ? await q.for('update') : await q)[0] ?? notFound()
}

/** GET /expense-files/{id}: the bytes as stored (withdrawn ones too: they are kept). Accounting flag only. */
export async function expenseFile(actor: Actor, fileId: string) {
  requireAccounting(actor)
  const f = await expenseFileRow(getDb(), fileId)
  return { path: filePath(f.storageKey), name: f.originalName, type: f.mimeType, size: f.sizeBytes }
}

/**
 * DELETE /expense-files/{id}: withdraw a receipt. It is detached (`detached_at`, `detached_by`), never deleted: the row,
 * the bytes and the hash stay. Withdrawing it again changes nothing. An archived expense keeps its receipts (409).
 */
export async function detachExpenseFile(actor: Actor, fileId: string) {
  requireAccounting(actor)
  await getDb().transaction(async (tx) => {
    const f = await expenseFileRow(tx, fileId, true)
    await openExpense(tx, f.ownerId, true)
    if (f.detachedAt) return
    await tx.update(files).set({ detachedAt: sql`now()`, detachedBy: actor.userId, updatedAt: sql`now()` }).where(eq(files.id, f.id))
    await audit(tx, actor, 'expense.file_detach', 'expense', f.ownerId, { fileId: f.id, origin: f.origin })
  })
  return { ok: true as const }
}

/** `hasReceipt` as SQL: the expense has at least one receipt that was not withdrawn. */
export const hasReceiptSql = sql<boolean>`exists (select 1 from ${files} where ${files.ownerType} = 'expense' and ${files.ownerId} = ${expenses.id} and ${files.detachedAt} is null)`
