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
import { tasksCsv } from '../server/services/exports'
import { taskBoard } from '../server/services/task-board'
import { createTask, listTasks, updateTask } from '../server/services/tasks'
import { createEntry, startTimer } from '../server/services/time'
import { loadActor } from '../server/services/access/actor'
import { titleMatcher } from '../shared/utils/task-list'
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

  it('the board, the list and the CSV find titles by words in any order, ignoring accents and case', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    await createTask(admin, p.id, { title: 'Formulari de contacte amb validació' })
    await createTask(admin, p.id, { title: 'Formulari de comanda' })
    await createTask(admin, p.id, { title: 'Descompte del 50_% a tot' })
    const q = 'VALIDACIO formulari'
    const csvTitles = (csv: string) => csv.trim().split('\r\n').slice(1).map(l => l.split(',')[2])
    expect((await taskBoard(admin, { projectId: p.id, q })).columns[0]).toMatchObject({ count: 1, tasks: [{ title: 'Formulari de contacte amb validació' }] })
    expect((await listTasks(admin, { projectId: p.id, q })).map(t => t.title)).toEqual(['Formulari de contacte amb validació'])
    expect(csvTitles(await tasksCsv(admin, { projectId: p.id, q }))).toEqual(['Formulari de contacte amb validació'])
    // `%` and `_` keep the meaning `q` had before (v1): a word never finds less than the whole phrase did.
    await createTask(admin, p.id, { title: 'Fase 2 del llançament' })
    expect((await listTasks(admin, { projectId: p.id, q: 'Fase_2' })).map(t => t.title)).toEqual(['Fase 2 del llançament'])
    expect((await taskBoard(admin, { projectId: p.id, q: 'fase_2 LLANÇAMENT' })).columns[0]!.tasks.map(t => t.title)).toEqual(['Fase 2 del llançament'])
    // An escaped space stays inside its word (`Fase\ 2` is the phrase, as on v1); `\_` is a literal underscore.
    expect((await listTasks(admin, { projectId: p.id, q: 'Fase\\ 2' })).map(t => t.title)).toEqual(['Fase 2 del llançament'])
    expect((await listTasks(admin, { projectId: p.id, q: '2 Fase\\ 2' })).map(t => t.title)).toEqual(['Fase 2 del llançament'])
    expect(await listTasks(admin, { projectId: p.id, q: 'Fase\\_2' })).toEqual([])
    expect((await listTasks(admin, { projectId: p.id, q: '50\\_\\%' })).map(t => t.title)).toEqual(['Descompte del 50_% a tot'])
    // The project's task list filters on the page with the same words and wildcards (titleMatcher).
    await createTask(admin, p.id, { title: 'A😀B' })
    await createTask(admin, p.id, { title: 'Còpia a C:\\ dades 100%' })
    const titles = ['Formulari de contacte amb validació', 'Formulari de comanda', 'Descompte del 50_% a tot', 'Fase 2 del llançament', 'A😀B', 'Còpia a C:\\ dades 100%']
    for (const q of ['VALIDACIO formulari', 'Fase_2', 'fase_2 LLANÇAMENT', 'Fase\\ 2', 'Fase\\_2', '50\\_\\%', 'del%llan', '(', 'a.b',
      'a_b', 'A__B', 'c:\\\\ dades', 'c:\\\\\\ dades', '100\\', 'dades\\', '%%_%', 'copia%100', '\\']) {
      const server = (await listTasks(admin, { projectId: p.id, q })).map(t => t.title).sort()
      expect(titles.filter(titleMatcher(q)).sort(), q).toEqual(server)
    }
    // Any pattern costs at most title × word: many `%` never backtrack without end (the list filters as one types).
    const slow = titleMatcher(`${'%a'.repeat(40)}%b`)
    const started = performance.now()
    expect(slow('a'.repeat(5000))).toBe(false)
    expect(performance.now() - started).toBeLessThan(1000)
    // The board's CSV reads the board's filters: `none` is nobody, and «involved» wins over a person.
    const unassigned = (await taskBoard(admin, { projectId: p.id, assigneeId: 'none' })).columns.flatMap(c => c.tasks.map(t => t.title)).sort()
    expect(csvTitles(await tasksCsv(admin, { projectId: p.id, set: 'board', assigneeId: 'none' })).sort()).toEqual(unassigned)
    expect(unassigned.length).toBe(6)
    const involved = (await taskBoard(admin, { projectId: p.id, involved: 'me', assigneeId: 'nobody-at-all' })).columns.flatMap(c => c.tasks.map(t => t.title)).sort()
    expect(csvTitles(await tasksCsv(admin, { projectId: p.id, set: 'board', involved: 'me', assigneeId: 'nobody-at-all' })).sort()).toEqual(involved)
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

  it('the filters Today opens with (ui-review B): a due-date window and «mine or on my projects», as in the list', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const hers = await createProject(ana, { areaId: area.id, name: 'D\'Ana' })
    const other = await createProject(admin, { areaId: area.id, name: 'D\'Admin' })
    await createTask(admin, hers.id, { title: 'Al seu projecte', dueDate: '2026-11-18' })
    await createTask(admin, other.id, { title: 'Assignada', dueDate: '2026-11-20', assigneeId: ana.userId })
    await createTask(admin, other.id, { title: 'Aliena', dueDate: '2026-11-18', status: 'blocked' })
    await createTask(admin, other.id, { title: 'Sense data' })
    const all = (b: Awaited<ReturnType<typeof taskBoard>>) => b.columns.flatMap(c => c.tasks.map(t => t.title)).sort()
    const count = (b: Awaited<ReturnType<typeof taskBoard>>) => b.columns.reduce((n, c) => n + c.count, 0)

    const involved = await taskBoard(ana, { involved: 'me' })
    expect(all(involved)).toEqual(['Al seu projecte', 'Assignada'])
    expect(count(involved)).toBe(2) // the counts follow the same filter
    // `involved` wins over mine and a person, as in the list.
    expect(all(await taskBoard(ana, { involved: 'me', mine: true, assigneeId: admin.userId }))).toEqual(['Al seu projecte', 'Assignada'])
    const window = await taskBoard(admin, { dueFrom: '2026-11-18', dueBefore: '2026-11-18' })
    expect(all(window)).toEqual(['Al seu projecte', 'Aliena'])
    expect(window.columns.find(c => c.status === 'blocked')).toMatchObject({ count: 1 })
    expect(all(await taskBoard(admin, { dueFrom: '2026-11-19' }))).toEqual(['Assignada'])
    expect(all(await taskBoard(admin, { dueBefore: '2026-11-19' }))).toEqual(['Al seu projecte', 'Aliena'])
    expect(all(await taskBoard(ana, { involved: 'me', dueBefore: '2026-11-19' }))).toEqual(['Al seu projecte'])
  })

  it('a card says when the hours logged go over the estimate; never without an estimate', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    const over = await createTask(admin, p.id, { title: 'Passada', estimateMinutes: 60 })
    const exact = await createTask(admin, p.id, { title: 'Justa', estimateMinutes: 60 })
    const none = await createTask(admin, p.id, { title: 'Sense estimació' })
    const zero = await createTask(admin, p.id, { title: 'Estimació zero', estimateMinutes: 0 })
    await createEntry(admin, { taskId: zero.id, startedAt: at('2026-11-17T16:00:00Z'), endedAt: at('2026-11-17T16:30:00Z') })
    await createEntry(admin, { taskId: over.id, startedAt: at('2026-11-17T08:00:00Z'), endedAt: at('2026-11-17T09:30:00Z') })
    await createEntry(admin, { taskId: exact.id, startedAt: at('2026-11-17T10:00:00Z'), endedAt: at('2026-11-17T11:00:00Z') })
    await createEntry(admin, { taskId: none.id, startedAt: at('2026-11-17T12:00:00Z'), endedAt: at('2026-11-17T15:00:00Z') })
    const cards = (await taskBoard(admin, {})).columns[0]!.tasks
    const by = (title: string) => cards.find(c => c.title === title)!
    expect(by('Passada')).toMatchObject({ loggedMinutes: 90, overEstimate: true })
    expect(by('Justa')).toMatchObject({ loggedMinutes: 60, overEstimate: false })
    expect(by('Sense estimació')).toMatchObject({ loggedMinutes: 180, overEstimate: false })
    // An estimate of 0 is an estimate (not «none»): any logged minute is over it — the same on the list.
    expect(by('Estimació zero')).toMatchObject({ estimateMinutes: 0, loggedMinutes: 30, overEstimate: true })
    expect((await listTasks(admin, { projectId: p.id })).find(r => r.title === 'Estimació zero')).toMatchObject({ overEstimate: true })
  })

  it('a priority filter (ui-review B): the list, the board and the CSV keep only the priorities asked for', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    await createTask(admin, p.id, { title: 'Urgent', priority: 'urgent' })
    await createTask(admin, p.id, { title: 'Alta', priority: 'high', status: 'blocked' })
    await createTask(admin, p.id, { title: 'Normal' })
    await createTask(admin, p.id, { title: 'Baixa', priority: 'low' })
    const csvTitles = (csv: string) => csv.trim().split('\r\n').slice(1).map(l => l.split(',')[2]).sort()

    expect((await listTasks(admin, { priority: ['high', 'urgent'] })).map(t => t.title).sort()).toEqual(['Alta', 'Urgent'])
    expect((await listTasks(admin, { priority: ['low'] })).map(t => t.title)).toEqual(['Baixa'])
    const board = await taskBoard(admin, { priority: ['high', 'urgent'] })
    expect(board.columns.flatMap(c => c.tasks.map(t => t.title)).sort()).toEqual(['Alta', 'Urgent'])
    expect(board.columns.reduce((n, c) => n + c.count, 0)).toBe(2) // the counts follow the filter
    expect(csvTitles(await tasksCsv(admin, { priority: ['high', 'urgent'] }))).toEqual(['Alta', 'Urgent'])
    expect(csvTitles(await tasksCsv(admin, { priority: ['normal'], set: 'board' }))).toEqual(['Normal'])
  })

  it('the CSV of the board (ui-review B, `set=board`): open tasks and those closed in the board\'s window, whatever the status filter', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Web', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web nova' })
    await createTask(admin, p.id, { title: 'Oberta' })
    await createTask(admin, p.id, { title: 'En curs', status: 'in_progress' })
    await createTask(admin, p.id, { title: 'Feta ara', status: 'done' })
    await createTask(admin, p.id, { title: 'Cancel·lada ara', status: 'cancelled' })
    const old = await createTask(admin, p.id, { title: 'Feta fa temps', status: 'done' })
    // Last touched 8 days before «now», except one done 48 days before: outside the board's 14 days.
    const now = at('2026-11-18T10:00:00Z')
    await getDb().update(tasks).set({ updatedAt: at('2026-11-10T10:00:00Z') }).where(eq(tasks.projectId, p.id))
    await getDb().update(tasks).set({ updatedAt: at('2026-10-01T10:00:00Z') }).where(eq(tasks.id, old.id))
    const csvTitles = (csv: string) => csv.trim().split('\r\n').slice(1).map(l => l.split(',')[2]).sort()
    const onBoard = (await taskBoard(admin, {}, now)).columns.flatMap(c => c.tasks.map(t => t.title)).sort()

    expect(onBoard).toEqual(['Cancel·lada ara', 'En curs', 'Feta ara', 'Oberta'])
    // The board's set, even with the list's status filter in the address (the board has none).
    expect(csvTitles(await tasksCsv(admin, { set: 'board' }, now))).toEqual(onBoard)
    expect(csvTitles(await tasksCsv(admin, { set: 'board', status: ['pending'] }, now))).toEqual(onBoard)
    // The other filters still apply.
    expect(csvTitles(await tasksCsv(admin, { set: 'board', q: 'ara' }, now))).toEqual(['Cancel·lada ara', 'Feta ara'])
    // Without `set` (or `set=list`) the status filter decides, as in the list.
    expect(csvTitles(await tasksCsv(admin, { status: ['pending'] }, now))).toEqual(['Oberta'])
    expect(csvTitles(await tasksCsv(admin, { set: 'list' }, now))).toEqual(['Cancel·lada ara', 'En curs', 'Feta ara', 'Feta fa temps', 'Oberta'])
  })
})
