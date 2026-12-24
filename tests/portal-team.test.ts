// v0.48.0 client-portal OR-6: the team's side of a project's portal — what is ours to do, what we wait for, what is done,
// and the preview of what the client sees.
import { Readable } from 'node:stream'
import { eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { clientThreadHandled, user } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess } from '../server/services/client-access'
import { reviewClientDocument } from '../server/services/client-documents'
import { commentOnRequest, setRequestStatus } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, publishVersion, updateDeliverable } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import {
  portalBeginUpload, portalComment, portalCreateRequest, portalDecide, portalDeliverables, portalDocuments, portalNews, portalOpenAnswer, portalProject,
  portalReplyRequest, portalRequest, portalStoreDocument, portalSubmitAnswer,
} from '../server/services/portal'
import { createClientAsk, portalAsks, reviewAskAnswer } from '../server/services/portal/asks'
import { portalComments, portalConversations } from '../server/services/portal/conversations'
import { portalHome } from '../server/services/portal/home'
import { createProjectLink } from '../server/services/portal/links'
import { getProjectPortal } from '../server/services/portal/overview'
import { previewProjectPortal } from '../server/services/portal/preview'
import { publishPortal } from '../server/services/portal/publications'
import { markThreadHandled } from '../server/services/portal/threads'
import { createProject, getProject, saveMilestone, updateProject } from '../server/services/projects'
import { setMilestoneShareDraft, setProjectPortal } from '../server/services/publishing'
import { createUpdate, publishUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const marc = await makeUser('member', 'Marc')
  const outsider = await makeUser('member', 'Outsider')
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, marc.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const globex = await saveClient(admin, { name: 'Globex', locale: 'ca', status: 'active' })
  const openProject = async (name: string, clientId: string = acme.id) => {
    const p = await createProject(admin, { areaId: area.id, name, clientId, ownerId: marc.userId })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    return p
  }
  const web = await openProject('Acme web')
  const shop = await openProject('Acme shop')
  const other = await openProject('Globex web', globex.id)
  const client = async (name: string, clientId: string) => {
    const email = `${name.toLowerCase()}@client.test`
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  const carla = await client('Carla', acme.id)
  return { admin, marc, outsider, area, acme, globex, web, shop, other, client, carla, gina: await client('Gina', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

async function version(w: World, projectId: string, title: string, input: { dueDate?: string, approvalRequested?: boolean, publish?: boolean, note?: string } = {}) {
  const d = await createDeliverable(w.admin, projectId, { title })
  const v = await nextVersion(w, d.id, input)
  return { deliverableId: d.id, versionId: v.id }
}
async function nextVersion(w: World, deliverableId: string, { publish = true, ...input }: { dueDate?: string, approvalRequested?: boolean, publish?: boolean, note?: string } = {}) {
  const v = await addVersion(w.admin, deliverableId, { url: 'https://preview.example.com/a', ...input })
  if (publish) await publishVersion(w.admin, v.id)
  return v
}
async function ask(w: World, projectId: string, title: string, publish = true) {
  const a = await createClientAsk(w.admin, projectId, { kind: 'text', title })
  if (publish) await publishPortal(w.admin, projectId, [{ kind: 'ask', id: a.id, revision: a.version }])
  return a
}
const answer = async (w: World, askId: string, body = 'Here') =>
  portalSubmitAnswer(w.carla, (await portalOpenAnswer(w.carla, askId, { body })).id)
const write = (w: World, projectId: string, body: string) => portalCreateRequest(w.carla, projectId, { body })
const upload = async (w: World, projectId: string, name: string) =>
  portalStoreDocument(w.carla, await portalBeginUpload(w.carla, projectId, null, 20), Readable.from([Buffer.from('%PDF-1.4\n% x\n')]), name)
const sides = (w: World, projectId: string = w.web.id) => getProjectPortal(w.admin, projectId)
const ours = async (w: World) => (await sides(w)).ours.map(t => `${t.kind}:${t.title}`)
const done = async (w: World) => (await sides(w)).done.map(d => `${d.kind}:${d.title}:${'state' in d ? d.state : ''}`)
const shutOut = (w: World) => revokeClientAccess(w.admin, w.acme.id, w.carla.userId)
/** A moment later, so that what follows is after what came before. */
const later = () => new Promise(resolve => setTimeout(resolve, 5))

describe('OR-6 whose turn it is, on the team side', () => {
  it('B2: a client message, changes asked, a response and a file to look at are ours, the oldest first', async () => {
    const w = await setup()
    await write(w, w.web.id, 'Can you move the logo?')
    await later()
    const logo = await version(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'changes_requested', comment: 'Bigger' })
    await later()
    const texts = await ask(w, w.web.id, 'Texts')
    await answer(w, texts.id)
    await later()
    await upload(w, w.web.id, 'menu.pdf')
    await upload(w, w.web.id, 'map.pdf')
    await write(w, w.shop.id, 'Other project')

    expect(await ours(w)).toEqual(['reply:Can you move the logo?', 'changes:Logo', 'answer:Texts', 'documents:menu.pdf'])
    const [reply, changes, response, documents] = (await sides(w)).ours
    expect(reply).toMatchObject({ type: 'client_request', by: 'Carla', gone: null })
    expect(changes).toMatchObject({ id: logo.deliverableId, number: 2, draft: false, by: 'Carla' })
    expect(response).toMatchObject({ askId: texts.id, askKind: 'text', files: 0 })
    expect(documents).toMatchObject({ kind: 'documents', ids: [expect.any(String), expect.any(String)] })
    expect(JSON.stringify((await sides(w)).ours)).not.toContain('authorId')
  })

  it('B2: an answer, a later version and a look each take it off; a draft version only marks it as prepared', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Question')
    const logo = await version(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'changes_requested', comment: 'Bigger' })
    const texts = await ask(w, w.web.id, 'Texts')
    const sent = await answer(w, texts.id)
    const file = await upload(w, w.web.id, 'menu.pdf')

    await later()
    await commentOnRequest(w.marc, request.id, { audience: 'internal', body: 'Only for us' })
    expect(await ours(w)).toContain('reply:Question')
    await commentOnRequest(w.admin, request.id, { audience: 'client', body: 'Yes' })
    await nextVersion(w, logo.deliverableId, { publish: false })
    await reviewAskAnswer(w.marc, sent.id)
    await reviewClientDocument(w.marc, file.id)

    expect((await sides(w)).ours).toEqual([expect.objectContaining({ kind: 'changes', draft: true })])
  })

  it('B2: an approval is done, not ours', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'approved' })
    expect(await ours(w)).toEqual([])
    expect(await done(w)).toEqual(['file:Logo:approved'])
  })

  it('B2: «no answer needed» sets a client message aside until they write again', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Thanks!')
    const seen = (await sides(w)).ours[0]!
    await markThreadHandled(w.marc, w.web.id, 'client_request', request.id, seen.at.toISOString())
    expect(await ours(w)).toEqual([])
    expect(await done(w)).toContain('thread:Thanks!:handled')

    await later()
    await portalReplyRequest(w.carla, request.id, { body: 'One more thing' })
    expect(await ours(w)).toEqual(['reply:Thanks!'])
    // Setting aside what was on screen before this one arrived leaves it ours.
    await markThreadHandled(w.marc, w.web.id, 'client_request', request.id, seen.at.toISOString())
    expect(await ours(w)).toEqual(['reply:Thanks!'])
  })

  it('G7 setting aside an older message late does not bring back what was already set aside', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Thanks!')
    const first = (await sides(w)).ours[0]!
    await later()
    await portalReplyRequest(w.carla, request.id, { body: 'And thanks again' })
    const second = (await sides(w)).ours[0]!
    await markThreadHandled(w.marc, w.web.id, 'client_request', request.id, second.at.toISOString())

    await markThreadHandled(w.admin, w.web.id, 'client_request', request.id, first.at.toISOString())

    expect(await ours(w)).toEqual([])
    const [handled] = await getDb().select().from(clientThreadHandled)
    expect(handled).toMatchObject({ handledThrough: second.at, by: w.marc.userId })
  })

  it('B2: an agent may set aside; a client, a stranger to the project and a thread of another project may not', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Thanks!')
    await expectFail(markThreadHandled(w.carla, w.web.id, 'client_request', request.id), 403, 'forbidden')
    await expectFail(markThreadHandled(w.outsider, w.web.id, 'client_request', request.id), 404, 'not_found')
    await expectFail(markThreadHandled(w.marc, w.shop.id, 'client_request', request.id), 404, 'not_found')
    await expectFail(markThreadHandled(w.marc, w.web.id, 'deliverable', request.id), 404, 'not_found')
    const { agent } = await createAgent(w.admin, { name: 'Helper', scope: 'write', expiresInDays: null })
    await setAreaMember(w.admin, w.area.id, agent.id, true)
    expect(await markThreadHandled(await loadActor(agent.id), w.web.id, 'client_request', request.id)).toEqual({ ok: true })
    const [logged] = (await getDb().execute(sql`select count(*)::int as n from audit_events where action = 'portal.thread_handled'`)).rows
    expect(logged).toEqual({ n: 1 })
  })

  it('J2: who wrote and no longer comes in is named; a reply that reaches nobody stays ours', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Question')
    await shutOut(w)
    expect((await sides(w)).ours).toEqual([expect.objectContaining({ kind: 'reply', by: 'Carla', gone: 'Carla' })])

    await later()
    await commentOnRequest(w.admin, request.id, { audience: 'client', body: 'Yes' })
    expect(await ours(w)).toEqual(['undelivered:Question'])
  })

  it('B2: what we wait for is what the client\'s home says waits for them', async () => {
    const w = await setup()
    await version(w, w.web.id, 'Logo', { dueDate: '2027-02-01' })
    await ask(w, w.web.id, 'Photos')
    await version(w, w.web.id, 'Draft', { publish: false })
    await ask(w, w.web.id, 'Not yet', false)
    const { waiting } = await sides(w)
    expect(waiting.map(x => [x.kind, x.title, x.dueDate])).toEqual([['approval', 'Logo', '2027-02-01'], ['ask', 'Photos', null]])
    const home = (await portalHome(w.carla)).waiting.filter(x => x.projectId === w.web.id)
    expect(waiting.map(x => x.title)).toEqual(home.map(x => x.type === 'ask' ? x.ask.title : x.title))
  })

  it('B2: done holds looked-at answers and files, closed requests and withdrawn or archived work', async () => {
    const w = await setup()
    const request = await write(w, w.web.id, 'Old question')
    await setRequestStatus(w.admin, request.id, { version: 1, status: 'resolved' })
    const texts = await ask(w, w.web.id, 'Texts')
    await reviewAskAnswer(w.admin, (await answer(w, texts.id)).id)
    await reviewClientDocument(w.admin, (await upload(w, w.web.id, 'menu.pdf')).id)
    await version(w, w.web.id, 'Just so you know', { approvalRequested: false })
    const gone = await version(w, w.web.id, 'Archived')
    await updateDeliverable(w.admin, gone.deliverableId, { archived: true })
    await createDeliverable(w.admin, w.web.id, { title: 'Empty' })
    await version(w, w.web.id, 'Draft only', { publish: false })

    expect((await done(w)).sort()).toEqual([
      'answer:Texts:', 'document:menu.pdf:', 'file:Archived:archived', 'file:Empty:empty', 'file:Just so you know:shared', 'thread:Old question:resolved',
    ])
  })
})

