// v0.48.0 client-portal OR-5: «Baixa-ho tot» — the latest published version of each shared file, nothing else.
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { files } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess, setClientAccess } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, publishVersion, updateDeliverable, withdrawVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { portalBeginUpload, portalFilesArchive, portalStoreDocument } from '../server/services/portal'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { zipStream } from '../server/services/zip'
import { expectFail, makeUser, resetDb } from './helpers'

let dir: string
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'portal-zip-')) })
afterAll(() => rm(dir, { recursive: true, force: true }))
beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const openProject = async (name: string) => {
    const p = await createProject(admin, { areaId: area.id, name, clientId: acme.id, ownerId: admin.userId })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    return p
  }
  const web = await openProject('Acme: web / «nou»')
  const shop = await openProject('Shop')
  const client = async (name: string, clientId: string) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    return loadActor((await acceptInvitation({ token, name, email: `${name}@client.test`, password: 'a-long-password-1' })).userId!)
  }
  return { admin, acme, web, shop, carla: await client('carla', acme.id), gina: await client('gina', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

const pdf = (text: string) => Buffer.from(`%PDF-1.4\n% ${text}\n`)
async function file(w: World, title: string, name: string, text: string, { publish = true, projectId = w.web.id } = {}) {
  const d = await createDeliverable(w.admin, projectId, { title })
  const v = await addVersion(w.admin, d.id, { file: { data: pdf(text), name } })
  if (publish) await publishVersion(w.admin, v.id)
  return { id: d.id, versionId: v.id }
}
async function next(w: World, deliverableId: string, name: string, text: string, publish = true) {
  const v = await addVersion(w.admin, deliverableId, { file: { data: pdf(text), name } })
  if (publish) await publishVersion(w.admin, v.id)
  return v
}
/** The archive as the client gets it, unpacked by the system: name → text. */
async function unpacked(w: World, actor = w.carla) {
  const archive = await portalFilesArchive(actor, w.web.id)
  const zip = join(dir, 'a.zip')
  await writeFile(zip, await buffer(zipStream(archive.entries)))
  const out = await mkdtemp(join(dir, 'out-'))
  execFileSync('unzip', ['-q', zip, '-d', out])
  const found = await Promise.all((await readdir(out)).map(async n => [n, (await readFile(join(out, n), 'utf8')).split('% ')[1]!.trim()]))
  return { name: archive.name, files: Object.fromEntries(found) }
}
const finish = async (w: World) => updateProject(w.admin, w.web.id, (await getProject(w.admin, w.web.id)).version, { status: 'completed' })

describe('OR-5 download everything', () => {
  it('holds the latest published version of each shared file and nothing else', async () => {
    const w = await setup()
    const cover = await file(w, 'Portada', 'portada.pdf', 'cover-1')
    await next(w, cover.id, 'portada.pdf', 'cover-2')
    await next(w, cover.id, 'portada-draft.pdf', 'cover-3-draft', false)
    await file(w, 'Fitxa', 'portada.pdf', 'sheet')
    const taken = await file(w, 'Menu', 'menu.pdf', 'menu-1')
    await withdrawVersion(w.admin, (await next(w, taken.id, 'menu-v2.pdf', 'menu-2-withdrawn')).id)
    await file(w, 'Draft', 'draft.pdf', 'never-published', { publish: false })
    const archived = await file(w, 'Old', 'old.pdf', 'archived')
    await updateDeliverable(w.admin, archived.id, { archived: true })
    await file(w, 'Other project', 'other.pdf', 'elsewhere', { projectId: w.shop.id })
    // The latest version of this one is a website: there is no file to give, and never an older one.
    const site = await file(w, 'Site', 'site.pdf', 'site-old')
    await publishVersion(w.admin, (await addVersion(w.admin, site.id, { url: 'https://preview.example.com/' })).id)
    await portalStoreDocument(w.carla, await portalBeginUpload(w.carla, w.web.id, null, 20), Readable.from([pdf('mine')]), 'mine.pdf')

    const got = await unpacked(w)
    expect(got.name).toBe('Acme_ web _ «nou».zip')
    expect(Object.values(got.files).sort()).toEqual(['cover-2', 'menu-1', 'sheet'])
    expect(Object.keys(got.files).sort()).toEqual(['menu.pdf', 'portada (2).pdf', 'portada.pdf'])
  })

  it('B31: a finished project can still be downloaded', async () => {
    const w = await setup()
    await file(w, 'Portada', 'portada.pdf', 'cover')
    await finish(w)
    expect((await unpacked(w)).files).toEqual({ 'portada.pdf': 'cover' })
  })

  it('security: access is checked before any byte: other client, restricted, paused, revoked', async () => {
    const w = await setup()
    await file(w, 'Portada', 'portada.pdf', 'cover')
    await expectFail(portalFilesArchive(w.gina, w.web.id), 404)
    await expectFail(portalFilesArchive(w.admin, w.web.id), 403)
    await setClientAccess(w.admin, w.acme.id, w.carla.userId, { allProjects: false, projectIds: [w.shop.id] })
    await expectFail(portalFilesArchive(w.carla, w.web.id), 404)
    await setClientAccess(w.admin, w.acme.id, w.carla.userId, { allProjects: true })
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: false })
    await expectFail(portalFilesArchive(w.carla, w.web.id), 404)
    await revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
    await expectFail(portalFilesArchive(w.carla, w.web.id), 401)
  })

  it('says so when there is nothing to download, and refuses more than the archive can hold', async () => {
    const w = await setup()
    await expectFail(portalFilesArchive(w.carla, w.web.id), 409, 'no_files')
    await file(w, 'A', 'a.pdf', 'a')
    await file(w, 'B', 'b.pdf', 'b')
    await getDb().update(files).set({ sizeBytes: 1_500_000_000 }).where(eq(files.ownerType, 'deliverable_version'))
    await expectFail(portalFilesArchive(w.carla, w.web.id), 413, 'zip_too_large')
  })
})
