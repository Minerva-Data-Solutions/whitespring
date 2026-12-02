// ui-review projectes ronda 1: what the project pages need from the API — the list's tracking summary (item 23), the
// project's sessions on «Hores» (item 15) and updates rendered as the portal shows them (item 11).
import { beforeEach, describe, expect, it } from 'vitest'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject, listProjects } from '../server/services/projects'
import { createTask, updateTask } from '../server/services/tasks'
import { taskBoard } from '../server/services/task-board'
import { createEntry, listEntries, listProjectEntries } from '../server/services/time'
import { createRate } from '../server/services/rates'
import { createHourlyRate } from '../server/services/hourly'
import { createUpdate, listUpdates } from '../server/services/updates'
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

describe('project list tracking', () => {
  it('owner, closed hours against the budget, open and blocked tasks — computed by the service', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', budgetMinutes: 600 })
    const t1 = await createTask(admin, p.id, { title: 'Design' })
    const t2 = await createTask(admin, p.id, { title: 'Copy' })
    await createTask(admin, p.id, { title: 'Old' }).then(t => updateTask(admin, t.id, t.version, { status: 'done' }))
    await updateTask(admin, t2.id, t2.version, { status: 'blocked' })
    await createEntry(ana, { taskId: t1.id, startedAt: new Date('2026-11-02T08:00:00Z'), endedAt: new Date('2026-11-02T11:00:00Z') })
    const [row] = await listProjects(ana)
    expect(row).toMatchObject({ name: 'Web', ownerName: 'Admin', tracking: { closedSeconds: 3 * 3600, openTasks: 2, blockedTasks: 1, consumption: 0.3 } })
  })

  it('without a budget the consumption is unknown (null), never 0; a project with nothing yet has zero hours and tasks', async () => {
    const { admin, area } = await setup()
    await createProject(admin, { areaId: area.id, name: 'Empty' })
    const [row] = await listProjects(admin)
    expect(row!.tracking).toEqual({ closedSeconds: 0, openTasks: 0, blockedTasks: 0, consumption: null })
  })
})

describe('project sessions', () => {
  it('everyone\'s sessions on the project with the person\'s name; hidden from those who cannot see the project', async () => {
    const { admin, ana, outsider, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const other = await createProject(admin, { areaId: area.id, name: 'Other' })
    const t = await createTask(admin, p.id, { title: 'Build' })
    const o = await createTask(admin, other.id, { title: 'Elsewhere' })
    await createEntry(ana, { taskId: t.id, startedAt: new Date('2026-11-02T08:00:00Z'), endedAt: new Date('2026-11-02T09:00:00Z') })
    await createEntry(admin, { taskId: t.id, startedAt: new Date('2026-11-03T08:00:00Z'), endedAt: new Date('2026-11-03T10:00:00Z') })
    await createEntry(admin, { taskId: o.id, startedAt: new Date('2026-11-04T08:00:00Z'), endedAt: new Date('2026-11-04T10:00:00Z') })
    const rows = await listProjectEntries(ana, p.id)
    expect(rows.map(r => [r.userName, r.taskTitle, r.durationSeconds])).toEqual([['Admin', 'Build', 7200], ['Ana', 'Build', 3600]])
    await expectFail(listProjectEntries(outsider, p.id), 404)
  })
})

describe('unvalued sessions (finance → «Revisa les sessions»)', () => {
  it('finance sees whether each session\'s cost is known and can keep only the unknown ones; others get no cost field and no filter', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createTask(admin, p.id, { title: 'Build' })
    // A rate for Admin only: Ana's session has no rate (unknown cost), Admin's is valued.
    await createRate(admin, { userId: admin.userId, hourlyAmount: '40.00', currency: 'EUR', validFrom: '2026-01-01' })
    await createEntry(ana, { taskId: t.id, startedAt: new Date('2026-11-02T08:00:00Z'), endedAt: new Date('2026-11-02T09:00:00Z') })
    await createEntry(admin, { taskId: t.id, startedAt: new Date('2026-11-03T08:00:00Z'), endedAt: new Date('2026-11-03T10:00:00Z') })
    const all = await listProjectEntries(admin, p.id)
    expect(all.map(r => [r.userName, (r as { cost?: unknown }).cost])).toEqual([['Admin', { known: true, reason: null }], ['Ana', { known: false, reason: 'no_rate' }]])
    const unvalued = await listProjectEntries(admin, p.id, { unvalued: true })
    expect(unvalued.map(r => r.userName)).toEqual(['Ana'])
    expect((await listProjectEntries(ana, p.id))[0]).not.toHaveProperty('cost')
    await expectFail(listProjectEntries(ana, p.id, { unvalued: true }), 403, 'finance_forbidden')
    // Temps reached from the project's economics: the same filter on a person's sessions of that project.
    expect((await listEntries(admin, { userId: ana.userId, projectId: p.id, unvalued: true })).map(e => e.taskTitle)).toEqual(['Build'])
    expect(await listEntries(admin, { userId: admin.userId, projectId: p.id, unvalued: true })).toEqual([])
    await expectFail(listEntries(ana, { projectId: p.id, unvalued: true }), 403, 'finance_forbidden')
  })
})

