// v0.48.0 client-portal OR-5: the client's conversations (requests and file threads), what is unread, «Escriu-nos» with
// one field, and the team's replies on a file.
import { and, eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { commentDeliveries, emailOutbox, notifications } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess, setClientAccess } from '../server/services/client-access'
import { commentOnRequest, getRequest, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, publishVersion, updateDeliverable, withdrawVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import {
  portalBeginUpload, portalComment, portalComments, portalCreateRequest, portalDecide, portalDocuments, portalNotifications, portalProject, portalReplyRequest,
  portalRequest, portalStoreDocument, portalWithdrawDocument,
} from '../server/services/portal'
import { portalConversations, portalReadConversation } from '../server/services/portal/conversations'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { Readable } from 'node:stream'
import { expectFail, makeUser, resetDb } from './helpers'

const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
beforeEach(resetDb)
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const marc = { ...await makeUser('member', 'Marc'), canPublish: true }
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, marc.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const openProject = async (name: string, clientId = acme.id) => {
    const p = await createProject(admin, { areaId: area.id, name, clientId, ownerId: marc.userId })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    return p
  }
  const web = await openProject('Acme web')
  const shop = await openProject('Acme shop')
  const other = await openProject('Globex web', globex.id)
  const client = async (name: string, clientId: string) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name, email: `${name.toLowerCase()}@client.test`, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return { admin, marc, acme, web, shop, other, carla: await client('Carla', acme.id), jordi: await client('Jordi', acme.id), gina: await client('Gina', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

async function file(w: World, projectId: string, title: string, { publish = true } = {}) {
  const d = await createDeliverable(w.admin, projectId, { title })
  const v = await addVersion(w.admin, d.id, { url: 'https://preview.example.com/a' })
  if (publish) await publishVersion(w.admin, v.id)
  return { id: d.id, versionId: v.id }
}
async function nextVersion(w: World, deliverableId: string) {
  const v = await addVersion(w.admin, deliverableId, { url: 'https://preview.example.com/b' })
  await publishVersion(w.admin, v.id)
  return v
}
const say = (w: World, deliverableId: string, body: string, audience: 'client' | 'internal' = 'client') => createComment(w.marc, deliverableId, { audience, body })
const ask = (w: World, body: string, extra: Partial<Parameters<typeof portalCreateRequest>[2]> = {}) =>
  portalCreateRequest(w.carla, w.web.id, { body, ...extra })
const talks = (w: World, actor = w.carla, projectId = w.web.id) => portalConversations(actor, projectId)
const finish = async (w: World, projectId: string) => updateProject(w.admin, projectId, (await getProject(w.admin, projectId)).version, { status: 'completed' })
const pause = async (w: World, projectId: string) => setProjectPortal(w.admin, projectId, { version: (await getProject(w.admin, projectId)).version, enabled: false })
const resolve = async (w: World, id: string, reason?: string) => setRequestStatus(w.admin, id, { version: (await getRequest(w.admin, id)).version, status: 'resolved', reason })
const noticesOf = async (userId: string) => getDb().select().from(notifications).where(eq(notifications.userId, userId))
const fileNotices = async (userId: string, deliverableId: string) => (await noticesOf(userId)).filter(n => n.kind === 'request_reply' && n.resourceId === deliverableId)

describe('OR-5 a reply of the team on a file (B32)', () => {
  it('B32: tells every client reader once, by mail too, with the title and never the text', async () => {
    Object.assign(process.env, SMTP)
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await getDb().delete(emailOutbox)
    const c = await createComment(w.marc, logo.id, { audience: 'client', body: 'El blau nou és secret' }, 'k1')
    await createComment(w.marc, logo.id, { audience: 'client', body: 'El blau nou és secret' }, 'k1')

    for (const who of [w.carla, w.jordi]) {
      const [n, ...rest] = await fileNotices(who.userId, logo.id)
      expect(rest).toEqual([])
      expect(n).toMatchObject({ resourceType: 'deliverable', title: 'Logo', path: `/portal/projects/${w.web.id}/files/${logo.id}` })
    }
    expect(await fileNotices(w.gina.userId, logo.id)).toEqual([])
    const mails = await getDb().select().from(emailOutbox)
    expect(mails.map(m => m.to).sort()).toEqual(['carla@client.test', 'jordi@client.test'])
    expect(mails[0]!.subject).toContain('Logo')
    expect(mails[0]!.text).toContain(`/portal/projects/${w.web.id}/files/${logo.id}`)
    expect(mails.map(m => m.text).join()).not.toContain('secret')
    expect(await getDb().select().from(commentDeliveries).where(eq(commentDeliveries.commentId, c.id))).toMatchObject([{ readerIds: expect.arrayContaining([w.carla.userId, w.jordi.userId]), deliveredAt: expect.any(Date) }])
  })

  it('B32: an internal comment tells nobody and never appears', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await say(w, logo.id, 'Cost overrun, do not tell', 'internal')
    expect(await fileNotices(w.carla.userId, logo.id)).toEqual([])
    expect(await getDb().select().from(commentDeliveries)).toEqual([])
    expect(await portalComments(w.carla, logo.id)).toEqual([])
    expect(await talks(w)).toEqual([])
  })

  it('B32: a file the client does not see tells nobody', async () => {
    const w = await setup()
    const draft = await file(w, w.web.id, 'Draft', { publish: false })
    const archived = await file(w, w.web.id, 'Archived')
    await updateDeliverable(w.admin, archived.id, { archived: true })
    await say(w, draft.id, 'Not yet')
    await say(w, archived.id, 'Gone')
    expect(await noticesOf(w.carla.userId)).not.toContainEqual(expect.objectContaining({ kind: 'request_reply' }))
  })

  it('B32: on a paused portal the reply is kept as not delivered and nobody is told', async () => {
    Object.assign(process.env, SMTP)
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    const req = await ask(w, 'Hello')
    await pause(w, w.web.id)
    await getDb().delete(emailOutbox)
    await say(w, logo.id, 'On hold')
    await commentOnRequest(w.marc, req.id, { audience: 'client', body: 'On hold too' })
    expect(await fileNotices(w.carla.userId, logo.id)).toEqual([])
    expect(await getDb().select().from(emailOutbox)).toEqual([])
    expect((await getDb().select().from(commentDeliveries)).map(d => [d.readerIds, d.deliveredAt])).toEqual([[[], null], [[], null]])
  })

  it('B32: a reply to a request is recorded as delivered to who sees the project', async () => {
    const w = await setup()
    const req = await ask(w, 'Hello')
    const c = await commentOnRequest(w.marc, req.id, { audience: 'client', body: 'Hi' })
    await commentOnRequest(w.marc, req.id, { audience: 'internal', body: 'Team only' })
    expect(await getDb().select().from(commentDeliveries)).toMatchObject([{ commentId: c.id }])
  })
})

describe('OR-5 conversations of a project', () => {
  it('lists requests and file threads, the latest first, with the last message, the state and what is unread', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await file(w, w.web.id, 'Silent file')
    const old = await ask(w, 'Canviar el telèfon\nEl del peu és antic.')
    await portalComment(w.carla, logo.id, { body: 'Podem provar **un altre** blau?' })
    const fresh = await ask(w, 'Podem cobrar amb Bizum?')
    await commentOnRequest(w.marc, old.id, { audience: 'client', body: 'Canviat.' })
    await resolve(w, old.id)
    await say(w, logo.id, 'I tant!')

    const list = await talks(w)
    expect(list.map(c => [c.type, c.title, c.status, c.unread])).toEqual([
      ['deliverable', 'Logo', null, 1],
      ['client_request', 'Canviar el telèfon', 'resolved', 1],
      ['client_request', 'Podem cobrar amb Bizum?', 'new', 0],
    ])
    expect(list[0]).toMatchObject({ id: logo.id, excerpt: 'I tant!', last: { name: 'Marc', fromTeam: true, mine: false }, at: expect.any(Date) })
    expect(list[2]).toMatchObject({ id: fresh.id, excerpt: 'Podem cobrar amb Bizum?', last: { name: 'Carla', fromTeam: false, mine: true } })
    expect(Object.keys(list[0]!).sort()).toEqual(['at', 'decision', 'excerpt', 'id', 'last', 'status', 'title', 'type', 'unread'])
    // A colleague reads the same list: it is theirs too, with their own unread.
    expect((await talks(w, w.jordi)).map(c => [c.title, c.unread])).toEqual([['Logo', 1], ['Canviar el telèfon', 0], ['Podem cobrar amb Bizum?', 0]])
  })

  it('U3 J5: a decision later than the last message is what the file\'s row says, and it moves it up', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'changes_requested', comment: 'Bluer' })
    await ask(w, 'Later question')
    expect((await talks(w)).map(c => [c.title, c.excerpt, c.decision])).toEqual([
      ['Later question', 'Later question', null],
      ['Logo', 'Bluer', null],
    ])

    await portalDecide(w.carla, logo.versionId, { decision: 'approved' })

    const [first] = await talks(w)
    expect(first).toMatchObject({ title: 'Logo', excerpt: '', decision: { state: 'approved', versionNumber: 1 }, last: { name: 'Carla', fromTeam: false, mine: true }, at: expect.any(Date) })
    expect((await talks(w, w.jordi))[0]).toMatchObject({ decision: { state: 'approved' }, last: { name: 'Carla', mine: false } })
    // A reply after it is the latest thing again.
    await say(w, logo.id, 'Thanks')
    expect((await talks(w))[0]).toMatchObject({ excerpt: 'Thanks', decision: null })

    // H7: an approval of a version taken back says so.
    const second = await nextVersion(w, logo.id)
    await portalDecide(w.carla, second.id, { decision: 'approved' })
    await withdrawVersion(w.admin, second.id)
    expect((await talks(w))[0]).toMatchObject({ decision: { state: 'approved', versionNumber: 2, withdrawn: true } })
  })

  it('never shows an internal note, and one does not move a conversation up', async () => {
    const w = await setup()
    const first = await ask(w, 'First')
    await ask(w, 'Second')
    await commentOnRequest(w.marc, first.id, { audience: 'internal', body: 'INTERNAL-NOTE' })
    const list = await talks(w)
    expect(list.map(c => c.title)).toEqual(['Second', 'First'])
    const json = JSON.stringify(list)
    expect(json).not.toContain('INTERNAL-NOTE')
    for (const secret of [w.marc.userId, w.carla.userId, '@client.test', '@example.test']) expect(json).not.toContain(secret)
  })

  it('keeps out what the client does not see: other projects, drafts and archived files', async () => {
    const w = await setup()
    const draft = await file(w, w.web.id, 'Draft', { publish: false })
    const archived = await file(w, w.web.id, 'Archived')
    const elsewhere = await file(w, w.shop.id, 'Shop file')
    await say(w, draft.id, 'a')
    await say(w, archived.id, 'b')
    await say(w, elsewhere.id, 'c')
    await updateDeliverable(w.admin, archived.id, { archived: true })
    await portalCreateRequest(w.carla, w.shop.id, { body: 'Shop question' })
    expect(await talks(w)).toEqual([])
  })

  it('opening one marks only its own notices of that user as read', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    const req = await ask(w, 'Hello')
    await portalComment(w.jordi, logo.id, { body: 'Mine too' })
    await say(w, logo.id, 'One')
    await say(w, logo.id, 'Two')
    await commentOnRequest(w.marc, req.id, { audience: 'client', body: 'Hi' })

    expect(await portalReadConversation(w.carla, 'deliverable', logo.id)).toEqual({ updated: 2 })
    expect((await talks(w)).map(c => [c.title, c.unread])).toEqual([['Hello', 1], ['Logo', 0]])
    expect((await talks(w, w.jordi)).find(c => c.title === 'Logo')!.unread).toBe(2)
    // What was published about the project is still unread in the bell.
    expect((await portalNotifications(w.carla, { unread: true })).map(n => n.resourceType).sort()).toEqual(['client_request', 'portal_publication'])
    expect(await portalReadConversation(w.carla, 'deliverable', logo.id)).toEqual({ updated: 0 })
  })

  it('security: what is not shared with me is the same 404, and a finished project is still readable', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    const req = await ask(w, 'Hello')
    const refused = async (actor: typeof w.carla, status = 404) => {
      await expectFail(portalConversations(actor, w.web.id), status)
      await expectFail(portalReadConversation(actor, 'deliverable', logo.id), status)
      await expectFail(portalReadConversation(actor, 'client_request', req.id), status)
    }
    await refused(w.gina)
    await expectFail(portalConversations(w.marc, w.web.id), 403)
    await setClientAccess(w.admin, w.acme.id, w.jordi.userId, { allProjects: false, projectIds: [w.shop.id] })
    await refused(w.jordi)
    await pause(w, w.web.id)
    await refused(w.carla)
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, enabled: true })
    await finish(w, w.web.id)
    expect(await talks(w)).toMatchObject([{ title: 'Hello' }])
    expect(await portalReadConversation(w.carla, 'client_request', req.id)).toEqual({ updated: 0 })
    await revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
    await refused(w.carla, 401)
  })
})

