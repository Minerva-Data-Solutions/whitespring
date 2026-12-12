// visual-redesign OR-8: «Avui» in two columns — GET /today also carries my open tasks of the coming 14 days (without
// today's, by date) and my open next steps up to 14 days ahead (B11). Additive: nothing else changes.
import { beforeEach, describe, expect, it } from 'vitest'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createStep } from '../server/services/pipeline/next-steps'
import { createProject } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { getToday } from '../server/services/today'
import { addDays } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('Avui in two columns (visual-redesign OR-8, B11)', () => {
  it('upcoming: mine, open, tomorrow to 14 days, by date; stepDays: mine up to 14 days', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bru = await makeUser('member', 'Bru')
    const area = await createArea(admin, { name: 'Studio', visibility: 'all_internal' })
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    const today = (await getToday(ana)).today
    const mk = (title: string, days: number, assigneeId = ana.userId) => createTask(ana, p.id, { title, assigneeId, dueDate: addDays(today, days) })
    await mk('Avui', 0)
    await mk('D14', 14)
    await mk('D1', 1)
    await mk('D15', 15)
    await mk('Bru', 2, bru.userId)
    const done = await mk('Feta', 3)
    await updateTask(ana, done.id, done.version, { status: 'done' })
    const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    await createStep(ana, acme.id, { title: 'Endarrerit', dueDate: addDays(today, -1) })
    await createStep(ana, acme.id, { title: 'Dotze', dueDate: addDays(today, 12) })
    await createStep(ana, acme.id, { title: 'Massa lluny', dueDate: addDays(today, 20) })

    const t = await getToday(ana)
    expect(t.upcoming.map(x => x.title)).toEqual(['D1', 'D14'])
    expect(t.stepDays.map(s => s.title)).toEqual(['Endarrerit', 'Dotze'])
    expect(t.nextSteps.map(s => s.title)).toEqual(['Endarrerit']) // unchanged: up to 7 days
  })

  it('a pile of late steps never pushes today\'s or the coming ones out; the totals say what the samples leave out', async () => {
    const ana = await makeUser('member', 'Ana')
    const today = (await getToday(ana)).today
    const acme = await saveClient(ana, { name: 'Acme', locale: 'ca', status: 'active' })
    for (let i = 0; i < 52; i++) await createStep(ana, acme.id, { title: `Tard ${i}`, dueDate: addDays(today, -2) })
    await createStep(ana, acme.id, { title: 'Avui', dueDate: today })
    await createStep(ana, acme.id, { title: 'Demà', dueDate: addDays(today, 1) })
    const t = await getToday(ana)
    expect(t.stepDays.map(s => s.title).slice(-2)).toEqual(['Avui', 'Demà'])
    expect(t.stepDays).toHaveLength(52) // 50 of the late ones, then today's and the coming days
    expect(t.summary).toMatchObject({ stepDaysTotal: 54, stepDaysAheadTotal: 1, upcomingTotal: 0, stepsOverdue: 52 })
    // Today's count, as the column works it out: total − late − ahead.
    expect(t.summary.stepDaysTotal - t.summary.stepsOverdue - t.summary.stepDaysAheadTotal).toBe(1)
  })
})
