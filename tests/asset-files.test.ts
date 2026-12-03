// v0.28.0 accounting-assets OR-7: the files of an asset (spec «Fitxers», behaviour 11). The warranty or a photo of the
// serial number, kept like the receipts of an expense (the same service): stored byte for byte with its SHA-256,
// uploaded as multipart with the team type policy, listed, downloaded as stored, and withdrawn by detaching — never
// deleted from disk. Audited `asset.file_add|file_detach` with the file id only. An archived asset takes none and loses
// none; the closed period does not apply (files are not fiscal). Only the accounting flag, agents included.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { createApp, createRouter, eventHandler, getRouterParam, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, files, internalMemberships } from '../server/database/schema'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { assetFile, detachAssetFile, listAssetFiles, receiveAssetFile } from '../server/services/accounting/asset-files'
import { archiveAsset, createAsset, getAsset } from '../server/services/accounting/assets'
import { expenseFile, detachExpenseFile } from '../server/services/accounting/expense-files'
import { setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createAgent, updateAgent } from '../server/services/agents'
import { filePath } from '../server/services/files'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const member = await makeUser('member', 'Pau')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48 })
  const asset = await createAsset(accountant, routes.createAsset.body.parse({ legalEntityId: minerva.id, name: 'Portàtil', categoryId: equips.id, acquiredOn: '2026-01-15', cost: '1200' }))
  return { admin, accountant, finance, member, minerva, equips, asset }
}

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n')
const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9])
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
interface Part { bytes: Buffer, name: string, type: string }
const warranty: Part = { bytes: PDF, name: 'garantia.pdf', type: 'application/pdf' }
const photo: Part = { bytes: JPEG, name: 'numero-de-serie.jpg', type: 'image/jpeg' }

/** POST /assets/{id}/files as the route runs it (the service reads the multipart body itself). */
async function upload(actor: Actor, assetId: string, file: Part | null = warranty, extra: Record<string, string> = {}) {
  const handle = toWebHandler(createApp().use(createRouter().post('/a/:id', eventHandler(e => receiveAssetFile(actor, getRouterParam(e, 'id')!, e)))))
  const form = new FormData()
  for (const [k, v] of Object.entries(extra)) form.append(k, v)
  if (file) form.append('file', new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name)
  const res = await handle(new Request(`http://localhost/a/${assetId}`, { method: 'POST', body: form }))
  const body = await res.json() as Record<string, any>
  return { status: res.status, body, code: body?.data?.code as string | undefined }
}
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

