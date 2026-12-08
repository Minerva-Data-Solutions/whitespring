import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { timeEntries } from '../server/database/schema'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { feedIcs, plannedBlocksIcs, revokeFeed, rotateFeed, timeEntriesIcs, toIcs } from '../server/services/calendar'
import { projectsCsv, tasksCsv, timeEntriesCsv } from '../server/services/exports'
import { copyBlock, createBlock, deleteBlock, listBlocks, planningLoad, updateBlock } from '../server/services/planning'
import { createProject, getProject, updateProject } from '../server/services/projects'
import { setInitialBudget } from '../server/services/budgets'
import { projectHoursSummary } from '../server/services/reports'
import { createTask, getTask, updateTask } from '../server/services/tasks'
import { createEntry, startTimer } from '../server/services/time'
import { getToday } from '../server/services/today'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Minerva', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const p = await createProject(admin, { areaId: area.id, name: 'Web', budgetMinutes: 600, agreedAmount: '5000.00' })
  const t = await createTask(admin, p.id, { title: 'Design', dueDate: '2026-12-20', assigneeId: ana.userId })
  return { admin, ana, area, p, t }
}

const at = (iso: string) => new Date(iso)

describe('planning (A05, B21–B23)', () => {
  it('a task has several blocks; moving a block changes neither due date nor sessions', async () => {
    const { ana, t } = await setup()
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const b1 = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T10:00:00Z') })
    await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-10T08:00:00Z'), endsAt: at('2026-11-10T09:00:00Z') })
    await updateBlock(ana, b1.id, b1.version, { startsAt: at('2026-11-11T08:00:00Z'), endsAt: at('2026-11-11T11:00:00Z') })
    expect((await getTask(ana, t.id)).dueDate).toBe('2026-12-20')
    const entries = await getDb().select().from(timeEntries)
    expect(entries.map(e => e.startedAt.toISOString())).toEqual(['2026-11-02T09:00:00.000Z'])
    expect(await listBlocks(ana, { from: at('2026-11-09T00:00:00Z'), to: at('2026-11-16T00:00:00Z') })).toHaveLength(2)
  })

  it('overlapping blocks are saved and reported; nothing else moves', async () => {
    const { ana, t } = await setup()
    const a = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T10:00:00Z') })
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T09:00:00Z'), endsAt: at('2026-11-09T11:00:00Z') })
    expect(b.overlaps).toEqual([a.id])
    const [still] = await listBlocks(ana, { from: at('2026-11-09T07:00:00Z'), to: at('2026-11-09T08:30:00Z') })
    expect(still!.startsAt.toISOString()).toBe('2026-11-09T08:00:00.000Z')
  })

  it('an old tab cannot overwrite newer planning', async () => {
    const { ana, t } = await setup()
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T10:00:00Z') })
    await updateBlock(ana, b.id, b.version, { note: 'new tab' })
    await expectFail(updateBlock(ana, b.id, b.version, { note: 'old tab' }), 409, 'stale')
    await expectFail(updateBlock(ana, b.id, b.version + 1, { endsAt: at('2026-11-09T07:00:00Z') }), 400, 'invalid_interval')
  })

  it('outsiders cannot see or edit blocks on tasks they cannot see', async () => {
    const { ana, t } = await setup()
    const outsider = await makeUser('member')
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T10:00:00Z') })
    expect(await listBlocks(outsider, { from: at('2026-11-01T00:00:00Z'), to: at('2026-12-01T00:00:00Z'), userId: ana.userId })).toHaveLength(0)
    await expectFail(deleteBlock(outsider, b.id), 404)
  })
})

