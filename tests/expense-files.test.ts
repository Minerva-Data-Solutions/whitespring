// v0.27.0 accounting-expenses OR-4: receipts of an expense (behaviour 10). Several per expense, stored byte for byte
// (the SHA-256 of the original), with an origin (photo, scan, electronic original; default by type). Three ways in:
// the multipart route (UI, personal or agent token) and the one-time upload link for agents. Withdrawing a receipt
// detaches it: the row and the bytes stay. An archived expense takes none. Only the accounting flag sees them.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { createApp, createRouter, eventHandler, getRouterParam, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, files, internalMemberships, uploadLinks } from '../server/database/schema'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createOwnToken } from '../server/services/access/tokens'
import { today } from '../server/services/accounting/documents'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { detachExpenseFile, expenseFile, listExpenseFiles, receiveExpenseFile } from '../server/services/accounting/expense-files'
import { archiveExpense, createExpense, getExpense, listExpenses } from '../server/services/accounting/expenses'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createExpenseUploadLink, createUploadLink, receiveUpload, serveUploadPage } from '../server/services/accounting/upload-links'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { createPlanned } from '../server/services/pipeline/planned-projects'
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
  const entity = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const category = await createExpenseCategory(admin, { name: 'Atencions', kind: 'entertainment', taxDeductiblePercent: '0' })
  const supplier = await createSupplier(admin, { name: 'Restaurant', country: 'AD' })
  return { admin, accountant, finance, member, entity, category, supplier, day: await today(getDb()) }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
const expense = (w: World) => createExpense(w.accountant, routes.createExpense.body.parse({
  legalEntityId: w.entity.id, supplierId: w.supplier.id, categoryId: w.category.id, documentKind: 'ticket', issueDate: w.day,
  documentNumber: `T-${++n}`, lines: [{ base: '42.00' }],
}))

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n')
const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9])
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
interface Part { bytes: Buffer, name: string, type: string }
const pdf: Part = { bytes: PDF, name: 'factura.pdf', type: 'application/pdf' }
const photo: Part = { bytes: JPEG, name: 'tiquet.jpg', type: 'image/jpeg' }

/** POST /expenses/{id}/files as the route runs it (the service reads the multipart body itself). */
function post(actor: Actor, expenseId: string, file: Part | null, origin?: string, originFirst = false) {
  const handle = toWebHandler(createApp().use(createRouter().post('/e/:id', eventHandler(e => receiveExpenseFile(actor, getRouterParam(e, 'id')!, e)))))
  const form = new FormData()
  if (origin !== undefined && originFirst) form.append('origin', origin)
  if (file) form.append('file', new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name)
  if (origin !== undefined && !originFirst) form.append('origin', origin)
  return handle(new Request(`http://localhost/e/${expenseId}`, { method: 'POST', body: form }))
}
async function upload(actor: Actor, expenseId: string, file: Part | null = pdf, origin?: string, originFirst = false) {
  const res = await post(actor, expenseId, file, origin, originFirst)
  const body = await res.json() as Record<string, any>
  return { status: res.status, body, code: body?.data?.code as string | undefined }
}

// The public link routes, as Nitro mounts them.
const linkApp = toWebHandler(createApp().use(createRouter().get('/u/:token', serveUploadPage).post('/u/:token', receiveUpload)))
let ipSeq = 0
const nextIp = () => `10.9.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`
const path = (url: string) => `http://localhost${new URL(url).pathname}`
const open = (url: string) => linkApp(new Request(path(url), { headers: { 'x-forwarded-for': nextIp() } }))
function linkUpload(url: string, file: Part = photo) {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name)
  return linkApp(new Request(path(url), { method: 'POST', body: form, headers: { 'x-forwarded-for': nextIp() } }))
}
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

