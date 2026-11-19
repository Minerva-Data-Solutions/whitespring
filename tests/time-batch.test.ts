// v0.14.0 OR-2 (task-hours-by-day 06–08): forgotten time added at once, one row per day, placed by the server.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, timeEntries } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { updateSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { addWorkedTime, createEntry, startTimer } from '../server/services/time'
import { placeRows, type Busy } from '../server/services/time-placement'
import { updateMyPreferences, updateUser } from '../server/services/users'
import { parseDuration, spreadMinutes } from '../shared/utils/duration'
import { fromZoned, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, resetDb } from './helpers'

const TZ = 'Europe/Andorra'
const L = (date: string, time: string) => { const [h, m] = time.split(':').map(Number); return fromZoned(date, h! * 60 + m!, TZ) }
const span = (date: string, a: string, b: string): Busy => ({ start: L(date, a).getTime(), end: L(date, b).getTime() })
const local = (d: Date | null) => (d ? `${toZoned(d, TZ).date} ${String(Math.floor(toZoned(d, TZ).minutes / 60)).padStart(2, '0')}:${String(toZoned(d, TZ).minutes % 60).padStart(2, '0')}` : null)
// Tuesday 10 November 2026, 16:00 in Andorra.
const NOW = L('2026-11-10', '16:00')
const MON = '2026-11-09'
const TUE = '2026-11-10'

describe('placing forgotten time (placeRows)', () => {
  const place = (rows: Parameters<typeof placeRows>[0], busy: Busy[] = [], ws = '09:00', now = NOW) =>
    placeRows(rows, busy, ws, TZ, now).map(p => (p.error ? p.error : [local(p.start), local(p.end)]))

  it('a day with time: right after its last session; rows of a day chain', () => {
    expect(place([{ date: MON, minutes: 120 }], [span(MON, '08:00', '10:00')])).toEqual([[`${MON} 10:00`, `${MON} 12:00`]])
    expect(place([{ date: MON, minutes: 180 }, { date: MON, minutes: 60 }], [span(MON, '08:00', '10:00')]))
      .toEqual([[`${MON} 10:00`, `${MON} 13:00`], [`${MON} 13:00`, `${MON} 14:00`]])
  })

  it('an empty day starts at the workday start; rows chain after it', () => {
    expect(place([{ date: MON, minutes: 180 }, { date: MON, minutes: 120 }], [], '07:30'))
      .toEqual([[`${MON} 07:30`, `${MON} 10:30`], [`${MON} 10:30`, `${MON} 12:30`]])
  })

  it('when it does not fit after the last session, the first gap from the workday start, then just before it', () => {
    const busy = [span(MON, '08:00', '09:00'), span(MON, '22:00', '23:00')]
    expect(place([{ date: MON, minutes: 120 }], busy)).toEqual([[`${MON} 09:00`, `${MON} 11:00`]])
    const full = [span(MON, '09:00', '23:30')]
    expect(place([{ date: MON, minutes: 120 }], full)).toEqual([[`${MON} 07:00`, `${MON} 09:00`]])
  })

  it('today never goes past now: ending now when the end of the last session is too late', () => {
    expect(place([{ date: TUE, minutes: 120 }], [span(TUE, '09:00', '13:00')])).toEqual([[`${TUE} 13:00`, `${TUE} 15:00`]])
    expect(place([{ date: TUE, minutes: 60 }], [span(TUE, '09:00', '15:30')])).toEqual([[`${TUE} 08:00`, `${TUE} 09:00`]])
    expect(place([{ date: TUE, minutes: 120 }])).toEqual([[`${TUE} 09:00`, `${TUE} 11:00`]])
    expect(place([{ date: TUE, minutes: 120 }], [], '15:00')).toEqual([[`${TUE} 14:00`, `${TUE} 16:00`]])
  })

  it('an open session is busy until now', () => {
    expect(place([{ date: TUE, minutes: 60 }], [{ start: L(TUE, '14:00').getTime(), end: NOW.getTime() }]))
      .toEqual([[`${TUE} 09:00`, `${TUE} 10:00`]])
  })

  it('what does not fit fails on its row, never split nor moved to another day', () => {
    const busy = [span(MON, '00:00', '09:00'), span(MON, '10:00', '23:59')]
    expect(place([{ date: MON, minutes: 120 }], busy)).toEqual([{ code: 'no_gap', largestGapMinutes: 60 }])
    expect(place([{ date: '2026-11-11', minutes: 60 }])).toEqual([{ code: 'future_interval' }])
    expect(place([{ date: TUE, minutes: 60, startTime: '15:30' }])).toEqual([{ code: 'future_interval' }])
    expect(place([{ date: MON, minutes: 120, startTime: '23:00' }])).toEqual([{ code: 'crosses_midnight' }])
    expect(place([{ date: MON, minutes: 60, startTime: '09:30' }], [span(MON, '09:00', '10:00')])).toEqual([{ code: 'overlap' }])
    expect(place([{ date: MON, minutes: 60, startTime: '06:15' }], [span(MON, '09:00', '10:00')])).toEqual([[`${MON} 06:15`, `${MON} 07:15`]])
  })

  it('days are civil days of the zone, also on the 25-hour day of the clock change', () => {
    const day = '2026-10-25'
    expect(place([{ date: day, minutes: 180 }], [span(day, '01:00', '02:30')])).toEqual([[`${day} 02:30`, `${day} 05:30`]])
    expect(place([{ date: day, minutes: 60 }], [], '09:00')).toEqual([[`${day} 09:00`, `${day} 10:00`]])
  })
})