describe('hours summary (A10 hours, B25–B27)', () => {
  it('separates closed and provisional time and computes consumption and deviation', async () => {
    const { ana, p, t } = await setup()
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T14:00:00Z') })
    await startTimer(ana, t.id)
    const s = await projectHoursSummary(ana, p.id)
    expect(s.closedSeconds).toBe(5 * 3600)
    expect(s.provisional.runningSessions).toBe(1)
    expect(s.consumption).toBeCloseTo(0.5)
    expect(s.deviationSeconds).toBe(-5 * 3600)
    expect(s.forecastSeconds).toBeNull()
  })

  it('missing or zero budget gives unknown, not zero or infinity', async () => {
    const { admin, area, ana, p } = await setup()
    const q = await createProject(admin, { areaId: area.id, name: 'No budget' })
    const s = await projectHoursSummary(ana, q.id)
    expect([s.budgetMinutes, s.consumption, s.deviationSeconds]).toEqual([null, null, null])
    await setInitialBudget(admin, p.id, p.version, { budgetMinutes: 0 })
    expect((await projectHoursSummary(ana, p.id)).consumption).toBeNull()
  })

  it('forecast appears only with an explicit remaining estimate', async () => {
    const { admin, ana, p, t } = await setup()
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const cur = await getProject(admin, p.id)
    await updateProject(admin, p.id, cur.version, { estimatedRemainingMinutes: 120 })
    expect((await projectHoursSummary(ana, p.id)).forecastSeconds).toBe(3 * 3600)
  })

  it('counts open and blocked tasks on the server (the page only shows them)', async () => {
    const { admin, ana, p } = await setup()
    const before = (await projectHoursSummary(ana, p.id)).tasks
    await createTask(admin, p.id, { title: 'Waiting on client', status: 'blocked' })
    await createTask(admin, p.id, { title: 'Shipped', status: 'done' })
    await createTask(admin, p.id, { title: 'Dropped', status: 'cancelled' })
    expect((await projectHoursSummary(ana, p.id)).tasks).toEqual({ open: before.open + 1, blocked: before.blocked + 1 })
  })
})

describe('today (B38)', () => {
  it('shows own due and blocked tasks and the running timer', async () => {
    const { ana, t, admin, p } = await setup()
    const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
    const fresh = await getTask(ana, t.id)
    await updateTask(ana, t.id, fresh.version, { dueDate: soon })
    const blocked = await createTask(admin, p.id, { title: 'Waiting on client', status: 'blocked', assigneeId: ana.userId })
    await startTimer(ana, t.id)
    const today = await getToday(ana)
    expect(today.due.map(x => x.id)).toEqual([t.id])
    expect(today.blocked.map(x => x.id)).toEqual([blocked.id])
    expect(today.timer.current?.taskId).toBe(t.id)
  })
})

