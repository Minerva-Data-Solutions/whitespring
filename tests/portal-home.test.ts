// v0.48.0 client-portal OR-4: the client's home — whose turn it is, the path, the news, the contact and the links.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { user } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, publishVersion, updateDeliverable } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { portalDecide, portalNews, portalOpenAnswer, portalProject, portalProjects, portalSubmitAnswer } from '../server/services/portal'
import { createClientAsk } from '../server/services/portal/asks'
import { portalHome } from '../server/services/portal/home'
import { createProjectLink, updateProjectLink, withdrawProjectLink } from '../server/services/portal/links'
import { getProjectPortal } from '../server/services/portal/overview'
import { discardPortalDraft, listPortalPublications, publishPortal } from '../server/services/portal/publications'
import { createProject, getProject, saveMilestone, updateProject } from '../server/services/projects'
import { setMilestoneShareDraft, setProjectPortal } from '../server/services/publishing'
import { getSettings, updateSettings } from '../server/services/settings'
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
  const openProject = async (name: string, clientId = acme.id) => {
    const p = await createProject(admin, { areaId: area.id, name, clientId, ownerId: marc.userId })
    await setProjectPortal(admin, p.id, { version: (await getProject(admin, p.id)).version, enabled: true })
    return p
  }
  const web = await openProject('Acme web')
  const shop = await openProject('Acme shop')
  const other = await openProject('Globex web', globex.id)
  const client = async (email: string, clientId: string) => {
    const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
    const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
    return loadActor(userId!)
  }
  return { admin, marc, outsider, area, acme, web, shop, other, openProject, carla: await client('carla@acme.test', acme.id), gina: await client('gina@globex.test', globex.id) }
}
type World = Awaited<ReturnType<typeof setup>>

/** A website version of a new file, published unless `publish` is false. */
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
async function ask(w: World, projectId: string, title: string, dueDate?: string, publish = true) {
  const a = await createClientAsk(w.admin, projectId, { kind: 'text', title, dueDate })
  if (publish) await publishPortal(w.admin, projectId, [{ kind: 'ask', id: a.id, revision: a.version }])
  return a
}
const waiting = async (w: World) => (await portalHome(w.carla)).waiting.map(x => x.type === 'ask' ? x.ask.title : x.title)
const homeProject = async (w: World, id: string) => (await portalHome(w.carla)).projects.find(p => p.id === id)
const finish = async (w: World, projectId: string) => updateProject(w.admin, projectId, (await getProject(w.admin, projectId)).version, { status: 'completed' })
/** Prepares the drafts of the project and publishes them all. */
async function publishAll(w: World, projectId: string) {
  const { drafts } = await getProjectPortal(w.admin, projectId)
  return publishPortal(w.admin, projectId, drafts.map(({ kind, id, revision }) => ({ kind, id, revision })))
}
const setContact = async (w: World, projectId: string, contactId: string | null) =>
  setProjectPortal(w.admin, projectId, { version: (await getProject(w.admin, projectId)).version, contactId })

