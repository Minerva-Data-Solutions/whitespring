// v0.48.0 client-portal OR-2: a version is a file or a website, asks for approval or not, and is withdrawn knowing
// what comes back (product/specs/client-portal.md).
import { readFile } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { createApp, createRouter, eventHandler, sendStream, setHeader, setHeaders, toWebHandler } from 'h3'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, emailOutbox, files } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import {
  addVersion, copyVersion, createDeliverable, listDecisions, listDeliverables, publishVersion, updateVersion, withdrawVersion,
} from '../server/services/deliverables'
import { filePath } from '../server/services/files'
import { acceptInvitation } from '../server/services/invitations'
import { portalDecide, portalDeliverables, portalVersionFile } from '../server/services/portal'
import { portalHome } from '../server/services/portal/home'
import { getProjectPortal } from '../server/services/portal/overview'
import { publishPortal } from '../server/services/portal/publications'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { readVersionBody } from '../server/services/version-upload'
import { draftKey, keptTicks, stateOf } from '../shared/utils/portal-drafts'
import { webUrl } from '../shared/utils/web-url'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n')
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(32, 1)])

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  await setProjectPortal(admin, web.id, { version: (await getProject(admin, web.id)).version, enabled: true })
  const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
  const { userId } = await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })
  const carla = await loadActor(userId!)
  const logo = await createDeliverable(admin, web.id, { title: 'Logo' })
  return { admin, ana, web, carla, logo }
}

type World = Awaited<ReturnType<typeof setup>>
const published = async (w: World, input: Parameters<typeof addVersion>[2]) => {
  const v = await addVersion(w.admin, w.logo.id, input)
  await publishVersion(w.admin, v.id)
  return v
}
const seen = async (w: World) => (await portalDeliverables(w.carla, w.web.id))[0]?.versions ?? []
const listed = async (w: World) => (await listDeliverables(w.admin, w.web.id))[0]!.versions
const drafts = async (w: World) => (await getProjectPortal(w.admin, w.web.id)).drafts
const png = (name = 'logo.png') => ({ data: PNG, name })

describe('a version is a file or a website', () => {
  it('B29 only http and https addresses without user or password; the client gets the full address', async () => {
    expect(webUrl('  https://proves.acme.test/botiga?v=2#dalt ')).toBe('https://proves.acme.test/botiga?v=2#dalt')
    expect(webUrl('http://proves.acme.test')).toBe('http://proves.acme.test/')
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://acme.test', 'https://carla:secret@acme.test', 'https://carla@acme.test', 'acme.test', '', `https://acme.test/${'a'.repeat(2000)}`]) {
      expect(webUrl(bad), bad.slice(0, 40)).toBeNull()
    }
    const w = await setup()
    await expectFail(addVersion(w.admin, w.logo.id, { url: 'javascript:alert(1)' }), 400, 'invalid_url')
    await published(w, { url: 'https://proves.acme.test', note: 'La botiga de proves' })
    expect(await seen(w)).toMatchObject([{ number: 1, url: 'https://proves.acme.test/', file: null, view: null }])
  })

  it('never a file and an address at once, and never nothing', async () => {
    const w = await setup()
    await expectFail(addVersion(w.admin, w.logo.id, { url: 'https://acme.test', file: png() }), 400, 'validation_error')
    await expectFail(addVersion(w.admin, w.logo.id, { note: '  ' }), 400, 'version_empty')
  })

  it('J9 each version keeps its own address', async () => {
    const w = await setup()
    await published(w, { url: 'https://v1.acme.test' })
    await published(w, { url: 'https://v2.acme.test' })
    expect((await seen(w)).map(v => [v.number, v.url])).toEqual([[2, 'https://v2.acme.test/'], [1, 'https://v1.acme.test/']])
  })

  it('takes the same fields as multipart with the file, or as JSON without it', async () => {
    const w = await setup()
    const send = async (body: FormData | Record<string, unknown>) => {
      const handle = toWebHandler(createApp().use(createRouter().post('/d', eventHandler(async (e) => {
        const json = body instanceof FormData ? undefined : routes.addVersion.body.parse(body)
        const { fields, stored } = await readVersionBody(e, w.admin, routes.addVersion.body, json)
        return addVersion(w.admin, w.logo.id, { ...fields, stored })
      }))))
      const res = await handle(new Request('http://localhost/d', { method: 'POST', body: body instanceof FormData ? body : '{}' }))
      return { status: res.status, body: await res.json() as Record<string, any> }
    }
    const form = new FormData()
    for (const [k, v] of [['note', 'Amb fitxer'], ['approvalRequested', 'true'], ['dueDate', '2027-01-15']] as const) form.append(k, v)
    form.append('file', new Blob([new Uint8Array(PNG)]), 'logo.png')
    expect(await send(form)).toMatchObject({ status: 200, body: { number: 1, note: 'Amb fitxer', url: null, approvalRequested: true, dueDate: '2027-01-15', revision: 1 } })
    expect(await send({ url: 'https://acme.test', approvalRequested: false })).toMatchObject({ status: 200, body: { number: 2, url: 'https://acme.test/', approvalRequested: false, dueDate: null } })
    expect((await listed(w)).map(v => v.file?.name ?? v.url)).toEqual(['https://acme.test/', 'logo.png'])
  })
})

