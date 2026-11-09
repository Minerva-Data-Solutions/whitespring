// v0.3.0 OR-7: deliverables, versions and files (P2 files, P5, P7, P19).
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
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
import { detectType, filePath, MAX_FILE_BYTES } from '../server/services/files'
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
    expect(portal).toEqual([{ id: d.id, title: 'Brand book', versions: [{ id: v1.id, number: 1, noteHtml: '<p>First cut</p>\n', publishedAt: expect.any(Date), file: { name: 'brand-v1.pdf', size: PDF.length, type: 'application/pdf' } }] }])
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
