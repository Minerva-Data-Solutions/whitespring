// v0.48.0 client-portal: what the portal must still hold when things change under it — the client's account, their
// access, the project's state, two people at once, a retry or a failed notice.
import { readdir, readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cutText } from '../shared/utils/cut-text'
import { getDb } from '../server/database'
import { automationEvents, clientDocuments, deliverableVersions, emailOutbox, notifications, projects, versionDecisions } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess, setClientAccess } from '../server/services/client-access'
import { archiveClientDocument, listClientDocuments, reviewClientDocument } from '../server/services/client-documents'
import { setClientQuota } from '../server/services/client-quota'
import { commentOnRequest, createRequestForClient, getRequest, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, listDecisions, publishVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { processOutbox, type MailMessage } from '../server/services/mail'
import {
  portalBeginUpload, portalComment, portalComments, portalCreateRequest, portalDecide, portalDocumentFile, portalDocuments, portalMarkRead, portalNotifications,
  portalDeliverables, portalHome, portalReplyRequest, portalRequest, portalRequests, portalStoreDocument, portalUnreadNotifications, portalWithdrawDocument,
} from '../server/services/portal'
import {
  createClientAsk, listClientAsks, portalAddAskFile, portalAsks, portalBeginAskUpload, portalOpenAnswer, portalSubmitAnswer, portalWithdrawAnswer,
  reviewAskAnswer, storeAskFile, withdrawClientAsk,
} from '../server/services/portal/asks'
import { portalConversations, titleFrom } from '../server/services/portal/conversations'
import { previewProjectPortal } from '../server/services/portal/preview'
import { publishPortal } from '../server/services/portal/publications'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { expectFail, makeUser, resetDb } from './helpers'

const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
beforeEach(resetDb)
afterEach(async () => {
  for (const k of Object.keys(SMTP)) delete process.env[k]
  await getDb().execute(sql`drop trigger if exists refuse_notice on notifications`)
})

const PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2])
type Who = Awaited<ReturnType<typeof loadActor>>

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = { ...await makeUser('member', 'Ana'), canPublish: true }
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const newProject = (name: string, clientId: string | null = acme.id) => createProject(admin, { areaId: area.id, name, clientId, ownerId: ana.userId })
  const openProject = async (name: string, clientId = acme.id) => {
    const p = await newProject(name, clientId)
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    return p
  }
  const web = await openProject('Acme web')
  const shop = await openProject('Acme shop')
  Object.assign(process.env, SMTP)
  const client = async (name: string, clientId = acme.id) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name, email: `${name.toLowerCase()}@client.test`, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return { admin, ana, area, acme, globex, web, shop, newProject, client, carla: await client('Carla'), jordi: await client('Jordi'), gina: await client('Gina', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

const patch = async (w: World, id: string, changes: Parameters<typeof updateProject>[3]) => updateProject(w.admin, id, (await getProject(w.admin, id)).version, changes)
const portalSwitch = async (w: World, id: string, enabled: boolean) => setProjectPortal(w.admin, id, { version: (await getProject(w.admin, id)).version, enabled })
async function asked(w: World, kind: 'photos' | 'files' | 'text' = 'photos', title = 'Fotos del taller') {
  const a = await createClientAsk(w.ana, w.web.id, { kind, title })
  await publishPortal(w.admin, w.web.id, [{ kind: 'ask', id: a.id, revision: a.version }])
  return a
}
const add = async (who: Who, answerId: string, name = 'a.png') => {
  const upload = await portalBeginAskUpload(who, answerId, PNG.length)
  return portalAddAskFile(who, upload, await storeAskFile(who, Readable.from([PNG]), name))
}
async function preparing(who: Who, askId: string, names = ['a.png']) {
  const { id } = await portalOpenAnswer(who, askId, {})
  const files = []
  for (const n of names) files.push(await add(who, id, n))
  return { id, files }
}
async function answered(who: Who, askId: string, names = ['a.png']) {
  const r = await preparing(who, askId, names)
  await portalSubmitAnswer(who, r.id)
  return r
}
const loose = async (who: Who, projectId: string, requestId: string | null = null) =>
  portalStoreDocument(who, await portalBeginUpload(who, projectId, requestId, PNG.length), Readable.from([PNG]), 'solt.png')
async function file(w: World, title = 'Logo') {
  const d = await createDeliverable(w.admin, w.web.id, { title })
  const v = await addVersion(w.admin, d.id, { url: 'https://preview.example.com/a' })
  await publishVersion(w.admin, v.id)
  return { id: d.id, versionId: v.id }
}
const onDisk = async () => (await readdir(process.env.FILES_DIR!, { recursive: true }).catch(() => [])).filter(f => /[0-9a-f]{32}(\.part)?$/.test(String(f))).length
const events = async (type: string) => getDb().select().from(automationEvents).where(eq(automationEvents.type, type))
const notices = async (kind: string) => getDb().select().from(notifications).where(eq(notifications.kind, kind))
const mails = async (kind?: string) => getDb().select().from(emailOutbox).where(kind ? eq(emailOutbox.kind, kind) : undefined)
const delivered = async () => {
  const sent: MailMessage[] = []
  await processOutbox({ sendMail: async m => sent.push(m) }, 100)
  return sent
}
/** The next notice of this kind cannot be written, as if its insert failed. */
async function refuseNotices(kind: string) {
  await getDb().execute(sql`create or replace function refuse_notice() returns trigger language plpgsql as $$
    begin if new.kind = tg_argv[0] then raise exception 'refused'; end if; return new; end $$`)
  await getDb().execute(sql.raw(`create trigger refuse_notice before insert on notifications for each row execute function refuse_notice('${kind}')`))
}
/** Holds the project's row as publishing does, lets `during` start and wait on it, and makes `change` before letting go. */
async function whileProjectIsBusy<T>(projectId: string, during: () => Promise<T>, change: (tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0]) => Promise<unknown>) {
  let waiting!: Promise<T>
  await getDb().transaction(async (tx) => {
    await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).for('update')
    waiting = during()
    waiting.catch(() => {})
    await new Promise(resolve => setTimeout(resolve, 300))
    await change(tx)
  })
  return waiting
}