describe('OR-6 the preview', () => {
  /** A project with one of everything, and as much in another one. */
  async function filled(w: World) {
    for (const p of [w.web, w.shop]) {
      const logo = await version(w, p.id, `Logo ${p.name}`, { note: 'The **new** one', dueDate: '2027-02-01' })
      await portalComment(w.carla, logo.deliverableId, { body: 'Nice' })
      await later()
      await createComment(w.admin, logo.deliverableId, { audience: 'client', body: 'Thank you' })
      await createComment(w.admin, logo.deliverableId, { audience: 'internal', body: 'INTERNAL-NOTE' })
      await ask(w, p.id, `Photos ${p.name}`)
      await answer(w, (await ask(w, p.id, `Texts ${p.name}`)).id)
      await upload(w, p.id, 'menu.pdf')
      const request = await write(w, p.id, `Question ${p.name}`)
      await commentOnRequest(w.admin, request.id, { audience: 'client', body: 'Yes' })
      await commentOnRequest(w.admin, request.id, { audience: 'internal', body: 'INTERNAL-NOTE' })
      await publishUpdate(w.admin, (await createUpdate(w.admin, p.id, { title: 'News', body: 'Good week' })).id)
      await saveMilestone(w.admin, p.id, { title: 'Design', status: 'in_progress' })
    }
  }
  /** Everything the client can read of one project, the way their pages ask for it. */
  async function clientSees(w: World, projectId: string) {
    const home = await portalHome(w.carla)
    return {
      home: { waiting: home.waiting.filter(x => x.projectId === projectId), projects: home.projects.filter(p => p.id === projectId) },
      project: await portalProject(w.carla, projectId),
      news: await portalNews(w.carla, projectId),
      deliverables: await portalDeliverables(w.carla, projectId),
      asks: await portalAsks(w.carla, projectId),
      documents: await portalDocuments(w.carla, projectId),
      conversations: (await portalConversations(w.carla, projectId)).map(c => ({ ...c, unread: 0 })),
    }
  }
  const preview = (w: World, q: { view?: 'live' | 'draft', open?: string } = {}) => previewProjectPortal(w.admin, w.web.id, { view: q.view ?? 'live', open: q.open })

  it('B24: live is what a client of the project receives, field by field', async () => {
    const w = await setup()
    await filled(w)
    const { view, viewer, files, ...shown } = await preview(w)
    expect([view, viewer]).toEqual(['live', { name: 'Carla' }])
    expect(shown).toEqual(await clientSees(w, w.web.id))
    expect(Object.keys(files)).toHaveLength(1) // the one uploaded document; website versions have no file
  })

  it('B24: an opened conversation is the client\'s thread; another project\'s is not there', async () => {
    const w = await setup()
    await filled(w)
    const [mine, theirs] = [await clientSees(w, w.web.id), await clientSees(w, w.shop.id)]
    const fileId = mine.deliverables[0]!.id
    const requestId = mine.conversations.find(c => c.type === 'client_request')!.id
    expect((await preview(w, { open: `deliverable:${fileId}` })).thread).toEqual({ type: 'deliverable', comments: await portalComments(w.carla, fileId) })
    expect((await preview(w, { open: `client_request:${requestId}` })).thread).toEqual({ type: 'client_request', request: await portalRequest(w.carla, requestId) })
    await expectFail(preview(w, { open: `deliverable:${theirs.deliverables[0]!.id}` }), 404, 'not_found')
    await expectFail(preview(w, { open: `client_request:${theirs.conversations.find(c => c.type === 'client_request')!.id}` }), 404, 'not_found')
    expect(JSON.stringify(await preview(w))).not.toMatch(/Acme shop|INTERNAL-NOTE/)
  })

  it('B25: live never holds a draft; draft shows what is prepared without publishing it', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo')
    await nextVersion(w, logo.deliverableId, { publish: false, note: 'DRAFT-VERSION' })
    await ask(w, w.web.id, 'DRAFT-ASK', false)
    await createUpdate(w.admin, w.web.id, { title: 'DRAFT-UPDATE', body: 'x' })
    await createProjectLink(w.admin, w.web.id, { title: 'DRAFT-LINK', url: 'https://example.com/brand' })
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, clientObjective: 'DRAFT-OBJECTIVE' })
    const milestone = await saveMilestone(w.admin, w.web.id, { title: 'DRAFT-MILESTONE', status: 'pending' })
    await setMilestoneShareDraft(w.admin, w.web.id, milestone.id, true)

    expect(JSON.stringify(await preview(w))).not.toContain('DRAFT-')
    const prepared = await preview(w, { view: 'draft' })
    const all = JSON.stringify(prepared)
    for (const text of ['DRAFT-VERSION', 'DRAFT-ASK', 'DRAFT-UPDATE', 'DRAFT-LINK', 'DRAFT-OBJECTIVE', 'DRAFT-MILESTONE']) expect(all).toContain(text)
    expect(prepared.deliverables[0]!.versions.map(v => v.number)).toEqual([2, 1])
    // The client still sees none of it.
    expect(JSON.stringify(await clientSees(w, w.web.id))).not.toContain('DRAFT-')
  })

  it('B25: a response the person has not sent is not shown', async () => {
    const w = await setup()
    const texts = await ask(w, w.web.id, 'Texts')
    await portalOpenAnswer(w.carla, texts.id, { body: 'HALF-WRITTEN' })
    expect(JSON.stringify(await preview(w))).not.toContain('HALF-WRITTEN')
  })

  it('B26: looking writes nothing and says nothing about what the client has read', async () => {
    const w = await setup()
    await filled(w)
    const state = async () => {
      const { rows: tables } = await getDb().execute(sql`select tablename from pg_tables where schemaname = 'public' order by tablename`)
      const out: unknown[] = []
      for (const { tablename } of tables as { tablename: string }[]) {
        const { rows } = await getDb().execute(sql.raw(`select md5(coalesce(string_agg(t::text, '' order by t::text), '')) as sum from "${tablename}" t`))
        out.push([tablename, rows[0]!.sum])
      }
      return out
    }
    const before = await state()
    const shown = await preview(w)
    await preview(w, { view: 'draft', open: `deliverable:${shown.deliverables[0]!.id}` })
    expect(await state()).toEqual(before)
    expect(shown.conversations.map(c => c.unread)).toEqual(shown.conversations.map(() => 0))
  })

  it('J2: names only somebody who can come in; with nobody it is a sample', async () => {
    const w = await setup()
    await version(w, w.web.id, 'Logo')
    await getDb().update(user).set({ banned: true }).where(eq(user.id, w.carla.userId))
    const shown = await preview(w)
    expect(shown.viewer).toBeNull()
    expect(shown.project.alsoSeenBy).toEqual([])
    expect(shown.home.waiting).toHaveLength(1)
  })

  it('B24: the team and agents who see the project may look; no one else; no portal, no preview', async () => {
    const w = await setup()
    await expectFail(previewProjectPortal(w.outsider, w.web.id, { view: 'live' }), 404, 'not_found')
    await expectFail(previewProjectPortal(w.carla, w.web.id, { view: 'live' }), 403, 'forbidden')
    const { agent } = await createAgent(w.admin, { name: 'Helper', scope: 'write', expiresInDays: null })
    await setAreaMember(w.admin, w.area.id, agent.id, true)
    expect((await previewProjectPortal(await loadActor(agent.id), w.web.id, { view: 'draft' })).view).toBe('draft')
    const internal = await createProject(w.admin, { areaId: w.area.id, name: 'No client' })
    await expectFail(previewProjectPortal(w.admin, internal.id, { view: 'live' }), 400, 'portal_not_allowed')
  })

  it('B31: a finished project previews as the client reads it', async () => {
    const w = await setup()
    await version(w, w.web.id, 'Logo')
    await updateProject(w.admin, w.web.id, (await getProject(w.admin, w.web.id)).version, { status: 'completed' })
    const shown = await preview(w)
    expect(shown.home.waiting).toEqual([])
    expect(shown.project).toEqual(await portalProject(w.carla, w.web.id))
    expect((await sides(w)).waiting).toEqual([])
  })
})
