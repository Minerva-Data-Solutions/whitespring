// v0.48.0 client-portal OR-7: opening a portal in one step, pausing it, who gets told what reached nobody, who has
// access, and the client's record.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { deliverables, emailOutbox, invitations, portalPublications, projects } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, listClientAccess, revokeClientInvitation, setClientAccess } from '../server/services/client-access'
import { commentOnRequest } from '../server/services/client-requests'
import { saveClient } from '../server/services/clients'
import { createComment } from '../server/services/comments'
import { addVersion, createDeliverable, publishVersion, updateDeliverable } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { processOutbox, type MailMessage } from '../server/services/mail'
import {
  portalAsks, portalComment, portalComments, portalConversations, portalCreateRequest, portalDecide, portalDeliverables, portalDocuments, portalFilesArchive,
  portalHome, portalNews, portalNotifications, portalProject, portalReadConversation, portalReplyRequest, portalRequest, portalRequests, portalUpdates, portalVersionFile,
} from '../server/services/portal'
import { getClientPortal } from '../server/services/portal/client'
import { getProjectPortal } from '../server/services/portal/overview'
import { listPortalPublications, publishPortal, withdrawPortalItem } from '../server/services/portal/publications'
import { createProject, getProject } from '../server/services/projects'
import { setProjectPortal } from '../server/services/publishing'
import { createUpdate } from '../server/services/updates'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

type Person = Awaited<ReturnType<typeof makeUser>>

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const marc = await makeUser('member', 'Marc') // sees the area, cannot publish
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, marc.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id, ownerId: marc.userId })
  Object.assign(process.env, SMTP)
  return { admin, marc, area, acme, web }
}
type World = Awaited<ReturnType<typeof setup>>

async function clientUser(w: World, name: string, grant: { allProjects: boolean, projectIds?: string[] } = { allProjects: true }) {
  const { token } = await inviteClientUser(w.admin, w.acme.id, grant)
  return accept(token, name)
}
async function accept(token: string, name: string) {
  const { userId } = await acceptInvitation({ token, name, email: `${name.toLowerCase()}@acme.test`, password: 'a-long-password-1' })
  return loadActor(userId!)
}
const mails = async () => (await getDb().select().from(emailOutbox)).filter(m => m.kind !== 'clientInvite')
const mailsTo = async (name: string) => (await mails()).filter(m => m.to === `${name.toLowerCase()}@acme.test`)
const versionOf = async (actor: Person, projectId: string) => (await getProject(actor, projectId)).version
const drafts = async (w: World, projectId = w.web.id) => (await getProjectPortal(w.admin, projectId)).drafts
const refs = async (w: World, projectId = w.web.id) => (await drafts(w, projectId)).map(({ kind, id, revision }) => ({ kind, id, revision }))
const toggle = async (w: World, enabled: boolean, projectId = w.web.id) =>
  setProjectPortal(w.admin, projectId, { version: await versionOf(w.admin, projectId), enabled })
const news = (w: World, title: string, projectId = w.web.id) => createUpdate(w.admin, projectId, { title, body: 'SECRET-BODY' })
const publish = async (w: World, projectId = w.web.id) => publishPortal(w.admin, projectId, await refs(w, projectId))
const open = async (w: World, key?: string, projectId = w.web.id) => publishPortal(w.admin, projectId, await refs(w, projectId), key, true)
const state = async (w: World) => (await getProjectPortal(w.admin, w.web.id)).state
async function file(w: World, title: string) {
  const d = await createDeliverable(w.admin, w.web.id, { title })
  const v = await addVersion(w.admin, d.id, { url: 'https://preview.example.com/a' })
  await publishVersion(w.admin, v.id)
  return { deliverableId: d.id, versionId: v.id }
}

