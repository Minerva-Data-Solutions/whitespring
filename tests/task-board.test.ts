// v0.13.0 OR-1 (task-board 02/03): the board by status, computed on the server with the same visibility as the lists.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { tasks } from '../server/database/schema'
import { createArea, listAreas } from '../server/services/areas'
import { inviteClientUser } from '../server/services/client-access'
import { saveClient } from '../server/services/clients'
import { createGoal } from '../server/services/goals/goals'
import { acceptInvitation } from '../server/services/invitations'
import { createProject } from '../server/services/projects'
import { taskBoard } from '../server/services/task-board'
import { createTask, updateTask } from '../server/services/tasks'
import { createEntry, startTimer } from '../server/services/time'
import { loadActor } from '../server/services/access/actor'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
const at = (s: string) => new Date(s)
const titles = (b: Awaited<ReturnType<typeof taskBoard>>, status: string) => b.columns.find(c => c.status === status)!.tasks.map(t => t.title)

describe('task board (task-board OR-1)', () => {
  it('seven columns in order; fixed order by priority, due date and last update; cards carry what the sheet needs', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    await createTask(admin, p.id, { title: 'Normal sense data' })
    await createTask(admin, p.id, { title: 'Normal demà', dueDate: '2026-11-19' })
    await createTask(admin, p.id, { title: 'Normal avui', dueDate: '2026-11-18' })
    const urgent = await createTask(admin, p.id, { title: 'Urgent', priority: 'urgent', assigneeId: ana.userId, estimateMinutes: 180, dueDate: '2026-11-10' })
    await createTask(admin, p.id, { title: 'Baixa', priority: 'low' })
    await createTask(admin, p.id, { title: 'Sub feta', parentId: urgent.id, status: 'done' })
    await createTask(admin, p.id, { title: 'Sub oberta', parentId: urgent.id })
    await createEntry(ana, { taskId: urgent.id, startedAt: at('2026-11-17T08:00:00Z'), endedAt: at('2026-11-17T09:20:00Z') })
    await startTimer(admin, urgent.id) // running: not counted
    const goal = await createGoal(admin, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Llançar la web', measure: 'items' })
    await updateTask(admin, urgent.id, (await getDb().select().from(tasks).where(eq(tasks.id, urgent.id)))[0]!.version, { goalId: goal.id })

    const b = await taskBoard(ana, {}, at('2026-11-18T10:00:00Z'))
    expect(b.columns.map(c => c.status)).toEqual(['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done', 'cancelled'])
    expect(titles(b, 'pending')).toEqual(['Urgent', 'Normal avui', 'Normal demà', 'Sub oberta', 'Normal sense data', 'Baixa'])
    const card = b.columns[0]!.tasks[0]!
    expect(card).toMatchObject({
      title: 'Urgent', priority: 'urgent', overdue: true, assigneeName: 'Ana', projectName: 'Web nova', estimateMinutes: 180, loggedMinutes: 80,
      subtasks: { done: 1, total: 2 }, goal: { id: goal.id, title: 'Llançar la web' },
    })
    expect(b.columns[0]!.tasks.find(t => t.title === 'Normal avui')).toMatchObject({ overdue: false, subtasks: null, goal: null })
    expect(b.columns.find(c => c.status === 'done')).toMatchObject({ count: 1, truncated: false })
    // Filters: mine (as a person), a person, a project.
    expect((await taskBoard(ana, { mine: true }, at('2026-11-18T10:00:00Z'))).columns.flatMap(c => c.tasks.map(t => t.title))).toEqual(['Urgent'])
    expect((await taskBoard(admin, { assigneeId: ana.userId })).columns.flatMap(c => c.tasks.map(t => t.title))).toEqual(['Urgent'])
    expect((await taskBoard(admin, { projectId: p.id, q: 'normal' })).columns[0]!.tasks.map(t => t.title)).toEqual(['Normal avui', 'Normal demà', 'Normal sense data'])
  })

  it('done and cancelled hold the last 14 days; counts say how many', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    const old = await createTask(admin, p.id, { title: 'Feta fa temps', status: 'done' })
    await createTask(admin, p.id, { title: 'Feta ara', status: 'done' })
    await createTask(admin, p.id, { title: 'Cancel·lada', status: 'cancelled' })
    await getDb().update(tasks).set({ updatedAt: at('2026-10-01T10:00:00Z') }).where(eq(tasks.id, old.id))
    const b = await taskBoard(admin, {}, new Date())
    expect(b.columns.find(c => c.status === 'done')).toMatchObject({ count: 1, tasks: [expect.objectContaining({ title: 'Feta ara' })] })
    expect(titles(b, 'cancelled')).toEqual(['Cancel·lada'])
  })

  it('visibility as in the lists: personal area, members-only area, hidden goals; a hidden project is 404; clients 403', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bru = await makeUser('member', 'Bru')
    const open = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const closed = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const p = await createProject(admin, { areaId: open.id, name: 'Web nova' })
    const secret = await createProject(admin, { areaId: closed.id, name: 'Confidencial' })
    await createTask(admin, secret.id, { title: 'Secret' })
    const personal = (await listAreas(ana)).find(x => x.kind === 'personal')!
    const own = await createProject(ana, { areaId: personal.id, name: 'Diari' })
    const mine = await createTask(ana, own.id, { title: 'Privat' })
    const t = await createTask(admin, p.id, { title: 'Pública' })
    const hers = await createGoal(ana, { scope: 'personal', period: 'month', startsOn: '2026-11-01', title: 'Meu', measure: 'items' })
    await updateTask(ana, t.id, t.version, { goalId: hers.id })
    await updateTask(ana, mine.id, mine.version, {})

    const forBru = await taskBoard(bru, {})
    expect(forBru.columns.flatMap(c => c.tasks.map(x => x.title))).toEqual(['Pública'])
    expect(forBru.columns[0]!.tasks[0]!.goal).toBeNull() // Ana's personal goal is not Bru's to see
    expect((await taskBoard(ana, {})).columns[0]!.tasks.find(x => x.title === 'Pública')!.goal).toMatchObject({ title: 'Meu' })
    expect((await taskBoard(admin, {})).columns.flatMap(c => c.tasks.map(x => x.title)).sort()).toEqual(['Pública', 'Secret'])
    await expectFail(taskBoard(bru, { projectId: secret.id }), 404)
    await expectFail(taskBoard(admin, { projectId: own.id }), 404)
    // A client user never reaches it.
    const c = await saveClient(admin, { name: 'Acme' })
    const { token } = await inviteClientUser(admin, c.id, { allProjects: true })
    const carla = await loadActor((await acceptInvitation({ token, name: 'Carla', email: 'carla@acme.test', password: 'a-long-password-1' })).userId!)
    await expectFail(taskBoard(carla, {}), 403)
  })
})
