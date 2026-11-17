// v0.11.0 OR-4 (quick-list-goals, map notes and 08): turning an item into a task, and period summaries — company and
// personal, never mixed — with the card on Today on Mondays and on the 1st until it is closed.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { notifications, quickItems, tasks } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea } from '../server/services/areas'
import { closeGoal, countGoal, createGoal } from '../server/services/goals/goals'
import { dismissSummary, dueSummaries, getSummary } from '../server/services/goals/summary'
import { createProject, updateProject } from '../server/services/projects'
import { completeItem, convertItem, createItem, getQuickList } from '../server/services/quick-list/items'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const on = (day: string) => new Date(`${day}T12:00:00+01:00`)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, bru, agent }
}

describe('convert to a task (quick-list-goals OR-4)', () => {
  it('becomes a task of a project I see; the item is done and points to it; once', async () => {
    const { admin, ana, bru } = await setup()
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const web = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    const hidden = await createProject(admin, { areaId: (await createArea(admin, { name: 'Direcció', visibility: 'members' })).id, name: 'Secret' })
    const it1 = await createItem(ana, { title: 'Revisar els textos', day: '2026-11-20', note: 'Sobretot **la portada**' })
    await expectFail(convertItem(ana, it1.id, { projectId: hidden.id, version: it1.version }), 404)
    const done = await convertItem(ana, it1.id, { projectId: web.id, version: it1.version }, 'k1')
    expect(done).toMatchObject({ status: 'done', taskId: expect.any(String) })
    const [task] = await getDb().select().from(tasks).where(eq(tasks.id, done.taskId!))
    expect(task).toMatchObject({ projectId: web.id, title: 'Revisar els textos', description: 'Sobretot **la portada**', assigneeId: ana.userId, dueDate: '2026-11-20' })
    // The same key returns the same task; converting again is refused.
    expect((await convertItem(ana, it1.id, { projectId: web.id, version: it1.version }, 'k1')).taskId).toBe(done.taskId)
    await expectFail(convertItem(ana, it1.id, { projectId: web.id, version: done.version }), 409, 'quick_item_done')
    // To someone else, with another date: they are notified.
    const it2 = await createItem(ana, { title: 'Penjar les fotos' })
    const t2 = await convertItem(ana, it2.id, { projectId: web.id, assigneeId: bru.userId, dueDate: '2026-11-25', version: it2.version })
    expect((await getDb().select().from(tasks).where(eq(tasks.id, t2.taskId!)))[0]).toMatchObject({ assigneeId: bru.userId, dueDate: '2026-11-25' })
    expect((await getDb().select().from(notifications).where(eq(notifications.userId, bru.userId))).map(n => n.kind)).toContain('task_assigned')
    // A completed project takes no new tasks; someone else's item does not exist.
    await updateProject(admin, web.id, web.version, { status: 'completed' })
    const it3 = await createItem(ana, { title: 'x' })
    await expectFail(convertItem(ana, it3.id, { projectId: web.id, version: it3.version }), 409, 'project_closed')
    await expectFail(convertItem(bru, it3.id, { projectId: hidden.id, version: it3.version }), 404)
  })
})

describe('period summaries (quick-list-goals OR-4)', () => {
  it('company and personal never mix; personal counts my done items, missed repetitions and what waits', async () => {
    const { admin, ana, bru, agent } = await setup()
    const week = { period: 'week' as const, startsOn: '2026-11-16' }
    const a = await createGoal(admin, { scope: 'company', ...week, title: 'Tres clients', measure: 'counter', target: 3 })
    await countGoal(admin, a.id, { delta: 3 })
    await closeGoal(admin, a.id, { outcome: 'achieved', version: a.version + 1 })
    await createGoal(admin, { scope: 'company', ...week, title: 'Formació', measure: 'items' })
    await createGoal(ana, { scope: 'personal', ...week, title: 'Llegir un llibre', measure: 'binary' })
    // Ana's quick list: two done in the week, a missed repetition and one waiting for a decision.
    const x = await createItem(ana, { title: 'Correus', day: '2026-11-16' })
    await completeItem(ana, x.id, { version: x.version })
    await getDb().update(quickItems).set({ doneOn: '2026-11-17' }).where(eq(quickItems.id, x.id))
    const y = await createItem(ana, { title: 'Factura', day: '2026-11-18' })
    await completeItem(ana, y.id, { version: y.version })
    await getDb().update(quickItems).set({ doneOn: '2026-11-18' }).where(eq(quickItems.id, y.id))
    await createItem(ana, { title: 'Regar', day: '2026-11-16', repeat: { freq: 'daily', interval: 1 } })
    await getQuickList(ana, on('2026-11-17'))
    await createItem(ana, { title: 'Ordenar l\'arxiu', day: '2026-11-10' })
    const company = await getSummary(bru, { period: 'week', start: '2026-11-19', scope: 'company' }, on('2026-11-23'))
    expect(company).toMatchObject({ startsOn: '2026-11-16', endsOn: '2026-11-22', items: null, counts: { achieved: 1, toClose: 1, partial: 0, missed: 0, dropped: 0, open: 0 } })
    expect(company.goals.map(g => g.title).sort()).toEqual(['Formació', 'Tres clients'])
    const mine = await getSummary(ana, { period: 'week', start: '2026-11-16', scope: 'personal' }, on('2026-11-23'))
    expect(mine.goals.map(g => g.title)).toEqual(['Llegir un llibre'])
    expect(mine.items).toEqual({ done: 2, missed: 1, waiting: 1 })
    const his = await getSummary(bru, { period: 'week', start: '2026-11-16', scope: 'personal' }, on('2026-11-23'))
    expect(his.goals).toEqual([])
    expect(his.items).toEqual({ done: 0, missed: 0, waiting: 0 })
    await expectFail(getSummary(agent, { period: 'week', start: '2026-11-16', scope: 'personal' }), 403, 'agent_not_allowed')
    expect((await getSummary(agent, { period: 'week', start: '2026-11-16', scope: 'company' }, on('2026-11-23'))).goals).toHaveLength(2)
  })

  it('Today shows last week\'s on Monday and last month\'s on the 1st, until closed; empty ones never', async () => {
    const { admin, ana, bru } = await setup()
    await createGoal(admin, { scope: 'company', period: 'week', startsOn: '2026-11-16', title: 'Tres clients', measure: 'counter', target: 3 })
    await createGoal(ana, { scope: 'personal', period: 'month', startsOn: '2026-11-01', title: 'Llegir', measure: 'binary' })
    expect(await dueSummaries(ana, on('2026-11-24'))).toEqual([]) // a Tuesday
    const monday = await dueSummaries(ana, on('2026-11-23'))
    expect(monday.map(s => [s.period, s.startsOn, s.company.goals, s.personal?.goals])).toEqual([['week', '2026-11-16', 1, 0]])
    await dismissSummary(ana, { period: 'week', start: '2026-11-16' })
    expect(await dueSummaries(ana, on('2026-11-23'))).toEqual([])
    expect((await dueSummaries(bru, on('2026-11-23'))).length).toBe(1) // closing it is per person
    expect((await dueSummaries(ana, on('2026-12-01'))).map(s => [s.period, s.startsOn, s.personal?.goals])).toEqual([['month', '2026-11-01', 1]])
    expect(await dueSummaries(bru, on('2026-12-01'))).toEqual([]) // nothing of his in November
  })
})
