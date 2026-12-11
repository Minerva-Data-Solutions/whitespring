// visual-redesign OR-6: Projects › «Línia de temps» — progress is tasks done over tasks not cancelled (never hours),
// groups active → on hold → drafts, past due only with open work, and only what the reader sees (B9, B12).
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { tasks as tasksTable, timeEntries } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { getProjectsTimeline } from '../server/services/timeline'
import { addDays, toZoned } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)
async function today() { return toZoned(new Date(), (await getSettings()).timezone).date }
const setStatus = (id: string, status: 'done' | 'cancelled' | 'blocked') => getDb().update(tasksTable).set({ status }).where(eq(tasksTable.id, id))

describe('projects timeline (visual-redesign OR-6)', () => {
  it('progress = done / not cancelled, never hours; groups and order; past due only with open work (B9)', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const d = await today()
    const web = await createProject(ana, { areaId: area.id, name: 'Web', startDate: addDays(d, -30), dueDate: addDays(d, -3) })
    const ts = []
    for (const title of ['A', 'B', 'C', 'D', 'E']) ts.push(await createTask(ana, web.id, { title, estimateMinutes: 600 }))
    await setStatus(ts[0]!.id, 'done')
    await setStatus(ts[1]!.id, 'done')
    await setStatus(ts[2]!.id, 'cancelled')
    await setStatus(ts[3]!.id, 'blocked')
    // Hours never move progress.
    await getDb().insert(timeEntries).values({ userId: ana.userId, taskId: ts[4]!.id, startedAt: new Date(Date.now() - 7_200_000), endedAt: new Date(Date.now() - 3_600_000), source: 'manual' })
    const empty = await createProject(ana, { areaId: area.id, name: 'Buit', dueDate: addDays(d, 10) })
    const held = await createProject(ana, { areaId: area.id, name: 'Aturat', status: 'on_hold' })
    const draft = await createProject(ana, { areaId: area.id, name: 'Esborrany', status: 'draft' })
    const done = await createProject(ana, { areaId: area.id, name: 'Fet', status: 'completed' })
    const allDone = await createProject(ana, { areaId: area.id, name: 'Tot fet', dueDate: addDays(d, -5) })
    await setStatus((await createTask(ana, allDone.id, { title: 'X' })).id, 'done')

    const t = await getProjectsTimeline(ana)
    expect(t.today).toBe(d)
    expect(t.items.map(i => i.name)).toEqual(['Tot fet', 'Web', 'Buit', 'Aturat', 'Esborrany'])
    expect(t.items.find(i => i.id === web.id)).toMatchObject({ tasks: { done: 2, total: 4 }, overdueDays: 3, blockedTasks: 1, client: null })
    expect(t.items.find(i => i.id === empty.id)).toMatchObject({ tasks: { done: 0, total: 0 }, overdueDays: null })
    expect(t.items.find(i => i.id === allDone.id)!.overdueDays).toBeNull()
    expect(t.items.find(i => i.id === held.id)!.status).toBe('on_hold')
    expect(t.items.find(i => i.id === draft.id)!.healthLevel).toBeNull()
    expect(t.items.some(i => i.id === done.id)).toBe(false)
  })

  it('only the projects the reader sees (B12)', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bob = await makeUser('member', 'Bob')
    const area = await createArea(admin, { name: 'Privat', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    await createProject(ana, { areaId: area.id, name: 'Secret' })
    expect((await getProjectsTimeline(bob)).items).toEqual([])
    expect((await getProjectsTimeline(ana)).items.map(i => i.name)).toEqual(['Secret'])
  })
})
