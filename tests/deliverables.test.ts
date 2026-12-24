// v0.3.0 OR-7: deliverables, versions and files (P2 files, P5, P7, P19).
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, files } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import {
  addVersion, createDeliverable, internalFile, listDeliverables, publishVersion, withdrawVersion,
} from '../server/services/deliverables'
import { detectType, filePath, MAX_FILE_BYTES, storeStream } from '../server/services/files'
import { acceptInvitation } from '../server/services/invitations'
import { portalDeliverables, portalVersionFile } from '../server/services/portal'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n')
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(32, 1)])
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0)])

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  const other = await createProject(admin, { areaId: area.id, name: 'Globex site', clientId: globex.id })
  for (const p of [web, other]) {
    const full = await getProject(admin, p.id)
    await setProjectPortal(admin, p.id, { version: full.version, enabled: true })
  }
  const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
  const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
  return { admin, ana, area, web, other, client: await loadActor(userId!) }
}

describe('P19 file validation by content', () => {
  it('accepts allowed types by their bytes, not their name', () => {
    expect(detectType(PDF, 'report.pdf')).toBe('application/pdf')
    expect(detectType(PNG, 'looks-like.pdf')).toBe('image/png') // content wins over the extension
    expect(detectType(Buffer.from('Hola, món\n'), 'notes.md')).toBe('text/markdown')
    expect(detectType(Buffer.from('a,b\n1,2\n'), 'data.csv')).toBe('text/csv')
    expect(detectType(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(30)]), 'brief.docx')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  })
  it('refuses executables, binary blobs and empty files', () => {
    expect(detectType(EXE, 'invoice.pdf')).toBeNull()
    expect(detectType(Buffer.from([0, 1, 2, 3, 0, 0]), 'x.txt')).toBeNull()
    expect(detectType(Buffer.alloc(0), 'empty.txt')).toBeNull()
  })
})

