// v0.15.0 OR-2 (planning-calendar 03): due dates of a week for the calendar, with the permissions of the task list.
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { createTask, listTasks } from '../server/services/tasks'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)

describe('due dates by interval (GET /tasks?dueFrom&dueBefore)', () => {
  it('both ends are included; without dueFrom nothing changes; only what the person may see', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    for (const [title, dueDate] of [['Abans', '2026-11-15'], ['Dilluns', '2026-11-16'], ['Dijous', '2026-11-19'], ['Diumenge', '2026-11-22'], ['Després', '2026-11-23']] as const)
      await createTask(admin, p.id, { title, dueDate, assigneeId: ana.userId })
    await createTask(admin, p.id, { title: 'Sense data', assigneeId: ana.userId })
    // Another closed area Ana is not in, and Ana's own personal area (only hers).
    const closed = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const secret = await createProject(admin, { areaId: closed.id, name: 'Secret' })
    await createTask(admin, secret.id, { title: 'Secreta', dueDate: '2026-11-18', assigneeId: ana.userId })
    const personal = (await listAreas(ana)).find(a => a.kind === 'personal')!
    const mine = await createProject(ana, { areaId: personal.id, name: 'Meu' })
    await createTask(ana, mine.id, { title: 'Personal', dueDate: '2026-11-20', assigneeId: ana.userId })

    const week = { dueFrom: '2026-11-16', dueBefore: '2026-11-22', assigneeId: ana.userId }
    expect((await listTasks(ana, week)).map(t => t.title)).toEqual(['Dilluns', 'Dijous', 'Personal', 'Diumenge'])
    expect((await listTasks(admin, week)).map(t => t.title)).toEqual(['Dilluns', 'Secreta', 'Dijous', 'Diumenge'])
    expect((await listTasks(ana, { dueBefore: '2026-11-16', assigneeId: ana.userId })).map(t => t.title)).toEqual(['Abans', 'Dilluns'])
    expect(routes.listTasks.query.safeParse({ dueFrom: '2026-11-16' }).success).toBe(true)
    expect(routes.listTasks.query.safeParse({ dueFrom: '16/11/2026' }).success).toBe(false)
  })
})
