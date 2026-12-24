// v0.48.0 client-portal OR-1: publishing several things at once (product/specs/client-portal.md).
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApprovalFor } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, emailOutbox, milestones, portalPublications, projects, user } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { inviteClientUser, revokeClientAccess } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { addVersion, createDeliverable, publishVersion, withdrawVersion } from '../server/services/deliverables'
import { acceptInvitation } from '../server/services/invitations'
import { portalDeliverables, portalNotifications, portalProject, portalUpdates } from '../server/services/portal'
import { getProjectPortal } from '../server/services/portal/overview'
import { discardPortalDraft, listPortalPublications, publishPortal, withdrawPortalItem } from '../server/services/portal/publications'
import { createProject, getProject, saveMilestone } from '../server/services/projects'
import { setMilestoneShareDraft, setProjectPortal } from '../server/services/publishing'
import { createUpdate, editUpdate, listUpdates } from '../server/services/updates'
import { draftKey, preselectedDrafts, PUBLISH_MAX } from '../shared/utils/portal-drafts'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Whitespring <no-reply@example.test>' }
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana') // no publish permission
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
  const web = await createProject(admin, { areaId: area.id, name: 'Acme web', clientId: acme.id })
  await setProjectPortal(admin, web.id, { version: await versionOf(admin, web.id), enabled: true })
  Object.assign(process.env, SMTP)
  return { admin, ana, area, acme, web }
}
type Person = Awaited<ReturnType<typeof makeUser>>
const versionOf = async (actor: Person, projectId: string) => (await getProject(actor, projectId)).version

async function clientUser(admin: Person, clientId: string, email: string) {
  const { token } = await inviteClientUser(admin, clientId, { allProjects: true })
  const { userId } = await acceptInvitation({ token, name: email.split('@')[0]!, email, password: 'a-long-password-1' })
  return loadActor(userId!)
}
const mails = async () => (await getDb().select().from(emailOutbox)).filter(m => m.kind !== 'clientInvite')
const drafts = async (actor: Person, projectId: string) => (await getProjectPortal(actor, projectId)).drafts
const refs = async (actor: Person, projectId: string) => (await drafts(actor, projectId)).map(({ kind, id, revision }) => ({ kind, id, revision }))
const say = async (actor: Person, projectId: string, clientObjective: string) =>
  setProjectPortal(actor, projectId, { version: await versionOf(actor, projectId), clientObjective })
const textFile = (name: string) => ({ data: Buffer.from('hello'), name })

