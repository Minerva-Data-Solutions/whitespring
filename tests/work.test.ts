import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { tasks, timeEntries } from '../server/database/schema'
import { routes } from '../server/contracts/routes'
import type { Actor } from '../server/services/access/actor'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { getClient, saveClient } from '../server/services/clients'
import { createProject, getProject, listProjects, saveMilestone, setProjectMember, updateProject } from '../server/services/projects'
import { setInitialBudget } from '../server/services/budgets'
import { createTask, createTasksFromLines, getTask, listTaskPage, listTasks, updateTask } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
import { joinPages } from '../shared/utils/task-list'
import { MAX_TASK_LINES, taskTitlesFromLines } from '../shared/utils/task-lines'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const outsider = await makeUser('member', 'Outsider')
  const area = await createArea(admin, { name: 'Minerva', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  return { admin, ana, outsider, area }
}

const personalOf = async (a: Actor) => (await listAreas(a)).find(x => x.kind === 'personal')!.id

describe('projects (A03, A04, B11, B14, B15)', () => {
  it('creates a client project with budget, milestone and task', async () => {
    const { admin, area } = await setup()
    const client = await saveClient(admin, { name: 'Acme' })
    const p = await createProject(admin, { areaId: area.id, clientId: client.id, name: 'Web', agreedAmount: '12000.50', budgetMinutes: 6000 })
    const m = await saveMilestone(admin, p.id, { title: 'Beta', dueDate: '2026-12-15' })
    await createTask(admin, p.id, { title: 'Design', milestoneId: m.id })
    const view = await getProject(admin, p.id)
    expect(view.budget.initial).toMatchObject({ agreedAmount: '12000.50', budgetMinutes: 6000, revision: 1 })
    expect((await getClient(admin, client.id)).projects.map(x => x.name)).toEqual(['Web'])
  })

  it('unknown budget stays null, not zero', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Internal' })
    expect((await getProject(ana, p.id)).budget.current).toMatchObject({ budgetMinutes: null })
  })

  it('hides the agreed amount without the finance permission', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', agreedAmount: '900.00' })
    const view = await getProject(ana, p.id)
    expect(view.budget.current).not.toHaveProperty('agreedAmount')
    expect(JSON.stringify(await listProjects(ana))).not.toContain('900.00')
    await expectFail(createProject(ana, { areaId: area.id, name: 'X', agreedAmount: '1.00' }), 403, 'finance_forbidden')
  })

  it('outsiders do not discover projects in lists, by id, or through client pages', async () => {
    const { admin, outsider, area } = await setup()
    const client = await saveClient(admin, { name: 'Acme' })
    const p = await createProject(admin, { areaId: area.id, clientId: client.id, name: 'Secret' })
    await createTask(admin, p.id, { title: 'Hidden task' })
    expect(await listProjects(outsider)).toHaveLength(0)
    expect(await listTasks(outsider)).toHaveLength(0)
    expect((await getClient(outsider, client.id)).projects).toHaveLength(0)
    await expectFail(getProject(outsider, p.id), 404)
    await expectFail(createTask(outsider, p.id, { title: 'x' }), 404)
  })

  it('a personal project is invisible to everyone else, admin included, and takes no members', async () => {
    const { admin, ana } = await setup()
    const p = await createProject(ana, { areaId: await personalOf(ana), name: 'Diary' })
    expect(await listProjects(admin)).toHaveLength(0)
    await expectFail(getProject(admin, p.id), 404)
    await expectFail(setProjectMember(ana, p.id, admin.userId, true), 400, 'personal_area_private')
    await expectFail(createProject(admin, { areaId: await personalOf(ana), name: 'Intrude' }), 400, 'invalid_area')
  })

  it('admin does not see content of a business area until they join it', async () => {
    const { admin, ana } = await setup()
    const area = await createArea(admin, { name: 'Docència', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    await setAreaMember(admin, area.id, admin.userId, false)
    const p = await createProject(ana, { areaId: area.id, name: 'Course' })
    await expectFail(getProject(admin, p.id), 404)
    await setAreaMember(admin, area.id, admin.userId, true)
    expect((await getProject(admin, p.id)).name).toBe('Course')
  })

  it('explicit project membership grants that project only', async () => {
    const { admin, outsider, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Shared' })
    await createProject(admin, { areaId: area.id, name: 'Other' })
    await setProjectMember(admin, p.id, outsider.userId, true)
    expect((await listProjects(outsider)).map(x => x.name)).toEqual(['Shared'])
  })

  it('rejects stale edits and keeps the initial budget editable only while it is the only revision', async () => {
    const { admin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', budgetMinutes: 60 })
    await updateProject(admin, p.id, p.version, { name: 'Web v2' })
    await expectFail(updateProject(admin, p.id, p.version, { name: 'old tab' }), 409, 'stale')
    await setInitialBudget(admin, p.id, (await getProject(admin, p.id)).version, { budgetMinutes: 120 })
    expect((await getProject(admin, p.id)).budget.initial).toMatchObject({ budgetMinutes: 120 })
  })
})

describe('tasks (B15, B32, B33)', () => {
  it('rejects a milestone or parent from another project', async () => {
    const { admin, area } = await setup()
    const a = await createProject(admin, { areaId: area.id, name: 'A' })
    const b = await createProject(admin, { areaId: area.id, name: 'B' })
    const mB = await saveMilestone(admin, b.id, { title: 'B milestone' })
    const tB = await createTask(admin, b.id, { title: 'B task' })
    await expectFail(createTask(admin, a.id, { title: 'x', milestoneId: mB.id }), 400, 'invalid_relation')
    await expectFail(createTask(admin, a.id, { title: 'x', parentId: tB.id }), 400, 'invalid_relation')
    const tA = await createTask(admin, a.id, { title: 'A task' })
    await expectFail(updateTask(admin, tA.id, tA.version, { milestoneId: mB.id }), 400, 'invalid_relation')
  })

  it('paste-a-list creates one task per line, once per key', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    const lines = ['- Wireframes', '', '2. Copy', '[ ] Deploy  ']
    const first = await createTasksFromLines(ana, p.id, lines, 'k1')
    const again = await createTasksFromLines(ana, p.id, lines, 'k1')
    expect(first.map(t => t.title)).toEqual(['Wireframes', 'Copy', 'Deploy'])
    expect(again).toEqual(first)
    expect(await listTasks(ana, { projectId: p.id })).toHaveLength(3)
  })

  it('paste-a-list takes up to 500 lines at once, as the contract says; the contract refuses 501 (v0.36.2: it cut at 200)', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Long list' })
    const lines = Array.from({ length: MAX_TASK_LINES }, (_, i) => `Task ${i + 1}`)
    expect(routes.createTasksFromLines.body!.safeParse({ lines }).success).toBe(true)
    expect(routes.createTasksFromLines.body!.safeParse({ lines: [...lines, 'One more'] }).success).toBe(false)
    const created = await createTasksFromLines(ana, p.id, lines)
    expect(created).toHaveLength(500)
    expect(created.at(-1)!.title).toBe('Task 500')
    expect(taskTitlesFromLines([...lines, 'One more'])).toHaveLength(501) // the preview counts them all, so the form can say so
  })

  it('each listed task says its logged minutes (closed sessions only) and its subtasks done of all', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    const parent = await createTask(ana, p.id, { title: 'Components', estimateMinutes: 900 })
    const a = await createTask(ana, p.id, { title: 'Cards', parentId: parent.id })
    await createTask(ana, p.id, { title: 'Forms', parentId: parent.id })
    await createTask(ana, p.id, { title: 'Tables', parentId: parent.id })
    await updateTask(ana, a.id, a.version, { status: 'done' })
    const start = new Date('2026-12-01T09:00:00Z')
    await getDb().insert(timeEntries).values([
      { userId: ana.userId, taskId: parent.id, startedAt: start, endedAt: new Date(start.getTime() + 90 * 60_000 + 59_000), source: 'manual' },
      { userId: ana.userId, taskId: parent.id, startedAt: new Date('2026-12-02T09:00:00Z'), endedAt: new Date('2026-12-02T09:30:00Z'), source: 'manual' },
      { userId: ana.userId, taskId: a.id, startedAt: new Date('2026-12-03T09:00:00Z'), endedAt: null, source: 'timer' }, // running: not counted
    ])
    const rows = await listTasks(ana, { projectId: p.id })
    const by = (title: string) => rows.find(r => r.title === title)!
    expect(by('Components')).toMatchObject({ loggedMinutes: 120, overEstimate: false, subtasks: { done: 1, total: 3 } })
    expect(by('Cards')).toMatchObject({ loggedMinutes: 0, overEstimate: false, subtasks: null, parentId: parent.id })
    // Over the estimate: the board's rule (more minutes logged than estimated; never without an estimate).
    await updateTask(ana, parent.id, (await listTasks(ana, { projectId: p.id })).find(r => r.id === parent.id)!.version, { estimateMinutes: 100 })
    expect((await listTasks(ana, { projectId: p.id })).find(r => r.id === parent.id)).toMatchObject({ overEstimate: true })
    expect(await listTasks(ana, { projectId: p.id, q: 'nothing like it' })).toEqual([])
  })

  it('GET /tasks/page walks every matching task once, in the list\'s order, with the total (ui-review B4)', async () => {
    const { admin, ana, outsider, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    const hidden = await createProject(admin, { areaId: (await personalOf(admin)), name: 'Mine only' })
    await createTask(admin, hidden.id, { title: 'Hidden' })
    // Repeated titles and dates, empty due dates (last), and more than one page of the UI (501 > 500).
    const dues = [null, '2026-12-01', '2026-12-02', null, '2026-12-01']
    await getDb().insert(tasks).values(Array.from({ length: 501 }, (_, i) => ({ projectId: p.id, title: i % 7 === 0 ? 'Same' : `Task ${String(i % 13).padStart(2, '0')}`, dueDate: dues[i % 5] })))
    await getDb().insert(tasks).values({ projectId: p.id, title: 'The last one', status: 'blocked' })
    const whole = (await listTasks(ana, { projectId: p.id, limit: 'all' })).map(r => r.id)
    expect(whole).toHaveLength(502)
    for (const limit of [500, 37]) {
      const seen: string[] = []
      let cursor: string | undefined
      let pages = 0
      do {
        const page = await listTaskPage(ana, { projectId: p.id, limit, cursor })
        expect(page.total).toBe(502)
        seen.push(...page.items.map(r => r.id))
        cursor = page.nextCursor ?? undefined
        pages++
      } while (cursor)
      expect(seen).toEqual(whole)
      expect(pages).toBe(Math.ceil(502 / limit))
    }
    // The first page is GET /tasks's rows; the last task of the 502 is on the second page of the UI.
    const first = await listTaskPage(ana, { projectId: p.id, limit: 500 })
    expect(first.items.map(r => r.id)).toEqual((await listTasks(ana, { projectId: p.id })).map(r => r.id))
    expect((await listTaskPage(ana, { projectId: p.id, limit: 500, cursor: first.nextCursor! })).items.map(r => r.title)).toContain('The last one')
    // Filters (title, status) narrow the rows and the total alike; the route takes a cursor through the query string.
    expect(await listTaskPage(ana, { projectId: p.id, q: 'last one' })).toMatchObject({ total: 1, nextCursor: null, items: [{ title: 'The last one' }] })
    expect(await listTaskPage(ana, { status: ['blocked'] })).toMatchObject({ total: 1, items: [{ title: 'The last one' }] })
    expect(routes.listTasksPage.query!.parse({ limit: '2', cursor: first.nextCursor })).toMatchObject({ limit: 2 })
    // Visibility: what the reader cannot see is neither listed nor counted.
    expect((await listTaskPage(admin, { q: 'Hidden' })).total).toBe(1)
    expect(await listTaskPage(ana, { q: 'Hidden' })).toEqual({ items: [], total: 0, nextCursor: null })
    expect(await listTaskPage(outsider, {})).toEqual({ items: [], total: 0, nextCursor: null })
    await expectFail(listTaskPage(ana, { cursor: 'not-a-cursor' }), 400, 'invalid_cursor')
    await expectFail(listTaskPage(ana, { cursor: Buffer.from(JSON.stringify(['tomorrow', 'x', 'y'])).toString('base64url') }), 400, 'invalid_cursor')

    // A task whose due date moves behind the cursor between two page reads comes twice: the lists keep its newer copy
    // only, where the newer page puts it (useTaskPages).
    const moved = first.items[0]!
    await updateTask(ana, moved.id, moved.version, { dueDate: null, title: 'zzz moved' })
    const second = await listTaskPage(ana, { projectId: p.id, limit: 500, cursor: first.nextCursor! })
    const joined = joinPages(first.items, second.items)
    expect(joined.filter(r => r.id === moved.id)).toEqual([expect.objectContaining({ dueDate: null, title: 'zzz moved' })])
    expect(joined).toHaveLength(502)
    expect(joined.at(-1)!.id).toBe(moved.id)
  })

  it('concurrent paste with the same key creates the tasks once', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    await Promise.all([1, 2, 3].map(() => createTasksFromLines(ana, p.id, ['One', 'Two'], 'same')))
    expect(await listTasks(ana, { projectId: p.id })).toHaveLength(2)
  })

  it('deactivated people cannot receive new work', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    await updateUser(admin, ana.userId, { active: false })
    await expectFail(createTask(admin, p.id, { title: 'x', assigneeId: ana.userId }), 400, 'invalid_user')
    await expectFail(setAreaMember(admin, area.id, ana.userId, true), 400, 'invalid_user')
  })

  it('stale task edits get 409', async () => {
    const { ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Web' })
    const t = await createTask(ana, p.id, { title: 'Do' })
    await updateTask(ana, t.id, t.version, { status: 'blocked' })
    await expectFail(updateTask(ana, t.id, t.version, { status: 'done' }), 409, 'stale')
    expect((await getTask(ana, t.id)).status).toBe('blocked')
  })
})