describe('OR-7 opening a portal', () => {
  it('B22 «Obre el portal» publishes the chosen drafts and opens at once, with one mail per person', async () => {
    const w = await setup()
    const carla = await clientUser(w, 'Carla')
    await setProjectPortal(w.marc, w.web.id, { version: await versionOf(w.admin, w.web.id), clientObjective: 'Anem bé' })
    await news(w, 'Primera')
    await news(w, 'Es queda')
    const chosen = (await refs(w)).filter((_, i) => i < 2)
    await expectFail(portalProject(carla, w.web.id), 404, 'not_found')

    expect(await publishPortal(w.admin, w.web.id, chosen, undefined, true)).toMatchObject({ published: 2, readers: 1 })

    expect(await state(w)).toBe('open')
    expect((await portalProject(carla, w.web.id)).objective).toBe('Anem bé')
    expect((await portalUpdates(carla, w.web.id)).map(u => u.title)).toEqual(['Primera'])
    expect((await drafts(w)).map(d => d.title)).toEqual(['Es queda'])
    expect((await mails()).map(m => m.to)).toEqual(['carla@acme.test'])
    expect((await portalNotifications(carla, {})).map(n => n.kind)).toEqual(['portal_published'])
  })

  it('B22 if a chosen draft changed, nothing is published and the portal stays closed', async () => {
    const w = await setup()
    await news(w, 'Primera')
    const reviewed = await refs(w)
    await expectFail(publishPortal(w.admin, w.web.id, [{ ...reviewed[0]!, revision: 99 }], undefined, true), 409, 'publication_stale')
    expect(await state(w)).toBe('not_open')
    expect(await getDb().select().from(portalPublications)).toEqual([])
  })

  it('B22 a repeat with the same key opens and tells once', async () => {
    const w = await setup()
    await clientUser(w, 'Carla')
    await news(w, 'Primera')
    const items = await refs(w)
    const first = await publishPortal(w.admin, w.web.id, items, 'open-1', true)
    expect(await publishPortal(w.admin, w.web.id, items, 'open-1', true)).toEqual(first)
    expect(await mails()).toHaveLength(1)
  })

  it('B22 with nothing to publish and nobody who can enter it still opens, and tells nobody', async () => {
    const w = await setup()
    expect(await publishPortal(w.admin, w.web.id, [], undefined, true)).toMatchObject({ published: 0, readers: 0 })
    expect(await state(w)).toBe('open')
    expect(await mails()).toEqual([])
  })

  it('B22 only a client project in a business area opens; an agent has to propose it', async () => {
    const w = await setup()
    const own = await createProject(w.admin, { areaId: w.area.id, name: 'Internal' })
    await expectFail(publishPortal(w.admin, own.id, [], undefined, true), 400, 'portal_not_allowed')
    await expectFail(publishPortal(w.marc, w.web.id, [], undefined, true), 403, 'forbidden')
    const agent = { ...w.admin, kind: 'agent' as const }
    authorize(routes.publishPortal, agent)
    expect(await needsApprovalFor(routes.publishPortal, agent, { id: w.web.id }, { items: [], open: true })).toBe(true)
    expect(routes.publishPortal.body!.safeParse({ items: [], open: true }).success).toBe(true)
    expect(routes.publishPortal.body!.safeParse({ items: [] }).success).toBe(false)
  })
})

