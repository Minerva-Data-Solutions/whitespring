// Today's summary (ui-review v0.24.0): due tasks by horizon, planned against covered time, and overlapping blocks.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { clientRequests } from '../server/database/schema'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { createTask, listTasks } from '../server/services/tasks'
import { getToday, summarize } from '../server/services/today'
import { makeUser, resetDb } from './helpers'

const at = (hm: string) => `2026-12-01T${hm}:00Z`

describe('today summary', () => {
  it('counts due tasks by horizon and steps past their date', () => {
    const s = summarize('2026-12-01', [{ dueDate: '2026-11-30' }, { dueDate: '2026-12-01' }, { dueDate: '2026-12-01' }, { dueDate: '2026-12-05' }], [], [{ state: 'overdue' }, { state: 'today' }])
    expect(s).toMatchObject({ overdue: 1, dueToday: 2, upcoming: 1, stepsOverdue: 1, plannedMinutes: 0, coveredMinutes: 0, overlaps: [] })
  })

  it('tells planned time from clock time and names each overlap', () => {
    const s = summarize('2026-12-01', [], [
      { id: 'b', startsAt: at('14:00'), endsAt: at('15:00') },
      { id: 'a', startsAt: at('13:00'), endsAt: at('14:30') },
      { id: 'c', startsAt: at('16:00'), endsAt: at('16:30') },
    ], [])
    expect(s.plannedMinutes).toBe(180)
    expect(s.coveredMinutes).toBe(150)
    expect(s.overlaps).toEqual([{ firstId: 'a', secondId: 'b', minutes: 30 }])
  })

  it('a block inside another overlaps by its whole length', () => {
    const s = summarize('2026-12-01', [], [
      { id: 'a', startsAt: at('09:00'), endsAt: at('12:00') },
      { id: 'b', startsAt: at('10:00'), endsAt: at('11:00') },
    ], [])
    expect(s.coveredMinutes).toBe(180)
    expect(s.overlaps).toEqual([{ firstId: 'a', secondId: 'b', minutes: 60 }])
  })
})

describe('today summary: totals beyond the list', () => {
  beforeEach(resetDb)

  it('counts every due task, proposal and new request I can see in the database; each horizon lists its first 20', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Equip', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const { today } = await getToday(ana)
    const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
    for (let i = 0; i < 55; i++) await createTask(admin, p.id, { title: `T${i}`, assigneeId: ana.userId, dueDate: yesterday })
    // A task due today is never pushed out by the overdue ones.
    await createTask(admin, p.id, { title: 'Avui', assigneeId: ana.userId, dueDate: today })
    for (let i = 0; i < 3; i++) await createTask(admin, p.id, { title: `B${i}`, assigneeId: ana.userId, status: 'blocked' })
    await getDb().insert(clientRequests).values([1, 2, 3].map(i => ({ projectId: p.id, kind: 'question' as const, title: `R${i}`, body: 'x', createdBy: admin.userId })))
    await getDb().insert(clientRequests).values({ projectId: p.id, kind: 'question', title: 'Tancada', body: 'x', createdBy: admin.userId, status: 'resolved', closedAt: new Date(), closedBy: admin.userId })
    const r = await getToday(ana)
    expect(r.due).toHaveLength(21)
    expect(r.due.map(x => x.title)).toContain('Avui')
    expect(r.summary).toMatchObject({ dueTotal: 56, overdue: 55, dueToday: 1, upcoming: 0, blockedTotal: 3, stepsTotal: 0, newRequests: 3, proposalsToApprove: 0 })
    // Nobody outside the area sees them.
    const bru = await makeUser('member', 'Bru')
    expect((await getToday(bru)).summary).toMatchObject({ dueTotal: 0, blockedTotal: 0, newRequests: 0 })
  })
})

describe('the sets Today links to', () => {
  beforeEach(resetDb)

  it('tasks «involved: me» are the ones assigned to me or on a project I own — the blocked set Today counts', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bru = await makeUser('member', 'Bru')
    const area = await createArea(admin, { name: 'Equip', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    await setAreaMember(admin, area.id, bru.userId, true)
    const mine = await createProject(admin, { areaId: area.id, name: 'Meu', ownerId: ana.userId })
    const other = await createProject(admin, { areaId: area.id, name: 'Altre', ownerId: bru.userId })
    await createTask(admin, mine.id, { title: 'Del meu projecte', assigneeId: bru.userId, status: 'blocked' })
    await createTask(admin, other.id, { title: 'Meva', assigneeId: ana.userId, status: 'blocked' })
    await createTask(admin, other.id, { title: 'De ningú meu', assigneeId: bru.userId, status: 'blocked' })
    const listed = (await listTasks(ana, { involved: 'me', status: ['blocked'] })).map(x => x.title).sort()
    expect(listed).toEqual(['Del meu projecte', 'Meva'])
    const t = await getToday(ana)
    expect(t.summary.blockedTotal).toBe(2)
    expect(t.summary.horizon.today).toBe(t.today)
  })
})