describe('a project the client has been let into keeps its client', () => {
  it('refuses to change or remove the client once the portal was opened, paused included', async () => {
    const w = await setup()
    expect((await getProject(w.admin, w.web.id)).clientFixed).toBe(true)
    await expectFail(patch(w, w.web.id, { clientId: w.globex.id }), 409, 'portal_in_use')
    await expectFail(patch(w, w.web.id, { clientId: null }), 409, 'portal_in_use')
    await portalSwitch(w, w.web.id, false)
    await expectFail(patch(w, w.web.id, { clientId: w.globex.id }), 409, 'portal_in_use')
    expect((await patch(w, w.web.id, { clientId: w.acme.id, name: 'Acme web 2' })).name).toBe('Acme web 2')
  })

  it('refuses it also with something of the client on a project never opened; an empty one can still change', async () => {
    const w = await setup()
    const empty = await w.newProject('Buit')
    expect((await getProject(w.admin, empty.id)).clientFixed).toBe(false)
    expect((await patch(w, empty.id, { clientId: w.globex.id })).clientId).toBe(w.globex.id)

    const called = await w.newProject('Trucada')
    await createRequestForClient(w.admin, called.id, { kind: 'question', title: 'Horari', body: 'Quin horari?' })
    await expectFail(patch(w, called.id, { clientId: w.globex.id }), 409, 'portal_in_use')
  })

  it('gives nothing the first company sent to another one, even if the project was moved before this rule', async () => {
    const w = await setup()
    const a = await asked(w, 'text', 'Horari')
    const { id } = await portalOpenAnswer(w.carla, a.id, { body: 'Secret d\'Acme' })
    await portalSubmitAnswer(w.carla, id)
    const r = await portalCreateRequest(w.carla, w.web.id, { body: 'Dubte secret' })
    const doc = await loose(w.carla, w.web.id)
    const logo = await file(w)
    await portalComment(w.carla, logo.id, { body: 'Comentari secret' })
    await portalDecide(w.carla, logo.versionId, { decision: 'approved' })
    await getDb().update(projects).set({ clientId: w.globex.id }).where(eq(projects.id, w.web.id))

    expect((await portalAsks(w.gina, w.web.id))[0]).toMatchObject({ state: 'waiting', answer: null })
    expect(await portalDocuments(w.gina, w.web.id)).toEqual([])
    await expectFail(portalDocumentFile(w.gina, doc.id), 404)
    expect(await portalRequests(w.gina, w.web.id)).toEqual([])
    await expectFail(portalRequest(w.gina, r.id), 404)
    expect(await portalConversations(w.gina, w.web.id)).toEqual([])
    expect(await portalComments(w.gina, logo.id)).toEqual([])
    // H1: nor who approved it, and the approval is still theirs to give.
    expect((await portalDeliverables(w.gina, w.web.id))[0]!.versions[0]).toMatchObject({ decision: { state: 'pending', decidedByName: null, decidedAt: null }, canDecide: true })
    expect((await portalHome(w.gina)).waiting).toContainEqual(expect.objectContaining({ versionId: logo.versionId }))
    const preview = await previewProjectPortal(w.admin, w.web.id, { view: 'live' })
    expect(preview.deliverables[0]!.versions[0]!.decision.state).toBe('pending')
    expect(preview.home.waiting).toContainEqual(expect.objectContaining({ versionId: logo.versionId }))
    // The team keeps the whole story.
    expect(await listDecisions(w.admin, logo.id)).toMatchObject([{ decision: 'approved' }])
    await portalDecide(w.gina, logo.versionId, { decision: 'changes_requested', comment: 'Més gran' })
    expect((await portalDeliverables(w.gina, w.web.id))[0]!.versions[0]!.decision).toMatchObject({ state: 'changes_requested', mine: true })
  })
})