describe('OR-4 whose turn it is', () => {
  it('B1: versions wanting approval and unanswered asks of every visible project, the soonest first, undated last', async () => {
    const w = await setup()
    await version(w, w.web.id, 'Logo')
    await version(w, w.shop.id, 'Home', { dueDate: '2027-02-01' })
    await ask(w, w.web.id, 'Photos', '2027-01-10')
    await ask(w, w.shop.id, 'Texts')
    await ask(w, w.web.id, 'Opening hours', '2027-03-01')
    // None of these waits for the client.
    await version(w, w.web.id, 'Just so you know', { approvalRequested: false })
    await version(w, w.web.id, 'Draft file', { publish: false })
    await ask(w, w.web.id, 'Draft ask', undefined, false)
    const gone = await version(w, w.web.id, 'Archived')
    await updateDeliverable(w.admin, gone.deliverableId, { archived: true })
    await version(w, w.other.id, 'Theirs')
    const done = await ask(w, w.web.id, 'Sent already')
    await portalSubmitAnswer(w.carla, (await portalOpenAnswer(w.carla, done.id, { body: 'Here' })).id)
    const approved = await version(w, w.web.id, 'Approved')
    await portalDecide(w.carla, approved.versionId, { decision: 'approved' })

    expect(await waiting(w)).toEqual(['Photos', 'Home', 'Opening hours', 'Logo', 'Texts'])

    const [photos, home] = (await portalHome(w.carla)).waiting
    expect(photos).toMatchObject({ type: 'ask', projectId: w.web.id, ask: { title: 'Photos', state: 'waiting', canAnswer: true, dueDate: '2027-01-10' } })
    expect(Object.keys(home!).sort()).toEqual(['deliverableId', 'dueDate', 'number', 'projectId', 'publishedAt', 'title', 'type', 'url', 'versionId', 'view'])
  })

  it('B1: only the latest published version of a file waits, not the ones it replaced', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo')
    await nextVersion(w, logo.deliverableId, { approvalRequested: false })
    expect(await waiting(w)).toEqual([])
  })

  it('B4: asking for changes passes the turn to the team; publishing the next version gives it back', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo')
    await portalDecide(w.carla, logo.versionId, { decision: 'changes_requested', comment: 'Bluer' })
    expect(await waiting(w)).toEqual([])
    expect((await homeProject(w, w.web.id))!.preparing).toEqual([{ deliverableId: logo.deliverableId, title: 'Logo', number: 2 }])

    await nextVersion(w, logo.deliverableId)
    expect(await waiting(w)).toEqual(['Logo'])
    expect((await homeProject(w, w.web.id))!.preparing).toEqual([])
  })

  it('B31: a finished project waits for nothing and still reads; a paused one is not there at all', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo')
    await ask(w, w.web.id, 'Photos')
    await version(w, w.shop.id, 'Home')
    await finish(w, w.web.id)
    await setProjectPortal(w.admin, w.shop.id, { version: (await getProject(w.admin, w.shop.id)).version, enabled: false })

    const home = await portalHome(w.carla)
    expect(home.waiting).toEqual([])
    expect(home.projects.map(p => [p.name, p.closed])).toEqual([['Acme web', true]])
    expect((await portalProject(w.carla, w.web.id)).closed).toBe(true)
    expect((await portalNews(w.carla, w.web.id)).length).toBe(1)
    await expectFail(portalDecide(w.carla, logo.versionId, { decision: 'approved' }), 409, 'project_closed')
    await expectFail(portalProject(w.carla, w.shop.id), 404)
    await expectFail(portalNews(w.carla, w.shop.id), 404)
    await expectFail(portalProject(w.gina, w.web.id), 404)
    await expectFail(portalNews(w.gina, w.web.id), 404)
  })
})