describe('typed durations and spreading a total', () => {
  it('reads the usual ways of writing a duration', () => {
    expect(['2h', '2:30', '1.5', '1,5', '90m', '1h 30m', '45 min', '2'].map(parseDuration)).toEqual([120, 150, 90, 90, 90, 90, 45, 120])
    expect(['', 'abc', '2:75', 'h'].map(parseDuration)).toEqual([null, null, null, null])
  })
  it('splits evenly in 15-minute steps, the rest on the first row', () => {
    expect(spreadMinutes(360, 3)).toEqual([120, 120, 120])
    expect(spreadMinutes(400, 3)).toEqual([160, 120, 120])
    expect(spreadMinutes(330, 2)).toEqual([165, 165])
    expect(spreadMinutes(400, 3).reduce((a, b) => a + b)).toBe(400)
  })
})

beforeEach(resetDb)

async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const bru = await makeUser('member', 'Bru')
  const area = await createArea(admin, { name: 'Minerva', visibility: 'members' })
  await setAreaMember(admin, area.id, ana.userId, true)
  await setAreaMember(admin, area.id, bru.userId, true)
  const p = await createProject(admin, { areaId: area.id, name: 'Web' })
  const task = await createTask(admin, p.id, { title: 'Maqueta' })
  return { admin, ana, bru, task }
}
const entriesOf = async (userId: string) => getDb().select().from(timeEntries).where(eq(timeEntries.userId, userId)).orderBy(timeEntries.startedAt)