describe('asking for approval', () => {
  it('J3 the next version inherits whether it asks for approval; without it there is no date', async () => {
    const w = await setup()
    const v1 = await addVersion(w.admin, w.logo.id, { file: png() })
    expect(v1).toMatchObject({ approvalRequested: true, dueDate: null })
    const v2 = await addVersion(w.admin, w.logo.id, { file: png(), approvalRequested: false })
    const v3 = await addVersion(w.admin, w.logo.id, { file: png() })
    expect([v2.approvalRequested, v3.approvalRequested]).toEqual([false, false])
    await expectFail(addVersion(w.admin, w.logo.id, { file: png(), dueDate: '2027-01-15' }), 409, 'approval_not_requested')
    const off = await updateVersion(w.admin, v1.id, { revision: v1.revision, dueDate: '2027-01-15' })
    expect(await updateVersion(w.admin, v1.id, { revision: off.revision, approvalRequested: false })).toMatchObject({ approvalRequested: false, dueDate: null })
    expect(await drafts(w)).toMatchObject([{ needsReply: false }, { needsReply: false }, { needsReply: false }])
  })

  it('B5 approve, ask for changes with text and change the answer, with name and time', async () => {
    const w = await setup()
    const v = await published(w, { file: png(), dueDate: '2027-01-15' })
    expect(await seen(w)).toMatchObject([{ approvalRequested: true, dueDate: '2027-01-15', canDecide: true, view: 'image', decision: { state: 'pending', mine: false } }])
    await portalDecide(w.carla, v.id, { decision: 'approved' })
    expect((await seen(w))[0]).toMatchObject({ canDecide: true, decision: { state: 'approved', decidedByName: 'Carla', decidedAt: expect.any(Date), mine: true } })
    await expectFail(portalDecide(w.carla, v.id, { decision: 'changes_requested', comment: ' ' }), 400, 'comment_required')
    await portalDecide(w.carla, v.id, { decision: 'changes_requested', comment: 'Més gran' })
    expect((await seen(w))[0]!.decision.state).toBe('changes_requested')
  })

  it('B6 a version only to look at cannot be decided', async () => {
    const w = await setup()
    const v = await published(w, { file: png(), approvalRequested: false })
    expect(await seen(w)).toMatchObject([{ approvalRequested: false, canDecide: false }])
    await expectFail(portalDecide(w.carla, v.id, { decision: 'approved' }), 409, 'approval_not_requested')
    expect((await listed(w))[0]!.decision).toBeNull()
  })

  it('B7 an older version is read-only', async () => {
    const w = await setup()
    const v1 = await published(w, { file: png() })
    await published(w, { file: png() })
    expect((await seen(w)).map(v => [v.number, v.canDecide])).toEqual([[2, true], [1, false]])
    await expectFail(portalDecide(w.carla, v1.id, { decision: 'approved' }), 409, 'not_latest_version')
  })

  it('a published version changes only its date, and only with the publish permission, audited', async () => {
    const w = await setup()
    const v = await published(w, { file: png() })
    const revision = (await listed(w))[0]!.revision
    await expectFail(updateVersion(w.ana, v.id, { revision, dueDate: '2027-01-20' }), 403, 'forbidden')
    for (const change of [{ note: 'x' }, { url: 'https://acme.test' }, { approvalRequested: false }]) {
      await expectFail(updateVersion(w.admin, v.id, { revision, ...change }), 409, 'not_draft')
    }
    expect(await updateVersion(w.admin, v.id, { revision, dueDate: '2027-01-20' })).toMatchObject({ dueDate: '2027-01-20', revision: revision + 1 })
    expect((await seen(w))[0]!.dueDate).toBe('2027-01-20')
    await expectFail(updateVersion(w.admin, v.id, { revision, dueDate: null }), 409, 'stale')
    const [event] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'deliverable_version.due_date'))
    expect(event).toMatchObject({ resourceId: v.id })

    const agent: Actor = { ...w.admin, kind: 'agent' }
    expect(await needsApprovalFor(routes.updateVersion, agent, { id: v.id }, { revision: 1 })).toBe(true)
    const draft = await addVersion(w.admin, w.logo.id, { file: png() })
    expect(await needsApprovalFor(routes.updateVersion, agent, { id: draft.id }, { revision: 1 })).toBe(false)
    expect(await needsApprovalFor(routes.copyVersion, agent, { id: v.id }, undefined)).toBe(false)
  })
})