describe('a message without a title never leaves the conversation as one', () => {
  it('U13: events, notices and mails name it by its kind, replies and status changes included; notices add the project', async () => {
    const w = await setup()
    const secret = 'La contrasenya és blau-27'
    const r = await portalCreateRequest(w.carla, w.web.id, { body: secret })
    await portalReplyRequest(w.carla, r.id, { body: 'i també verd-3' })
    await commentOnRequest(w.ana, r.id, { audience: 'client', body: 'Rebut' })
    await setRequestStatus(w.admin, r.id, { version: (await getRequest(w.admin, r.id)).version, status: 'resolved', reason: 'Fet' })

    const outward = JSON.stringify([await events('client_request.created'), await events('client_comment.created'), await events('client_request.status_changed'), await getDb().select().from(notifications), await mails()])
    expect(outward).not.toContain('contrasenya')
    expect((await events('client_request.created'))[0]!.data.title).toBe('Un dubte')
    expect((await events('client_comment.created'))[0]!.data.resourceTitle).toBe('Un dubte')
    expect((await events('client_request.status_changed'))[0]!.data.title).toBe('Un dubte')
    const project = (await getProject(w.admin, w.web.id)).name
    // Two untitled questions must not read alike in the list of notices.
    expect((await notices('client_request'))[0]!.title).toBe(`Un dubte · ${project}`)
    expect((await notices('request_reply'))[0]!.title).toBe(`Un dubte · ${project}`)
    expect((await mails('clientReply'))[0]!.subject).toContain('Un dubte')
    expect((await portalConversations(w.carla, w.web.id))[0]!.title).toBe(secret)
    expect((await getRequest(w.admin, r.id)).title).toBe(secret)
  })

  it('a title the client did write stays', async () => {
    const w = await setup()
    await portalCreateRequest(w.carla, w.web.id, { kind: 'change', title: 'El menú', body: 'Canvieu-lo' })
    expect((await events('client_request.created'))[0]!.data.title).toBe('El menú')
  })

  it('a title is never cut through a character', () => {
    for (const body of [`${'a'.repeat(79)}😀 més`, `${'a'.repeat(79)}😀`.repeat(2)]) expect(titleFrom(body).isWellFormed()).toBe(true)
    expect(cutText('ab😀', 3)).toBe('ab')
    expect(cutText('ab😀', 4)).toBe('ab😀')
  })
})