describe('OR-5 «Escriu-nos» and «Torna\'n a parlar»', () => {
  it('takes the title from the first line, cut at a word, and a question as the kind', async () => {
    const w = await setup()
    const long = `${'paraula '.repeat(30)}fi\nLa resta`
    const a = await ask(w, '\n  ## Canviar el color   del botó  \nEl blau es veu poc.')
    const b = await ask(w, long)
    const c = await ask(w, 'A given title is kept', { title: 'Mine', kind: 'change' })
    const read = (id: string) => getRequest(w.admin, id)
    expect(await read(a.id)).toMatchObject({ title: 'Canviar el color del botó', kind: 'question' })
    const cut = (await read(b.id)).title
    expect(cut.length).toBeLessThanOrEqual(81)
    expect(cut).toMatch(/^(paraula )+paraula…$/)
    expect(await read(c.id)).toMatchObject({ title: 'Mine', kind: 'change' })
  })

  it('a new request follows a closed one, and both sides see the link', async () => {
    const w = await setup()
    const first = await ask(w, 'El telèfon és antic')
    await resolve(w, first.id, 'Canviat.')
    const again = await ask(w, 'Encara surt l\'antic', { followsId: first.id })
    expect((await portalRequest(w.carla, again.id)).follows).toEqual({ id: first.id, title: 'El telèfon és antic' })
    expect((await getRequest(w.marc, again.id)).follows).toEqual({ id: first.id, title: 'El telèfon és antic' })
    expect((await portalRequest(w.carla, first.id)).follows).toBeNull()
  })

  it('security: only a request of the same project can be followed', async () => {
    const w = await setup()
    const elsewhere = await portalCreateRequest(w.carla, w.shop.id, { body: 'Shop' })
    const theirs = await portalCreateRequest(w.gina, w.other.id, { body: 'Globex' })
    await expectFail(ask(w, 'x', { followsId: elsewhere.id }), 404)
    await expectFail(ask(w, 'x', { followsId: theirs.id }), 404)
    await expectFail(ask(w, 'x', { followsId: w.web.id }), 404)
  })

  it('B31: a finished project takes no new message, reply or comment', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    const req = await ask(w, 'Hello')
    await finish(w, w.web.id)
    await expectFail(ask(w, 'Again', { followsId: req.id }), 409, 'project_closed')
    await expectFail(portalReplyRequest(w.carla, req.id, { body: 'x' }), 409, 'project_closed')
    await expectFail(portalComment(w.carla, logo.id, { body: 'x' }), 409, 'project_closed')
  })
})

