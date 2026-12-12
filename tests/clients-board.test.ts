// v0.38.0 visual-redesign OR-11: the Clients board as the mockup asks (product/design/clients/claude-final.html) —
// attention counts and filters computed on the server, «Projecte per preparar», open offers per column, and the team's
// next steps grouped by day (product/specs/visual-redesign.md, OR-11).
import { beforeEach, describe, expect, it } from 'vitest'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { getBoard, moveStage } from '../server/services/pipeline/board'
import { createStep, listSteps, localNow } from '../server/services/pipeline/next-steps'
import { createPlanned, sendPlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { addDays, mondayOf } from '../shared/utils/tz'
import { createExampleTemplate } from '../server/services/templates/example'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Studio', kind: 'business', visibility: 'all' } as never)
  await setAreaMember(admin, area.id, ana.userId, true)
  const c = (name: string, owner?: string) => saveClient(admin, { name, locale: 'ca', status: 'active', ...(owner ? { salesOwnerId: owner } : {}) } as never)
  const { date: today } = await localNow()
  return { admin, ana, area, c, today }
}

describe('OR-11 the board', () => {
  it('counts overdue and step-less clients after search, owner and service, and filters by them', async () => {
    const { admin, ana, c, today } = await setup()
    const late = await c('Bodegues Ferrer', ana.userId)
    const none = await c('Llibreria La Ploma')
    const soon = await c('Taller Duran', admin.userId)
    const paused = await c('Associació Veïns')
    await moveStage(admin, paused.id, { stage: 'on_hold', version: 1 })
    await createStep(admin, late.id, { title: 'Respondre el correu', dueDate: addDays(today, -3) })
    await createStep(admin, soon.id, { title: 'Trucada', dueDate: addDays(today, 3), dueTime: '10:00' })

    const all = await getBoard(admin)
    // On hold and lost never ask for a step: only the prospect without one counts.
    expect(all.counts).toEqual({ overdue: 1, withoutStep: 1, overdueSteps: 1 })
    expect((await getBoard(admin, { attention: 'overdue' })).stages.flatMap(s => s.clients.map(x => x.name))).toEqual(['Bodegues Ferrer'])
    expect((await getBoard(admin, { attention: 'no_step' })).stages.flatMap(s => s.clients.map(x => x.name))).toEqual(['Llibreria La Ploma'])
    // The counts follow the search and «Els meus» (never the attention filter itself).
    expect((await getBoard(admin, { q: 'taller' })).counts).toMatchObject({ overdue: 0, withoutStep: 0 })
    expect((await getBoard(admin, { q: 'ferrer', attention: 'no_step' })).counts).toMatchObject({ overdue: 1, withoutStep: 0 })
    expect((await getBoard(admin, { ownerId: ana.userId })).counts).toMatchObject({ overdue: 1, withoutStep: 0 })
    expect((await getBoard(admin, { q: 'zzz' })).stages.every(s => !s.clients.length)).toBe(true)
    void none
  })

  it('open offers per column for everyone, their value only with finance; won offers with a project to prepare show on the card', async () => {
    const { admin, ana, area, c } = await setup()
    const tpl = await createExampleTemplate(admin)
    const forn = await c('Forn Sant Pere')
    const a = await createPlanned(admin, forn.id, { name: 'Formació', estimatedAmount: '6400.00' })
    await createPlanned(admin, forn.id, { name: 'Fotografia' })
    const won = await createPlanned(admin, forn.id, { name: 'Manteniment', templateId: tpl.id })
    await winPlanned(admin, won.id, { version: won.version, areaId: area.id, startDate: '2027-01-11' }, 'w-1')
    await sendPlanned(admin, a.id, { version: a.version })

    const board = await getBoard(admin)
    const active = board.stages.find(s => s.stage === 'active')! // winning makes it an active client
    expect(active).toMatchObject({ openOffers: 2, value: { totals: [{ currency: 'EUR', amount: '6400.00' }], withoutAmount: 1 } })
    const card = active.clients[0]!
    expect(card).toMatchObject({ openPlanned: 2 })
    expect(card.toPrepare).toEqual([{ projectId: expect.any(String), offerName: 'Manteniment' }])
    // A member without finance: the count, never an amount.
    const mine = (await getBoard(ana)).stages.find(s => s.stage === 'active')!
    expect(mine.openOffers).toBe(2)
    expect(mine).not.toHaveProperty('value')
    expect(mine.clients[0]).not.toHaveProperty('plannedValue')
    // The service filter also finds the client whose won offer of that service still has a project to prepare.
    expect((await getBoard(admin, { templateId: tpl.id })).stages.flatMap(s => s.clients.map(x => x.name))).toEqual(['Forn Sant Pere'])
  })
})

describe('OR-11 next steps grouped by day', () => {
  it('overdue (with days late) · today · this week · next week · later, timed steps first within a day, with the client stage', async () => {
    const { admin, c, today } = await setup()
    const forn = await c('Forn Sant Pere')
    const nextMonday = addDays(mondayOf(today), 7)
    await createStep(admin, forn.id, { title: 'Endarrerit', dueDate: addDays(today, -4) })
    await createStep(admin, forn.id, { title: 'Avui sense hora', dueDate: today })
    await createStep(admin, forn.id, { title: 'Avui 16:30', dueDate: today, dueTime: '16:30' })
    await createStep(admin, forn.id, { title: 'Avui 12:30', dueDate: today, dueTime: '12:30' })
    await createStep(admin, forn.id, { title: 'Setmana vinent', dueDate: addDays(nextMonday, 2) })
    await createStep(admin, forn.id, { title: 'Més endavant', dueDate: addDays(nextMonday, 9) })
    const steps = await listSteps(admin)
    expect(steps.map(s => [s.title, s.group])).toEqual([
      ['Endarrerit', 'overdue'], ['Avui 12:30', 'today'], ['Avui 16:30', 'today'], ['Avui sense hora', 'today'],
      ['Setmana vinent', 'next_week'], ['Més endavant', 'later'],
    ])
    expect(steps[0]).toMatchObject({ daysLate: 4, clientStage: 'prospect' })
    expect(steps[1]).toMatchObject({ daysLate: 0 })
    // A day between tomorrow and Sunday is «this week».
    if (addDays(today, 1) < nextMonday) {
      await createStep(admin, forn.id, { title: 'Aquesta setmana', dueDate: addDays(today, 1) })
      expect((await listSteps(admin)).find(s => s.title === 'Aquesta setmana')!.group).toBe('this_week')
    }
  })
})