describe('OR-4 the project home', () => {
  it('B36: only what is published; what is missing is simply absent', async () => {
    const w = await setup()
    await saveMilestone(w.admin, w.web.id, { title: 'Internal step' })
    await createProjectLink(w.admin, w.web.id, { title: 'Draft link', url: 'https://example.com/draft' })
    await setContact(w, w.web.id, w.marc.userId)

    const bare = await portalProject(w.carla, w.web.id)
    expect(bare).toMatchObject({ objective: null, milestones: [], contact: null, links: [], currentMilestoneId: null, contactEmail: null })
    expect(Object.keys(bare).sort()).toEqual(['alsoSeenBy', 'closed', 'contact', 'contactEmail', 'currentMilestoneId', 'id', 'links', 'milestones', 'name', 'objective', 'publishedAt', 'status'])
    expect(await portalNews(w.carla, w.web.id)).toEqual([])
    expect(await homeProject(w, w.web.id)).toEqual({ id: w.web.id, name: 'Acme web', objective: null, closed: false, milestones: [], currentMilestoneId: null, preparing: [] })
  })

  it('B36: «now» is the first shared milestone not done', async () => {
    const w = await setup()
    const design = await saveMilestone(w.admin, w.web.id, { title: 'Design', position: 1 })
    const hidden = await saveMilestone(w.admin, w.web.id, { title: 'Internal', position: 2 })
    const shop = await saveMilestone(w.admin, w.web.id, { title: 'Shop', dueDate: '2027-01-18', position: 3 })
    const launch = await saveMilestone(w.admin, w.web.id, { title: 'Launch', position: 4 })
    await saveMilestone(w.admin, w.web.id, { title: 'Design', status: 'done' }, design.id)
    for (const m of [design, shop, launch]) await setMilestoneShareDraft(w.admin, w.web.id, m.id, true)
    await publishAll(w, w.web.id)

    const p = await portalProject(w.carla, w.web.id)
    expect(p.milestones.map(m => [m.title, m.done])).toEqual([['Design', true], ['Shop', false], ['Launch', false]])
    expect(p.currentMilestoneId).toBe(shop.id)
    expect((await homeProject(w, w.web.id))!.milestones.map(m => m.id)).not.toContain(hidden.id)
  })

  it('news mixes published updates and versions, newest first, without drafts, withdrawn things or names', async () => {
    const w = await setup()
    const logo = await version(w, w.web.id, 'Logo', { note: 'First **pass**' })
    const u = await createUpdate(w.admin, w.web.id, { title: 'We started', body: 'Hello' })
    await publishUpdate(w.admin, u.id, u.version)
    await createUpdate(w.admin, w.web.id, { title: 'Secret draft', body: 'No' })
    await nextVersion(w, logo.deliverableId)
    await version(w, w.web.id, 'Draft file', { publish: false })

    const news = await portalNews(w.carla, w.web.id)
    expect(news.map(n => [n.kind, n.title, n.kind === 'version' ? [n.number, n.latest] : null])).toEqual([
      ['version', 'Logo', [2, true]], ['update', 'We started', null], ['version', 'Logo', [1, false]],
    ])
    expect(Object.keys(news[0]!).sort()).toEqual(['bodyHtml', 'deliverableId', 'id', 'kind', 'latest', 'number', 'publishedAt', 'title'])
    expect(Object.keys(news[1]!).sort()).toEqual(['bodyHtml', 'id', 'kind', 'publishedAt', 'title'])
    expect(news[2]!.bodyHtml).toContain('<strong>pass</strong>')
  })

  it('the date of the sentence does not move when only the contact changes', async () => {
    const w = await setup()
    await setProjectPortal(w.admin, w.web.id, { version: (await getProject(w.admin, w.web.id)).version, clientObjective: 'A new website' })
    await publishAll(w, w.web.id)
    const before = (await portalProject(w.carla, w.web.id)).publishedAt
    await setContact(w, w.web.id, w.marc.userId)
    await publishAll(w, w.web.id)
    expect((await portalProject(w.carla, w.web.id)).publishedAt).toEqual(before)
  })
})