describe('editing a draft', () => {
  it('everything but the number, swapping file and address, and an edit makes an earlier review stale', async () => {
    const w = await setup()
    const v = await addVersion(w.admin, w.logo.id, { file: png(), note: 'Primera' })
    const [file] = await getDb().select().from(files)
    const reviewed = (await drafts(w)).map(({ kind, id, revision }) => ({ kind, id, revision }))

    const web = await updateVersion(w.ana, v.id, { revision: 1, url: 'https://acme.test', note: null })

    expect(web).toMatchObject({ number: 1, url: 'https://acme.test/', note: null, revision: 2 })
    expect((await listed(w))[0]!.file).toBeNull()
    await expect(readFile(filePath(file!.storageKey))).rejects.toThrow()
    await expectFail(publishPortal(w.admin, w.web.id, reviewed), 409, 'publication_stale')
    await expectFail(updateVersion(w.ana, v.id, { revision: 1, note: 'tard' }), 409, 'stale')
    await expectFail(updateVersion(w.ana, v.id, { revision: 2, url: null }), 400, 'version_empty')
    await expectFail(updateVersion(w.carla, v.id, { revision: 2, note: 'x' }), 403, 'forbidden')
  })
})

describe('publishing never goes backwards', () => {
  it('J1 an older draft cannot be published, is flagged and not ticked, and becomes the next version', async () => {
    const w = await setup()
    const old = await addVersion(w.ana, w.logo.id, { file: png('vell.png'), dueDate: '2027-01-15' })
    const newer = await addVersion(w.ana, w.logo.id, { file: png('nou.png') })
    await publishVersion(w.admin, newer.id)

    await expectFail(publishVersion(w.admin, old.id), 409, 'newer_version_published')
    const [flagged] = await drafts(w)
    expect(flagged).toMatchObject({ id: old.id, newerPublished: 2, nextNumber: 3, replaces: null })
    await expectFail(publishPortal(w.admin, w.web.id, [{ kind: 'version', id: old.id, revision: flagged!.revision }]), 409, 'newer_version_published')
    expect(keptTicks(await drafts(w), new Map([[draftKey(flagged!), stateOf(flagged!)]])).kept.size).toBe(0)

    const moved = await copyVersion(w.ana, old.id)

    expect(moved).toMatchObject({ number: 3, status: 'draft', dueDate: '2027-01-15' })
    expect(await drafts(w)).toMatchObject([{ id: moved.id, number: 3, newerPublished: null, replaces: 2, file: { name: 'vell.png' } }])
    expect((await listed(w)).map(v => v.number)).toEqual([3, 2])
  })
})

describe('taking a version back', () => {
  it('B11 the previous one comes back with its own decision, said before confirming; the last one takes the file away', async () => {
    const w = await setup()
    const v1 = await published(w, { file: png() })
    await portalDecide(w.carla, v1.id, { decision: 'approved' })
    const v2 = await published(w, { file: png() })
    await portalDecide(w.carla, v2.id, { decision: 'changes_requested', comment: 'No' })
    expect((await listed(w)).map(v => v.withdrawal)).toEqual([{ seen: 1, answer: 'approved' }, { seen: 2, answer: 'changes_requested' }])
    const mails = (await getDb().select().from(emailOutbox)).length

    await withdrawVersion(w.admin, v2.id)

    expect(await seen(w)).toMatchObject([{ number: 1, canDecide: true, decision: { state: 'approved' } }])
    expect((await listDecisions(w.admin, w.logo.id)).map(d => [d.number, d.withdrawn])).toEqual([[2, true], [1, false]])
    expect((await listed(w)).map(v => v.withdrawal)).toEqual([null, { seen: null, answer: 'none' }])
    await withdrawVersion(w.admin, v1.id)
    expect(await portalDeliverables(w.carla, w.web.id)).toEqual([])
    expect((await getDb().select().from(emailOutbox)).length).toBe(mails)
  })

  it('B11 says when the client will have to answer again, or has nothing to answer', async () => {
    const w = await setup()
    await published(w, { file: png() })
    await published(w, { file: png() })
    expect((await listed(w))[0]!.withdrawal).toEqual({ seen: 1, answer: 'pending' })
    await published(w, { file: png(), approvalRequested: false })
    await published(w, { file: png(), approvalRequested: true })
    expect((await listed(w))[0]!.withdrawal).toEqual({ seen: 3, answer: 'none' })
  })

  it('B12 a withdrawn version is not edited: a copy is a new draft with the next number and no decision', async () => {
    const w = await setup()
    const v1 = await published(w, { file: png(), note: 'Bona', dueDate: '2027-01-15' })
    await portalDecide(w.carla, v1.id, { decision: 'approved' })
    await withdrawVersion(w.admin, v1.id)
    await expectFail(updateVersion(w.admin, v1.id, { revision: (await listed(w))[0]!.revision, note: 'x' }), 409, 'not_draft')

    const copy = await copyVersion(w.ana, v1.id)

    expect(copy).toMatchObject({ number: 2, status: 'draft', note: 'Bona', dueDate: null, approvalRequested: true, revision: 1, authorId: w.ana.userId })
    expect(await listed(w)).toMatchObject([{ number: 2, decision: null, file: { name: 'logo.png' } }, { number: 1, status: 'withdrawn' }])
    const [a, b] = await getDb().select().from(files)
    expect(b!.storageKey).not.toBe(a!.storageKey)
    expect(await readFile(filePath(b!.storageKey))).toEqual(PNG)
    await expectFail(copyVersion(w.carla, v1.id), 403, 'forbidden')
  })
})