describe('OR-5 a file\'s thread', () => {
  it('tags each comment with the version that was the latest when it was written', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await portalComment(w.carla, logo.id, { body: 'About one' })
    const second = await nextVersion(w, logo.id)
    await say(w, logo.id, 'About two')
    await withdrawVersion(w.admin, second.id)
    await say(w, logo.id, 'About one again')
    expect((await portalComments(w.carla, logo.id)).map(c => [c.versionNumber, c.mine, c.decision])).toEqual([[1, true, null], [2, false, null], [1, false, null]])
  })

  it('J5: comments and decisions in order; a changed decision is marked as replaced, a withdrawn version keeps its mark', async () => {
    const w = await setup()
    const logo = await file(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'approved' })
    await portalComment(w.carla, logo.id, { body: 'On second thoughts' })
    await portalDecide(w.carla, logo.versionId, { decision: 'changes_requested', comment: 'Bluer' })
    const second = await nextVersion(w, logo.id)
    await portalDecide(w.jordi, second.id, { decision: 'approved' })
    await withdrawVersion(w.admin, second.id)

    const thread = await portalComments(w.carla, logo.id)
    expect(thread.map(e => [e.authorName, e.bodyHtml.replace(/<[^>]+>/g, '').trim(), e.versionNumber, e.decision])).toEqual([
      ['Carla', '', 1, { state: 'approved', replaced: true, withdrawn: false }],
      ['Carla', 'On second thoughts', 1, null],
      ['Carla', 'Bluer', 1, { state: 'changes_requested', replaced: false, withdrawn: false }],
      ['Jordi', '', 2, { state: 'approved', replaced: false, withdrawn: true }],
    ])
    expect(JSON.stringify(thread)).not.toContain(w.carla.userId)
    expect(new Set(thread.map(e => e.id)).size).toBe(4)
  })
})