describe('OR-4 the contact person', () => {
  it('B28: only an active person of the team who sees the project, never an agent or a client', async () => {
    const w = await setup()
    const agent = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    for (const id of [agent.agent.id, w.carla.userId, w.outsider.userId]) await expectFail(setContact(w, w.web.id, id), 400, 'invalid_contact')

    await setContact(w, w.web.id, w.marc.userId)
    expect((await portalProject(w.carla, w.web.id)).contact).toBeNull()
    await setAreaMember(w.admin, w.area.id, w.marc.userId, false)
    await expectFail(publishAll(w, w.web.id), 400, 'invalid_contact')
    await setAreaMember(w.admin, w.area.id, w.marc.userId, true)
    await publishAll(w, w.web.id)
    expect((await portalProject(w.carla, w.web.id)).contact).toEqual({ name: 'Marc' })
    expect(JSON.stringify(await portalProject(w.carla, w.web.id))).not.toContain(w.marc.userId)
  })

  it('B28: a contact who stops being valid disappears from the portal, and the team tab says so', async () => {
    const w = await setup()
    await setContact(w, w.web.id, w.marc.userId)
    await publishAll(w, w.web.id)
    const view = async () => getProjectPortal(w.admin, w.web.id)
    expect((await view()).contact).toEqual({ draft: { id: w.marc.userId, name: 'Marc', valid: true }, published: { id: w.marc.userId, name: 'Marc', valid: true } })
    expect((await view()).contactChoices.map(c => c.name)).toEqual(['Admin', 'Marc'])

    await getDb().update(user).set({ banned: true }).where(eq(user.id, w.marc.userId))
    expect((await portalProject(w.carla, w.web.id)).contact).toBeNull()
    expect((await view()).contact.published).toEqual({ id: w.marc.userId, name: 'Marc', valid: false })
    expect((await view()).contactChoices.map(c => c.name)).toEqual(['Admin'])
  })

  it('B37: a finished project shows the valid contact\'s address, else the support address, else none; an open one never', async () => {
    const w = await setup()
    await setContact(w, w.web.id, w.marc.userId)
    await publishAll(w, w.web.id)
    const email = async () => (await portalProject(w.carla, w.web.id)).contactEmail
    const marcEmail = `${w.marc.userId}@example.test`
    expect(await email()).toBeNull()
    await updateSettings(w.admin, { supportEmail: 'help@example.com' })
    expect(await email()).toBeNull()

    await finish(w, w.web.id)
    expect(await email()).toBe(marcEmail)
    await setAreaMember(w.admin, w.area.id, w.marc.userId, false)
    expect(await email()).toBe('help@example.com')
    await updateSettings(w.admin, { supportEmail: null })
    expect(await email()).toBeNull()
  })

  it('the support address is an admin setting, empty by default, and must look like an address', async () => {
    const w = await setup()
    expect((await getSettings()).supportEmail).toBeNull()
    await expectFail(updateSettings(w.marc, { supportEmail: 'help@example.com' }), 403)
    expect(routes.updateSettings.body!.safeParse({ supportEmail: 'not an address' }).success).toBe(false)
    expect(routes.updateSettings.body!.safeParse({ supportEmail: 'help@example.com' }).success).toBe(true)
  })
})

