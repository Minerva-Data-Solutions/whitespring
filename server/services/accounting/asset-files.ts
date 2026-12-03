// Files of an asset (accounting-assets OR-7, spec «Fitxers», preg. 19): the warranty, a photo of the serial number, the
// manual. `files` rows with `owner_type = 'asset'` and no origin, kept like the receipts of an expense (`owned-files.ts`:
// stored as they arrive with the team type policy and the antivirus, detached and never deleted, audited
// `asset.file_add|file_detach` with the file id only). The purchase receipts are the expense's: the asset links to it.
// Accounting flag only, agents included (it moves no money). Not tied to the closed period: files are not fiscal. An
// archived asset takes no new files and loses none (409 asset_archived).
import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import type { DbOrTx } from '../../database'
import { assets } from '../../database/schema'
import type { Actor } from '../access/actor'
import type { StoredFile } from '../files'
import { fail, notFound } from '../errors'
import { baseFileView, detachOwnedFile, insertOwnedFile, listOwnedFiles, ownedFile, receiveOwnedFile, type FileOwner } from './owned-files'

/** The asset row (`lock`: held `FOR UPDATE`): 404 if missing, 409 asset_archived if archived. */
async function openAsset(db: DbOrTx, assetId: string, lock = false) {
  const q = db.select({ id: assets.id, archivedAt: assets.archivedAt }).from(assets).where(eq(assets.id, assetId))
  const [a] = lock ? await q.for('update') : await q
  if (!a) notFound()
  if (a!.archivedAt) fail(409, 'asset_archived')
  return a!
}

const assetFiles: FileOwner<ReturnType<typeof baseFileView>> = {
  type: 'asset',
  open: openAsset,
  async exists(db, assetId) {
    const [a] = await db.select({ id: assets.id }).from(assets).where(eq(assets.id, assetId))
    if (!a) notFound()
  },
  // No origin: an asset's file is not a tax document. Other form fields are ignored.
  insert: (tx, actor, assetId, stored) => insertOwnedFile(tx, assetFiles, actor, assetId, stored),
  view: baseFileView,
}

/** POST /assets/{id}/files: multipart with one `file` part. */
export const receiveAssetFile = (actor: Actor, assetId: string, event: H3Event) => receiveOwnedFile(assetFiles, actor, assetId, event)
/** GET /assets/{id}/files: newest first; withdrawn ones only with `includeDetached`. Archived assets too. */
export const listAssetFiles = (actor: Actor, assetId: string, q: { includeDetached?: boolean } = {}) => listOwnedFiles(assetFiles, actor, assetId, q)
/** GET /asset-files/{id}: the bytes as stored (withdrawn ones too). */
export const assetFile = (actor: Actor, fileId: string) => ownedFile(assetFiles, actor, fileId)
/** DELETE /asset-files/{id}: withdraw a file (detached, never deleted); not on an archived asset (409 asset_archived). */
export const detachAssetFile = (actor: Actor, fileId: string) => detachOwnedFile(assetFiles, actor, fileId)
/** A stored file onto an asset inside a transaction (the e2e fixture; the route goes through `receiveAssetFile`). */
export const insertAssetFile = (tx: DbOrTx, actor: Actor, assetId: string, stored: StoredFile) => insertOwnedFile(tx, assetFiles, actor, assetId, stored)
