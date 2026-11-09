import { beforeEach, describe, expect, it } from 'vitest'
import type { Actor } from '../server/services/access/actor'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { getClient, saveClient } from '../server/services/clients'
import { createProject, getProject, listProjects, saveMilestone, setProjectMember, updateProject } from '../server/services/projects'
import { setInitialBudget } from '../server/services/budgets'
import { createTask, createTasksFromLines, getTask, listTasks, updateTask } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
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
