// Regression tests for the v0.1.0 review (nasty judge, 2026-11-09). One describe per finding.
import { sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { tasks as tasksTable, timeEntries } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { feedIcs, rotateFeed, timeEntriesIcs } from '../server/services/calendar'
import { tasksCsv, timeEntriesCsv } from '../server/services/exports'
import { createBlock, listBlocks } from '../server/services/planning'
import { civilDate, createProject, getProject, listProjects, setProjectMember, updateProject } from '../server/services/projects'
import { setInitialBudget } from '../server/services/budgets'
import { listLegalEntities, saveLegalEntity } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { createEntry, getTimer, listEntries, startTimer, stopTimer, updateEntry } from '../server/services/time'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const at = (iso: string) => new Date(iso)
const personalOf = async (userId: string) => (await listAreas(await loadActor(userId))).find(a => a.kind === 'personal')!.id

async function team() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Minerva', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  return { admin, ana, area }
}

describe('#1 a project moved into a personal area drops its participants', () => {
  it('former participants lose access, also through stale membership rows', async () => {
    const { admin, ana, area } = await team()
    const bo = await makeUser('member', 'Bo')
    const p = await createProject(ana, { areaId: area.id, name: 'Shared' })
    await setProjectMember(ana, p.id, bo.userId, true)
    expect((await listProjects(bo)).map(x => x.name)).toEqual(['Shared'])
    await updateProject(ana, p.id, p.version, { areaId: await personalOf(ana.userId) })
    expect(await listProjects(bo)).toHaveLength(0)
    await expectFail(getProject(bo, p.id), 404)
    // even if a membership row is re-inserted behind the service's back, personal areas stay closed
    await getDb().execute(sql`insert into project_members (project_id, user_id) values (${p.id}, ${bo.userId})`)
    await expectFail(getProject(bo, p.id), 404)
    await expectFail(getProject(admin, p.id), 404)
  })
})