describe('OR-7 pausing and delivering', () => {
  it('B18 paused: the client gets the same 404 everywhere and is told nothing, while the team goes on', async () => {
    const w = await setup()
    await toggle(w, true)
    const carla = await clientUser(w, 'Carla')
    const logo = await file(w, 'Logo')
    const asked = await portalCreateRequest(carla, w.web.id, { body: 'Question' })
    await toggle(w, false)
    const sent = (await mails()).length
    const notices = (await portalNotifications(carla, {})).length

    await news(w, 'En pausa')
    expect(await publish(w)).toMatchObject({ published: 1, readers: 0 })
    await commentOnRequest(w.admin, asked.id, { audience: 'client', body: 'SECRET-REPLY' })

    for (const call of [
      () => portalProject(carla, w.web.id), () => portalUpdates(carla, w.web.id), () => portalNews(carla, w.web.id), () => portalDeliverables(carla, w.web.id),
      () => portalAsks(carla, w.web.id), () => portalDocuments(carla, w.web.id), () => portalConversations(carla, w.web.id), () => portalRequests(carla, w.web.id),
      () => portalRequest(carla, asked.id), () => portalComments(carla, logo.deliverableId), () => portalVersionFile(carla, logo.versionId),
      () => portalFilesArchive(carla, w.web.id), () => portalReadConversation(carla, 'client_request', asked.id),
      () => portalCreateRequest(carla, w.web.id, { body: 'x' }), () => portalReplyRequest(carla, asked.id, { body: 'x' }),
      () => portalComment(carla, logo.deliverableId, { body: 'x' }), () => portalDecide(carla, logo.versionId, { decision: 'approved' }),
    ]) await expectFail(call(), 404, 'not_found')
    expect((await portalHome(carla)).projects).toEqual([])
    expect((await mails()).length).toBe(sent)
    expect((await portalNotifications(carla, {})).length).toBe(notices)
    const team = await getProjectPortal(w.admin, w.web.id)
    expect(team.ours.map(t => t.kind)).toEqual(['undelivered'])
    expect((await listPortalPublications(w.admin, w.web.id)).items.map(e => [e.title, e.delivered])).toEqual([['En pausa', false], ['Logo', true]])
  })

  it('B18 reopening tells each person once, of what they can still see and never of what they already got', async () => {
    const w = await setup()
    await toggle(w, true)
    const carla = await clientUser(w, 'Carla')
    await clientUser(w, 'Jordi')
    const asked = await portalCreateRequest(carla, w.web.id, { body: 'La pregunta' })
    await news(w, 'Ja rebuda')
    await publish(w)
    await toggle(w, false)
    const before = (await mails()).length
    await news(w, 'Acumulada')
    await publish(w)
    await news(w, 'Retirada')
    await publish(w)
    const gone = (await listPortalPublications(w.admin, w.web.id)).items.find(e => e.title === 'Retirada')!
    await withdrawPortalItem(w.admin, w.web.id, gone)
    await commentOnRequest(w.admin, asked.id, { audience: 'client', body: 'SECRET-REPLY' })
    await commentOnRequest(w.admin, asked.id, { audience: 'client', body: 'SECRET-REPLY 2' })

    await toggle(w, true)

    const fresh = (await mails()).slice(before)
    expect(fresh.map(m => m.to).sort()).toEqual(['carla@acme.test', 'jordi@acme.test'])
    expect(fresh[0]!.text).toContain('· Acumulada')
    expect(fresh[0]!.text.match(/· Resposta a «Un dubte»/g)).toHaveLength(1)
    expect(fresh[0]!.text).not.toContain('La pregunta')
    for (const absent of ['Retirada', 'Ja rebuda', 'SECRET']) expect(fresh[0]!.text).not.toContain(absent)
    expect((await portalNotifications(carla, {})).filter(n => n.kind === 'portal_published')).toHaveLength(2)
    expect((await getProjectPortal(w.admin, w.web.id)).ours).toEqual([])
    expect((await listPortalPublications(w.admin, w.web.id)).items.every(e => e.delivered)).toBe(true)

    await toggle(w, false)
    await toggle(w, true)
    expect((await mails()).length).toBe(before + 2)
  })

  it('G1 a held reply names an untitled request by its kind, never by the client\'s words', async () => {
    const w = await setup()
    await toggle(w, true)
    const carla = await clientUser(w, 'Carla')
    const untitled = await portalCreateRequest(carla, w.web.id, { body: 'El meu número de compte és 1234' })
    const titled = await portalCreateRequest(carla, w.web.id, { title: 'Pressupost', body: 'Quan el tindrem?' })
    await toggle(w, false)
    for (const id of [untitled.id, titled.id]) await commentOnRequest(w.admin, id, { audience: 'client', body: 'Sí' })

    await toggle(w, true)

    const [mail] = await mailsTo('Carla')
    expect(mail!.text).toContain('· Resposta a «Un dubte»')
    expect(mail!.text).toContain('· Resposta a «Pressupost»')
    expect(mail!.text).not.toContain('número de compte')
  })

  it('B18 accepting an invitation delivers what reached nobody, once; the next person is not told again', async () => {
    const w = await setup()
    await news(w, 'Per a qui entri')
    await open(w)
    expect(await mails()).toEqual([])

    const carla = await clientUser(w, 'Carla')

    expect((await mailsTo('Carla')).map(m => m.text).join()).toContain('· Per a qui entri')
    expect((await portalNotifications(carla, {})).map(n => [n.kind, n.path])).toEqual([['portal_published', `/portal/projects/${w.web.id}`]])
    await clientUser(w, 'Jordi')
    expect(await mails()).toHaveLength(1)
  })

  it('B18 an access that grows to the project delivers what reached nobody', async () => {
    const w = await setup()
    const shop = await createProject(w.admin, { areaId: w.area.id, name: 'Acme shop', clientId: w.acme.id })
    await toggle(w, true)
    await toggle(w, true, shop.id)
    const carla = await clientUser(w, 'Carla', { allProjects: false, projectIds: [shop.id] })
    await news(w, 'Del web')
    await publish(w)
    expect(await mails()).toEqual([])

    await setClientAccess(w.admin, w.acme.id, carla.userId, { allProjects: false, projectIds: [shop.id, w.web.id] })

    expect((await mailsTo('Carla')).map(m => m.text).join()).toContain('· Del web')
    await setClientAccess(w.admin, w.acme.id, carla.userId, { allProjects: true })
    expect(await mails()).toHaveLength(1)
  })

  it('B18 reopening twice at once, or accepting while publishing, never tells the same thing twice', async () => {
    const w = await setup()
    await toggle(w, true)
    await clientUser(w, 'Carla')
    await toggle(w, false)
    await news(w, 'Una vegada')
    await publish(w)
    const version = await versionOf(w.admin, w.web.id)
    const both = await Promise.allSettled([1, 2].map(() => setProjectPortal(w.admin, w.web.id, { version, enabled: true })))
    expect(both.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await mails()).toHaveLength(1)

    for (const n of [1, 2, 3]) {
      const project = await createProject(w.admin, { areaId: w.area.id, name: `Race ${n}`, clientId: w.acme.id })
      await toggle(w, true, project.id)
      await setClientAccess(w.admin, w.acme.id, (await listClientAccess(w.admin, w.acme.id)).users[0]!.userId, { allProjects: false, projectIds: [w.web.id] })
      await news(w, `Cursa ${n}`, project.id)
      const { token } = await inviteClientUser(w.admin, w.acme.id, { allProjects: false, projectIds: [project.id] })
      await Promise.all([accept(token, `New${n}`), publish(w, project.id)])
      expect(await mailsTo(`New${n}`)).toHaveLength(1)
    }
  })

  it('B18 a reply in a file\'s thread written while paused is delivered on reopening', async () => {
    const w = await setup()
    await toggle(w, true)
    await clientUser(w, 'Carla')
    const logo = await file(w, 'Logo')
    await toggle(w, false)
    const before = (await mails()).length
    await createComment(w.admin, logo.deliverableId, { audience: 'client', body: 'SECRET' })
    await toggle(w, true)
    const fresh = (await mails()).slice(before)
    expect(fresh).toHaveLength(1)
    expect(fresh[0]!.text).toContain('· Resposta a «Logo»')
  })

  it('G5 restoring an archived file delivers the reply that was waiting in its thread', async () => {
    const w = await setup()
    await toggle(w, true)
    await clientUser(w, 'Carla')
    const logo = await file(w, 'Logo')
    await toggle(w, false)
    await createComment(w.admin, logo.deliverableId, { audience: 'client', body: 'SECRET' })
    await updateDeliverable(w.admin, logo.deliverableId, { archived: true })
    const before = (await mails()).length
    await toggle(w, true)
    expect((await mails()).length).toBe(before)

    await updateDeliverable(w.admin, logo.deliverableId, { archived: false })

    const fresh = (await mails()).slice(before)
    expect(fresh).toHaveLength(1)
    expect(fresh[0]!.text).toContain('· Resposta a «Logo»')
    expect((await getProjectPortal(w.admin, w.web.id)).ours).toEqual([])
  })

  it('H3 a reply written while the file is being archived waits for it to come back', async () => {
    const w = await setup()
    await toggle(w, true)
    await clientUser(w, 'Carla')
    const logo = await file(w, 'Logo')
    const before = (await mails()).length
    let reply!: Promise<unknown>
    await getDb().transaction(async (tx) => {
      await tx.select().from(projects).where(eq(projects.id, w.web.id)).for('no key update')
      reply = createComment(w.admin, logo.deliverableId, { audience: 'client', body: 'Ready' })
      await new Promise(done => setTimeout(done, 200))
      await tx.update(deliverables).set({ archivedAt: new Date() }).where(eq(deliverables.id, logo.deliverableId))
    })
    await reply
    expect((await mails()).length).toBe(before)

    await updateDeliverable(w.admin, logo.deliverableId, { archived: false })

    expect((await mails()).length).toBe(before + 1)
  })
})

