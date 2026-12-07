// today-cockpit OR-1: the day view decided on the server.
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { eq } from 'drizzle-orm'
import { calendarBusy, calendarConnections, projects } from '../server/database/schema'
import { recordTeamReading } from '../server/services/health/check'
import { createArea, setAreaMember } from '../server/services/areas'
import { setSchedule } from '../server/services/capacity/availability'
import { createBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { updateSettings } from '../server/services/settings'
import { createTask, updateTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { getToday, getTodayTeam } from '../server/services/today'
import { createAbsence } from '../server/services/capacity/availability'
import { dayConflicts, decideNow, nextCommitment, orderTasks, pendingSpanMinutes, timelineSpan, type DayBlock } from '../server/services/today-day'
import { makeUser, resetDb } from './helpers'

const at = (iso: string) => new Date(iso)
const blk = (id: string, s: string, e: string, taskStatus = 'pending', taskId = id): DayBlock => ({ id, taskId, startsAt: at(s), endsAt: at(e), taskStatus })

describe('day rules (today-cockpit OR-1)', () => {
  const now = at('2026-12-04T10:20:00Z')
  const blocks = [blk('a', '2026-12-04T09:00:00Z', '2026-12-04T11:00:00Z'), blk('b', '2026-12-04T14:30:00Z', '2026-12-04T16:00:00Z'), blk('c', '2026-12-04T15:30:00Z', '2026-12-04T16:30:00Z'), blk('d', '2026-12-04T12:00:00Z', '2026-12-04T13:00:00Z', 'done')]
  const busy = [{ startsAt: at('2026-12-04T11:00:00Z'), endsAt: at('2026-12-04T12:00:00Z') }, { startsAt: at('2026-12-04T14:30:00Z'), endsAt: at('2026-12-04T15:15:00Z') }]

  it('Ara: the timer wins (B1); a block in progress; busy now (B2); a suggestion; nothing', () => {
    const sug = [{ id: 'x', pendingBlock: true }, { id: 'y', pendingBlock: false }]
    expect(decideNow({ now, timer: { taskId: 't', startedAt: at('2026-12-04T09:05:00Z') }, blocks, busy, suggestions: sug })).toMatchObject({ kind: 'running', taskId: 't', blockId: 'a' })
    expect(decideNow({ now, timer: null, blocks, busy, suggestions: sug })).toMatchObject({ kind: 'block', taskId: 'a' })
    const meeting = at('2026-12-04T11:20:00Z')
    expect(decideNow({ now: meeting, timer: null, blocks, busy, suggestions: sug })).toMatchObject({ kind: 'busy', taskId: 'y', busyUntil: at('2026-12-04T12:00:00Z') })
    expect(decideNow({ now: at('2026-12-04T13:30:00Z'), timer: null, blocks, busy, suggestions: sug })).toMatchObject({ kind: 'suggest', taskId: 'y' })
    expect(decideNow({ now: at('2026-12-04T13:30:00Z'), timer: null, blocks: [], busy: [], suggestions: [] })).toMatchObject({ kind: 'empty' })
  })

  it('next commitment, pending span (overlaps once) and conflicts of pending blocks only', () => {
    expect(nextCommitment(now, blocks, busy)).toMatchObject({ kind: 'busy', startsAt: at('2026-12-04T11:00:00Z') })
    // a: 10:20–11:00 (40) + b ∪ c: 14:30–16:30 (120); d is done.
    expect(pendingSpanMinutes(now, blocks)).toBe(160)
    const c = dayConflicts(now, blocks, busy)
    expect(c.map(x => [x.kind, x.startsAt.toISOString().slice(11, 16), x.endsAt.toISOString().slice(11, 16), x.blockIds.join()])).toEqual([
      ['busy', '14:30', '15:15', 'b'], ['block', '15:30', '16:00', 'b,c'],
    ])
  })

  it('tasks by urgency, then block time, then priority', () => {
    const list = orderTasks([
      { title: 'later high', due: null, priority: 'high', blockStartsAt: null },
      { title: 'block 15', due: null, priority: 'normal', blockStartsAt: at('2026-12-04T15:00:00Z') },
      { title: 'today', due: 'today', priority: 'low', blockStartsAt: null },
      { title: 'overdue', due: 'overdue', priority: 'normal', blockStartsAt: null },
      { title: 'block 13', due: null, priority: 'low', blockStartsAt: at('2026-12-04T13:00:00Z') },
    ])
    expect(list.map(t => t.title)).toEqual(['overdue', 'today', 'block 13', 'block 15', 'later high'])
  })

  it('the span is 8:00–19:00 local unless something falls outside it', () => {
    expect(timelineSpan('2026-12-04', 'Europe/Andorra', [])).toEqual({ from: at('2026-12-04T07:00:00Z'), to: at('2026-12-04T18:00:00Z') })
    expect(timelineSpan('2026-12-04', 'Europe/Andorra', [{ startsAt: at('2026-12-04T06:30:00Z'), endsAt: at('2026-12-04T19:10:00Z') }]))
      .toEqual({ from: at('2026-12-04T06:00:00Z'), to: at('2026-12-04T20:00:00Z') })
  })
})

describe('GET /today day view (today-cockpit OR-1)', () => {
  beforeEach(resetDb)

  async function setup() {
    await updateSettings((await makeUser('admin', 'Boss')), { timezone: 'Europe/Andorra' } as never).catch(() => null)
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    return { admin, ana, p }
  }

  it('hours, tasks, per programar, conflicts and Ara from the stored day', async () => {
    const { admin, ana, p } = await setup()
    const now = at('2026-11-12T10:20:00Z')
    const late = await createTask(admin, p.id, { title: 'Late', assigneeId: ana.userId, dueDate: '2026-11-11', priority: 'urgent' })
    const due = await createTask(admin, p.id, { title: 'Due today', assigneeId: ana.userId, dueDate: '2026-11-12' })
    const blocked = await createTask(admin, p.id, { title: 'Blocked', assigneeId: ana.userId, dueDate: '2026-11-12' })
    await updateTask(ana, blocked.id, blocked.version, { status: 'blocked' })
    const planned = await createTask(admin, p.id, { title: 'Planned', assigneeId: ana.userId })
    const past = await createTask(admin, p.id, { title: 'Missed', assigneeId: ana.userId })
    const tomorrowTask = await createTask(admin, p.id, { title: 'Tomorrow', assigneeId: ana.userId, dueDate: '2026-11-12' })
    await createBlock(ana, { taskId: planned.id, startsAt: at('2026-11-12T09:00:00Z'), endsAt: at('2026-11-12T11:00:00Z') })
    await createBlock(ana, { taskId: past.id, startsAt: at('2026-11-12T08:00:00Z'), endsAt: at('2026-11-12T08:30:00Z') })
    await createBlock(ana, { taskId: due.id, startsAt: at('2026-11-12T13:00:00Z'), endsAt: at('2026-11-12T14:00:00Z') })
    await createBlock(ana, { taskId: tomorrowTask.id, startsAt: at('2026-11-13T09:00:00Z'), endsAt: at('2026-11-13T10:00:00Z') })
    await createEntry(ana, { taskId: planned.id, startedAt: at('2026-11-12T09:05:00Z'), endedAt: at('2026-11-12T10:05:00Z') })
    const [c] = await getDb().insert(calendarConnections).values({ userId: ana.userId, provider: 'google', secretEnc: 'x', secretKeyId: 'k' }).returning()
    await getDb().insert(calendarBusy).values({ connectionId: c!.id, startsAt: at('2026-11-12T13:30:00Z'), endsAt: at('2026-11-12T14:30:00Z'), tentative: false })

    const d = await getToday(ana, now)
    expect(d.now).toMatchObject({ kind: 'block', taskId: planned.id })
    expect(d.next).toMatchObject({ kind: 'block', startsAt: at('2026-11-12T13:00:00Z') })
    expect(d.hours).toEqual({ workdayMinutes: null, plannedMinutes: 210, pendingSpanMinutes: 100, registeredMinutes: 60 })
    expect(d.tasks.map(t => t.title)).toEqual(['Late', 'Due today', 'Tomorrow', 'Missed', 'Planned'])
    expect(d.tasks.find(t => t.title === 'Missed')).toMatchObject({ blockPast: true })
    expect(d.toSchedule.sort()).toEqual([late.id, past.id].sort())
    expect(d.conflicts).toEqual([{ kind: 'busy', startsAt: at('2026-11-12T13:30:00Z'), endsAt: at('2026-11-12T14:00:00Z'), blockIds: [expect.any(String)] }])
    expect(d.attention.map(a => [a.kind, a.title])).toEqual([['blocked', 'Blocked']])
    expect(d.timeline.sessions).toHaveLength(1)
    expect(d.timeline.blocks.find(b => b.taskId === past.id)).toMatchObject({ movable: false, resizable: false })
    expect(d.timeline.blocks.find(b => b.taskId === due.id)).toMatchObject({ movable: true, resizable: true })
  })

  it('a schedule gives the workday; without one it is unknown, never 0 (B3)', async () => {
    const { admin, ana } = await setup()
    await setSchedule(admin, { userId: ana.userId, validFrom: '2026-01-05', minutes: [480, 480, 480, 480, 360, 0, 0] })
    const d = await getToday(ana, at('2026-11-12T10:20:00Z'))
    expect(d.hours.workdayMinutes).toBe(480)
    expect(d.week.days.map(x => x.workdayMinutes)).toEqual([480, 480, 480, 480, 360])
  })

  it('the team today (admin only): planned against available, said in words, with the same scale', async () => {
    const { admin, ana } = await setup()
    const bo = await makeUser('member', 'Bo')
    const ju = await makeUser('member', 'Júlia')
    const pau = await makeUser('member', 'Pau')
    await setSchedule(admin, { userId: null, validFrom: '2026-01-05', minutes: [480, 480, 480, 480, 480, 0, 0] })
    const area = await createArea(admin, { name: 'Equip', visibility: 'all_internal' } as never)
    const proj = await createProject(admin, { areaId: area.id, name: 'Botiga' })
    const t1 = await createTask(admin, proj.id, { title: 'A', assigneeId: bo.userId })
    await createBlock(admin, { taskId: t1.id, userId: bo.userId, startsAt: at('2026-11-12T07:00:00Z'), endsAt: at('2026-11-12T16:00:00Z') })
    const t2 = await createTask(admin, proj.id, { title: 'B', assigneeId: ana.userId })
    await createBlock(admin, { taskId: t2.id, userId: ana.userId, startsAt: at('2026-11-12T08:00:00Z'), endsAt: at('2026-11-12T15:30:00Z') })
    await createAbsence(admin, { userId: ju.userId, startsOn: '2026-11-12', endsOn: '2026-11-12' } as never)
    // A partial absence takes its minutes only: Pau still has 420 and 480 planned is over.
    const t3 = await createTask(admin, proj.id, { title: 'C', assigneeId: pau.userId })
    await createBlock(admin, { taskId: t3.id, userId: pau.userId, startsAt: at('2026-11-12T07:00:00Z'), endsAt: at('2026-11-12T15:00:00Z') })
    await createAbsence(admin, { userId: pau.userId, startsOn: '2026-11-12', endsOn: '2026-11-12', minutesPerDay: 60 } as never)
    const team = await getTodayTeam(admin, at('2026-11-12T10:20:00Z'))
    const by = Object.fromEntries(team.people.map(x => [x.name, x]))
    expect(by.Bo).toMatchObject({ plannedMinutes: 540, workdayMinutes: 480, state: 'over' })
    expect(by.Ana).toMatchObject({ plannedMinutes: 450, workdayMinutes: 480, state: 'ok' })
    expect(by.Júlia).toMatchObject({ absent: true, state: 'off' })
    expect(by.Admin).toMatchObject({ plannedMinutes: 0, state: 'free' })
    expect(by.Pau).toMatchObject({ plannedMinutes: 480, workdayMinutes: 420, absent: true, state: 'over' })
    expect(team.overloaded).toBe(2)
    await expect(getTodayTeam(ana)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('my projects at risk in «Necessita atenció»: worst first, at most 5 and the count, only mine and visible (project-health OR-5)', async () => {
    const { admin, ana, p } = await setup()
    const now = at('2026-11-12T10:20:00Z')
    const area = (await getDb().select({ areaId: projects.areaId }).from(projects).where(eq(projects.id, p.id)))[0]!.areaId
    const sig = (code: 'milestone_overdue' | 'inactive' | 'project_due', level: 'at_risk' | 'off_track' = 'at_risk') => ({ code, level, items: [] })
    const seed = async (name: string, level: 'on_track' | 'at_risk' | 'off_track', signals: ReturnType<typeof sig>[], ownerId = ana.userId, areaId = area, minutesAgo = 0) => {
      const x = await createProject(admin, { areaId, name, ownerId })
      await recordTeamReading(x.id, { name, ownerId }, level, signals, new Date(now.getTime() - minutesAgo * 60_000), '2026-11-12')
      return x
    }
    const worst = await seed('Fora', 'off_track', [sig('inactive'), sig('project_due', 'off_track')])
    for (const [i, n] of ['R1', 'R2', 'R3', 'R4', 'R5'].entries()) await seed(n, 'at_risk', [sig('milestone_overdue')], ana.userId, area, 100 - i)
    await seed('Bé', 'on_track', [])
    await seed('Del cap', 'at_risk', [sig('inactive')], admin.userId)
    const done = await seed('Tancat', 'at_risk', [sig('inactive')])
    await getDb().update(projects).set({ status: 'completed' }).where(eq(projects.id, done.id))
    // A project of mine in an area I no longer see does not appear nor count.
    const other = await createArea(admin, { name: 'Privada', visibility: 'members' })
    await setAreaMember(admin, other.id, ana.userId, true)
    await seed('Amagat', 'off_track', [sig('project_due', 'off_track')], ana.userId, other.id)
    await setAreaMember(admin, other.id, ana.userId, false)

    const d = await getToday(ana, now)
    const mine = d.attention.filter(a => a.kind === 'project_health')
    expect(mine.map(a => [a.title, a.severity, a.signal])).toEqual([
      ['Fora', 'high', 'project_due'], ['R1', 'mid', 'milestone_overdue'], ['R2', 'mid', 'milestone_overdue'],
      ['R3', 'mid', 'milestone_overdue'], ['R4', 'mid', 'milestone_overdue'],
    ])
    expect(mine[0]).toMatchObject({ id: worst.id, projectName: null })
    expect(d.attention[0]!.kind).toBe('project_health') // high goes before anything else
    expect(d.summary.projectsAtRisk).toBe(6)
    expect(d.attentionTotal).toBe(6)
    // Nobody else sees my projects at risk on their Today.
    expect((await getToday(admin, now)).attention.filter(a => a.kind === 'project_health').map(a => a.title)).toEqual(['Del cap'])
  })
})
