// v0.11.0 OR-1 (quick-list-goals 02–03): the private quick list — who reaches it, carry-over, «needs a decision»,
// moving and reordering, done items and real deletion.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { quickItems } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { dataExport } from '../server/services/export-data'
import { acceptInvitation } from '../server/services/invitations'
import { localNow } from '../server/services/pipeline/next-steps'
import { createProject, updateProject } from '../server/services/projects'
import { completeItem, createItem, deleteItem, getItem, getQuickList, listDone, moveItem, reopenItem, updateItem } from '../server/services/quick-list/items'
import { search } from '../server/services/search'
import { addDays } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  const { date: today } = await localNow()
  return { admin, ana, bru, agent, today }
}
const titles = (xs: { title: string }[]) => xs.map(x => x.title)

describe('quick list (quick-list-goals OR-1)', () => {
  it('private: only the owner and assistants acting as the owner; anyone else\'s id is «not found»', async () => {
    const { admin, ana, bru, agent, today } = await setup()
    const it1 = await createItem(ana, { title: 'Revisar els correus', day: today, note: 'Tots, **també** spam' })
    expect(it1).toMatchObject({ title: 'Revisar els correus', day: today, plannedOn: today, status: 'open', carriedDays: 0, client: null, project: null })
    expect(it1.noteHtml).toContain('<strong>també</strong>')
    // Another person, the admin: nothing on their list, and the id answers like one that does not exist.
    for (const who of [bru, admin]) {
      expect((await getQuickList(who)).days[0]!.items).toEqual([])
      await expectFail(getItem(who, it1.id), 404, 'not_found')
      await expectFail(updateItem(who, it1.id, { title: 'x', version: 1 }), 404)
      await expectFail(moveItem(who, it1.id, { day: today, version: 1 }), 404)
      await expectFail(completeItem(who, it1.id, { version: 1 }), 404)
      await expectFail(deleteItem(who, it1.id), 404)
    }
    // A company agent identity never reaches anyone's list; an assistant connected by the person (OAuth) acts as them.
    await expectFail(getQuickList(agent), 403, 'agent_not_allowed')
    await expectFail(createItem(agent, { title: 'x' }), 403, 'agent_not_allowed')
    const assistant: Actor = { ...ana, tokenId: 't', scope: 'write', oauth: { grantId: 'g', clientName: 'Claude' } }
    const viaAssistant = await createItem(assistant, { title: 'Enviar la proposta X', day: today })
    expect(titles((await getQuickList(ana)).days[0]!.items)).toEqual(['Revisar els correus', 'Enviar la proposta X'])
    expect(viaAssistant.title).toBe('Enviar la proposta X')
    // Client users never reach it; the admin's data export and the search carry none of it.
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(getQuickList(carla), 403)
    expect(JSON.stringify(await dataExport(admin))).not.toContain('Revisar els correus')
    expect(JSON.stringify(await search(admin, 'correus'))).not.toContain('Revisar')
  })

  it('carry-over: an open item of a past day shows on today, marked; after 5 days it waits for a decision', async () => {
    const { ana, today } = await setup()
    await createItem(ana, { title: 'Ahir', day: addDays(today, -1) })
    await createItem(ana, { title: 'Fa quatre dies', day: addDays(today, -4) })
    await createItem(ana, { title: 'Fa cinc dies', day: addDays(today, -5) })
    await createItem(ana, { title: 'Demà', day: addDays(today, 1) })
    await createItem(ana, { title: 'D\'aquí a una setmana', day: addDays(today, 7) })
    await createItem(ana, { title: 'Més endavant', day: addDays(today, 8) })
    await createItem(ana, { title: 'Algun dia' })
    const l = await getQuickList(ana)
    expect(l.today).toBe(today)
    expect(l.days.map(d => d.day)).toEqual(Array.from({ length: 8 }, (_, i) => addDays(today, i)))
    expect(l.days[0]!.items.map(i => [i.title, i.carriedDays, i.day])).toEqual([['Ahir', 1, addDays(today, -1)], ['Fa quatre dies', 4, addDays(today, -4)]])
    expect(l.decide.map(i => [i.title, i.carriedDays])).toEqual([['Fa cinc dies', 5]])
    expect(titles(l.days[1]!.items)).toEqual(['Demà'])
    expect(titles(l.days[7]!.items)).toEqual(['D\'aquí a una setmana'])
    expect(titles(l.later)).toEqual(['Més endavant'])
    expect(titles(l.noDay)).toEqual(['Algun dia'])
    // Moving it by hand restarts the count; the first planned day is kept.
    const old = l.decide[0]!
    const moved = await moveItem(ana, old.id, { day: today, version: old.version })
    expect(moved).toMatchObject({ day: today, carriedDays: 0, plannedOn: addDays(today, -5) })
    const noDay = await moveItem(ana, moved.id, { day: null, version: moved.version })
    expect(noDay).toMatchObject({ day: null, carriedDays: 0 })
  })

  it('reorder before or after another of my open items, else to the end; never past someone else\'s', async () => {
    const { ana, bru, today } = await setup()
    const a = await createItem(ana, { title: 'A', day: today })
    const b = await createItem(ana, { title: 'B', day: today })
    const c = await createItem(ana, { title: 'C', day: today })
    await moveItem(ana, c.id, { beforeId: a.id, version: c.version })
    expect(titles((await getQuickList(ana)).days[0]!.items)).toEqual(['C', 'A', 'B'])
    await moveItem(ana, c.id, { afterId: b.id, version: c.version + 1 })
    expect(titles((await getQuickList(ana)).days[0]!.items)).toEqual(['A', 'B', 'C'])
    // Alt+↑ on a carried item: it stays on its day (the count goes on) and only its place changes.
    const old = await createItem(ana, { title: 'Ahir', day: addDays(today, -1) })
    const up = await moveItem(ana, old.id, { beforeId: c.id, version: old.version })
    expect(up).toMatchObject({ day: addDays(today, -1), carriedDays: 1 })
    expect(titles((await getQuickList(ana)).days[0]!.items)).toEqual(['A', 'B', 'Ahir', 'C'])
    // A stale version, my own id as anchor, or another person's item as anchor are refused.
    await expectFail(moveItem(ana, a.id, { afterId: b.id, version: 99 }), 409, 'stale')
    await expectFail(moveItem(ana, a.id, { afterId: a.id, version: a.version }), 400)
    const theirs = await createItem(bru, { title: 'Seu', day: today })
    await expectFail(moveItem(ana, a.id, { afterId: theirs.id, version: a.version }), 404)
    // Two moves at once keep a clean order.
    const fresh = await getQuickList(ana)
    const [x, y] = fresh.days[0]!.items
    await Promise.all([moveItem(ana, x!.id, { version: x!.version }), moveItem(ana, y!.id, { version: y!.version })])
    const positions = (await getDb().select({ p: quickItems.position, o: quickItems.ownerId, s: quickItems.status }).from(quickItems)).filter(r => r.o === ana.userId && r.s === 'open').map(r => r.p)
    expect(new Set(positions).size).toBe(positions.length)
  })

  it('done stays on its day, struck through at the end, until tomorrow; undo; the history; deleting is for real', async () => {
    const { ana, today } = await setup()
    const a = await createItem(ana, { title: 'A', day: today })
    await createItem(ana, { title: 'B', day: today })
    const old = await createItem(ana, { title: 'Ahir', day: addDays(today, -1) })
    const someday = await createItem(ana, { title: 'Algun dia' })
    const done = await completeItem(ana, a.id, { version: a.version })
    expect(done).toMatchObject({ status: 'done', doneOn: today, carriedDays: 0 })
    await completeItem(ana, old.id, { version: old.version })
    await completeItem(ana, someday.id, { version: someday.version })
    const l = await getQuickList(ana)
    // Open first, then the done ones; what was carried or had no day and was done today shows on today too.
    expect(l.days[0]!.items.map(i => [i.title, i.status])).toEqual([['B', 'open'], ['A', 'done'], ['Ahir', 'done'], ['Algun dia', 'done']])
    expect(l.noDay).toEqual([])
    await expectFail(moveItem(ana, a.id, { day: addDays(today, 1), version: done.version }), 409, 'quick_item_done')
    expect(titles(await listDone(ana, { from: today, to: today }))).toEqual(expect.arrayContaining(['A', 'Ahir', 'Algun dia']))
    expect(await listDone(ana, { from: addDays(today, 1) })).toEqual([])
    const back = await reopenItem(ana, a.id, { version: done.version })
    expect(back).toMatchObject({ status: 'open', doneOn: null, doneAt: null })
    expect(await deleteItem(ana, a.id)).toEqual({ ok: true })
    await expectFail(getItem(ana, a.id), 404)
    expect((await getDb().select().from(quickItems)).some(r => r.id === a.id)).toBe(false)
  })

  it('links: a client, or a project I can see; the project name hides once I lose access', async () => {
    const { admin, ana, today } = await setup()
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const area = await createArea(admin, { name: 'Disseny', visibility: 'members' })
    const hidden = await createProject(admin, { areaId: area.id, name: 'Secret' })
    await expectFail(createItem(ana, { title: 'x', projectId: hidden.id }), 404)
    await expectFail(createItem(ana, { title: 'x', clientId: '00000000-0000-4000-8000-000000000000' }), 400, 'invalid_relation')
    const shared = await createArea(admin, { name: 'Tothom', visibility: 'all_internal' })
    const web = await createProject(admin, { areaId: shared.id, name: 'Web', clientId: acme.id })
    const it1 = await createItem(ana, { title: 'Enviar proposta', day: today, clientId: acme.id, projectId: web.id })
    expect(it1).toMatchObject({ client: { id: acme.id, name: 'Acme' }, project: { id: web.id, name: 'Web' } })
    await updateProject(admin, web.id, web.version, { areaId: area.id })
    expect((await getItem(ana, it1.id)).project).toBeNull()
    const cleared = await updateItem(ana, it1.id, { clientId: null, version: it1.version })
    expect(cleared.client).toBeNull()
  })
})