describe('unpriced sessions (hourly billing), separate from unvalued ones', () => {
  it('an hourly project says which billable sessions have no price; `unpriced` keeps those and `unvalued` stays about cost', async () => {
    const { admin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Suport', contractType: 'hourly', billingIncrementMinutes: 15 })
    const t = await createTask(admin, p.id, { title: 'Tickets' })
    await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01' })
    // A price only from November: the October session is unpriced, the November one is priced. Both have a known cost.
    await createHourlyRate(admin, p.id, { hourlyAmount: '60.00', validFrom: '2026-11-01' })
    await createEntry(admin, { taskId: t.id, startedAt: new Date('2026-10-05T08:00:00Z'), endedAt: new Date('2026-10-05T09:00:00Z') })
    await createEntry(admin, { taskId: t.id, startedAt: new Date('2026-11-05T08:00:00Z'), endedAt: new Date('2026-11-05T09:00:00Z') })
    const all = await listProjectEntries(admin, p.id)
    expect(all.map(r => (r as { price?: unknown }).price)).toEqual([{ known: true }, { known: false }])
    expect((await listProjectEntries(admin, p.id, { unpriced: true })).map(r => r.startedAt.toISOString().slice(0, 10))).toEqual(['2026-10-05'])
    expect(await listProjectEntries(admin, p.id, { unvalued: true })).toEqual([])
  })

  it('a fixed-price project has no price field to speak of (null)', async () => {
    const { admin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createTask(admin, p.id, { title: 'Build' })
    await createEntry(admin, { taskId: t.id, startedAt: new Date('2026-11-05T08:00:00Z'), endedAt: new Date('2026-11-05T09:00:00Z') })
    expect((await listProjectEntries(admin, p.id))[0]).toMatchObject({ price: null })
  })
})

describe('board filter shared with the list', () => {
  it('`assigneeId: none` keeps the unassigned tasks (the list\'s «Sense responsable»)', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    await createTask(admin, p.id, { title: 'Nobody' })
    await createTask(admin, p.id, { title: 'Ana\'s', assigneeId: ana.userId })
    const board = await taskBoard(admin, { projectId: p.id, assigneeId: 'none' })
    expect(board.columns.flatMap(c => c.tasks.map(x => x.title))).toEqual(['Nobody'])
  })
})

describe('updates', () => {
  it('a draft is listed rendered as the portal shows it (Markdown, no raw HTML)', async () => {
    const { admin, area } = await setup()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    await createUpdate(admin, p.id, { title: 'Setmana 1', body: 'Hem tancat **l\'estructura**. <script>x</script>' }, 'k1')
    const [u] = await listUpdates(admin, p.id)
    expect(u!.bodyHtml).toContain('<strong>l\'estructura</strong>')
    expect(u!.bodyHtml).not.toContain('<script>')
  })
})
