import { sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, timeEntries } from '../server/database/schema'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { updateSettings } from '../server/services/settings'
import { createTask, updateTask } from '../server/services/tasks'
import { createEntry, dailyTotals, deleteEntry, getTimer, listEntries, startTimer, stopTimer, switchTimer, updateEntry } from '../server/services/time'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const area = await createArea(admin, { name: 'Minerva', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  const p = await createProject(admin, { areaId: area.id, name: 'Web' })
  const t1 = await createTask(admin, p.id, { title: 'Design' })
  const t2 = await createTask(admin, p.id, { title: 'Build' })
  return { admin, ana, area, p, t1, t2 }
}

const openCount = async (userId: string) =>
  (await getDb().select().from(timeEntries).where(sql`${timeEntries.userId} = ${userId} and ${timeEntries.endedAt} is null`)).length
const totalSeconds = async (userId: string) =>
  (await getDb().select({ s: sql<number>`coalesce(sum(duration_seconds), 0)::int` }).from(timeEntries).where(sql`user_id = ${userId}`))[0]!.s
const at = (iso: string) => new Date(iso)

describe('timer (A06, A07, B1–B7)', () => {
  it('concurrent starts open exactly one session', async () => {
    const { ana, t1 } = await setup()
    const results = await Promise.allSettled([1, 2, 3, 4, 5].map(() => startTimer(ana, t1.id)))
    expect(results.every(r => r.status === 'fulfilled')).toBe(true)
    expect(await openCount(ana.userId)).toBe(1)
  })

  it('starting another task while running is refused with the current session (UI offers switch)', async () => {
    const { ana, t1, t2 } = await setup()
    await startTimer(ana, t1.id)
    await expectFail(startTimer(ana, t2.id), 409, 'timer_running')
  })

  it('repeating a command with the same idempotency key has no new effect', async () => {
    const { ana, t1 } = await setup()
    const a = await startTimer(ana, t1.id, 'start-1')
    await stopTimer(ana, 'stop-1')
    const b = await startTimer(ana, t1.id, 'start-1')
    expect(b.id).toBe(a.id)
    expect(await openCount(ana.userId)).toBe(0)
  })

  it('duplicate stop does not add time', async () => {
    const { ana, t1 } = await setup()
    await startTimer(ana, t1.id)
    const [first, second] = await Promise.all([stopTimer(ana), stopTimer(ana)])
    expect([first.stopped, second.stopped].filter(Boolean)).toHaveLength(1)
    expect((await stopTimer(ana)).stopped).toBeNull()
    expect(await getDb().select().from(timeEntries)).toHaveLength(1)
  })

  it('switch closes and opens at the same instant: no gap, no overlap', async () => {
    const { ana, t1, t2 } = await setup()
    await startTimer(ana, t1.id)
    const next = await switchTimer(ana, t2.id)
    const [closed] = (await listEntries(ana)).filter(e => e.taskId === t1.id)
    expect(closed!.endedAt!.getTime()).toBe(new Date(next.startedAt).getTime())
    expect(await openCount(ana.userId)).toBe(1)
  })

  it('pause closes; resume opens a new session on the same task', async () => {
    const { ana, t1 } = await setup()
    await startTimer(ana, t1.id)
    await stopTimer(ana)
    const state = await getTimer(ana)
    expect(state.current).toBeNull()
    expect(state.last!.taskId).toBe(t1.id)
    await startTimer(ana, state.last!.taskId)
    expect(await listEntries(ana)).toHaveLength(2)
  })

  it('stop and task status are independent (B5, B33)', async () => {
    const { ana, t1 } = await setup()
    await startTimer(ana, t1.id)
    await updateTask(ana, t1.id, t1.version, { status: 'done' })
    expect((await getTimer(ana)).current?.taskId).toBe(t1.id)
    await stopTimer(ana)
    expect(await getDb().select().from(timeEntries)).toHaveLength(1)
  })

  it('the open session is recovered from the server on any device', async () => {
    const { ana, t1 } = await setup()
    const started = await startTimer(ana, t1.id)
    const fromOtherDevice = await getTimer(ana)
    expect(fromOtherDevice.current!.id).toBe(started.id)
    expect(fromOtherDevice.serverNow.getTime()).toBeGreaterThanOrEqual(fromOtherDevice.current!.startedAt.getTime())
  })

  it('a too-long session is flagged for review, never trimmed', async () => {
    const { admin, ana, t1 } = await setup()
    await updateSettings(admin, { longSessionMinutes: 60 })
    await startTimer(ana, t1.id)
    await getDb().update(timeEntries).set({ startedAt: sql`now() - interval '3 hours'` }).where(sql`ended_at is null`)
    expect((await getTimer(ana)).longRunning).toBe(true)
    const { stopped } = await stopTimer(ana)
    expect(stopped!.needsReview).toBe(true)
    expect(stopped!.durationSeconds).toBeGreaterThanOrEqual(3 * 3600)
  })

  it('cannot time a task the user cannot see', async () => {
    const { admin } = await setup()
    const outsider = await makeUser('member')
    const personal = (await listAreas(admin)).find(a => a.kind === 'personal')!
    const p = await createProject(admin, { areaId: personal.id, name: 'Mine' })
    const t = await createTask(admin, p.id, { title: 'Private' })
    await expectFail(startTimer(outsider, t.id), 404)
  })
})

describe('manual entries (A08, A09, B8–B10)', () => {
  it('rejects end before start', async () => {
    const { ana, t1 } = await setup()
    await expectFail(createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T10:00:00Z'), endedAt: at('2026-11-02T09:00:00Z') }), 400, 'invalid_interval')
    await expectFail(createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T10:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') }), 400, 'invalid_interval')
  })

  it('rejects overlaps and returns the conflicting session', async () => {
    const { ana, t1, t2 } = await setup()
    const a = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T11:00:00Z') })
    const err = await createEntry(ana, { taskId: t2.id, startedAt: at('2026-11-02T10:30:00Z'), endedAt: at('2026-11-02T12:00:00Z') })
      .catch((e: { statusCode: number, data: { code: string, conflicts: { id: string }[] } }) => e)
    expect(err).toMatchObject({ statusCode: 409, data: { code: 'overlap' } })
    expect((err as { data: { conflicts: { id: string }[] } }).data.conflicts.map(c => c.id)).toEqual([a.id])
    // touching intervals are fine
    await createEntry(ana, { taskId: t2.id, startedAt: at('2026-11-02T11:00:00Z'), endedAt: at('2026-11-02T12:00:00Z') })
  })

  it('concurrent overlapping writes: only one is saved', async () => {
    const { ana, t1, t2 } = await setup()
    const results = await Promise.allSettled([
      createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-03T09:00:00Z'), endedAt: at('2026-11-03T11:00:00Z') }),
      createEntry(ana, { taskId: t2.id, startedAt: at('2026-11-03T10:00:00Z'), endedAt: at('2026-11-03T12:00:00Z') }),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(await getDb().select().from(timeEntries)).toHaveLength(1)
  })

  it('a manual entry cannot overlap the running timer', async () => {
    const { ana, t1, t2 } = await setup()
    await startTimer(ana, t1.id)
    // ends a few seconds ahead so host/DB clock skew cannot make it end before the timer started
    await expectFail(createEntry(ana, { taskId: t2.id, startedAt: new Date(Date.now() - 1000), endedAt: new Date(Date.now() + 5000) }), 409, 'overlap')
  })

  it('durations are real elapsed seconds across midnight and DST', async () => {
    const { ana, t1 } = await setup()
    // Europe/Andorra leaves summer time on 2026-10-25: 01:30 CEST → 03:30 CET is 3 real hours.
    const dst = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-10-24T23:30:00Z'), endedAt: at('2026-10-25T02:30:00Z') })
    expect(dst.durationSeconds).toBe(3 * 3600)
    const midnight = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-04T22:45:00Z'), endedAt: at('2026-11-05T00:15:00Z') })
    expect(midnight.durationSeconds).toBe(90 * 60)
    expect(await totalSeconds(ana.userId)).toBe(3 * 3600 + 90 * 60)
  })

  it('editing someone else needs the permission and a reason, and is audited', async () => {
    const { admin, ana, t1 } = await setup()
    const bo = await makeUser('member', 'Bo')
    const e = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    await expectFail(updateEntry(bo, e.id, { note: 'x' }), 404)
    await expectFail(updateEntry(admin, e.id, { endedAt: at('2026-11-02T09:30:00Z') }), 400, 'reason_required')
    await updateEntry(admin, e.id, { endedAt: at('2026-11-02T09:30:00Z'), reason: 'typo' })
    const ev = (await getDb().select().from(auditEvents)).find(x => x.action === 'time.edit_other')!
    expect(ev.actorId).toBe(admin.userId)
    expect(ev.changes).toMatchObject({ reason: 'typo', before: { end: '2026-11-02T10:00:00.000Z' }, after: { end: '2026-11-02T09:30:00.000Z' } })
    await expectFail(deleteEntry(admin, e.id), 400, 'reason_required')
  })

  it('a member without permission cannot log time for others', async () => {
    const { ana, admin, t1 } = await setup()
    await expectFail(createEntry(ana, { userId: admin.userId, taskId: t1.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z'), reason: 'x' }), 403)
  })

  it('a correction clears the review flag and still refuses overlaps', async () => {
    const { ana, t1 } = await setup()
    const a = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    const b = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T10:00:00Z'), endedAt: at('2026-11-02T11:00:00Z') })
    await getDb().update(timeEntries).set({ needsReview: true }).where(sql`id = ${b.id}`)
    await expectFail(updateEntry(ana, b.id, { startedAt: at('2026-11-02T09:30:00Z') }), 409, 'overlap')
    const fixed = await updateEntry(ana, b.id, { endedAt: at('2026-11-02T10:45:00Z') })
    expect(fixed.needsReview).toBe(false)
    expect(a.id).not.toBe(b.id)
  })
})

describe('former colleagues', () => {
  it('past hours of a deactivated person can still be corrected with permission', async () => {
    const { admin, ana, t1 } = await setup()
    const e = await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-02T09:00:00Z'), endedAt: at('2026-11-02T10:00:00Z') })
    await updateUser(admin, ana.userId, { active: false })
    await createEntry(admin, { userId: ana.userId, taskId: t1.id, startedAt: at('2026-11-02T11:00:00Z'), endedAt: at('2026-11-02T12:00:00Z'), reason: 'missing' })
    await updateEntry(admin, e.id, { note: 'checked', reason: 'audit' })
  })
})

describe('daily totals via the API service (C17)', () => {
  it('splits at local midnight, clips to the range and respects visibility', async () => {
    const { ana, t1 } = await setup()
    // Sunday 8 Nov 23:00 → Monday 9 Nov 01:00 Europe/Andorra
    await createEntry(ana, { taskId: t1.id, startedAt: at('2026-11-08T22:00:00Z'), endedAt: at('2026-11-09T00:00:00Z') })
    const lastWeek = await dailyTotals(ana, { fromDate: '2026-11-02', toDate: '2026-11-09' })
    expect(lastWeek).toMatchObject({ timezone: 'Europe/Andorra', days: [{ date: '2026-11-08', seconds: 3600 }], totalSeconds: 3600 })
    expect((await dailyTotals(ana, { fromDate: '2026-11-09', toDate: '2026-11-16' })).days).toEqual([{ date: '2026-11-09', seconds: 3600 }])
    const outsider = await makeUser('member')
    expect((await dailyTotals(outsider, { fromDate: '2026-11-02', toDate: '2026-11-16', userId: ana.userId })).totalSeconds).toBe(0)
  })
})
