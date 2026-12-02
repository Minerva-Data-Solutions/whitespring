// v0.24.0 accounting-invoicing OR-10: the original proposal document reaches a planned project through a one-time upload
// link (MCP cannot carry files). The link lives 30 minutes and takes one file; unknown, expired and used tokens get the
// same 404; a failed upload gives the link back; the page is self-contained (no script, strict CSP) and says nothing
// about the planned project. The files are listed on the planned project and downloaded by the internal team.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { eq, sql } from 'drizzle-orm'
import { createApp, createRouter, toWebHandler } from 'h3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, files, internalMemberships, uploadLinks } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createUploadLink, listPlannedFiles, receiveUpload, serveUploadPage, UPLOAD_LINK_MINUTES } from '../server/services/accounting/upload-links'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { internalFile } from '../server/services/deliverables'
import { createPlanned } from '../server/services/pipeline/planned-projects'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => { delete process.env.CLAMD_HOST; delete process.env.CLAMD_PORT })

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await makeUser('member', 'Mia')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, accountant.userId))
  const member = await makeUser('member', 'Pau')
  const client = await saveClient(admin, { name: 'Botiga', locale: 'ca', status: 'active' })
  const planned = await createPlanned(admin, client.id, { name: 'Web nova', description: 'Secret: pressupost per a la web', currency: 'EUR' })
  return { admin, accountant: await loadActor(accountant.userId), member, client, planned }
}

// The public routes, as Nitro mounts them (server/routes/u/[token].get.ts and .post.ts).
const app = createApp().use(createRouter().get('/u/:token', serveUploadPage).post('/u/:token', receiveUpload))
const handle = toWebHandler(app)
let ipSeq = 0
const nextIp = () => `10.1.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`
const path = (url: string) => `http://localhost${new URL(url).pathname}`
const open = (url: string, ip = nextIp()) => handle(new Request(path(url), { headers: { 'x-forwarded-for': ip } }))
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n')
function upload(url: string, file: { bytes: Buffer, name: string, type?: string } | null = { bytes: PDF, name: 'proposta.pdf', type: 'application/pdf' }, ip = nextIp()) {
  const form = new FormData()
  if (file) form.append('file', new Blob([new Uint8Array(file.bytes)], { type: file.type ?? 'application/octet-stream' }), file.name)
  else form.append('note', 'res')
  return handle(new Request(path(url), { method: 'POST', body: form, headers: { 'x-forwarded-for': ip } }))
}
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