describe('OR-7 deliverables and versions', () => {
  it('P5 deliverables and versions are private until published; publishing one version publishes nothing else', async () => {
    const { admin, ana, web, client } = await setup()
    const d = await createDeliverable(ana, web.id, { title: 'Brand book', description: 'INTERNAL-DESCRIPTION' })
    const v1 = await addVersion(ana, d.id, { note: 'First cut', file: { data: PDF, name: 'brand-v1.pdf' } })
    expect(await portalDeliverables(client, web.id)).toEqual([])
    await expectFail(publishVersion(ana, v1.id), 403, 'forbidden')
    await publishVersion(admin, v1.id)
    const v2 = await addVersion(admin, d.id, { note: 'DRAFT-NOTE', file: { data: PDF, name: 'brand-v2.pdf' } })
    expect(v2.number).toBe(2)
    const portal = await portalDeliverables(client, web.id)
    expect(portal).toEqual([{ id: d.id, title: 'Brand book', versions: [{ id: v1.id, number: 1, noteHtml: '<p>First cut</p>\n', publishedAt: expect.any(Date), file: { name: 'brand-v1.pdf', size: PDF.length, type: 'application/pdf' }, url: null, view: 'pdf', approvalRequested: true, dueDate: null, decision: { state: 'pending', decidedAt: null, decidedByName: null, mine: false }, canDecide: true }] }])
    expect(JSON.stringify(portal)).not.toMatch(/INTERNAL-DESCRIPTION|DRAFT-NOTE|storage|sha256|Ana|Admin/)
    const internal = await listDeliverables(admin, web.id)
    expect(internal[0]!.versions.map(v => [v.number, v.status])).toEqual([[2, 'draft'], [1, 'published']])
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, v1.id))).map(e => e.action)
    expect(actions).toEqual(['deliverable_version.create', 'deliverable_version.publish'])
  })

  it('P7 + P4 a file downloads from the portal only while its version is published; withdrawing cuts it', async () => {
    const { admin, web, client } = await setup()
    const d = await createDeliverable(admin, web.id, { title: 'Report' })
    const v = await addVersion(admin, d.id, { file: { data: PDF, name: 'report.pdf' } })
    await expectFail(portalVersionFile(client, v.id), 404, 'not_found')
    await publishVersion(admin, v.id)
    const f = await portalVersionFile(client, v.id)
    expect(f).toMatchObject({ name: 'report.pdf', type: 'application/pdf', size: PDF.length })
    expect(await readFile(f.path)).toEqual(PDF)
    await withdrawVersion(admin, v.id)
    await expectFail(portalVersionFile(client, v.id), 404, 'not_found')
    expect(await portalDeliverables(client, web.id)).toEqual([])
  })

  it('P2 another client version answers exactly like a made-up id', async () => {
    const { admin, other, client } = await setup()
    const d = await createDeliverable(admin, other.id, { title: 'Globex plan' })
    const v = await addVersion(admin, d.id, { file: { data: PDF, name: 'plan.pdf' } })
    await publishVersion(admin, v.id)
    await expectFail(portalVersionFile(client, v.id), 404, 'not_found')
    await expectFail(portalVersionFile(client, '00000000-0000-4000-8000-000000000000'), 404, 'not_found')
    await expectFail(portalDeliverables(client, other.id), 404, 'not_found')
  })

  it('P19 storage: generated keys, checksum, size limit, refused types; published versions are immutable', async () => {
    const { admin, web } = await setup()
    const d = await createDeliverable(admin, web.id, { title: 'Files' })
    const v = await addVersion(admin, d.id, { file: { data: PNG, name: '../../etc/passwd' } })
    const [row] = await getDb().select().from(files).where(eq(files.ownerId, v.id))
    expect(row!.storageKey).toMatch(/^[0-9a-f]{32}$/)
    expect(filePath(row!.storageKey)).not.toContain('passwd')
    expect(row!.sha256).toBe(createHash('sha256').update(PNG).digest('hex'))
    expect(row!.originalName).toBe('passwd') // only the base name is kept, as metadata
    await expectFail(addVersion(admin, d.id, { file: { data: EXE, name: 'x.pdf' } }), 400, 'file_type_not_allowed')
    await expectFail(addVersion(admin, d.id, { file: { data: Buffer.alloc(MAX_FILE_BYTES + 1, 0x41), name: 'big.txt' } }), 413, 'file_too_large')
    await expectFail(addVersion(admin, d.id, {}), 400, 'version_empty')
    await publishVersion(admin, v.id)
    await expectFail(publishVersion(admin, v.id), 409, 'not_draft')
  })

  it('internal downloads follow project visibility', async () => {
    const { admin, web } = await setup()
    const d = await createDeliverable(admin, web.id, { title: 'Internal' })
    const v = await addVersion(admin, d.id, { file: { data: PDF, name: 'a.pdf' } })
    const [row] = await getDb().select().from(files).where(eq(files.ownerId, v.id))
    expect((await internalFile(admin, row!.id)).name).toBe('a.pdf')
    const outsider = await makeUser('member', 'Out')
    await expectFail(internalFile(outsider, row!.id), 404, 'not_found')
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-8 comments with separate audiences (P6, P20)
import { sql } from 'drizzle-orm'
import { comments } from '../server/database/schema'
import { createComment, listComments } from '../server/services/comments'
import { portalComment, portalComments } from '../server/services/portal'
import { updateDeliverable } from '../server/services/deliverables'

describe('OR-8 comments', () => {
  async function shared() {
    const s = await setup()
    const d = await createDeliverable(s.admin, s.web.id, { title: 'Brand book' })
    const v = await addVersion(s.admin, d.id, { file: { data: PDF, name: 'b.pdf' } })
    await publishVersion(s.admin, v.id)
    return { ...s, d }
  }

  it('P6 internal comments never reach the portal; client comments are seen by both sides', async () => {
    const { admin, ana, d, client } = await shared()
    await createComment(ana, d.id, { audience: 'internal', body: 'INTERNAL: the client will hate the green' })
    await createComment(admin, d.id, { audience: 'client', body: 'Here is v1, comments welcome.' })
    await portalComment(client, d.id, { body: 'Love it, but can the **logo** be bigger?' })
    const seen = await portalComments(client, d.id)
    expect(seen.map(c => [c.fromTeam, c.authorName])).toEqual([[true, 'Admin'], [false, 'Carla']])
    expect(seen[1]!.bodyHtml).toBe('<p>Love it, but can the <strong>logo</strong> be bigger?</p>\n')
    expect(JSON.stringify(seen)).not.toMatch(/INTERNAL|hate|Ana|userId|authorId|audience/)
    for (const c of seen) expect(Object.keys(c).sort()).toEqual(['authorName', 'bodyHtml', 'createdAt', 'decision', 'fromTeam', 'id', 'mine', 'versionNumber'])
    const internal = await listComments(admin, d.id)
    expect(internal.map(c => c.audience)).toEqual(['internal', 'client', 'client'])
  })

  it('P6 the audience can never change, not even with SQL', async () => {
    const { ana, d } = await shared()
    const c = await createComment(ana, d.id, { audience: 'internal', body: 'private' })
    await expect(getDb().execute(sql`update comments set audience = 'client' where id = ${c.id}`)).rejects.toThrow()
    await expect(getDb().execute(sql`update comments set body = 'edited' where id = ${c.id}`)).rejects.toThrow()
    const [row] = await getDb().select().from(comments).where(eq(comments.id, c.id))
    expect(row).toMatchObject({ audience: 'internal', body: 'private' })
  })

  it('P6 a client cannot comment on what it no longer sees; replying to the client needs the publish permission', async () => {
    const { admin, ana, d, other, client } = await shared()
    await expectFail(createComment(ana, d.id, { audience: 'client', body: 'hi' }), 403, 'forbidden')
    const foreign = await createDeliverable(admin, other.id, { title: 'Other' })
    const fv = await addVersion(admin, foreign.id, { note: 'x' })
    await publishVersion(admin, fv.id)
    await expectFail(portalComment(client, foreign.id, { body: 'x' }), 404, 'not_found')
    await expectFail(portalComments(client, foreign.id), 404, 'not_found')
    const draftOnly = await createDeliverable(admin, d.projectId, { title: 'Unpublished' })
    await addVersion(admin, draftOnly.id, { note: 'draft' })
    await expectFail(portalComment(client, draftOnly.id, { body: 'x' }), 404, 'not_found')
    await updateDeliverable(admin, d.id, { archived: true })
    await expectFail(portalComment(client, d.id, { body: 'x' }), 404, 'not_found')
    await expectFail(portalComments(client, d.id), 404, 'not_found')
  })

  it('P20 comment Markdown is sanitised', async () => {
    const { d, client } = await shared()
    await portalComment(client, d.id, { body: '<img src=x onerror=alert(1)> [x](javascript:alert(1))' })
    const [c] = await portalComments(client, d.id)
    expect(c!.bodyHtml).not.toMatch(/<img|<[^>]*\son\w+=|href="javascript:/i)
  })
})

describe('streaming uploads (us-diari OR-8)', () => {
  const chunks = (...parts: (string | Buffer)[]) => Readable.from(parts.map(p => (typeof p === 'string' ? Buffer.from(p) : p)))
  it('streams to disk with size, hash and type; text split inside a multi-byte character stays text', async () => {
    const euro = Buffer.from('€') // 3 bytes, split across chunks below
    const s = await storeStream(chunks('a'.repeat(4095), euro.subarray(0, 1), euro.subarray(1), ' fi'), 'notes.md')
    expect(s).toMatchObject({ mimeType: 'text/markdown', sizeBytes: 4095 + 3 + 3, originalName: 'notes.md' })
    expect(s.sha256).toBe(createHash('sha256').update(Buffer.concat([Buffer.from('a'.repeat(4095)), euro, Buffer.from(' fi')])).digest('hex'))
    expect((await readFile(filePath(s.storageKey))).length).toBe(4101)
    const pdf = await storeStream(chunks('%PDF-1.7\n', Buffer.alloc(10_000, 1)), 'x.pdf')
    expect(pdf.mimeType).toBe('application/pdf')
  })

  it('over the limit → 413 and nothing left on disk; unknown binary → 400', async () => {
    const before = await readdir(process.env.FILES_DIR!, { recursive: true }).catch(() => [])
    await expectFail(storeStream(chunks(Buffer.alloc(600, 65), Buffer.alloc(600, 65)), 'big.txt', 1000), 413, 'file_too_large')
    await expectFail(storeStream(chunks(Buffer.from([0x00, 0x01, 0x02, 0x03])), 'blob.bin'), 400, 'file_type_not_allowed')
    const after = await readdir(process.env.FILES_DIR!, { recursive: true }).catch(() => [])
    expect(after.filter(f => String(f).endsWith('.part'))).toEqual([])
    expect(after.filter(f => /[0-9a-f]{32}$/.test(String(f))).length).toBe(before.filter(f => /[0-9a-f]{32}$/.test(String(f))).length)
  })
})
