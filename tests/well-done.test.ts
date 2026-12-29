// v0.49.0 OR-1 (well-done 01, 03): who reads a card and when, what the recipient decides, and what its author learns.
import { and, eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, emailOutbox, notifications, user, wellDoneCards } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, listAreas, setAreaMember, updateArea } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { acceptInvitation } from '../server/services/invitations'
import { getNotificationPreferences, setNotificationPreference } from '../server/services/notifications'
import { moveProject } from '../server/services/project-move'
import { createProject } from '../server/services/projects'
import { createCard, getCard, listMyCards, listProjectCards, listTreeCards, placeCard, updateCard, withdrawCard } from '../server/services/well-done/cards'
import { decideCard, expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => vi.unstubAllEnvs())

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const carla = await makeUser('member', 'Carla')
  return { admin, ana, bru, carla }
}
/** A project of an area only Ana and Bru belong to. */
async function closedProject({ admin, ana, bru }: { admin: Actor, ana: Actor, bru: Actor }) {
  const area = await createArea(admin, { name: 'Web', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  await setAreaMember(admin, area.id, bru.userId, true)
  await setAreaMember(admin, area.id, admin.userId, false)
  return { area, project: await createProject(ana, { name: 'Web nova', areaId: area.id }) }
}
const bodies = (cards: { body: string }[]) => cards.map(card => card.body)

describe('a card for someone', () => {
  it('is between its author and that person until it is hung; then the team sees it on their tree', async () => {
    const { admin, ana, bru, carla } = await team()
    const card = await createCard(ana, { body: '  Entrega rodona ', recipientId: bru.userId })
    expect(card).toMatchObject({ body: 'Entrega rodona', author: { name: 'Ana' }, recipient: { name: 'Bru' }, project: null, place: null, delivery: 'delivered', canEdit: true, canWithdraw: true })
    expect(await listMyCards(bru, { box: 'pending' })).toMatchObject([{ id: card.id, place: 'pending', delivery: null, canEdit: false, canWithdraw: false }])
    for (const other of [admin, carla]) {
      await expectFail(getCard(other, card.id), 404)
      await expectFail(decideCard(other, card.id, 'tree'), 404)
      expect(await listTreeCards(other, bru.userId)).toEqual([])
    }
    await expectFail(decideCard(ana, card.id, 'tree'), 403, 'forbidden')

    await decideCard(bru, card.id, 'mine')
    await expectFail(getCard(carla, card.id), 404)
    expect(await getCard(ana, card.id)).toMatchObject({ delivery: 'delivered' })

    await decideCard(bru, card.id, 'tree')
    expect(await listTreeCards(carla, bru.userId)).toMatchObject([{ id: card.id, place: null, delivery: null }])
    expect(await getCard(ana, card.id)).toMatchObject({ delivery: 'hung', canEdit: false, canWithdraw: false })

    await decideCard(bru, card.id, 'none')
    await expectFail(getCard(carla, card.id), 404)
    expect(await listMyCards(bru, { box: 'pending' })).toEqual([])
  })

  it('its author never learns that it was discarded, not even from the audit', async () => {
    const { ana, bru } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    const before = await getCard(ana, card.id)
    await decideCard(bru, card.id, 'none')
    expect(await getCard(ana, card.id)).toEqual(before)
    const trail = await getDb().select({ action: auditEvents.action, changes: auditEvents.changes }).from(auditEvents).where(eq(auditEvents.resourceId, card.id))
    expect(trail).toEqual([{ action: 'well_done.create', changes: { projectId: null } }])
  })

  it('stays closed to its author once taken, so letting it go later cannot be told from having kept it', async () => {
    const { ana, bru } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    await decideCard(bru, card.id, 'mine')
    const kept = await getCard(ana, card.id)
    expect(kept).toMatchObject({ delivery: 'delivered', canEdit: false, canWithdraw: false })
    await decideCard(bru, card.id, 'none')
    expect(await getCard(ana, card.id)).toEqual(kept)
    await expectFail(updateCard(ana, card.id, { body: 'Una altra cosa', version: 1 }), 409, 'card_closed')
    await expectFail(withdrawCard(ana, card.id, { version: 1 }), 409, 'card_closed')
  })

  it('only hangs the text that was read, and is its author\'s to change until it is taken', async () => {
    const { ana, bru, carla } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    await expectFail(updateCard(bru, card.id, { body: 'Una altra cosa', version: 1 }), 403, 'forbidden')
    await updateCard(ana, card.id, { body: 'Molt bona feina', version: 1 })
    await expectFail(decideCard(bru, card.id, 'tree'), 409, 'stale')
    await decideCard(bru, card.id, 'mine', 2)
    await expectFail(updateCard(ana, card.id, { body: 'Ja no', version: 2 }), 409, 'card_closed')
    await expectFail(withdrawCard(ana, card.id, { version: 2 }), 409, 'card_closed')
    const second = await createCard(ana, { body: 'Me n\'he penedit', recipientId: bru.userId })
    await expectFail(withdrawCard(carla, second.id, { version: 1 }), 404)
    await withdrawCard(ana, second.id, { version: 1 })
    await expectFail(getCard(bru, second.id), 404)
    await expectFail(getCard(ana, second.id), 404)
    expect(await getDb().select().from(notifications).where(eq(notifications.resourceId, second.id))).toEqual([])
  })

  it('is not moved by a screen that did not see where it is now', async () => {
    const { ana, bru, carla } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    await placeCard(bru, card.id, { place: 'mine', placedAt: null, version: 1 })
    await expectFail(placeCard(bru, card.id, { place: 'tree', placedAt: null, version: 1 }), 409, 'stale')
    await expectFail(getCard(carla, card.id), 404)
    expect(await placeCard(bru, card.id, { place: 'mine', placedAt: null, version: 1 }), 'sent again').toMatchObject({ place: 'mine' })
  })

  it('is not discarded by a confirmation from before it was hung and put away again', async () => {
    const { ana, bru } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    const { placedAt } = await decideCard(bru, card.id, 'mine')
    await decideCard(bru, card.id, 'tree')
    const again = await decideCard(bru, card.id, 'mine')
    await expectFail(placeCard(bru, card.id, { place: 'none', placedAt, version: 1 }), 409, 'stale')
    expect(await getCard(bru, card.id)).toMatchObject({ place: 'mine' })
    expect(await getCard(ana, card.id), 'its author learns nothing').toMatchObject({ place: null, placedAt: null })
    expect(await placeCard(bru, card.id, { place: 'none', placedAt: again.placedAt, version: 1 })).toMatchObject({ place: 'none' })
  })

  it('is gone for good once discarded, and so is its notice', async () => {
    const { ana, bru } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    expect(await decideCard(bru, card.id, 'none')).toMatchObject({ place: 'none' })
    await expectFail(getCard(bru, card.id), 404)
    await expectFail(placeCard(bru, card.id, { place: 'tree', placedAt: null, version: 1 }), 404)
    expect(await getDb().select().from(notifications).where(eq(notifications.resourceId, card.id))).toEqual([])
  })

  it('is withdrawn only with the text its author was looking at', async () => {
    const { ana, bru } = await team()
    const card = await createCard(ana, { body: 'Bona feina', recipientId: bru.userId })
    await updateCard(ana, card.id, { body: 'Molt bona feina', version: 1 })
    await expectFail(withdrawCard(ana, card.id, { version: 1 }), 409, 'stale')
    await withdrawCard(ana, card.id, { version: 2 })
  })

  it('needs an active teammate other than oneself who sees the project, and is written once per key', async () => {
    const people = await team(), { admin, ana, bru, carla } = people
    const { project } = await closedProject(people)
    const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
    for (const recipientId of [ana.userId, bot.agent.id, 'ningu']) await expectFail(createCard(ana, { body: 'Bé', recipientId }), 400, 'invalid_recipient')
    await expectFail(createCard(ana, { body: 'Bé', recipientId: carla.userId, projectId: project.id }), 400, 'invalid_recipient')
    await expectFail(createCard(carla, { body: 'Bé', recipientId: bru.userId, projectId: project.id }), 404)
    const twice = [await createCard(ana, { body: 'Bé', recipientId: bru.userId }, 'k'), await createCard(ana, { body: 'Bé', recipientId: bru.userId }, 'k')]
    expect(twice[0]!.id).toBe(twice[1]!.id)
    expect(await listMyCards(bru, { box: 'pending' })).toHaveLength(1)
  })
})

describe('a card about a project', () => {
  it('is read by whoever sees the project now, on its page and on a tree; admins are not special', async () => {
    const people = await team(), { admin, ana, bru, carla } = people
    const { area, project } = await closedProject(people)
    const general = await createCard(ana, { body: 'Cap canvi a la primera', projectId: project.id })
    const forBru = await createCard(ana, { body: 'Quina documentació', projectId: project.id, recipientId: bru.userId })
    expect(bodies(await listProjectCards(bru, project.id))).toEqual(['Cap canvi a la primera'])
    await decideCard(bru, general.id, 'tree')
    await decideCard(bru, forBru.id, 'tree')
    expect(bodies(await listProjectCards(ana, project.id))).toEqual(['Quina documentació', 'Cap canvi a la primera'])
    expect(await listTreeCards(ana, bru.userId)).toHaveLength(2)
    for (const outsider of [admin, carla]) {
      await expectFail(listProjectCards(outsider, project.id), 404)
      await expectFail(getCard(outsider, forBru.id), 404)
      expect(await listTreeCards(outsider, bru.userId)).toEqual([])
    }
    await updateArea(admin, area.id, { visibility: 'all_internal' })
    expect(await listTreeCards(carla, bru.userId)).toHaveLength(2)
  })

  it('who received one keeps it without the project\'s name when they stop seeing it; the rest lose it', async () => {
    const people = await team(), { ana, bru, carla } = people
    const { project } = await closedProject(people)
    const general = await createCard(bru, { body: 'Bon equip', projectId: project.id })
    const forBru = await createCard(ana, { body: 'Quina documentació', projectId: project.id, recipientId: bru.userId })
    for (const card of [general, forBru]) await decideCard(bru, card.id, 'tree')
    const personal = (await listAreas(ana)).find(area => area.kind === 'personal')!
    await moveProject(ana, project.id, { areaId: personal.id, version: project.version })
    expect(await getCard(bru, forBru.id)).toMatchObject({ body: 'Quina documentació', project: null })
    expect(await listTreeCards(carla, bru.userId)).toEqual([])
  })

  it('one for nobody in particular belongs to the project: its author loses it too when they stop seeing it', async () => {
    const people = await team(), { ana, bru } = people
    const { project } = await closedProject(people)
    const general = await createCard(bru, { body: 'Bon equip', projectId: project.id })
    const forAna = await createCard(bru, { body: 'Quina entrega', projectId: project.id, recipientId: ana.userId })
    const personal = (await listAreas(ana)).find(area => area.kind === 'personal')!
    await moveProject(ana, project.id, { areaId: personal.id, version: project.version })
    await expectFail(getCard(bru, general.id), 404)
    await expectFail(updateCard(bru, general.id, { body: 'Encara hi soc', version: 1 }), 404)
    await expectFail(withdrawCard(bru, general.id, { version: 1 }), 404)
    expect(await listMyCards(bru, { box: 'written' })).toMatchObject([{ id: forAna.id, project: null }])
  })

  it('anyone who sees it takes it for their own tree, and only its author withdraws it', async () => {
    const people = await team(), { ana, bru } = people
    const { project } = await closedProject(people)
    const card = await createCard(ana, { body: 'Bon equip', projectId: project.id })
    expect(card).toMatchObject({ recipient: null, place: 'none', delivery: null })
    expect(await decideCard(bru, card.id, 'tree')).toMatchObject({ place: 'tree' })
    expect(await decideCard(ana, card.id, 'mine')).toMatchObject({ place: 'mine' })
    await expectFail(withdrawCard(bru, card.id, { version: 1 }), 403, 'forbidden')
    await withdrawCard(ana, card.id, { version: 1 })
    expect(await listMyCards(bru, { box: 'collection' })).toEqual([])
  })
})

describe('who takes part', () => {
  it('company agents and clients never do', async () => {
    const { admin, ana } = await team()
    const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    await expectFail(createCard(agent, { body: 'Bé', recipientId: ana.userId }), 403, 'agent_not_allowed')
    await expectFail(listMyCards(agent, { box: 'pending' }), 403, 'agent_not_allowed')
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const client = await loadActor((await acceptInvitation({ token, name: 'Client', email: 'client@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(listTreeCards(client, ana.userId), 403)
  })

  it('a tree that is not shared shows its cards to its owner only', async () => {
    const { ana, bru, carla } = await team()
    const card = await createCard(ana, { body: 'Bé', recipientId: bru.userId })
    await decideCard(bru, card.id, 'tree')
    await getDb().update(user).set({ shareWorkTree: false }).where(eq(user.id, bru.userId))
    expect(await listTreeCards(carla, bru.userId)).toEqual([])
    expect(await listTreeCards(bru, bru.userId)).toHaveLength(1)
  })

  it('hiding a tree also takes its cards off the project\'s page, and says nothing to their author', async () => {
    const { admin, ana, bru, carla } = await team()
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' }), project = await createProject(ana, { name: 'Web nova', areaId: area.id })
    const card = await createCard(ana, { body: 'Bé', recipientId: bru.userId, projectId: project.id })
    await decideCard(bru, card.id, 'tree')
    expect(await listProjectCards(carla, project.id)).toHaveLength(1)
    await getDb().update(user).set({ shareWorkTree: false }).where(eq(user.id, bru.userId))
    expect(await listProjectCards(carla, project.id)).toEqual([])
    await expectFail(getCard(carla, card.id), 404)
    expect(await getCard(ana, card.id)).toMatchObject({ delivery: 'delivered' })
  })
})

describe('a long list', () => {
  it('goes on from the last card read, also between cards of the same instant', async () => {
    const { ana, bru } = await team()
    await getDb().insert(wellDoneCards).values(Array.from({ length: 5 }, (_, i) => ({ authorId: ana.userId, recipientId: bru.userId, body: `carta ${i}`, createdAt: new Date('2026-12-01T10:00:00Z') })))
    const read: string[] = []
    for (let page = await listMyCards(bru, { box: 'pending', limit: 2 }); page.length; page = await listMyCards(bru, { box: 'pending', limit: 2, after: page.at(-1)!.id })) read.push(...bodies(page))
    // Where a card is that one cannot read says nothing, whether it exists or not.
    const { id: hidden } = await createCard(bru, { body: 'd\'algú altre', recipientId: ana.userId }), carla = await makeUser('member', 'Carla')
    for (const after of [hidden, crypto.randomUUID()]) await expectFail(listMyCards(carla, { box: 'pending', after }), 400, 'invalid_cursor')
    expect(read.toSorted()).toEqual(['carta 0', 'carta 1', 'carta 2', 'carta 3', 'carta 4'])
  })
})

describe('the notice', () => {
  it('says who, never what, and is mailed only to whoever asks for it', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.test')
    const people = await team(), { ana, bru } = people
    const { project } = await closedProject(people)
    // Nor which project: the notice stays if they stop seeing it.
    await createCard(ana, { body: 'Un secret', recipientId: bru.userId, projectId: project.id })
    const [notice] = await getDb().select().from(notifications).where(and(eq(notifications.userId, bru.userId), eq(notifications.kind, 'well_done_received')))
    expect(notice).toMatchObject({ actorId: ana.userId, title: '' })
    expect(JSON.stringify(notice)).not.toContain('Un secret')
    const preference = async () => (await getNotificationPreferences(bru)).find(p => p.kind === 'well_done_received')
    expect(await preference()).toMatchObject({ email: false, push: false })
    await setNotificationPreference(bru, 'well_done_received', { push: true })
    expect(await preference()).toMatchObject({ email: false, push: true })
    expect(await getDb().select().from(emailOutbox)).toEqual([])
    await setNotificationPreference(bru, 'well_done_received', { email: true })
    await createCard(ana, { body: 'Un secret', recipientId: bru.userId })
    const [mail, ...more] = await getDb().select().from(emailOutbox)
    expect(more).toEqual([])
    expect(`${mail!.subject}${mail!.text}${mail!.html}`).not.toContain('Un secret')
  })
})