describe('OR-7 who has access', () => {
  it('J6 inviting an address that has a pending invitation replaces it: never two', async () => {
    const w = await setup()
    const first = await inviteClientUser(w.admin, w.acme.id, { email: 'jordi@acme.test', allProjects: true })
    await inviteClientUser(w.admin, w.acme.id, { email: 'Jordi@acme.test', allProjects: false, projectIds: [w.web.id] })
    const { invitations } = await listClientAccess(w.admin, w.acme.id)
    expect(invitations).toMatchObject([{ email: 'jordi@acme.test', allProjects: false, projectCount: 1, projectIds: [w.web.id] }])
    await expectFail(acceptInvitation({ token: first.token, name: 'Jordi', password: 'a-long-password-1' }), 400, 'invitation_invalid')
  })

  it('G6 an invitation that was replaced or revoked, or has run out, is never mailed', async () => {
    const w = await setup()
    const invite = (email: string) => inviteClientUser(w.admin, w.acme.id, { email, allProjects: true })
    const sent: MailMessage[] = []
    const drain = () => processOutbox({ sendMail: async (m) => { sent.push(m) } })
    await invite('jordi@acme.test')
    const second = await invite('jordi@acme.test')
    await revokeClientInvitation(w.admin, w.acme.id, (await invite('carla@acme.test')).id)
    const late = await invite('pau@acme.test')

    const dropped = await getDb().select({ to: emailOutbox.to }).from(emailOutbox).where(eq(emailOutbox.status, 'dropped'))
    expect(dropped.map(m => m.to).sort()).toEqual(['carla@acme.test', 'jordi@acme.test'])
    // One nobody cancelled, but no longer good: the worker looks before sending.
    await getDb().update(invitations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invitations.id, late.id))
    await drain()

    expect(sent.map(m => m.to)).toEqual(['jordi@acme.test'])
    expect(sent[0]!.text).toContain(second.token)
  })

  it('G3 narrowing an «all projects» access keeps the projects the editor cannot see, and no later ones', async () => {
    const w = await setup()
    const closed = await createArea(w.admin, { name: 'Closed', visibility: 'members' })
    const hidden = await createProject(w.admin, { areaId: closed.id, name: 'Hidden', clientId: w.acme.id })
    await createProject(w.admin, { areaId: w.area.id, name: 'Acme shop', clientId: w.acme.id })
    const globex = await saveClient(w.admin, { name: 'Globex', locale: 'ca', status: 'active' })
    await createProject(w.admin, { areaId: closed.id, name: 'Not theirs', clientId: globex.id })
    await toggle(w, true)
    await toggle(w, true, hidden.id)
    const carla = await clientUser(w, 'Carla')
    const other = await makeUser('admin', 'Other') // not a member of the closed area
    await setAreaMember(w.admin, w.area.id, other.userId, true)

    expect(await setClientAccess(other, w.acme.id, carla.userId, { allProjects: false, projectIds: [w.web.id] })).toEqual({ ok: true })

    await toggle(w, true, (await createProject(w.admin, { areaId: closed.id, name: 'Later', clientId: w.acme.id })).id)
    expect((await portalHome(carla)).projects.map(p => p.name)).toEqual(['Acme web', 'Hidden'])
    const [editorSees] = (await listClientAccess(other, w.acme.id)).users
    expect(editorSees!.projects.map(p => p.name)).toEqual(['Acme web'])
  })

  it('B20 changing a scope leaves alone the projects the publisher cannot see', async () => {
    const w = await setup()
    const closed = await createArea(w.admin, { name: 'Closed', visibility: 'members' })
    const hidden = await createProject(w.admin, { areaId: closed.id, name: 'Hidden', clientId: w.acme.id })
    const carla = await clientUser(w, 'Carla', { allProjects: false, projectIds: [hidden.id] })
    const other = await makeUser('admin', 'Other') // not a member of the closed area

    await setAreaMember(w.admin, w.area.id, other.userId, true)
    await setClientAccess(other, w.acme.id, carla.userId, { allProjects: false, projectIds: [w.web.id] })

    const [user] = (await listClientAccess(w.admin, w.acme.id)).users
    expect(user!.projects.map(p => p.name)).toEqual(['Acme web', 'Hidden'])
  })
})

