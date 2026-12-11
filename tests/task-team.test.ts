// visual-redesign OR-7: Tasques › «Equip» — one row per person with open work (me first), «Sense responsable» last;
// a task in review with a reviewer is on the reviewer's row (B10); issues = overdue or blocked; done this week.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { tasks } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { getTaskTeam } from '../server/services/task-team'
import { addDays, toZoned } from '../shared/utils/tz'
import { makeUser, resetDb } from './helpers'

beforeEach(resetDb)
async function today() { return toZoned(new Date(), (await getSettings()).timezone).date }
const set = (id: string, v: Partial<typeof tasks.$inferInsert>) => getDb().update(tasks).set(v).where(eq(tasks.id, id))

describe('task team (visual-redesign OR-7)', () => {
  it('rows by person, reviewer\'s row for reviews, order, issues and done this week (B10)', async () => {
    const admin = await makeUser('admin', 'Admin')
    const laia = await makeUser('member', 'Laia')
    const marc = await makeUser('member', 'Marc')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    for (const u of [laia, marc]) await setAreaMember(admin, area.id, u.userId, true)
    const d = await today()
    const web = await createProject(laia, { areaId: area.id, name: 'Web' })
    const held = await createProject(laia, { areaId: area.id, name: 'Aturat', status: 'on_hold' })
    const late = await createTask(laia, web.id, { title: 'Vençuda', assigneeId: marc.userId, dueDate: addDays(d, -2) })
    const soon = await createTask(laia, web.id, { title: 'Aviat', assigneeId: marc.userId, dueDate: addDays(d, 3) })
    const none = await createTask(laia, web.id, { title: 'Sense data', assigneeId: marc.userId })
    const heldTask = await createTask(laia, held.id, { title: 'En espera', assigneeId: marc.userId, dueDate: addDays(d, 1) })
    const review = await createTask(laia, web.id, { title: 'Textos', assigneeId: marc.userId, reviewerId: laia.userId })
    await set(review.id, { status: 'in_review' })
    const reviewNo = await createTask(laia, web.id, { title: 'Sense revisor', assigneeId: marc.userId })
    await set(reviewNo.id, { status: 'in_review' })
    const blocked = await createTask(laia, web.id, { title: 'Bloquejada', assigneeId: laia.userId })
    await set(blocked.id, { status: 'blocked' })
    await createTask(laia, web.id, { title: 'Ningú' })
    const done = await createTask(laia, web.id, { title: 'Feta', assigneeId: marc.userId })
    await set(done.id, { status: 'done', statusChangedAt: new Date() })

    const team = await getTaskTeam(laia)
    expect(team.rows.map(r => r.person?.name ?? null)).toEqual(['Laia', 'Marc', null])
    const [me, m, nobody] = team.rows
    expect(me!.me).toBe(true)
    expect(me!.doing.map(x => [x.title, x.toReview])).toEqual([['Bloquejada', false], ['Textos', true]])
    expect(m!.todo.map(x => x.title)).toEqual([late.title, soon.title, none.title, heldTask.title])
    expect(m!.todo[0]!.overdue).toBe(true)
    expect(m!.doing.map(x => x.title)).toEqual(['Sense revisor'])
    expect(m!.doneThisWeek).toBe(1)
    expect(nobody!.todo.map(x => x.title)).toEqual(['Ningú'])
    expect(team.issues).toBe(2)

    const issues = await getTaskTeam(laia, { issues: true })
    expect(issues.rows.map(r => [r.person?.name, [...r.todo, ...r.doing].map(x => x.title)])).toEqual([['Laia', ['Bloquejada']], ['Marc', ['Vençuda']]])
    // Someone who sees none of it gets nothing.
    const out = await makeUser('member', 'Out')
    expect((await getTaskTeam(out)).rows).toEqual([])
  })
})