describe('what is sent is what the person saw', () => {
  it('refuses a response whose files are not the ones on screen, and says how many went', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id, ['vella.png'])
    const fresh = await add(w.carla, r.id, 'nova.png')
    await expectFail(portalSubmitAnswer(w.carla, r.id, undefined, { fileIds: [fresh.id] }), 409, 'answer_changed')
    expect((await listClientAsks(w.ana, w.web.id))[0]!.answer).toBeNull()
    expect(await portalSubmitAnswer(w.carla, r.id, undefined, { fileIds: [fresh.id, r.files[0]!.id] })).toMatchObject({ files: 2 })
  })

  it('a response taken back cannot be sent again, and the same key gives the first answer', async () => {
    const w = await setup()
    const a = await asked(w, 'text', 'Horari')
    const { id } = await portalOpenAnswer(w.carla, a.id, { body: 'De 9 a 2' })
    const first = await portalSubmitAnswer(w.carla, id, 'k1')
    await portalWithdrawAnswer(w.carla, id)
    await expectFail(portalSubmitAnswer(w.carla, id), 409, 'answer_changed')
    expect(await events('client_ask.answered')).toHaveLength(1)
    expect((await portalSubmitAnswer(w.carla, id, 'k1')).id).toBe(first.id)
    expect(await events('client_ask.answered')).toHaveLength(1)
    expect((await portalOpenAnswer(w.carla, a.id, { body: 'De 9 a 1' })).id).not.toBe(id)
  })

  it('each file of a group carries its own time', async () => {
    const w = await setup()
    const a = await asked(w)
    await answered(w.carla, a.id, ['foto.png', 'foto.png'])
    const [{ answer }] = await portalAsks(w.carla, w.web.id) as [Awaited<ReturnType<typeof portalAsks>>[number]]
    expect(answer!.files.every(f => f.createdAt instanceof Date)).toBe(true)
    expect(+answer!.files[0]!.createdAt).toBeLessThan(+answer!.files[1]!.createdAt)
  })
})

describe('what was taken back stays taken back', () => {
  it('the team cannot bring a withdrawn response to the client again, nor review it', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id)
    const doc = r.files[0]!.id
    await portalWithdrawAnswer(w.carla, r.id)
    await expectFail(archiveClientDocument(w.admin, doc, false), 409, 'file_withdrawn')
    await expectFail(archiveClientDocument(w.admin, doc, true), 409, 'file_withdrawn')
    await expectFail(reviewClientDocument(w.admin, doc), 409, 'file_withdrawn')
    await expectFail(reviewAskAnswer(w.admin, r.id), 404)
    expect(await portalDocuments(w.jordi, w.web.id)).toEqual([])
    expect((await listClientDocuments(w.admin, w.web.id, { archived: true }))[0]).toMatchObject({ withdrawn: true })
  })

  it('the same for one file, on its own or out of a group; a file the team archived comes back', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['1.png', '2.png'])
    await portalWithdrawDocument(w.carla, r.files[0]!.id)
    const alone = await loose(w.carla, w.web.id)
    await portalWithdrawDocument(w.carla, alone.id)
    for (const id of [r.files[0]!.id, alone.id]) await expectFail(archiveClientDocument(w.admin, id, false), 409, 'file_withdrawn')

    await archiveClientDocument(w.admin, r.files[1]!.id, true)
    await archiveClientDocument(w.admin, r.files[1]!.id, false)
    expect((await portalDocuments(w.jordi, w.web.id)).map(d => d.id)).toEqual([r.files[1]!.id])
  })

  it('a response once looked at stays looked at, also when that file is archived', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await answered(w.carla, a.id, ['1.png', '2.png'])
    await reviewClientDocument(w.ana, r.files[0]!.id)
    await archiveClientDocument(w.ana, r.files[0]!.id, true)
    await expectFail(portalWithdrawAnswer(w.carla, r.id), 409, 'answer_reviewed')
    await expectFail(portalWithdrawDocument(w.carla, r.files[1]!.id), 409, 'answer_reviewed')
    expect((await portalAsks(w.carla, w.web.id))[0]).toMatchObject({ state: 'reviewed', answer: { canWithdraw: false } })
  })
})