describe('OR-5 who sees it, and loose files', () => {
  it('the project says which other people of my account see it, by name only', async () => {
    const w = await setup()
    expect((await portalProject(w.carla, w.web.id)).alsoSeenBy).toEqual(['Jordi'])
    await setClientAccess(w.admin, w.acme.id, w.jordi.userId, { allProjects: false, projectIds: [w.shop.id] })
    expect((await portalProject(w.carla, w.web.id)).alsoSeenBy).toEqual([])
    expect(JSON.stringify(await portalProject(w.carla, w.web.id))).not.toContain('jordi@')
  })

  it('J4: two uploads with the same name are two rows with their time, and withdrawing one leaves the other', async () => {
    const w = await setup()
    const upload = async () => portalStoreDocument(w.carla, await portalBeginUpload(w.carla, w.web.id, null, 20), Readable.from([Buffer.from('%PDF-1.4\n% x\n')]), 'logo.pdf')
    const one = await upload()
    const two = await upload()
    const rows = await portalDocuments(w.carla, w.web.id)
    expect(rows.map(r => r.name)).toEqual(['logo.pdf', 'logo.pdf'])
    expect(rows[0]!.createdAt.getTime()).toBeGreaterThan(rows[1]!.createdAt.getTime())
    await portalWithdrawDocument(w.carla, one.id)
    expect((await portalDocuments(w.carla, w.web.id)).map(r => r.id)).toEqual([two.id])
    expect(await getDb().select().from(notifications).where(and(eq(notifications.userId, w.carla.userId), eq(notifications.kind, 'request_reply')))).toEqual([])
  })
})