describe('OR-7 the client record', () => {
  it('G10 each project of the record names who enters that one, and counts its own pending invitations', async () => {
    const w = await setup()
    const shop = await createProject(w.admin, { areaId: w.area.id, name: 'Acme shop', clientId: w.acme.id })
    await clientUser(w, 'Jordi')
    await clientUser(w, 'Carla', { allProjects: false, projectIds: [shop.id] })
    await inviteClientUser(w.admin, w.acme.id, { allProjects: false, projectIds: [shop.id] })
    await inviteClientUser(w.admin, w.acme.id, { allProjects: true })

    const { projects } = await getClientPortal(w.admin, w.acme.id)

    expect(Object.fromEntries(projects.map(p => [p.name, [p.readers, p.pending]])))
      .toEqual({ 'Acme shop': [['Carla', 'Jordi'], 2], 'Acme web': [['Jordi'], 1] })
  })

  it('B3 counts what each project tab counts, and never a project the viewer cannot see', async () => {
    const w = await setup()
    const shop = await createProject(w.admin, { areaId: w.area.id, name: 'Acme shop', clientId: w.acme.id })
    const closed = await createArea(w.admin, { name: 'Closed', visibility: 'members' })
    const hidden = await createProject(w.admin, { areaId: closed.id, name: 'Hidden', clientId: w.acme.id })
    await toggle(w, true)
    await toggle(w, true, hidden.id)
    const carla = await clientUser(w, 'Carla')
    await portalCreateRequest(carla, w.web.id, { body: 'One' })
    await portalCreateRequest(carla, w.web.id, { body: 'Two' })
    await portalCreateRequest(carla, hidden.id, { body: 'SECRET-HIDDEN' })
    await file(w, 'Logo')
    await news(w, 'Preparada', shop.id)

    const seen = await getClientPortal(w.marc, w.acme.id)

    expect(seen.projects.map(p => [p.name, p.state, p.ours, p.waiting, p.drafts])).toEqual([['Acme web', 'open', 2, 1, 0], ['Acme shop', 'not_open', 0, 0, 1]])
    for (const p of seen.projects) {
      const tab = await getProjectPortal(w.marc, p.id)
      expect([p.ours, p.waiting]).toEqual([tab.ours.length, tab.waiting.length])
    }
    expect(seen.projects[0]).toMatchObject({ readers: ['Carla'], ownerName: 'Marc', firstWaiting: { title: 'Logo', kind: 'approval' } })
    expect(JSON.stringify(seen)).not.toContain('Hidden')
    expect(JSON.stringify(seen)).not.toContain('SECRET')
    expect(JSON.stringify(seen)).not.toContain('@')
    await expectFail(getClientPortal(carla, w.acme.id), 403, 'forbidden')
  })
})