describe('#2 losing access hides the names on your own hours and blocks', () => {
  it('hours stay countable but project and task names are redacted everywhere', async () => {
    const { admin, ana, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Secret client' })
    const t = await createTask(admin, p.id, { title: 'Secret task' })
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-20T09:00:00Z'), endsAt: at('2026-11-20T10:00:00Z') })
    await startTimer(ana, t.id)
    const { token } = await rotateFeed(ana)
    await setAreaMember(admin, area.id, ana.userId, false)

    const entries = await listEntries(ana)
    expect(entries).toHaveLength(2)
    expect(entries.every(e => e.taskTitle === null && e.projectName === null && e.projectId === null)).toBe(true)
    expect((await getTimer(ana)).current).toMatchObject({ taskTitle: null, projectName: null })
    const [block] = await listBlocks(ana, { from: at('2026-11-19T00:00:00Z'), to: at('2026-11-21T00:00:00Z') })
    expect(block).toMatchObject({ taskTitle: null, projectName: null })
    for (const out of [await timeEntriesCsv(ana, {}), await timeEntriesIcs(ana), await feedIcs(token)]) {
      expect(out).not.toContain('Secret')
    }
    expect((await stopTimer(ana)).stopped).not.toBeNull()
  })
})

describe('#3 overlap errors do not describe what the actor cannot see', () => {
  it('admin correcting someone else gets no details of their personal sessions', async () => {
    const { admin, ana, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Shared' })
    const shared = await createTask(admin, p.id, { title: 'Shared task' })
    const pp = await createProject(ana, { areaId: await personalOf(ana.userId), name: 'Gym' })
    const gym = await createTask(ana, pp.id, { title: 'Run' })
    await createEntry(ana, { taskId: gym.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const err = await createEntry(admin, { userId: ana.userId, taskId: shared.id, startedAt: at('2026-11-02T09:30:00Z'), endedAt: at('2026-11-02T11:00:00Z'), reason: 'fix' })
      .catch((e: { statusCode: number, data: { code: string, conflicts: unknown[] } }) => e)
    expect(err).toMatchObject({ statusCode: 409, data: { code: 'overlap', conflicts: [] } })
  })

  it('planning another person reports overlaps without naming hidden blocks', async () => {
    const { admin, ana, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Shared' })
    const shared = await createTask(admin, p.id, { title: 'Shared task' })
    const pp = await createProject(ana, { areaId: await personalOf(ana.userId), name: 'Gym' })
    const gym = await createTask(ana, pp.id, { title: 'Run' })
    await createBlock(ana, { taskId: gym.id, startsAt: at('2026-11-20T09:00:00Z'), endsAt: at('2026-11-20T10:00:00Z') })
    const b = await createBlock(admin, { userId: ana.userId, taskId: shared.id, startsAt: at('2026-11-20T09:30:00Z'), endsAt: at('2026-11-20T10:30:00Z') })
    expect(b).toMatchObject({ overlaps: [], hasOverlap: true })
  })
})

describe('#4 timer commands never wait for a second pool connection', () => {
  it('more concurrent stops than pool connections all complete', async () => {
    const { admin, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Load' })
    const t = await createTask(admin, p.id, { title: 'Busy' })
    const people = await Promise.all(Array.from({ length: 14 }, async (_, i) => {
      const u = await makeUser('member', `U${i}`)
      await setAreaMember(admin, area.id, u.userId, true)
      await startTimer(u, t.id)
      return u
    }))
    const results = await Promise.all(people.map(u => stopTimer(u)))
    expect(results.every(r => r.stopped)).toBe(true)
  }, 15000)
})

describe('#5 the last active admin cannot be removed by concurrent requests', () => {
  it('two admins deactivating each other: exactly one succeeds', async () => {
    const a = await makeUser('admin', 'A')
    const b = await makeUser('admin', 'B')
    const results = await Promise.allSettled([updateUser(a, b.userId, { active: false }), updateUser(b, a.userId, { active: false })])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  })
})

describe('#6 a correction racing a stop cannot reopen the session', () => {
  it('after concurrent stop + correction the session is closed', async () => {
    const { ana, area, admin } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createTask(admin, p.id, { title: 'Do' })
    for (let i = 0; i < 5; i++) {
      const open = await startTimer(ana, t.id)
      await Promise.allSettled([updateEntry(ana, open.id, { note: `n${i}`, endedAt: null }), stopTimer(ana)])
      expect((await getTimer(ana)).current).toBeNull()
    }
  })
})

describe('#10 exports are never silently truncated', () => {
  it('CSV includes more than the UI page limits', async () => {
    const { admin, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Big' })
    await getDb().insert(tasksTable).values(Array.from({ length: 1005 }, (_, i) => ({ projectId: p.id, title: `T${i}` })))
    const [t] = await getDb().select().from(tasksTable).limit(1)
    await getDb().execute(sql`insert into time_entries (user_id, task_id, started_at, ended_at, source)
      select ${admin.userId}, ${t!.id}, ts, ts + interval '30 minutes', 'manual'
      from generate_series(timestamptz '2026-01-01', timestamptz '2026-01-01' + interval '2004 hours', interval '1 hour') as ts`)
    const csvLines = (s: string) => s.trim().split('\r\n').length - 1
    expect(csvLines(await tasksCsv(admin))).toBe(1005)
    expect(csvLines(await timeEntriesCsv(admin, {}))).toBe(2005)
    expect((await getDb().select().from(timeEntries)).length).toBe(2005)
  })
})

describe('#11 currency cannot relabel existing amounts', () => {
  it('needs the finance permission and is locked once an amount exists', async () => {
    const { admin, ana, area } = await team()
    const free = await createProject(admin, { areaId: area.id, name: 'No amount' })
    await expectFail(updateProject(ana, free.id, free.version, { currency: 'USD' }), 403, 'finance_forbidden')
    await updateProject(admin, free.id, free.version, { currency: 'USD' })
    const priced = await createProject(admin, { areaId: area.id, name: 'Priced', agreedAmount: '10000.00' })
    await expectFail(updateProject(admin, priced.id, priced.version, { currency: 'JPY' }), 409, 'currency_locked')
  })
})

// ---- Review 2 (nasty judge, gpt-5.6-sol, 2026-11-09)

describe('review 2 #1: personal tasks never carry someone else\'s time or blocks', () => {
  it('admin cannot log time or plan blocks for a member on the admin\'s personal task', async () => {
    const { admin, ana } = await team()
    const pp = await createProject(admin, { areaId: await personalOf(admin.userId), name: 'Mine' })
    const pt = await createTask(admin, pp.id, { title: 'Private' })
    await expectFail(createEntry(admin, { userId: ana.userId, taskId: pt.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z'), note: 'secret', reason: 'x' }), 400, 'personal_area_private')
    await expectFail(createBlock(admin, { userId: ana.userId, taskId: pt.id, startsAt: at('2026-11-20T09:00:00Z'), endsAt: at('2026-11-20T10:00:00Z') }), 400, 'personal_area_private')
    // the owner still uses their own personal task
    await createEntry(admin, { taskId: pt.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
  })

  it('a hidden task id is redacted together with its labels', async () => {
    const { admin, ana, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Shared' })
    const t = await createTask(admin, p.id, { title: 'T' })
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    await setAreaMember(admin, area.id, ana.userId, false)
    expect((await listEntries(ana))[0]).toMatchObject({ taskId: null, taskTitle: null })
  })
})

describe('review 2 #2: billing entities are admin-only', () => {
  it('members cannot list legal entities', async () => {
    const { admin, ana } = await team()
    await saveLegalEntity(admin, { name: 'Minerva SL', taxId: 'L-123', country: 'AD', currency: 'EUR', active: true })
    await expectFail(listLegalEntities(ana), 403)
    expect(await listLegalEntities(admin)).toHaveLength(1)
  })
})

describe('review 2 #4: the initial budget cannot be overwritten by a stale tab', () => {
  it('a budget edit with an old project version gets 409', async () => {
    const { admin, area } = await team()
    const p = await createProject(admin, { areaId: area.id, name: 'Web', budgetMinutes: 60, agreedAmount: '100.00' })
    await setInitialBudget(admin, p.id, p.version, { agreedAmount: '200.00' })
    await expectFail(setInitialBudget(admin, p.id, p.version, { budgetMinutes: 90, agreedAmount: '100.00' }), 409, 'stale')
    expect((await getProject(admin, p.id)).budget.initial).toMatchObject({ agreedAmount: '200.00', budgetMinutes: 60 })
  })
})

describe('review 2 #6: the initial effective date is the civil date of the installation', () => {
  it('00:30 in Andorra is still that day, not the previous UTC day', () => {
    expect(civilDate('Europe/Andorra', at('2026-11-09T23:30:00Z'))).toBe('2026-11-10')
    expect(civilDate('UTC', at('2026-11-09T23:30:00Z'))).toBe('2026-11-09')
  })
})

describe('review 2 #9: promoting a member to admin applies the admin defaults', () => {
  it('flags become true unless the request sets them', async () => {
    const { admin, ana } = await team()
    await updateUser(admin, ana.userId, { role: 'admin' })
    expect(await loadActor(ana.userId)).toMatchObject({ role: 'admin', canViewFinance: true, canPublish: true, canEditOthersTime: true })
    const bo = await makeUser('member', 'Bo')
    await updateUser(admin, bo.userId, { role: 'admin', canViewFinance: false })
    expect((await loadActor(bo.userId)).canViewFinance).toBe(false)
  })
})