describe('notices and mails follow the access of whoever reads them', () => {
  async function told(w: World) {
    const logo = await file(w, 'Logo secret')
    await createComment(w.ana, logo.id, { audience: 'client', body: 'Mireu-ho' })
    return logo
  }
  const mine = async (who: Who) => ({ list: await portalNotifications(who, {}), count: await portalUnreadNotifications(who) })

  it('a reader whose projects were narrowed sees, counts, reads and gets nothing of the lost one', async () => {
    const w = await setup()
    await told(w)
    expect((await mine(w.carla)).count.unread).toBe(2)
    await setClientAccess(w.admin, w.acme.id, w.carla.userId, { allProjects: false, projectIds: [w.shop.id] })

    expect(await mine(w.carla)).toEqual({ list: [], count: { unread: 0, conversations: {} } })
    expect(await portalMarkRead(w.carla, { all: true })).toEqual({ updated: 0 })
    const sent = await delivered()
    expect(sent.filter(m => m.to === 'carla@client.test')).toEqual([])
    expect(sent.filter(m => m.to === 'jordi@client.test')).toHaveLength(2)
    expect((await mails()).filter(m => m.to === 'carla@client.test' && m.kind !== 'clientInvite').map(m => [m.status, m.attempts])).toEqual([['dropped', 0], ['dropped', 0]])
    expect((await mine(w.jordi)).count.unread).toBe(2)
  })

  it('a paused portal delivers nothing, and team mails still go', async () => {
    const w = await setup()
    await told(w)
    const [teamMail] = await getDb().insert(emailOutbox).values({ to: 'team@example.test', kind: 'notification', subject: 's', text: 't' }).returning()
    await portalSwitch(w, w.web.id, false)
    expect((await mine(w.carla)).list).toEqual([])
    const sent = await delivered()
    expect(sent.map(m => m.to).filter(to => !to.endsWith('@client.test'))).toContain(teamMail!.to)
    expect(sent.filter(m => m.subject.includes('Logo secret') || m.text.includes('Logo secret'))).toEqual([])
  })

  it('a revoked person gets no queued mail; a notice or mail of unknown project is not shown', async () => {
    const w = await setup()
    await told(w)
    await getDb().insert(notifications).values({ userId: w.jordi.userId, kind: 'request_reply', title: 'Antic', resourceType: 'deliverable', resourceId: 'x', path: '/portal' })
    await getDb().insert(emailOutbox).values({ to: 'jordi@client.test', kind: 'clientReply', subject: 'Antic', text: 'Antic' })
    expect((await portalNotifications(w.jordi, {})).map(n => n.title)).not.toContain('Antic')
    await revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
    const sent = await delivered()
    expect(sent.filter(m => m.to === 'carla@client.test' || m.subject === 'Antic')).toEqual([])
  })

  it('the update gives old notices and queued mails their project back', async () => {
    const w = await setup()
    const request = await portalCreateRequest(w.carla, w.web.id, { body: 'Hola' })
    await commentOnRequest(w.ana, request.id, { body: 'Bon dia', audience: 'client' })
    await asked(w)
    const known = async () => ({
      notices: (await getDb().select({ id: notifications.id, project: notifications.projectId }).from(notifications).where(sql`${notifications.kind} in ('portal_published', 'request_reply')`).orderBy(notifications.id)),
      mails: (await getDb().select({ id: emailOutbox.id, reader: emailOutbox.readerId, project: emailOutbox.projectId }).from(emailOutbox).where(sql`${emailOutbox.kind} in ('clientReply', 'clientPublished')`).orderBy(emailOutbox.id)),
    })
    const before = await known()
    expect(before.notices.length).toBeGreaterThan(0)
    expect(before.mails.length).toBeGreaterThan(0)
    await getDb().update(notifications).set({ projectId: null })
    await getDb().update(emailOutbox).set({ readerId: null, projectId: null })
    const dir = new URL('../server/database/migrations/', import.meta.url)
    const name = (await readdir(dir)).find(f => f.endsWith('_portal_notice_project.sql'))!
    for (const statement of (await readFile(new URL(name, dir), 'utf8')).split('--> statement-breakpoint')) {
      if (/^UPDATE/m.test(statement)) await getDb().execute(sql.raw(statement))
    }
    expect(await known()).toEqual(before)
  })

  it('a portal notice carries no internal key', async () => {
    const w = await setup()
    await told(w)
    const list = await portalNotifications(w.carla, {})
    expect(list.map(n => n.dedupeKey)).toEqual([null, null])
    expect(JSON.stringify(list)).not.toContain(w.carla.userId)
  })

  it('a repeated reply tells nobody new', async () => {
    const w = await setup()
    const logo = await file(w)
    const r = await portalCreateRequest(w.carla, w.web.id, { body: 'Hola' })
    await createComment(w.ana, logo.id, { audience: 'client', body: 'u' }, 'k1')
    await commentOnRequest(w.ana, r.id, { audience: 'client', body: 'dos' }, 'k2')
    await portalComment(w.carla, logo.id, { body: 'tres' }, 'k3')
    const before = (await getDb().select().from(notifications)).length
    const queued = (await mails()).filter(m => m.kind !== 'clientInvite').length
    const late = await w.client('Laia')
    await createComment(w.ana, logo.id, { audience: 'client', body: 'u' }, 'k1')
    await commentOnRequest(w.ana, r.id, { audience: 'client', body: 'dos' }, 'k2')
    await portalComment(w.carla, logo.id, { body: 'tres' }, 'k3')
    expect((await getDb().select().from(notifications)).length).toBe(before)
    expect((await mails()).filter(m => m.kind !== 'clientInvite')).toHaveLength(queued)
    expect(await portalNotifications(late, {})).toEqual([])
  })

  it('the count says in one answer how many conversations of each project have something unread', async () => {
    const w = await setup()
    const logo = await told(w)
    await createComment(w.ana, logo.id, { audience: 'client', body: 'I això' })
    const r = await portalCreateRequest(w.carla, w.web.id, { body: 'Hola' })
    await commentOnRequest(w.ana, r.id, { audience: 'client', body: 'Bon dia' })
    expect((await portalUnreadNotifications(w.carla)).conversations).toEqual({ [w.web.id]: 2 })
  })
})