describe('OR-4 fixed links', () => {
  const link = { title: 'Preview', url: 'https://preview.example.com/site' }
  const seen = async (w: World) => (await portalProject(w.carla, w.web.id)).links.map(l => l.title)
  const history = async (w: World) => (await listPortalPublications(w.admin, w.web.id)).items.filter(e => e.kind === 'link')

  it('a link is a draft until published, and goes away when withdrawn', async () => {
    const w = await setup()
    const l = await createProjectLink(w.marc, w.web.id, link)
    expect(l).toMatchObject({ ...link, status: 'draft', replacesId: null })
    expect(await seen(w)).toEqual([])
    const [draft] = (await getProjectPortal(w.admin, w.web.id)).drafts
    expect(draft).toMatchObject({ kind: 'link', id: l.id, title: 'Preview', url: link.url, needsReply: false })

    await publishAll(w, w.web.id)
    expect((await portalProject(w.carla, w.web.id)).links).toEqual([{ id: l.id, title: link.title, url: link.url }])
    await expectFail(withdrawProjectLink(w.marc, l.id), 403)
    await withdrawProjectLink(w.admin, l.id)
    expect(await seen(w)).toEqual([])
    expect((await history(w))[0]!.state).toBe('withdrawn')
    await expectFail(withdrawProjectLink(w.admin, l.id), 409, 'not_published')
    await expectFail(updateProjectLink(w.marc, l.id, { version: l.version + 2, title: 'Back' }), 409, 'not_published')
  })

  it('editing a published link prepares its replacement; publishing it retires the old one', async () => {
    const w = await setup()
    const first = await createProjectLink(w.admin, w.web.id, link)
    await createProjectLink(w.admin, w.web.id, { title: 'Shared folder', url: 'https://example.com/folder' })
    await publishAll(w, w.web.id)
    const published = (await history(w)).find(e => e.id === first.id)!.link!

    const next = await updateProjectLink(w.marc, first.id, { version: published.version, url: 'https://new.example.com/' })
    expect(next).toMatchObject({ status: 'draft', replacesId: first.id, title: 'Preview', url: 'https://new.example.com/' })
    expect((await portalProject(w.carla, w.web.id)).links.map(l => l.url)).toContain(link.url)
    // Whoever read the link before that edit does not overwrite it.
    await expectFail(updateProjectLink(w.marc, first.id, { version: published.version, title: 'Late' }), 409, 'stale')
    const fresh = (await history(w)).find(e => e.id === first.id)!.link!
    const again = await updateProjectLink(w.marc, first.id, { version: fresh.version, title: 'New preview' })
    expect(again).toMatchObject({ id: next.id, title: 'New preview', url: 'https://new.example.com/' })
    expect((await getProjectPortal(w.admin, w.web.id)).drafts).toHaveLength(1)
    expect((await getProjectPortal(w.admin, w.web.id)).drafts[0]).toMatchObject({ previous: 'Preview', replacesId: first.id })

    await publishAll(w, w.web.id)
    expect(await seen(w)).toEqual(['New preview', 'Shared folder'])
    expect((await history(w)).find(e => e.id === first.id)!.state).toBe('replaced')
    expect((await history(w)).find(e => e.id === next.id)!.state).toBe('published')
    // Withdrawing the replacement never brings the old one back.
    await withdrawProjectLink(w.admin, next.id)
    expect(await seen(w)).toEqual(['Shared folder'])
  })

  it('a draft edits in place under its version, can be discarded, and only takes http or https without credentials', async () => {
    const w = await setup()
    for (const url of ['javascript:alert(1)', 'ftp://example.com/a', 'https://user:pass@example.com/', 'example.com']) {
      await expectFail(createProjectLink(w.admin, w.web.id, { title: 'x', url }), 400, 'invalid_url')
    }
    const l = await createProjectLink(w.marc, w.web.id, link)
    const edited = await updateProjectLink(w.marc, l.id, { version: l.version, title: 'Renamed' })
    expect(edited).toMatchObject({ id: l.id, title: 'Renamed', version: l.version + 1 })
    await expectFail(updateProjectLink(w.marc, l.id, { version: l.version, title: 'Late' }), 409, 'stale')
    await expectFail(updateProjectLink(w.marc, l.id, { version: edited.version, url: 'data:text/html,x' }), 400, 'invalid_url')
    await discardPortalDraft(w.marc, w.web.id, { kind: 'link', id: l.id, revision: edited.version })
    expect((await getProjectPortal(w.admin, w.web.id)).drafts).toEqual([])
  })

  it('outsiders, clients and agents: hidden projects are 404, clients are refused, withdrawing needs approval for an agent', async () => {
    const w = await setup()
    const l = await createProjectLink(w.admin, w.web.id, link)
    await expectFail(createProjectLink(w.outsider, w.web.id, link), 404)
    await expectFail(updateProjectLink(w.outsider, l.id, { version: l.version, title: 'x' }), 404)
    await expectFail(createProjectLink(w.carla, w.web.id, link), 403)
    await expectFail(updateProjectLink(w.carla, l.id, { version: l.version, title: 'x' }), 403)
    const agent = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const bot = await loadActor(agent.agent.id)
    expect(await needsApprovalFor(routes.withdrawProjectLink, bot, { id: l.id }, undefined)).toBe(true)
    expect(await needsApprovalFor(routes.createProjectLink, bot, { id: w.web.id }, link)).toBe(false)
  })

  it('a client with one account never sees another account\'s links', async () => {
    const w = await setup()
    await createProjectLink(w.admin, w.other.id, link)
    await publishAll(w, w.other.id)
    expect((await portalProjects(w.carla)).map(p => p.id)).not.toContain(w.other.id)
    expect((await portalProject(w.gina, w.other.id)).links).toHaveLength(1)
    await expectFail(portalProject(w.carla, w.other.id), 404)
  })
})