describe('OR-1 publishing together', () => {
  it('B9 one publication makes one notice and one mail per person, with titles and link and no content', async () => {
    const { admin, acme, web } = await setup()
    const carla = await clientUser(admin, acme.id, 'carla@acme.test')
    const pere = await clientUser(admin, acme.id, 'pere@acme.test')
    await say(admin, web.id, 'SECRET-PHRASE')
    for (const n of [1, 2, 3, 4, 5]) await createUpdate(admin, web.id, { title: `Novetat ${n}`, body: 'SECRET-BODY' })
    const d = await createDeliverable(admin, web.id, { title: 'Logo' })
    await addVersion(admin, d.id, { note: 'SECRET-NOTE', file: textFile('logo.txt') })

    const done = await publishPortal(admin, web.id, await refs(admin, web.id))

    expect(done).toMatchObject({ published: 7, readers: 2 })
    for (const who of [carla, pere]) {
      expect((await portalNotifications(who, {})).map(n => [n.kind, n.title, n.path])).toEqual([['portal_published', 'Acme web', `/portal/projects/${web.id}`]])
    }
    const sent = await mails()
    expect(sent.map(m => m.to).sort()).toEqual(['carla@acme.test', 'pere@acme.test'])
    const [mail] = sent
    expect(mail!.subject).toContain('Acme web')
    expect(mail!.text).toContain('· Com va el projecte')
    expect(mail!.text).toContain('· Novetat 4')
    expect(mail!.text).not.toContain('Novetat 5') // five titles at most
    expect(mail!.text).toContain('i 2 més')
    expect(mail!.text).toContain(`/portal/projects/${web.id}`)
    expect(mail!.text).not.toContain('SECRET')
  })

  it('B10 all or nothing: one item changed since the review publishes none', async () => {
    const { admin, ana, web } = await setup()
    await say(admin, web.id, 'Anem bé')
    const up = await createUpdate(ana, web.id, { title: 'Setmana 1', body: 'text' })
    const reviewed = await refs(admin, web.id)
    await editUpdate(ana, up.id, { version: up.version, body: 'text canviat' })

    await expectFail(publishPortal(admin, web.id, reviewed), 409, 'publication_stale')

    expect((await drafts(admin, web.id)).map(d => d.kind)).toEqual(['info', 'update'])
    expect((await listUpdates(admin, web.id))[0]!.status).toBe('draft')
    expect(await getDb().select().from(portalPublications)).toEqual([])
    expect(await mails()).toEqual([])
  })

  it('B10 repeating with the same Idempotency-Key publishes and sends once; two people at once publish each thing once', async () => {
    const { admin, acme, web } = await setup()
    await clientUser(admin, acme.id, 'carla@acme.test')
    await createUpdate(admin, web.id, { title: 'Setmana 1', body: 'text' })
    const items = await refs(admin, web.id)
    const first = await publishPortal(admin, web.id, items, 'key-1')
    expect(await publishPortal(admin, web.id, items, 'key-1')).toEqual(first)
    expect(await mails()).toHaveLength(1)

    const other = await makeUser('admin', 'Other')
    await setAreaMember(admin, (await getProject(admin, web.id)).areaId, other.userId, true)
    await say(admin, web.id, 'Tot al seu lloc')
    const again = await refs(admin, web.id)
    const results = await Promise.allSettled([publishPortal(admin, web.id, again), publishPortal(other, web.id, again)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await getDb().select().from(portalPublications)).toHaveLength(2)
    expect(await mails()).toHaveLength(2)
  })

  it('B13 the review says whose each thing is, what it replaces, the file and whether it asks for a reply', async () => {
    const { admin, ana, web } = await setup()
    await say(admin, web.id, 'Primera frase')
    await publishPortal(admin, web.id, await refs(admin, web.id))
    await say(ana, web.id, 'Segona frase')
    const d = await createDeliverable(admin, web.id, { title: 'Logo' })
    const v1 = await addVersion(admin, d.id, { file: textFile('logo-1.txt') })
    await publishVersion(admin, v1.id)
    await addVersion(admin, d.id, { note: 'Més aire', file: textFile('logo-2.txt') })

    const [info, version] = await drafts(admin, web.id)

    expect(info).toMatchObject({ kind: 'info', text: 'Segona frase', previous: 'Primera frase', authorName: 'Ana', mine: false, needsReply: false })
    expect(version).toMatchObject({ kind: 'version', title: 'Logo', number: 2, replaces: 1, text: 'Més aire', authorName: 'Admin', mine: true, needsReply: true, file: { name: 'logo-2.txt', size: 5 } })
  })

  it('B19 who will see it follows the portal rule; pending invitations apart; addresses only for publishers', async () => {
    const { admin, ana, acme, web } = await setup()
    expect(await getProjectPortal(admin, web.id)).toMatchObject({ eligible: true, state: 'open', readers: [], pending: [] })
    const carla = await clientUser(admin, acme.id, 'carla@acme.test')
    const gone = await clientUser(admin, acme.id, 'gone@acme.test')
    await revokeClientAccess(admin, acme.id, gone.userId)
    await inviteClientUser(admin, acme.id, { email: 'jordi@acme.test', allProjects: true })

    expect(await getProjectPortal(admin, web.id)).toMatchObject({ readers: [{ name: 'carla', email: 'carla@acme.test' }], pending: [{ email: 'jordi@acme.test' }] })
    expect(await getProjectPortal(ana, web.id)).toMatchObject({ readers: [{ name: 'carla', email: null }], pending: [{ email: null }] })

    await setProjectPortal(admin, web.id, { version: await versionOf(admin, web.id), enabled: false })
    expect((await getProjectPortal(admin, web.id)).state).toBe('paused')
    await createUpdate(admin, web.id, { title: 'En pausa', body: 'text' })
    expect(await publishPortal(admin, web.id, await refs(admin, web.id))).toMatchObject({ published: 1, readers: 0 })
    expect(await portalNotifications(carla, {})).toEqual([])
    expect(await mails()).toEqual([])
    const [row] = await getDb().select().from(portalPublications)
    expect(row).toMatchObject({ readerIds: [], notifiedAt: null })
  })

  it('U13 a news draft comes with its text as the client will read it', async () => {
    const { admin, web } = await setup()
    await createUpdate(admin, web.id, { title: 'Novetat', body: 'Ja es pot **reservar** <script>x</script>' })
    const [draft] = await drafts(admin, web.id)
    expect(draft!.bodyHtml).toContain('<strong>reservar</strong>')
    expect(draft!.bodyHtml).not.toContain('<script>')
  })

  it('J10 a colleague\'s draft is never ticked on its own, not even when it is the only one', async () => {
    const { admin, ana, web } = await setup()
    await createUpdate(ana, web.id, { title: 'De l\'Ana', body: 'text' })
    const only = await drafts(admin, web.id)
    expect(preselectedDrafts(only)).toEqual([])
    expect(preselectedDrafts(await drafts(ana, web.id))).toEqual([draftKey(only[0]!)])
    await createUpdate(admin, web.id, { title: 'Meu', body: 'text' })
    const two = await drafts(admin, web.id)
    expect(preselectedDrafts(two)).toEqual([])
  })

  it('a prepared milestone goes out with the publication; editing it in between makes the review stale', async () => {
    const { admin, web } = await setup()
    const m = await saveMilestone(admin, web.id, { title: 'Llançament', status: 'open', position: 0 })
    await setMilestoneShareDraft(admin, web.id, m.id, true)
    const reviewed = await refs(admin, web.id)
    await new Promise(r => setTimeout(r, 5))
    await saveMilestone(admin, web.id, { title: 'Llançament final', status: 'open', position: 0 }, m.id)
    await expectFail(publishPortal(admin, web.id, reviewed), 409, 'publication_stale')
    await publishPortal(admin, web.id, await refs(admin, web.id))
    const [row] = await getDb().select().from(milestones).where(eq(milestones.id, m.id))
    expect(row).toMatchObject({ sharedWithClient: true, shareDraft: null })
    expect(await drafts(admin, web.id)).toEqual([])
  })

  it('history says what the client sees now; withdrawing brings back what was there and sends nothing', async () => {
    const { admin, acme, web } = await setup()
    const carla = await clientUser(admin, acme.id, 'carla@acme.test')
    await say(admin, web.id, 'Frase U')
    await publishPortal(admin, web.id, await refs(admin, web.id))
    await say(admin, web.id, 'Frase Dos')
    await createUpdate(admin, web.id, { title: 'Setmana 1', body: 'text' })
    const d = await createDeliverable(admin, web.id, { title: 'Logo' })
    const v = await addVersion(admin, d.id, { file: textFile('logo.txt') })
    await publishPortal(admin, web.id, await refs(admin, web.id))
    const states = async () => (await listPortalPublications(admin, web.id)).items.map(e => [e.kind, e.text ?? e.title, e.state])
    expect(await states()).toEqual(expect.arrayContaining([['info', 'Frase U', 'replaced'], ['info', 'Frase Dos', 'published'], ['update', 'text', 'published'], ['version', 'Logo', 'published']]))
    const sent = (await mails()).length

    for (const e of (await listPortalPublications(admin, web.id)).items.filter(e => e.state === 'published')) await withdrawPortalItem(admin, web.id, e)

    expect((await portalProject(carla, web.id)).objective).toBe('Frase U')
    expect(await portalUpdates(carla, web.id)).toEqual([])
    expect(await portalDeliverables(carla, web.id)).toEqual([])
    expect((await mails()).length).toBe(sent)
    expect(await states()).toEqual(expect.arrayContaining([['info', 'Frase U', 'published'], ['info', 'Frase Dos', 'withdrawn'], ['update', 'text', 'withdrawn'], ['version', 'Logo', 'withdrawn']]))
    expect(await drafts(admin, web.id)).toEqual([])
    await expectFail(withdrawVersion(admin, v.id), 409, 'not_published')
  })

  it('a draft that was never published can be discarded, and that is audited', async () => {
    const { admin, ana, web } = await setup()
    await say(ana, web.id, 'Esborrany')
    await createUpdate(ana, web.id, { title: 'Fora', body: 'text' })
    const d = await createDeliverable(admin, web.id, { title: 'Logo' })
    await addVersion(admin, d.id, { file: textFile('logo.txt') })
    const m = await saveMilestone(admin, web.id, { title: 'Fita', status: 'open', position: 0 })
    await setMilestoneShareDraft(admin, web.id, m.id, true)

    for (const draft of await drafts(ana, web.id)) await discardPortalDraft(ana, web.id, draft)

    expect(await drafts(admin, web.id)).toEqual([])
    expect(await listUpdates(admin, web.id)).toEqual([])
    expect((await getProject(admin, web.id)).portal.clientObjective).toBeNull()
    expect(await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'portal.draft_discard'))).toHaveLength(4)
    await expectFail(discardPortalDraft(ana, web.id, { kind: 'update', id: m.id, revision: 1 }), 404, 'not_found')
  })

  it('B27 nothing that is only prepared reaches the portal', async () => {
    const { admin, acme, web } = await setup()
    const carla = await clientUser(admin, acme.id, 'carla@acme.test')
    await say(admin, web.id, 'DRAFT-PHRASE')
    await createUpdate(admin, web.id, { title: 'DRAFT-NEWS', body: 'DRAFT-BODY' })
    const d = await createDeliverable(admin, web.id, { title: 'DRAFT-FILE' })
    await addVersion(admin, d.id, { note: 'DRAFT-NOTE' })
    const m = await saveMilestone(admin, web.id, { title: 'DRAFT-MILESTONE', status: 'open', position: 0 })
    await setMilestoneShareDraft(admin, web.id, m.id, true)
    const seen = [await portalProject(carla, web.id), await portalUpdates(carla, web.id), await portalDeliverables(carla, web.id), await portalNotifications(carla, {})]
    expect(JSON.stringify(seen)).not.toContain('DRAFT')
    await expectFail(getProjectPortal(carla, web.id), 403, 'forbidden')
    await expectFail(listPortalPublications(carla, web.id), 403, 'forbidden')
  })

  it('B28 the contact is an active person of the team who sees the project: no agent, no client, no outsider', async () => {
    const { admin, ana, acme, web } = await setup()
    const carla = await clientUser(admin, acme.id, 'carla@acme.test')
    const outsider = await makeUser('member', 'Out')
    const agent = await makeUser('member', 'Bot')
    await getDb().update(user).set({ kind: 'agent' }).where(eq(user.id, agent.userId))
    await setAreaMember(admin, (await getProject(admin, web.id)).areaId, agent.userId, true)
    for (const contactId of [carla.userId, outsider.userId, agent.userId, 'nobody']) {
      await expectFail(setProjectPortal(ana, web.id, { version: await versionOf(ana, web.id), contactId }), 400, 'invalid_contact')
    }
    await setProjectPortal(ana, web.id, { version: await versionOf(ana, web.id), contactId: ana.userId })
    expect(await drafts(admin, web.id)).toMatchObject([{ kind: 'contact', title: 'Ana', previous: null }])
    await publishPortal(admin, web.id, await refs(admin, web.id))
    const [p] = await getDb().select().from(projects).where(eq(projects.id, web.id))
    expect(p!.publishedContactId).toBe(ana.userId)
  })

  it('B30 whoever sees the project drafts; publishing, withdrawing and opening need the publish permission, and agents propose them', async () => {
    const { admin, ana, web } = await setup()
    await say(ana, web.id, 'La preparo jo')
    await expectFail(publishPortal(ana, web.id, await refs(ana, web.id)), 403, 'forbidden')
    await expectFail(withdrawPortalItem(ana, web.id, { kind: 'info', id: web.id }), 403, 'forbidden')
    await expectFail(setProjectPortal(ana, web.id, { version: await versionOf(ana, web.id), enabled: false }), 403, 'forbidden')

    const agent = { ...admin, kind: 'agent' as const }
    for (const route of [routes.publishPortal, routes.withdrawPortalItem]) {
      authorize(route, agent)
      expect(await needsApprovalFor(route, agent, { id: web.id }, {})).toBe(true)
    }
    expect(await needsApprovalFor(routes.setProjectPortal, agent, { id: web.id }, { version: 1, enabled: true })).toBe(true)
    expect(await needsApprovalFor(routes.setProjectPortal, agent, { id: web.id }, { version: 1, clientObjective: 'x' })).toBe(false)
    expect(await needsApprovalFor(routes.discardPortalDraft, agent, { id: web.id }, undefined)).toBe(false)
    expect(await needsApprovalFor(routes.setMilestoneShareDraft, agent, { id: web.id }, { shared: true })).toBe(false)
  })

  it('what was published cannot be rewritten in the database', async () => {
    const { admin, web } = await setup()
    await say(admin, web.id, 'Frase')
    await publishPortal(admin, web.id, await refs(admin, web.id))
    const db = getDb()
    await expect(db.delete(portalPublications)).rejects.toThrow()
    await expect(db.update(portalPublications).set({ readerIds: ['x'] })).rejects.toThrow()
  })
})

describe('how many go at once', () => {
  it('G11 the dialogs and the contract share one limit', () => {
    const items = (n: number) => Array.from({ length: n }, () => ({ kind: 'update', id: randomUUID(), revision: 1 }))
    const accepts = (n: number) => routes.publishPortal.body!.safeParse({ items: items(n) }).success
    expect([accepts(PUBLISH_MAX), accepts(PUBLISH_MAX + 1)]).toEqual([true, false])
  })
})