describe('a failed notice never loses a file', () => {
  it('a loose upload whose notice fails is not recorded and leaves no bytes', async () => {
    const w = await setup()
    const before = await onDisk()
    await refuseNotices('client_files')
    await expect(loose(w.carla, w.web.id)).rejects.toThrow()
    expect(await portalDocuments(w.carla, w.web.id)).toEqual([])
    expect(await onDisk()).toBe(before)
  })

  it('a response whose notice fails is not sent, and can be sent again', async () => {
    const w = await setup()
    const a = await asked(w)
    const r = await preparing(w.carla, a.id)
    await refuseNotices('client_ask_answered')
    await expect(portalSubmitAnswer(w.carla, r.id, 'k1')).rejects.toThrow()
    expect((await listClientAsks(w.ana, w.web.id))[0]!.answer).toBeNull()
    await getDb().execute(sql`drop trigger refuse_notice on notifications`)
    await portalSubmitAnswer(w.carla, r.id, 'k1')
    expect((await listClientAsks(w.ana, w.web.id))[0]!.answer!.files).toHaveLength(1)
  })
})

describe('a client write is checked again when it is written', () => {
  it('a version published while the client was deciding cannot be decided any more', async () => {
    const w = await setup()
    const logo = await file(w)
    const next = await addVersion(w.admin, logo.id, { url: 'https://preview.example.com/b' })
    await expectFail(whileProjectIsBusy(w.web.id,
      () => portalDecide(w.carla, logo.versionId, { decision: 'approved' }, 'k1'),
      tx => tx.update(deliverableVersions).set({ status: 'published', publishedAt: new Date(), publishedBy: w.admin.userId }).where(eq(deliverableVersions.id, next.id)),
    ), 409, 'not_latest_version')
    expect(await getDb().select().from(versionDecisions)).toEqual([])
  })

  it('a file that finishes arriving after the project was finished, paused or unshared is refused and leaves nothing', async () => {
    const w = await setup()
    const a = await asked(w)
    const { id } = await portalOpenAnswer(w.carla, a.id, {})
    const before = await onDisk()
    const started = async () => ({ ask: await portalBeginAskUpload(w.carla, id, PNG.length), alone: await portalBeginUpload(w.carla, w.web.id, null, PNG.length) })
    const finish = async (s: Awaited<ReturnType<typeof started>>, status: number, code?: string) => {
      await expectFail(portalAddAskFile(w.carla, s.ask, await storeAskFile(w.carla, Readable.from([PNG]), 'a.png')), status, code)
      await expectFail(portalStoreDocument(w.carla, s.alone, Readable.from([PNG]), 'b.png'), status, code)
    }

    const whileOpen = await started()
    await patch(w, w.web.id, { status: 'completed' })
    await finish(whileOpen, 409, 'project_closed')
    await patch(w, w.web.id, { status: 'active' })
    await portalSwitch(w, w.web.id, false)
    await finish(whileOpen, 404)
    await portalSwitch(w, w.web.id, true)
    await setClientAccess(w.admin, w.acme.id, w.carla.userId, { allProjects: false, projectIds: [w.shop.id] })
    await finish(whileOpen, 404)
    await revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
    await finish(whileOpen, 401)

    expect(await getDb().select().from(clientDocuments)).toEqual([])
    expect(await onDisk()).toBe(before)
  })

  it('a file for a conversation closed while it travelled is refused', async () => {
    const w = await setup()
    const r = await portalCreateRequest(w.carla, w.web.id, { body: 'Hola' })
    const ctx = await portalBeginUpload(w.carla, w.web.id, r.id, PNG.length)
    await setRequestStatus(w.admin, r.id, { version: 1, status: 'resolved' })
    await expectFail(portalStoreDocument(w.carla, ctx, Readable.from([PNG]), 'b.png'), 409, 'request_closed')
  })

  it('publishing, withdrawing and the client writing at once never block each other', async () => {
    const w = await setup()
    for (let round = 0; round < 6; round++) {
      const a = await asked(w, 'files', `Fotos ${round}`)
      const logo = await file(w, `Logo ${round}`)
      const next = await addVersion(w.admin, logo.id, { url: 'https://preview.example.com/b' })
      const r = await preparing(w.carla, a.id)
      const talk = await portalCreateRequest(w.carla, w.web.id, { body: 'Hola' })
      const results = await Promise.allSettled([
        add(w.carla, r.id), loose(w.carla, w.web.id), loose(w.jordi, w.web.id, talk.id), portalSubmitAnswer(w.carla, r.id),
        portalDecide(w.carla, logo.versionId, { decision: 'approved' }), portalReplyRequest(w.carla, talk.id, { body: 'x' }),
        setRequestStatus(w.admin, talk.id, { version: 1, status: 'in_progress' }), publishVersion(w.admin, next.id), withdrawClientAsk(w.admin, a.id),
      ])
      const unexpected = results.flatMap(x => (x.status === 'rejected' && !(x.reason as { statusCode?: number }).statusCode ? [String(x.reason?.cause ?? x.reason)] : []))
      expect(unexpected).toEqual([])
    }
  })

  it('a refused upload over the quota does not say how much space others use', async () => {
    const w = await setup()
    const a = await asked(w)
    await preparing(w.carla, a.id)
    await setClientQuota(w.admin, w.acme.id, PNG.length + 1)
    const err = await portalBeginUpload(w.jordi, w.web.id, null, PNG.length).then(() => null, (e: { data?: unknown }) => e.data)
    expect(err).toEqual({ code: 'quota_exceeded', limitBytes: PNG.length + 1 })
  })
})