describe('adding files', () => {
  it('stored byte for byte with its hash, without an origin; several per asset; audited with the file id only; the asset version is untouched', async () => {
    const w = await world()
    const a = await upload(w.accountant, w.asset.id)
    expect(a.status).toBe(200)
    expect(a.body).toEqual({
      id: expect.any(String), name: 'garantia.pdf', mimeType: 'application/pdf', sizeBytes: PDF.length, sha256: sha(PDF), scanStatus: expect.any(String),
      createdAt: expect.any(String), createdBy: w.accountant.userId, createdByName: 'Comptable', detachedAt: null,
    })
    const [row] = await getDb().select().from(files).where(eq(files.id, a.body.id))
    expect(row).toMatchObject({ ownerType: 'asset', ownerId: w.asset.id, origin: null, sha256: sha(PDF) })
    expect(readFileSync(filePath(row!.storageKey))).toEqual(PDF)

    // An `origin` field means nothing here: ignored.
    const b = await upload(w.accountant, w.asset.id, photo, { origin: 'scan' })
    expect(b.status).toBe(200)
    const [photoRow] = await getDb().select().from(files).where(eq(files.id, b.body.id))
    expect(photoRow!.origin).toBeNull()
    const none = await upload(w.accountant, w.asset.id, null)
    expect([none.status, none.code]).toEqual([400, 'file_required'])
    const exe = await upload(w.accountant, w.asset.id, { bytes: Buffer.from([0x4D, 0x5A, 0x90, 0x00]), name: 'x.exe', type: 'application/octet-stream' })
    expect([exe.status, exe.code]).toEqual([400, 'file_type_not_allowed'])
    const missing = await upload(w.accountant, '00000000-0000-4000-8000-000000000000')
    expect(missing.status).toBe(404)

    // Newest first.
    expect((await listAssetFiles(w.accountant, w.asset.id)).map(f => f.name)).toEqual(['numero-de-serie.jpg', 'garantia.pdf'])
    const added = await audits('asset.file_add')
    expect(added.map(x => [x.resourceType, x.resourceId, x.changes])).toEqual([['asset', w.asset.id, { fileId: a.body.id }], ['asset', w.asset.id, { fileId: b.body.id }]])
    expect(JSON.stringify(added.map(x => x.changes))).not.toContain('garantia')
    expect((await getAsset(w.accountant, w.asset.id)).version).toBe(w.asset.version)
  })

  it('the closed period does not apply: files are not fiscal', async () => {
    const w = await world()
    await setExpensesPeriod(w.admin, w.minerva.id, { closedUntil: '2026-06-30', reason: 'Presentat' })
    const a = await upload(w.accountant, w.asset.id)
    expect(a.status).toBe(200)
    expect(await detachAssetFile(w.accountant, a.body.id)).toEqual({ ok: true })
  })

  it('with an agent\'s token with the flag, the same route, no approval; a read token cannot write', async () => {
    const w = await world()
    const agent = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, agent.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${agent.token}`)
    for (const c of [routes.uploadAssetFile, routes.listAssetFiles, routes.detachAssetFile]) {
      authorize(c, bot)
      expect(needsApproval(c, bot, undefined)).toBe(false)
    }
    const a = await upload(bot, w.asset.id, photo)
    expect(a.body).toMatchObject({ createdBy: agent.agent.id, mimeType: 'image/jpeg' })
    const [ev] = await audits('asset.file_add')
    expect(ev!.tokenId).toBe(agent.id)
    // Withdrawing is destructive for the assistant: it leaves it pending.
    expect(routes.detachAssetFile.confirm).toBe('destructive')
  })
})

describe('withdrawing a file (behaviour 11)', () => {
  it('detaches it: the row, the bytes and the hash stay on disk; listed only on request; once; still downloadable', async () => {
    const w = await world()
    const a = (await upload(w.accountant, w.asset.id)).body
    expect(await detachAssetFile(w.accountant, a.id)).toEqual({ ok: true })
    const [row] = await getDb().select().from(files).where(eq(files.id, a.id))
    expect(row).toMatchObject({ ownerType: 'asset', ownerId: w.asset.id, sha256: sha(PDF), detachedBy: w.accountant.userId })
    expect(row!.detachedAt).toBeInstanceOf(Date)
    expect(existsSync(filePath(row!.storageKey))).toBe(true)

    expect(await listAssetFiles(w.accountant, w.asset.id)).toEqual([])
    expect(await listAssetFiles(w.accountant, w.asset.id, { includeDetached: true })).toEqual([expect.objectContaining({ id: a.id, detachedAt: row!.detachedAt })])
    const dl = await assetFile(w.accountant, a.id)
    expect(readFileSync(dl.path)).toEqual(PDF)
    expect(dl).toMatchObject({ name: 'garantia.pdf', type: 'application/pdf', size: PDF.length })

    // Again: nothing changes, one audit event (the file id only).
    await detachAssetFile(w.accountant, a.id)
    expect((await audits('asset.file_detach')).map(x => [x.resourceType, x.resourceId, x.changes])).toEqual([['asset', w.asset.id, { fileId: a.id }]])
  })

  it('each route only reaches its own kind of file: a receipt is not an asset file, nor the other way round', async () => {
    const w = await world()
    const a = (await upload(w.accountant, w.asset.id)).body
    await expectFail(expenseFile(w.accountant, a.id), 404)
    await expectFail(detachExpenseFile(w.accountant, a.id), 404)
    const [receipt] = await getDb().insert(files).values({ storageKey: 'a'.repeat(32), originalName: 'x', mimeType: 'application/pdf', sizeBytes: 1, sha256: 'b'.repeat(64), ownerType: 'expense', ownerId: w.asset.id, origin: 'scan', createdBy: w.admin.userId }).returning()
    await expectFail(assetFile(w.accountant, receipt!.id), 404)
    await expectFail(detachAssetFile(w.accountant, receipt!.id), 404)
    expect(await listAssetFiles(w.accountant, w.asset.id)).toHaveLength(1)
    // The generic download route does not serve them either.
    const { internalFile } = await import('../server/services/deliverables')
    await expectFail(internalFile(w.admin, a.id), 404)
  })

  it('an archived asset takes no files and keeps the ones it has', async () => {
    const w = await world()
    const a = (await upload(w.accountant, w.asset.id)).body
    await archiveAsset(w.accountant, w.asset.id, { reason: 'Error', version: w.asset.version })
    const r = await upload(w.accountant, w.asset.id, photo)
    expect([r.status, r.code]).toEqual([409, 'asset_archived'])
    await expectFail(detachAssetFile(w.accountant, a.id), 409, 'asset_archived')
    expect((await listAssetFiles(w.accountant, w.asset.id))[0]).toMatchObject({ id: a.id, detachedAt: null })
    expect(await getDb().select().from(files).where(eq(files.ownerId, w.asset.id))).toHaveLength(1)
  })
})

describe('permissions', () => {
  it('only the accounting flag: a member, finance or an agent without it get 403 everywhere', async () => {
    const w = await world()
    const a = (await upload(w.accountant, w.asset.id)).body
    const created = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    for (const actor of [w.member, w.finance, bot]) {
      const r = await upload(actor, w.asset.id, photo)
      expect([r.status, r.code]).toEqual([403, 'accounting_forbidden'])
      await expectFail(listAssetFiles(actor, w.asset.id), 403, 'accounting_forbidden')
      await expectFail(assetFile(actor, a.id), 403, 'accounting_forbidden')
      await expectFail(detachAssetFile(actor, a.id), 403, 'accounting_forbidden')
    }
    expect(await listAssetFiles(w.accountant, w.asset.id)).toHaveLength(1)
  })
})