describe('adding receipts (behaviour 10)', () => {
  it('the original is stored byte for byte with its hash; origin by type unless given; audited with id and origin only', async () => {
    const w = await world()
    const e = await expense(w)
    expect(e.hasReceipt).toBe(false)

    const a = await upload(w.accountant, e.id, pdf)
    expect(a.status).toBe(200)
    expect(a.body).toMatchObject({ name: 'factura.pdf', mimeType: 'application/pdf', sizeBytes: PDF.length, origin: 'electronic_original', sha256: sha(PDF), createdBy: w.accountant.userId, createdByName: 'Comptable', detachedAt: null })
    const [row] = await getDb().select().from(files).where(eq(files.id, a.body.id))
    expect(row).toMatchObject({ ownerType: 'expense', ownerId: e.id, origin: 'electronic_original', sha256: sha(PDF) })
    expect(readFileSync(filePath(row!.storageKey))).toEqual(PDF)

    // An image is a photo by default; the origin can be said before or after the file.
    expect((await upload(w.accountant, e.id, photo)).body.origin).toBe('photo')
    expect((await upload(w.accountant, e.id, photo, 'scan')).body.origin).toBe('scan')
    expect((await upload(w.accountant, e.id, pdf, 'photo', true)).body.origin).toBe('photo')
    // An unknown origin stores nothing.
    const bad = await upload(w.accountant, e.id, pdf, 'fax')
    expect([bad.status, bad.code]).toEqual([400, 'validation_error'])
    const none = await upload(w.accountant, e.id, null, 'scan')
    expect([none.status, none.code]).toEqual([400, 'file_required'])
    const exe = await upload(w.accountant, e.id, { bytes: Buffer.from([0x4D, 0x5A, 0x90, 0x00]), name: 'x.exe', type: 'application/octet-stream' })
    expect([exe.status, exe.code]).toEqual([400, 'file_type_not_allowed'])
    expect(await listExpenseFiles(w.accountant, e.id)).toHaveLength(4)

    const added = await audits('expense.file_add')
    expect(added).toHaveLength(4)
    expect(added[0]).toMatchObject({ actorId: w.accountant.userId, resourceType: 'expense', resourceId: e.id, changes: { fileId: a.body.id, origin: 'electronic_original' } })
    expect(JSON.stringify(added.map(x => x.changes))).not.toContain('factura')

    // Derived: the detail and the list say it has a receipt; `noReceipt` filters by it. The expense version is untouched.
    const other = await expense(w)
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ hasReceipt: true, version: e.version })
    expect((await listExpenses(w.accountant, { noReceipt: true })).items.map(x => [x.id, x.hasReceipt])).toEqual([[other.id, false]])
    expect((await listExpenses(w.accountant, { noReceipt: false })).items.map(x => [x.id, x.hasReceipt])).toEqual([[e.id, true]])
  })

  it('with a personal token or an agent\'s token with the flag, the same route; no approval needed', async () => {
    const w = await world()
    const e = await expense(w)
    const own = await createOwnToken(w.accountant, { name: 'bot', scope: 'write', expiresInDays: 30 })
    const viaToken = await actorFromBearer(`Bearer ${own.token}`)
    authorize(routes.uploadExpenseFile, viaToken)
    expect(needsApproval(routes.uploadExpenseFile, viaToken, undefined)).toBe(false)
    const a = await upload(viaToken, e.id, pdf)
    expect(a.body).toMatchObject({ origin: 'electronic_original', sha256: sha(PDF), createdBy: w.accountant.userId })
    const [ev] = await audits('expense.file_add')
    expect(ev!.tokenId).toBe(own.id)

    const agent = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, agent.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${agent.token}`)
    authorize(routes.uploadExpenseFile, bot)
    expect((await upload(bot, e.id, photo)).body).toMatchObject({ origin: 'photo', createdBy: agent.agent.id })
    // A read token cannot write (the contract gate refuses it before the service).
    const read = await actorFromBearer(`Bearer ${(await createOwnToken(w.accountant, { name: 'r', scope: 'read', expiresInDays: 30 })).token}`)
    expect(() => authorize(routes.uploadExpenseFile, read)).toThrow()
  })
})

describe('withdrawing a receipt', () => {
  it('detaches it: the row, the bytes and the hash stay; listed only on request; once; downloadable', async () => {
    const w = await world()
    const e = await expense(w)
    const a = (await upload(w.accountant, e.id, pdf)).body
    expect(await detachExpenseFile(w.accountant, a.id)).toEqual({ ok: true })
    const [row] = await getDb().select().from(files).where(eq(files.id, a.id))
    expect(row).toMatchObject({ ownerType: 'expense', ownerId: e.id, sha256: sha(PDF), detachedBy: w.accountant.userId })
    expect(row!.detachedAt).toBeInstanceOf(Date)
    expect(existsSync(filePath(row!.storageKey))).toBe(true)

    expect(await listExpenseFiles(w.accountant, e.id)).toEqual([])
    expect(await listExpenseFiles(w.accountant, e.id, { includeDetached: true })).toEqual([expect.objectContaining({ id: a.id, detachedAt: row!.detachedAt })])
    expect((await getExpense(w.accountant, e.id)).hasReceipt).toBe(false)
    expect((await listExpenses(w.accountant, { noReceipt: true })).items.map(x => x.id)).toEqual([e.id])
    const dl = await expenseFile(w.accountant, a.id)
    expect(readFileSync(dl.path)).toEqual(PDF)
    expect(dl).toMatchObject({ name: 'factura.pdf', type: 'application/pdf', size: PDF.length })

    // Again: nothing changes, one audit event (file id and origin only).
    await detachExpenseFile(w.accountant, a.id)
    const detached = await audits('expense.file_detach')
    expect(detached).toHaveLength(1)
    expect(detached[0]).toMatchObject({ resourceType: 'expense', resourceId: e.id, changes: { fileId: a.id, origin: 'electronic_original' } })
    // Not a receipt: 404 (another kind of file is not reachable here).
    await expectFail(detachExpenseFile(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
    const [other] = await getDb().insert(files).values({ storageKey: 'a'.repeat(32), originalName: 'x', mimeType: 'application/pdf', sizeBytes: 1, sha256: 'b'.repeat(64), ownerType: 'planned_project', ownerId: e.id, createdBy: w.admin.userId }).returning()
    await expectFail(expenseFile(w.accountant, other!.id), 404)
    await expectFail(detachExpenseFile(w.accountant, other!.id), 404)
  })

  it('an archived expense takes no receipts and keeps the ones it has', async () => {
    const w = await world()
    const e = await expense(w)
    const a = (await upload(w.accountant, e.id, pdf)).body
    const link = await createExpenseUploadLink(w.accountant, e.id)
    await archiveExpense(w.accountant, e.id, routes.archiveExpense.body.parse({ reason: 'Duplicada', version: e.version }))
    const r = await upload(w.accountant, e.id, photo)
    expect([r.status, r.code]).toEqual([409, 'expense_archived'])
    await expectFail(createExpenseUploadLink(w.accountant, e.id), 409, 'expense_archived')
    await expectFail(detachExpenseFile(w.accountant, a.id), 409, 'expense_archived')
    // A link made before: the same 404 as a used one; it stores nothing.
    expect((await linkUpload(link.url)).status).toBe(404)
    expect(await listExpenseFiles(w.accountant, e.id, { includeDetached: true })).toHaveLength(1)
    expect((await listExpenseFiles(w.accountant, e.id))[0]!.detachedAt).toBeNull()
  })
})

describe('upload links for expenses', () => {
  it('one file, once: a photo by default, the PDF as the electronic original; then the same 404 as any unknown token', async () => {
    const w = await world()
    const e = await expense(w)
    const link = await createExpenseUploadLink(w.accountant, e.id)
    const [row] = await getDb().select().from(uploadLinks)
    expect(row).toMatchObject({ ownerType: 'expense', ownerId: e.id, createdBy: w.accountant.userId })

    const page = await open(link.url)
    expect(page.status).toBe(200)
    const html = await page.text()
    expect(html).toContain('accept="image/*,application/pdf"')
    expect(html).toContain('conserva l&#39;original')
    expect(html).not.toContain('Restaurant')

    expect((await linkUpload(link.url, photo)).status).toBe(200)
    const [f] = await listExpenseFiles(w.accountant, e.id)
    expect(f).toMatchObject({ origin: 'photo', mimeType: 'image/jpeg', sha256: sha(JPEG), createdBy: w.accountant.userId })
    expect(await audits('expense.file_add')).toEqual([expect.objectContaining({ actorId: w.accountant.userId, changes: { fileId: f!.id, origin: 'photo', via: 'upload_link' } })])
    expect(await audits('upload_link.use')).toEqual([expect.objectContaining({ resourceType: 'expense', resourceId: e.id, changes: expect.objectContaining({ linkId: link.id, fileId: f!.id }) })])

    // Used, expired or unknown: the same 404 page.
    const used = await linkUpload(link.url, pdf)
    const second = await createExpenseUploadLink(w.accountant, e.id)
    await getDb().update(uploadLinks).set({ createdAt: new Date(Date.now() - 3_600_000), expiresAt: new Date(Date.now() - 1000) }).where(eq(uploadLinks.id, second.id))
    const expired = await linkUpload(second.url, pdf)
    const unknown = await open('http://x/u/unknown-token-unknown-token-unknown-token-123')
    for (const r of [used, expired, unknown]) expect(r.status).toBe(404)
    expect(new Set(await Promise.all([used, expired, unknown].map(r => r.text()))).size).toBe(1)
    expect(await listExpenseFiles(w.accountant, e.id)).toHaveLength(1)

    // A PDF through a new link is the electronic original.
    const third = await createExpenseUploadLink(w.accountant, e.id)
    expect((await linkUpload(third.url, pdf)).status).toBe(200)
    expect((await listExpenseFiles(w.accountant, e.id))[0]).toMatchObject({ origin: 'electronic_original', sha256: sha(PDF) })
  })

  it('the planned project\'s link keeps its own page and the agent creates expense links directly', async () => {
    const w = await world()
    const client = await saveClient(w.admin, { name: 'Botiga', locale: 'ca', status: 'active' })
    const planned = await createPlanned(w.admin, client.id, { name: 'Web', currency: 'EUR' })
    const html = await (await open((await createUploadLink(w.accountant, planned.id)).url)).text()
    expect(html).toContain('accept="application/pdf,image/png')
    expect(html).not.toContain('conserva l&#39;original')

    const created = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    expect(needsApproval(routes.createExpenseUploadLink, bot, undefined)).toBe(false)
    const e = await expense(w)
    expect((await createExpenseUploadLink(bot, e.id)).url).toContain('/u/')
    await expectFail(createExpenseUploadLink(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
  })
})

describe('permissions', () => {
  it('only the accounting flag: a member, finance or an agent without it get 403 everywhere', async () => {
    const w = await world()
    const e = await expense(w)
    const a = (await upload(w.accountant, e.id, pdf)).body
    const created = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    for (const actor of [w.member, w.finance, bot]) {
      const r = await upload(actor, e.id, photo)
      expect([r.status, r.code]).toEqual([403, 'accounting_forbidden'])
      await expectFail(listExpenseFiles(actor, e.id), 403, 'accounting_forbidden')
      await expectFail(expenseFile(actor, a.id), 403, 'accounting_forbidden')
      await expectFail(detachExpenseFile(actor, a.id), 403, 'accounting_forbidden')
      await expectFail(createExpenseUploadLink(actor, e.id), 403, 'accounting_forbidden')
    }
    // The generic download route does not serve receipts either.
    const { internalFile } = await import('../server/services/deliverables')
    await expectFail(internalFile(w.member, a.id), 404)
    expect(await listExpenseFiles(w.accountant, e.id)).toHaveLength(1)
  })
})