describe('the version being prepared', () => {
  it('G8 is the number the next version really takes, for the client and for the team', async () => {
    const w = await setup()
    const first = await published(w, { url: 'https://a.test/1' })
    await portalDecide(w.carla, first.id, { decision: 'changes_requested', comment: 'Bigger' })
    const promised = async () => {
      const client = (await portalHome(w.carla)).projects[0]!.preparing.map(p => p.number)
      const team = (await getProjectPortal(w.admin, w.web.id)).ours.flatMap(t => t.kind === 'changes' ? [[t.number, t.draft]] : [])
      return { client, team }
    }
    expect(await promised()).toEqual({ client: [2], team: [[2, false]] })

    const gone = await published(w, { url: 'https://a.test/2' })
    await withdrawVersion(w.admin, gone.id)
    expect(await promised()).toEqual({ client: [3], team: [[3, false]] })

    const draft = await addVersion(w.admin, w.logo.id, { url: 'https://a.test/3' })
    expect(draft.number).toBe(3)
    expect(await promised()).toEqual({ client: [3], team: [[3, true]] })
  })
})

describe('seeing a file on screen', () => {
  let sendInlineFile: typeof import('../server/utils/handler').sendInlineFile
  beforeAll(async () => {
    // The handler helpers reach h3 through Nitro's auto-imports.
    for (const [name, fn] of Object.entries({ setHeader, setHeaders, sendStream })) vi.stubGlobal(name, fn)
    sendInlineFile = (await import('../server/utils/handler')).sendInlineFile
  })

  it('only images up to 10 MB and PDFs are shown inline, never cached or sniffed; the rest is not', async () => {
    const w = await setup()
    const shown = async (data: Buffer, name: string, size?: number) => {
      const v = await published(w, { file: { data, name } })
      const f = await portalVersionFile(w.carla, v.id)
      const handle = toWebHandler(createApp().use(createRouter().get('/f', eventHandler(e => sendInlineFile(e, size ? { ...f, size } : f)))))
      return handle(new Request('http://localhost/f'))
    }
    const image = await shown(PNG, 'logo.png')
    expect(image.status).toBe(200)
    expect(Object.fromEntries(image.headers)).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' })
    expect(image.headers.get('content-disposition')).toMatch(/^inline; /)
    expect(image.headers.get('content-security-policy')).toContain('default-src \'none\'')
    const pdf = await shown(PDF, 'logo.pdf')
    expect(pdf.headers.get('content-security-policy')).toBe('frame-ancestors \'none\'')
    // An executable extension with image bytes is served as the image it is; text that looks like a page never is.
    expect((await shown(Buffer.from('<html><script>alert(1)</script>'), 'logo.png')).status).toBe(415)
    expect((await shown(PNG, 'big.png', 10 * 1024 * 1024 + 1)).status).toBe(415)
    expect((await seen(w)).map(v => v.view)).toEqual(['image', null, 'pdf', 'image'])
  })

  it('what is not published has no file to show: the same 404 as the download', async () => {
    const w = await setup()
    const draft = await addVersion(w.admin, w.logo.id, { file: png() })
    await expectFail(portalVersionFile(w.carla, draft.id), 404, 'not_found')
  })
})
