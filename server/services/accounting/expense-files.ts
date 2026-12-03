// Receipts of an expense (accounting-expenses OR-4, accounting 16): photos, scans and electronic originals, several per
// expense, as `files` rows with `owner_type = 'expense'` and an `origin`. Kept like every accounting record's files
// (`owned-files.ts`: stored as they arrive, detached and never deleted, audited `expense.file_add|file_detach`). Three
// ways in, one record: the multipart route (UI and API tokens, team type policy), and the one-time upload link
// (`upload-links.ts`, for agents that cannot carry a file over MCP). Everything goes through the accounting flag; an
// archived expense takes no new receipts and loses none.
import { eq, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { z } from 'zod'
import type { DbOrTx } from '../../database'
import { expenses, FILE_ORIGINS, files, type FileOrigin } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import type { StoredFile } from '../files'
import { asValidationError } from '../validation'
import { baseFileView, detachOwnedFile, insertOwnedFile, listOwnedFiles, ownedFile, receiveOwnedFile, type FileOwner, type FileRow } from './owned-files'

export const ExpenseFileOrigin = z.enum(FILE_ORIGINS)
  .meta({ description: 'photo: a picture of the paper (a working copy: keep the original) · scan · electronic_original: the file as the supplier sent it. Default: photo for images, electronic_original for anything else' })
const UploadFields = z.object({ origin: ExpenseFileOrigin.optional() })
export const ExpenseFilesQuery = z.object({
  includeDetached: z.enum(['true', 'false']).optional().transform(v => v === 'true').meta({ description: 'true: withdrawn files too (marked `detachedAt`)' }),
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
 * still be active. Audited as `expense.file_add` with the file id and origin only. The caller discards the bytes if
 * this throws.
 */
export function insertExpenseFile(tx: DbOrTx, actor: Actor | string, expenseId: string, stored: StoredFile, origin: FileOrigin | undefined, extra: Record<string, unknown> = {}) {
  return insertOwnedFile(tx, receipts, actor, expenseId, stored, { origin: origin ?? defaultOrigin(stored.mimeType), ...extra })
}

const receipts: FileOwner<ReturnType<typeof baseFileView> & { origin: FileOrigin }> = {
  type: 'expense',
  open: openExpense,
  async exists(db, expenseId) {
    const [e] = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.id, expenseId))
    if (!e) notFound()
  },
  insert(tx, actor, expenseId, stored, fields) {
    // An optional `origin` field (before or after the file); an unknown one stores nothing.
    const parsed = UploadFields.safeParse({ origin: fields.origin || undefined })
    if (!parsed.success) throw asValidationError(parsed.error)
    return insertExpenseFile(tx, actor, expenseId, stored, parsed.data.origin)
  },
  view: (f: FileRow, createdByName: string) => ({ ...baseFileView(f, createdByName), origin: f.origin! }),
}

/** POST /expenses/{id}/files: multipart with one `file` part and an optional `origin` field. */
export const receiveExpenseFile = (actor: Actor, expenseId: string, event: H3Event) => receiveOwnedFile(receipts, actor, expenseId, event)
/** GET /expenses/{id}/files: the receipts, newest first; withdrawn ones only with `includeDetached`. */
export const listExpenseFiles = (actor: Actor, expenseId: string, q: { includeDetached?: boolean } = {}) => listOwnedFiles(receipts, actor, expenseId, q)
/** GET /expense-files/{id}: the bytes as stored (withdrawn ones too). */
export const expenseFile = (actor: Actor, fileId: string) => ownedFile(receipts, actor, fileId)
/** DELETE /expense-files/{id}: withdraw a receipt (detached, never deleted); not on an archived expense (409). */
export const detachExpenseFile = (actor: Actor, fileId: string) => detachOwnedFile(receipts, actor, fileId)

/** `hasReceipt` as SQL: the expense has at least one receipt that was not withdrawn. */
export const hasReceiptSql = sql<boolean>`exists (select 1 from ${files} where ${files.ownerType} = 'expense' and ${files.ownerId} = ${expenses.id} and ${files.detachedAt} is null)`