describe('exports and calendar (A16, B28–B31)', () => {
  it('CSV exports follow view permissions and hide amounts without finance permission', async () => {
    const { admin, ana } = await setup()
    const outsider = await makeUser('member')
    expect(await projectsCsv(admin)).toContain('5000.00')
    const anaCsv = await projectsCsv(ana)
    expect(anaCsv).toContain('Web')
    expect(anaCsv).not.toContain('5000.00')
    expect(anaCsv).not.toContain('agreed_amount')
    expect(await tasksCsv(outsider)).not.toContain('Design')
    await updateUser(admin, ana.userId, { canViewFinance: true })
  })

  it('the tasks CSV takes the list\'s filters, so it holds what the screen shows (ui-review B)', async () => {
    const { admin, ana, p } = await setup()
    const own = await createProject(ana, { areaId: (await listAreas(ana)).find(a => a.kind === 'personal')!.id, name: 'Meu' })
    await createTask(ana, own.id, { title: 'Privada' })
    await createTask(admin, p.id, { title: 'Bloquejada', status: 'blocked', dueDate: '2026-12-01' })
    await createTask(admin, p.id, { title: 'Feta', status: 'done', assigneeId: ana.userId })
    await createTask(admin, p.id, { title: 'Sense ningú' })
    const titles = async (f: Parameters<typeof tasksCsv>[1]) => (await tasksCsv(admin, f)).trim().split('\r\n').slice(1).map(l => l.split(',')[2]).sort()
    expect(await titles({})).toEqual(['Bloquejada', 'Design', 'Feta', 'Sense ningú'])
    expect(await titles({ assigneeId: ana.userId })).toEqual(['Design', 'Feta'])
    expect(await titles({ assigneeId: ana.userId, status: ['pending', 'ready', 'in_progress', 'blocked', 'in_review'] })).toEqual(['Design'])
    expect(await titles({ q: 'ning' })).toEqual(['Sense ningú'])
    expect(await titles({ dueFrom: '2026-12-01', dueBefore: '2026-12-10' })).toEqual(['Bloquejada'])
    expect(await titles({ dueFrom: '2026-12-15' })).toEqual(['Design'])
    expect(await titles({ projectId: p.id, status: ['blocked'] })).toEqual(['Bloquejada'])
    // `involved`: mine or on a project I own — Ana's own task in her personal area is still hers only.
    const anaTitles = (await tasksCsv(ana, { involved: 'me' })).trim().split('\r\n').slice(1).map(l => l.split(',')[2]).sort()
    expect(anaTitles).toEqual(['Design', 'Feta', 'Privada'])
    expect(await titles({ involved: 'me' })).toEqual(['Bloquejada', 'Design', 'Feta', 'Sense ningú']) // admin owns the project
  })

  it('CSV neutralises formulas', async () => {
    const { admin, p } = await setup()
    await createTask(admin, p.id, { title: '=HYPERLINK("http://evil")' })
    expect(await tasksCsv(admin)).toContain(`"'=HYPERLINK(""http://evil"")"`)
  })

  it('time CSV shows other people only on visible projects', async () => {
    const { ana, t } = await setup()
    const outsider = await makeUser('member')
    await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    expect(await timeEntriesCsv(outsider, { userId: ana.userId })).not.toContain('Design')
  })

  it('planning and real time are separate ICS files with stable UIDs', async () => {
    const { ana, t } = await setup()
    const soon = new Date(Date.now() + 86_400_000)
    const b = await createBlock(ana, { taskId: t.id, startsAt: soon, endsAt: new Date(soon.getTime() + 3600_000) })
    const e = await createEntry(ana, { taskId: t.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const plan = await plannedBlocksIcs(ana)
    const real = await timeEntriesIcs(ana)
    expect(plan).toContain(`UID:block-${b.id}@whitespring`)
    expect(plan).not.toContain(e.id)
    expect(real).toContain(`UID:time-${e.id}@whitespring`)
    expect(real).toContain('DTSTART:20261102T090000Z')
    expect(plan).not.toContain('5000')
    await updateBlock(ana, b.id, b.version, { startsAt: new Date(soon.getTime() + 3600_000), endsAt: new Date(soon.getTime() + 7200_000) })
    expect(await plannedBlocksIcs(ana)).toContain(`UID:block-${b.id}@whitespring`)
  })

  it('escapes and folds long lines', () => {
    const ics = toIcs('x', [{ uid: 'u', start: at('2026-11-02T09:00:00Z'), end: at('2026-11-02T10:00:00Z'), summary: `Comma, semi; ${'é'.repeat(80)}`, description: 'line1\nline2' }])
    expect(ics).toContain('SUMMARY:Comma\\, semi\\; ')
    expect(ics).toContain('DESCRIPTION:line1\\nline2')
    expect(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75)).toBe(true)
  })

  it('the feed works with its token, stops when revoked or rotated, and fails the same way for unknown tokens', async () => {
    const { ana, t } = await setup()
    const soon = new Date(Date.now() + 86_400_000)
    await createBlock(ana, { taskId: t.id, startsAt: soon, endsAt: new Date(soon.getTime() + 3600_000) })
    const { token } = await rotateFeed(ana)
    expect(await feedIcs(token)).toContain('SUMMARY:Design')
    const { token: second } = await rotateFeed(ana)
    await expectFail(feedIcs(token), 404)
    await revokeFeed(ana)
    await expectFail(feedIcs(second), 404)
    await expectFail(feedIcs('not-a-token'), 404)
  })

  it('a deactivated user feed stops working', async () => {
    const { admin, ana } = await setup()
    const { token } = await rotateFeed(ana)
    await updateUser(admin, ana.userId, { active: false })
    await expectFail(feedIcs(token), 404)
  })

  it('personal blocks stay out of other people views', async () => {
    const { admin, ana } = await setup()
    const personal = (await listAreas(ana)).find(a => a.kind === 'personal')!
    const pp = await createProject(ana, { areaId: personal.id, name: 'Me' })
    const pt = await createTask(ana, pp.id, { title: 'Gym' })
    await createBlock(ana, { taskId: pt.id, startsAt: at('2026-11-09T18:00:00Z'), endsAt: at('2026-11-09T19:00:00Z') })
    expect(await listBlocks(admin, { from: at('2026-11-09T00:00:00Z'), to: at('2026-11-10T00:00:00Z'), userId: ana.userId })).toHaveLength(0)
  })
})

describe('agile planning (us-diari OR-4)', () => {
  it('copies keep the local time across DST, all at once and once per key', async () => {
    const { ana, t } = await setup()
    // Saturday 2026-10-24 09:00 Madrid (UTC+2); DST ends on the 25th, so both copies are 09:00 at UTC+1.
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-10-24T07:00:00Z'), endsAt: at('2026-10-24T08:30:00Z'), note: 'focus' })
    const copies = await copyBlock(ana, b.id, [7, 1, 7], 'k1')
    expect(copies.map(c => [c.startsAt.toISOString(), c.endsAt.toISOString(), c.note])).toEqual([
      ['2026-10-25T08:00:00.000Z', '2026-10-25T09:30:00.000Z', 'focus'],
      ['2026-10-31T08:00:00.000Z', '2026-10-31T09:30:00.000Z', 'focus'],
    ])
    await copyBlock(ana, b.id, [7, 1], 'k1')
    expect(await listBlocks(ana, { from: at('2026-10-01T00:00:00Z'), to: at('2026-11-30T00:00:00Z') })).toHaveLength(3)
  })

  it('outsiders cannot copy blocks they cannot see', async () => {
    const { ana, t } = await setup()
    const outsider = await makeUser('member')
    const b = await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T08:00:00Z'), endsAt: at('2026-11-09T10:00:00Z') })
    await expectFail(copyBlock(outsider, b.id, [1]), 404)
  })

  it('load per person and day splits at local midnight and never counts what the caller cannot see', async () => {
    const { admin, ana, t } = await setup()
    const mine = (await listAreas(ana)).find(a => a.kind === 'personal')!
    const pp = await createProject(ana, { areaId: mine.id, name: 'Private' })
    const pt = await createTask(ana, pp.id, { title: 'Secret' })
    await createBlock(ana, { taskId: t.id, startsAt: at('2026-11-09T21:00:00Z'), endsAt: at('2026-11-10T00:00:00Z') }) // 22:00–01:00 local
    await createBlock(ana, { taskId: pt.id, startsAt: at('2026-11-10T08:00:00Z'), endsAt: at('2026-11-10T12:00:00Z') })
    const days = async (who: typeof admin) => (await planningLoad(who, { from: '2026-11-09', to: '2026-11-11' })).people.find(p => p.userId === ana.userId)!.days
    expect(await days(admin)).toEqual([{ date: '2026-11-09', minutes: 120 }, { date: '2026-11-10', minutes: 60 }])
    expect(await days(ana)).toEqual([{ date: '2026-11-09', minutes: 120 }, { date: '2026-11-10', minutes: 300 }])
    await expectFail(planningLoad(admin, { from: '2026-11-09', to: '2026-12-30' }), 400, 'invalid_interval')
  })
})
