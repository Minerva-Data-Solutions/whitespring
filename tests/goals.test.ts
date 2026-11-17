// v0.11.0 OR-3 (quick-list-goals 04–07): goals — who sees and manages them, the three measures, periods and «to close»,
// closing and carrying, repeating goals, and what linking an item or a task shares.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, goals, tasks } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, updateArea } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { activeGoals, archiveGoal, carryGoal, closeGoal, countGoal, createGoal, getGoal, listGoals, setGoalDone, stopGoalRepeat, updateGoal } from '../server/services/goals/goals'
import { acceptInvitation } from '../server/services/invitations'
import { createProject, updateProject } from '../server/services/projects'
import { completeItem, createItem, getItem, updateItem } from '../server/services/quick-list/items'
import { createTask, updateTask } from '../server/services/tasks'
import { listAreas } from '../server/services/areas'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

// Noon in the installation time zone (Europe/Madrid, CET in November).
const on = (day: string) => new Date(`${day}T12:00:00+01:00`)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
  const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
  return { admin, ana, bru, agent }
}
const month = { period: 'month' as const, startsOn: '2026-11-01' }

describe('goals (quick-list-goals OR-3)', () => {
  it('company goals for the whole team; personal ones only for their owner; only the owner or an admin manages', async () => {
    const { admin, ana, bru, agent } = await setup()
    const clients = await createGoal(ana, { scope: 'company', ...month, title: 'Trobar 3 clients', measure: 'counter', target: 3 })
    expect(clients).toMatchObject({ scope: 'company', ownerId: ana.userId, ownerName: 'Ana', endsOn: '2026-11-30', progress: { done: 0, total: 3 }, reached: false, canManage: true })
    const mine = await createGoal(ana, { scope: 'personal', period: 'week', startsOn: '2026-11-16', title: 'Preparar la formació', measure: 'binary' })
    for (const who of [bru, admin, agent]) {
      expect((await listGoals(who)).map(g => g.title)).toEqual(['Trobar 3 clients'])
      await expectFail(getGoal(who, mine.id), 404)
      await expectFail(countGoal(who, mine.id, { delta: 1 }), 404)
    }
    // Everyone internal counts on a company goal; editing, closing and carrying are for the owner or an admin (people).
    expect((await countGoal(bru, clients.id, { delta: 1 })).count).toBe(1)
    expect((await countGoal(agent, clients.id, { delta: 1 })).count).toBe(2)
    expect((await getGoal(bru, clients.id)).canManage).toBe(false)
    await expectFail(updateGoal(bru, clients.id, { title: 'x', version: clients.version }), 403, 'forbidden')
    await expectFail(closeGoal(agent, clients.id, { outcome: 'achieved', version: 3 }), 403, 'agent_not_allowed')
    const renamed = await updateGoal(admin, clients.id, { title: 'Trobar tres clients nous', ownerId: bru.userId, version: 3 })
    expect(renamed).toMatchObject({ title: 'Trobar tres clients nous', ownerName: 'Bru' })
    // Agents create company goals for a person, never personal ones; a client user reaches none.
    await expectFail(createGoal(agent, { scope: 'company', ...month, title: 'x', measure: 'binary' }), 400, 'validation_error')
    expect(await createGoal(agent, { scope: 'company', ...month, title: 'Declaració trimestral', measure: 'binary', ownerId: admin.userId })).toMatchObject({ ownerId: admin.userId })
    await expectFail(createGoal(agent, { scope: 'personal', ...month, title: 'x', measure: 'binary' }), 403, 'agent_not_allowed')
    await expectFail(createGoal(ana, { scope: 'company', ...month, title: 'x', measure: 'binary', ownerId: agent.userId }), 400, 'invalid_user')
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const { token } = await inviteClientUser(admin, acme.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(listGoals(carla), 403)
    // Company changes are audited; personal goals leave no trace.
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceType, 'goal'))
    expect(trail.every(e => e.resourceId !== mine.id)).toBe(true)
    expect(trail.map(e => e.action)).toEqual(expect.arrayContaining(['goal.create', 'goal.update']))
  })

  it('three measures; no target or nothing linked is «no measure», never 0 %; reaching it is recorded once', async () => {
    const { ana } = await setup()
    await expectFail(createGoal(ana, { scope: 'personal', ...month, title: 'x', measure: 'counter' }), 400, 'validation_error')
    await expectFail(createGoal(ana, { scope: 'personal', ...month, title: 'x', measure: 'items', target: 3 }), 400, 'validation_error')
    await expectFail(createGoal(ana, { scope: 'personal', period: 'week', startsOn: '2026-11-17', title: 'x', measure: 'binary' }), 400, 'invalid_period_start')
    await expectFail(createGoal(ana, { scope: 'personal', period: 'month', startsOn: '2026-11-02', title: 'x', measure: 'binary' }), 400, 'invalid_period_start')
    const c = await createGoal(ana, { scope: 'personal', ...month, title: 'Tres clients', measure: 'counter', target: 3 })
    await countGoal(ana, c.id, { delta: -1 })
    expect((await getGoal(ana, c.id)).count).toBe(0)
    await countGoal(ana, c.id, { delta: 2 })
    const done = await countGoal(ana, c.id, { delta: 1 })
    expect(done).toMatchObject({ progress: { done: 3, total: 3 }, reached: true })
    const firstReach = (await getDb().select().from(goals).where(eq(goals.id, c.id)))[0]!.reachedAt
    await countGoal(ana, c.id, { delta: 1 })
    expect((await getDb().select().from(goals).where(eq(goals.id, c.id)))[0]!.reachedAt).toEqual(firstReach)
    await expectFail(setGoalDone(ana, c.id, true), 409, 'goal_measure_mismatch')
    const items = await createGoal(ana, { scope: 'personal', ...month, title: 'Formació', measure: 'items' })
    expect(items.progress).toBeNull()
    const a = await createItem(ana, { title: 'Preparar diapositives', goalId: items.id })
    await createItem(ana, { title: 'Reservar la sala', goalId: items.id })
    expect((await getGoal(ana, items.id)).progress).toEqual({ done: 0, total: 2 })
    await completeItem(ana, a.id, { version: a.version })
    expect((await getGoal(ana, items.id)).progress).toEqual({ done: 1, total: 2 })
    await expectFail(countGoal(ana, items.id, { delta: 1 }), 409, 'goal_measure_mismatch')
    const b = await createGoal(ana, { scope: 'personal', ...month, title: 'Fer la declaració', measure: 'binary' })
    expect((await setGoalDone(ana, b.id, true))).toMatchObject({ progress: { done: 1, total: 1 }, reached: true })
    expect((await setGoalDone(ana, b.id, false)).progress).toEqual({ done: 0, total: 1 })
  })

  it('a finished period is «to close» until closed by hand; carrying moves what is open to the next one, once', async () => {
    const { ana } = await setup()
    const g = await createGoal(ana, { scope: 'personal', period: 'week', startsOn: '2026-11-09', title: 'Formació de seguretat', measure: 'items' })
    const open = await createItem(ana, { title: 'Enviar el temari', goalId: g.id })
    const fet = await createItem(ana, { title: 'Triar la data', goalId: g.id })
    await completeItem(ana, fet.id, { version: fet.version })
    expect((await getGoal(ana, g.id, on('2026-11-15'))).state).toBe('open')
    expect((await getGoal(ana, g.id, on('2026-11-16'))).state).toBe('to_close')
    expect((await activeGoals(ana, on('2026-11-16'))).map(x => [x.title, x.state])).toEqual([['Formació de seguretat', 'to_close']])
    const next = await carryGoal(ana, g.id)
    expect(next).toMatchObject({ startsOn: '2026-11-16', endsOn: '2026-11-22', carriedFromId: g.id, progress: { done: 0, total: 1 } })
    expect((await getItem(ana, open.id)).goal?.id).toBe(next.id)
    expect((await getItem(ana, fet.id)).goal?.id).toBe(g.id)
    await expectFail(carryGoal(ana, g.id), 409, 'goal_already_carried')
    const closed = await closeGoal(ana, g.id, { outcome: 'partial', note: 'La meitat feta', version: (await getGoal(ana, g.id)).version })
    expect(closed).toMatchObject({ status: 'closed', state: 'closed', outcome: 'partial', closeNote: 'La meitat feta', closedByName: 'Ana', carriedToId: next.id })
    await expectFail(closeGoal(ana, g.id, { outcome: 'achieved', version: closed.version }), 409, 'goal_closed')
    await expectFail(createItem(ana, { title: 'x', goalId: g.id }), 409, 'goal_closed')
    // Archived goals leave the lists.
    await archiveGoal(ana, next.id, { version: next.version })
    expect((await listGoals(ana)).map(x => x.id)).toEqual([g.id])
  })

  it('a repeating goal gets each new period once, empty; stopping it ends the series', async () => {
    const { ana, bru } = await setup()
    const oct = await createGoal(ana, { scope: 'company', period: 'month', startsOn: '2026-10-01', title: 'Trobar 3 clients', measure: 'counter', target: 3, repeats: true })
    await countGoal(ana, oct.id, { delta: 2 })
    const [a, b] = await Promise.all([listGoals(ana, { period: 'month', start: '2026-11-01' }, on('2026-11-17')), listGoals(bru, { period: 'month', start: '2026-11-01' }, on('2026-11-17'))])
    expect(a.map(g => [g.title, g.count, g.repeats, g.state])).toEqual([['Trobar 3 clients', 0, true, 'open']])
    expect(b).toHaveLength(1)
    expect((await getGoal(ana, oct.id, on('2026-11-17'))).repeats).toBe(false)
    expect((await getGoal(ana, oct.id, on('2026-11-17'))).state).toBe('to_close')
    const nov = a[0]!
    await stopGoalRepeat(ana, nov.id, { version: nov.version })
    expect(await listGoals(ana, { period: 'month', start: '2026-12-01' }, on('2026-12-02'))).toEqual([])
  })

  it('linking shares only what is linked; tasks of areas not visible to everyone never count for a company goal', async () => {
    const { admin, ana, bru } = await setup()
    const goal = await createGoal(admin, { scope: 'company', ...month, title: 'Llançar la web', measure: 'items' })
    const shared = await createItem(ana, { title: 'Revisar textos', goalId: goal.id })
    await createItem(ana, { title: 'Privat meu' })
    const seen = await getGoal(bru, goal.id)
    expect(seen.items.map(i => [i.title, i.ownerName])).toEqual([['Revisar textos', 'Ana']])
    // Unlinking makes it private again.
    await updateItem(ana, shared.id, { goalId: null, version: shared.version })
    expect((await getGoal(bru, goal.id)).items).toEqual([])
    // Someone else's personal goal does not exist for me.
    const hers = await createGoal(ana, { scope: 'personal', ...month, title: 'Meu', measure: 'items' })
    await expectFail(createItem(bru, { title: 'x', goalId: hers.id }), 404)
    // Tasks: only from a business area open to the whole team.
    const open = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const closedArea = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const p = await createProject(admin, { areaId: open.id, name: 'Web nova' })
    const q = await createProject(admin, { areaId: closedArea.id, name: 'Confidencial' })
    const personal = (await listAreas(ana)).find(x => x.kind === 'personal')!
    const own = await createProject(ana, { areaId: personal.id, name: 'Diari' })
    const t1 = await createTask(admin, p.id, { title: 'Maquetar la portada' })
    const t2 = await createTask(admin, q.id, { title: 'Secret' })
    const t3 = await createTask(ana, own.id, { title: 'Personal' })
    await expectFail(updateTask(admin, t2.id, t2.version, { goalId: goal.id }), 400, 'goal_link_forbidden')
    await expectFail(updateTask(ana, t3.id, t3.version, { goalId: goal.id }), 400, 'goal_link_forbidden')
    const linked = await updateTask(admin, t1.id, t1.version, { goalId: goal.id })
    expect((await getGoal(bru, goal.id)).tasks.map(t => [t.title, t.projectName])).toEqual([['Maquetar la portada', 'Web nova']])
    // Done task → progress; the task's own personal goal works for its owner.
    await updateTask(admin, t1.id, linked.version, { status: 'done' })
    expect((await getGoal(bru, goal.id)).progress).toEqual({ done: 1, total: 1 })
    expect(await updateTask(ana, t3.id, t3.version, { goalId: hers.id })).toMatchObject({ goalId: hers.id })
    // Moving the project to an area closed to members, or closing the area: the tasks leave the company goal (audited).
    const t4 = await createTask(admin, p.id, { title: 'Contingut' })
    await updateTask(admin, t4.id, t4.version, { goalId: goal.id })
    const proj = (await getDb().select().from(tasks).where(eq(tasks.projectId, p.id)))
    expect(proj.every(t => t.goalId === goal.id)).toBe(true)
    await updateProject(admin, p.id, p.version, { areaId: closedArea.id })
    expect((await getDb().select().from(tasks).where(eq(tasks.projectId, p.id))).every(t => t.goalId === null)).toBe(true)
    const unlink = await getDb().select().from(auditEvents).where(and(eq(auditEvents.action, 'goal.unlink_task'), eq(auditEvents.resourceId, t4.id)))
    expect(unlink).toHaveLength(1)
    const r = await createProject(admin, { areaId: open.id, name: 'Blog' })
    const t5 = await createTask(admin, r.id, { title: 'Article' })
    await updateTask(admin, t5.id, t5.version, { goalId: goal.id })
    await updateArea(admin, open.id, { visibility: 'members' })
    expect((await getDb().select().from(tasks).where(eq(tasks.id, t5.id)))[0]!.goalId).toBeNull()
  })
})