describe('adding forgotten time (POST /time-entries/batch)', () => {
  it('a preview writes nothing; saving adds every row as a manual session, placed after the time already there', async () => {
    const { ana, task } = await setup()
    await createEntry(ana, { taskId: task.id, startedAt: L(TUE, '08:00'), endedAt: L(TUE, '10:00') })
    const rows = [{ date: MON, minutes: 180 }, { date: TUE, minutes: 120 }]
    const preview = await addWorkedTime(ana, { taskId: task.id, rows, preview: true }, undefined, NOW)
    expect(preview.preview).toBe(true)
    expect(preview.rows.map(r => [local(r.startedAt), local(r.endedAt), r.error])).toEqual([
      [`${MON} 09:00`, `${MON} 12:00`, null], [`${TUE} 10:00`, `${TUE} 12:00`, null],
    ])
    expect(await entriesOf(ana.userId)).toHaveLength(1)

    const saved = await addWorkedTime(ana, { taskId: task.id, rows, note: 'Oblidat' }, undefined, NOW)
    expect(saved.totalMinutes).toBe(300)
    expect(saved.entries.map(e => [local(e.startedAt), local(e.endedAt), e.source, e.note])).toEqual([
      [`${MON} 09:00`, `${MON} 12:00`, 'manual', 'Oblidat'], [`${TUE} 10:00`, `${TUE} 12:00`, 'manual', 'Oblidat'],
    ])
    expect(await entriesOf(ana.userId)).toHaveLength(3)
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'time.create'))
    expect(audits.filter(a => (a.changes as { batch?: boolean } | null)?.batch)).toHaveLength(2)
  })

  it('every row or none: one row that does not fit leaves everything as it was, with the rows in the error', async () => {
    const { ana, task } = await setup()
    const err = await addWorkedTime(ana, { taskId: task.id, rows: [{ date: MON, minutes: 60 }, { date: MON, minutes: 120, startTime: '23:00' }] }, undefined, NOW).catch(e => e)
    expect(err.statusCode).toBe(409)
    expect(err.data.code).toBe('batch_rejected')
    expect(err.data.rows.map((r: { error: { code: string } | null }) => r.error?.code ?? null)).toEqual([null, 'crosses_midnight'])
    expect(await entriesOf(ana.userId)).toHaveLength(0)
  })

  it('the workday start is the person’s own, else the installation’s', async () => {
    const { admin, ana, task } = await setup()
    await updateSettings(admin, { workdayStart: '08:00' })
    const first = await addWorkedTime(ana, { taskId: task.id, rows: [{ date: MON, minutes: 60 }], preview: true }, undefined, NOW)
    expect(local(first.rows[0]!.startedAt)).toBe(`${MON} 08:00`)
    await updateMyPreferences(ana, { workdayStart: '10:15' })
    const own = await addWorkedTime(ana, { taskId: task.id, rows: [{ date: MON, minutes: 60 }], preview: true }, undefined, NOW)
    expect(local(own.rows[0]!.startedAt)).toBe(`${MON} 10:15`)
  })

  it('saving places the rows again: time added since the preview is respected', async () => {
    const { ana, task } = await setup()
    const rows = [{ date: MON, minutes: 60 }]
    const preview = await addWorkedTime(ana, { taskId: task.id, rows, preview: true }, undefined, NOW)
    expect(local(preview.rows[0]!.startedAt)).toBe(`${MON} 09:00`)
    await createEntry(ana, { taskId: task.id, startedAt: L(MON, '09:00'), endedAt: L(MON, '11:00') })
    const saved = await addWorkedTime(ana, { taskId: task.id, rows }, undefined, NOW)
    expect(local(saved.entries[0]!.startedAt)).toBe(`${MON} 11:00`)
  })

  it('an open timer is busy until now', async () => {
    const { ana, task } = await setup()
    await startTimer(ana, task.id)
    const later = new Date(Date.now() + 60 * 60_000)
    const inside = toZoned(new Date(Date.now() + 10 * 60_000), TZ)
    const startTime = `${String(Math.floor(inside.minutes / 60)).padStart(2, '0')}:${String(inside.minutes % 60).padStart(2, '0')}`
    const res = await addWorkedTime(ana, { taskId: task.id, rows: [{ date: inside.date, minutes: 10, startTime }], preview: true }, undefined, later)
    expect(res.rows[0]!.error).toEqual({ code: 'overlap' })
  })

  it('the same Idempotency-Key does not add twice; two saves at once never overlap', async () => {
    const { ana, task } = await setup()
    const rows = [{ date: MON, minutes: 60 }]
    const a = await addWorkedTime(ana, { taskId: task.id, rows }, 'k-1', NOW)
    const b = await addWorkedTime(ana, { taskId: task.id, rows }, 'k-1', NOW)
    expect(b.entries.map(e => e.id)).toEqual(a.entries.map(e => e.id))
    expect(await entriesOf(ana.userId)).toHaveLength(1)

    const both = await Promise.allSettled([1, 2].map(() => addWorkedTime(ana, { taskId: task.id, rows: [{ date: TUE, minutes: 120, startTime: '09:00' }] }, undefined, NOW)))
    expect(both.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = both.find(r => r.status === 'rejected') as PromiseRejectedResult
    expect([rejected.reason.data.code]).toEqual(expect.arrayContaining([expect.stringMatching(/^(batch_rejected|overlap)$/)]))
    expect(await entriesOf(ana.userId)).toHaveLength(2)
  })

  it('someone else’s time needs the permission and a reason, and is audited with it; agents and clients cannot', async () => {
    const { admin, ana, bru, task } = await setup()
    const rows = [{ date: MON, minutes: 60 }]
    await expectFail(addWorkedTime(ana, { taskId: task.id, userId: bru.userId, rows, reason: 'Oblit' }, undefined, NOW), 403, 'forbidden')
    await updateUser(admin, ana.userId, { canEditOthersTime: true })
    const ana2 = await loadActor(ana.userId)
    await expectFail(addWorkedTime(ana2, { taskId: task.id, userId: bru.userId, rows }, undefined, NOW), 400, 'reason_required')
    const res = await addWorkedTime(ana2, { taskId: task.id, userId: bru.userId, rows, reason: 'Oblit' }, undefined, NOW)
    expect(res.entries[0]!.userId).toBe(bru.userId)
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, res.entries[0]!.id))
    expect(ev!.changes).toMatchObject({ reason: 'Oblit', batch: true, userId: bru.userId })

    const bot = await createAgent(admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    await expectFail(addWorkedTime(agent, { taskId: task.id, rows }, undefined, NOW), 403, 'agent_not_allowed')
    await expectFail(addWorkedTime({ ...ana, role: 'client' }, { taskId: task.id, rows }, undefined, NOW), 403)
  })

  it('a task the person cannot see is not found, also in a preview', async () => {
    const { admin, ana } = await setup()
    const closed = await createArea(admin, { name: 'Direcció', visibility: 'members' })
    const p = await createProject(admin, { areaId: closed.id, name: 'Secret' })
    const hidden = await createTask(admin, p.id, { title: 'X' })
    await expectFail(addWorkedTime(ana, { taskId: hidden.id, rows: [{ date: MON, minutes: 60 }], preview: true }, undefined, NOW), 404)
    await expectFail(addWorkedTime(ana, { taskId: hidden.id, rows: [{ date: MON, minutes: 60 }] }, undefined, NOW), 404)
  })
})