describe('upload links (OR-10)', () => {
  it('the accounting flag creates a 30-minute link shown once; agents do it directly; without the flag 403', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    expect(link.url).toMatch(/^http:\/\/localhost:3000\/u\/[\w-]{43}$/)
    const token = new URL(link.url).pathname.split('/').pop()!
    const [row] = await getDb().select().from(uploadLinks)
    expect(row).toMatchObject({ ownerType: 'planned_project', ownerId: w.planned.id, createdBy: w.accountant.userId, usedAt: null })
    expect(row!.tokenHash).toBe(createHash('sha256').update(token).digest('hex'))
    expect((row!.expiresAt.getTime() - row!.createdAt.getTime()) / 60_000).toBeCloseTo(UPLOAD_LINK_MINUTES, 3)
    const [ev] = await audits('upload_link.create')
    expect(ev).toMatchObject({ resourceType: 'planned_project', resourceId: w.planned.id, changes: expect.objectContaining({ linkId: link.id }) })
    const { rows } = await getDb().execute<{ hit: boolean }>(sql`select exists (select 1 from audit_events where changes::text like ${`%${token}%`}) as hit`)
    expect(rows[0]!.hit).toBe(false)

    await expectFail(createUploadLink(w.member, w.planned.id), 403, 'accounting_forbidden')
    await expectFail(createUploadLink(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
    // An agent with the flag: direct (the link only lets someone add a file).
    const created = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    expect(needsApproval(routes.createUploadLink, bot, undefined)).toBe(false)
    expect((await createUploadLink(bot, w.planned.id)).url).toContain('/u/')
  })

  it('the page is self-contained and private: a form, no script, strict CSP, nothing about the planned project', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    const res = await open(link.url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    const csp = res.headers.get('content-security-policy')!
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).not.toContain('script-src')
    const html = await res.text()
    expect(html).toContain('<html lang="ca">')
    expect(html).toMatch(/<label for="file">[^<]+<\/label><input id="file" name="file" type="file" required/)
    expect(html).toContain('enctype="multipart/form-data"')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('Web nova')
    expect(html).not.toContain('Secret')
    // The inline style is the one the CSP allows.
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1]!
    expect(csp).toContain(`'sha256-${createHash('sha256').update(style).digest('base64')}'`)
    // Opening the page does not use the link.
    expect((await open(link.url)).status).toBe(200)
  })

  it('one file, once: stored as the planned project\'s file, audited as the link\'s creator; then the same 404', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    const res = await upload(link.url)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('role="status"')
    const [f] = await getDb().select().from(files).where(eq(files.ownerType, 'planned_project'))
    expect(f).toMatchObject({ ownerId: w.planned.id, originalName: 'proposta.pdf', mimeType: 'application/pdf', sizeBytes: PDF.length, createdBy: w.accountant.userId, scanStatus: 'not_scanned' })
    const [ev] = await audits('upload_link.use')
    expect(ev).toMatchObject({ actorId: w.accountant.userId, resourceType: 'planned_project', resourceId: w.planned.id, changes: { via: 'upload_link', linkId: link.id, fileId: f!.id, type: 'application/pdf', size: PDF.length } })
    expect(JSON.stringify(ev!.changes)).not.toContain('proposta')

    // Used: the page and a second upload get the 404 any unknown token gets.
    const again = await upload(link.url)
    const page = await open(link.url)
    const unknown = await open('http://x/u/unknown-token-unknown-token-unknown-token-123')
    const odd = await open('http://x/u/%27%3B--')
    for (const r of [again, page, unknown, odd]) expect(r.status).toBe(404)
    const bodies = await Promise.all([again, page, unknown].map(r => r.text()))
    expect(new Set(bodies).size).toBe(1)
    expect(await getDb().select().from(files).where(eq(files.ownerType, 'planned_project'))).toHaveLength(1)

    // Listed on the planned project for the internal team, and downloadable; never for a client.
    const list = await listPlannedFiles(w.member, w.planned.id)
    expect(list).toEqual([expect.objectContaining({ id: f!.id, name: 'proposta.pdf', mimeType: 'application/pdf', sizeBytes: PDF.length, createdBy: w.accountant.userId, createdByName: 'Mia' })])
    const dl = await internalFile(w.member, f!.id)
    expect(readFileSync(dl.path)).toEqual(PDF)
    const portalUser = { ...w.member, role: 'client' as const }
    await expectFail(listPlannedFiles(portalUser, w.planned.id), 403)
    await expectFail(internalFile(portalUser, f!.id), 403)
  })

  it('an expired link is the same 404 and stores nothing', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    await getDb().update(uploadLinks).set({ createdAt: new Date(Date.now() - 3_600_000), expiresAt: new Date(Date.now() - 1000) }).where(eq(uploadLinks.id, link.id))
    expect((await open(link.url)).status).toBe(404)
    expect((await upload(link.url)).status).toBe(404)
    expect(await getDb().select().from(files)).toHaveLength(0)
  })

  it('a refused upload (type, no file, antivirus down) gives the link back for another try', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    const exe = await upload(link.url, { bytes: Buffer.from([0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00]), name: 'virus.exe' })
    expect(exe.status).toBe(400)
    expect(await exe.text()).toContain('role="alert"')
    const none = await upload(link.url, null)
    expect(none.status).toBe(400)
    // A generic ZIP is not a document from outside the team (client policy).
    const zip = await upload(link.url, { bytes: Buffer.from([0x50, 0x4B, 0x03, 0x04, 0, 0, 0, 0]), name: 'x.zip' })
    expect(zip.status).toBe(400)
    process.env.CLAMD_HOST = '127.0.0.1'
    process.env.CLAMD_PORT = '1' // nothing listens: fail-closed
    expect((await upload(link.url)).status).toBe(503)
    delete process.env.CLAMD_HOST
    expect(await getDb().select().from(files)).toHaveLength(0)
    const [row] = await getDb().select().from(uploadLinks)
    expect(row!.usedAt).toBeNull()
    expect((await upload(link.url)).status).toBe(200)
  })

  it('a body cut short after a complete file leaves no file on disk and gives the link back', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    // Files only: discarding a file can leave its (random) prefix directory behind, which is not an orphan.
    const onDisk = () => { try { return readdirSync(process.env.FILES_DIR!, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).length } catch { return 0 } }
    const before = onDisk()
    const b = 'XyZboundary'
    const body = Buffer.concat([
      Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="proposta.pdf"\r\nContent-Type: application/pdf\r\n\r\n`), PDF,
      Buffer.from(`\r\n--${b}\r\nContent-Disposition: form-data; name="note"\r\n\r\ntallat`), // no closing boundary
    ])
    const res = await handle(new Request(path(link.url), { method: 'POST', body, headers: { 'content-type': `multipart/form-data; boundary=${b}`, 'x-forwarded-for': nextIp() } }))
    expect(res.status).toBe(400)
    await new Promise(r => setTimeout(r, 200)) // a store still running after the parser failed would land now
    expect(onDisk()).toBe(before)
    expect(await getDb().select().from(files)).toHaveLength(0)
    expect((await getDb().select().from(uploadLinks))[0]!.usedAt).toBeNull()
    expect((await upload(link.url)).status).toBe(200)
  })

  it('two uploads at once: only one is stored', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    const answers = await Promise.all([upload(link.url), upload(link.url)])
    expect(answers.map(r => r.status).sort()).toEqual([200, 404])
    expect(await getDb().select().from(files)).toHaveLength(1)
  })

  it('the public page is limited per IP', async () => {
    const w = await world()
    const link = await createUploadLink(w.accountant, w.planned.id)
    const statuses: number[] = []
    for (let i = 0; i < 22; i++) statuses.push((await open(link.url, '192.0.2.77')).status)
    expect(statuses.slice(0, 20).every(s => s === 200)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
  })
})
