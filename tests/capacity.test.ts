// v0.19.0 (capacity 02–04): what people can work — schedules, holidays, absences — and the forecast.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, notifications } from '../server/database/schema'
import { runCapacityNotices } from '../server/services/capacity/notices'
import { addHoliday, createAbsence, deleteAbsence, deleteHoliday, deleteSchedule, importHolidays, listAbsences, listHolidays, listSchedules, setSchedule, updateAbsence } from '../server/services/capacity/availability'
import { availableMinutes, capacity, capacityWeek, spread, spreadDays, weekState } from '../server/services/capacity/forecast'
import { createArea, setAreaMember } from '../server/services/areas'
import { createBlock } from '../server/services/planning'
import { createProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const week = (h: number[]) => h.map(x => x * 60)

describe('availability: schedules, holidays, absences (capacity 02)', () => {
  it('schedules from a date on: the company\'s by the admin, a person\'s own by that person or the admin', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const bo = await makeUser('member', 'Bo')
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: week([8, 8, 8, 8, 8, 0, 0]) })
    await expectFail(setSchedule(mia, { validFrom: '2026-01-01', minutes: week([8, 8, 8, 8, 8, 0, 0]) }), 403, 'forbidden')
    const own = await setSchedule(mia, { userId: mia.userId, validFrom: '2026-02-01', minutes: week([8, 8, 8, 8, 6, 0, 0]) })
    await expectFail(setSchedule(bo, { userId: mia.userId, validFrom: '2026-02-01', minutes: week([1, 1, 1, 1, 1, 0, 0]) }), 403, 'forbidden')
    // Replacing the row of a date needs its version: an edit made meanwhile is never overwritten silently.
    await expectFail(setSchedule(admin, { userId: mia.userId, validFrom: '2026-02-01', minutes: week([8, 8, 8, 8, 5, 0, 0]) }), 409, 'stale')
    const again = await setSchedule(admin, { userId: mia.userId, validFrom: '2026-02-01', minutes: week([8, 8, 8, 8, 5, 0, 0]), version: own.version })
    await expectFail(setSchedule(mia, { userId: mia.userId, validFrom: '2026-02-01', minutes: week([1, 1, 1, 1, 1, 0, 0]), version: own.version }), 409, 'stale')
    expect((await listSchedules(bo, mia.userId)).map(s => [s.validFrom, s.minutes[4]])).toEqual([['2026-02-01', 300]])
    expect((await listSchedules(bo)).map(s => s.validFrom)).toEqual(['2026-01-01'])
    await expectFail(setSchedule(admin, { validFrom: '2026-03-01', minutes: [60, 60] }), 400, 'invalid_schedule')
    await deleteSchedule(mia, again.id)
    expect(await listSchedules(mia, mia.userId)).toEqual([])
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'work_schedule.set'))).length).toBe(3)
  })

  it('holidays: by the admin, one per date, imported from CSV all or nothing', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const h = await addHoliday(admin, { date: '2026-12-25', name: 'Nadal' })
    await expectFail(addHoliday(admin, { date: '2026-12-25', name: 'Altre' }), 409, 'holiday_exists')
    await expectFail(addHoliday(mia, { date: '2026-12-26', name: 'Sant Esteve' }), 403, 'forbidden')
    await expectFail(importHolidays(admin, 'date,name\n2026-01-01,Cap d\'any\nnot-a-date,X'), 400, 'invalid_csv')
    await expectFail(importHolidays(admin, '2026-02-30,No existeix'), 400, 'invalid_csv') // a date that does not exist
    expect(await importHolidays(admin, 'date,name\n2026-01-01,Cap d\'any\n2026-12-25,Nadal (Andorra)\n2026-09-08;Meritxell')).toEqual({ imported: 3 })
    expect((await listHolidays(mia, { from: '2026-01-01', to: '2026-12-31' })).map(x => [x.date, x.name])).toEqual([
      ['2026-01-01', 'Cap d\'any'], ['2026-09-08', 'Meritxell'], ['2026-12-25', 'Nadal (Andorra)'],
    ])
    await deleteHoliday(admin, h.id)
    expect((await listHolidays(mia)).length).toBe(2)
  })

  it('absences: no type, no approval; the note is its person\'s only, the admin included', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const bo = await makeUser('member', 'Bo')
    const a = await createAbsence(mia, { startsOn: '2026-12-22', endsOn: '2026-12-26', note: 'Viatge familiar' })
    expect(a).toMatchObject({ userId: mia.userId, minutesPerDay: null, note: 'Viatge familiar' })
    const asBo = (await listAbsences(bo, { from: '2026-12-01', to: '2026-12-31' }))[0]!
    expect(asBo).not.toHaveProperty('note')
    expect((await listAbsences(admin))[0]).not.toHaveProperty('note')
    await expectFail(createAbsence(bo, { userId: mia.userId, startsOn: '2026-12-01', endsOn: '2026-12-01' }), 403, 'forbidden')
    const byAdmin = await createAbsence(admin, { userId: bo.userId, startsOn: '2026-12-03', endsOn: '2026-12-03', minutesPerDay: 120 })
    expect(byAdmin).toMatchObject({ userId: bo.userId, minutesPerDay: 120 })
    await expectFail(createAbsence(mia, { startsOn: '2026-12-05', endsOn: '2026-12-04' }), 400, 'invalid_interval')
    // The same Idempotency-Key twice: one absence.
    const k1 = await createAbsence(mia, { startsOn: '2027-01-04', endsOn: '2027-01-04' }, 'abs-1')
    const k2 = await createAbsence(mia, { startsOn: '2027-01-04', endsOn: '2027-01-04' }, 'abs-1')
    expect(k2.id).toBe(k1.id)
    // The admin can move it but cannot touch (nor read) the note.
    const moved = await updateAbsence(admin, a.id, { version: a.version, endsOn: '2026-12-27', note: 'x' })
    expect(moved).not.toHaveProperty('note')
    expect((await listAbsences(mia)).find(x => x.id === a.id)!.note).toBe('Viatge familiar')
    await expectFail(updateAbsence(mia, a.id, { version: a.version, endsOn: '2026-12-28' }), 409, 'stale')
    await deleteAbsence(mia, a.id)
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'absence.create'))
    expect(JSON.stringify(audits)).not.toContain('Viatge')
  })
})

describe('the forecast (capacity 03–04)', () => {
  const company = [{ userId: null, validFrom: '2026-01-01', minutes: week([8, 8, 8, 8, 8, 0, 0]) }]

  it('pure: schedule by weekday and date of effect, holidays, the largest absence of a day, unknown without a schedule', () => {
    const own = [{ userId: 'm', validFrom: '2026-12-01', minutes: week([6, 6, 6, 6, 6, 0, 0]) }]
    const abs = [{ userId: 'm', startsOn: '2026-12-02', endsOn: '2026-12-02', minutesPerDay: 120 }, { userId: 'm', startsOn: '2026-12-02', endsOn: '2026-12-03', minutesPerDay: 60 }]
    expect(availableMinutes('2026-11-30', own, company, new Set(), [])).toBe(480) // before her own schedule: the company's
    expect(availableMinutes('2026-12-01', own, company, new Set(), [])).toBe(360)
    expect(availableMinutes('2026-12-02', own, company, new Set(), abs)).toBe(240) // the largest absence, not the sum
    expect(availableMinutes('2026-12-08', own, company, new Set(['2026-12-08']), [])).toBe(0)
    expect(availableMinutes('2026-12-05', own, company, new Set(), [])).toBe(0) // Saturday
    expect(availableMinutes('2026-12-01', [], [], new Set(), [])).toBeNull()
  })

  it('pure: spread by availability, all on the due day when nothing is available, overdue over the rest of this week', () => {
    const av = (d: string) => ({ '2026-12-01': 480, '2026-12-02': 240, '2026-12-03': 0 } as Record<string, number>)[d] ?? 0
    expect([...spread(7200, ['2026-12-01', '2026-12-02', '2026-12-03'], av, '2026-12-03')]).toEqual([['2026-12-01', 4800], ['2026-12-02', 2400]])
    expect([...spread(3600, ['2026-12-03'], av, '2026-12-03')]).toEqual([['2026-12-03', 3600]])
    expect(spreadDays('2026-12-02', '2026-12-04').days).toEqual(['2026-12-03', '2026-12-04'])
    expect(spreadDays('2026-12-02', '2026-11-20')).toEqual({ days: ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'], fallback: '2026-12-02' })
    expect(spreadDays('2026-12-02', '2026-12-02')).toEqual({ days: [], fallback: '2026-12-02' })
    expect(weekState(null, 100)).toEqual({ state: 'unknown', overSeconds: 0 })
    expect(weekState(0, 0).state).toBe('unavailable')
    expect(weekState(36000, 30000).state).toBe('free')
    expect(weekState(36000, 31000).state).toBe('full')
    expect(weekState(36000, 39600)).toEqual({ state: 'over', overSeconds: 3600 })
  })

  it('blocks + remaining estimates, never counted twice; what has no due date or estimate stays apart', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: week([8, 8, 8, 8, 8, 0, 0]) })
    const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web', status: 'active' })
    // Now: Tuesday 17 November 2026, 10:00 in Andorra.
    const now = new Date('2026-11-17T09:00:00Z')
    // 10 h estimated, 2 h worked, 2 h planned on Wednesday → 6 h left, spread Wed–Fri by availability (Wed has 6 h left).
    const t = await createTask(admin, p.id, { title: 'Maqueta', assigneeId: mia.userId, estimateMinutes: 600, dueDate: '2026-11-20' })
    await createEntry(mia, { taskId: t.id, startedAt: new Date('2026-11-16T08:00:00Z'), endedAt: new Date('2026-11-16T10:00:00Z') })
    await createBlock(mia, { taskId: t.id, startsAt: new Date('2026-11-18T08:00:00Z'), endsAt: new Date('2026-11-18T10:00:00Z') })
    await createTask(admin, p.id, { title: 'Sense data', assigneeId: mia.userId, estimateMinutes: 60 })
    await createTask(admin, p.id, { title: 'Sense estimació', assigneeId: mia.userId, dueDate: '2026-11-26' })
    const c = await capacity(admin, { weeks: 4 }, now)
    const m = c.people.find(x => x.userId === mia.userId)!
    expect(c.weeks).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'])
    expect(m.weeks[0]).toMatchObject({ availableSeconds: 40 * 3600, blockSeconds: 7200, estimateSeconds: 6 * 3600, committedSeconds: 8 * 3600, state: 'free' })
    expect(m).toMatchObject({ noDue: 1, noEstimate: 1 })
    expect(m.weeks[1]).toMatchObject({ committedSeconds: 0, state: 'free' })
  })

  it('holidays and absences take hours off; a person without any schedule is unknown, not zero', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const now = new Date('2026-12-01T09:00:00Z')
    expect((await capacity(admin, { weeks: 4 }, now)).people[0]!.weeks[0]).toMatchObject({ availableSeconds: null, state: 'unknown' })
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: week([8, 8, 8, 8, 8, 0, 0]) })
    await addHoliday(admin, { date: '2026-12-08', name: 'Immaculada' })
    await createAbsence(mia, { startsOn: '2026-12-09', endsOn: '2026-12-11' })
    const m = (await capacity(admin, { weeks: 4 }, now)).people.find(x => x.userId === mia.userId)!
    expect(m.weeks[1]!.availableSeconds).toBe(8 * 3600) // only Monday 7
  })

  it('an overloaded week says by how much; the day detail names only what the reader can see', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const bo = await makeUser('member', 'Bo')
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: week([2, 2, 2, 2, 2, 0, 0]) }) // 10 h a week
    const secret = await createArea(admin, { name: 'Privada', visibility: 'members' })
    await setAreaMember(admin, secret.id, mia.userId, true)
    const p = await createProject(admin, { areaId: secret.id, name: 'Secret', status: 'active' })
    await createTask(admin, p.id, { title: 'Confidencial', assigneeId: mia.userId, estimateMinutes: 900, dueDate: '2026-12-04' })
    const now = new Date('2026-12-01T09:00:00Z')
    const m = (await capacity(bo, { weeks: 4 }, now)).people.find(x => x.userId === mia.userId)!
    expect(m.weeks[0]).toMatchObject({ state: 'over', overSeconds: 5 * 3600 })
    // Counts of tasks without a due date say nothing about work Bo cannot see.
    await createTask(admin, p.id, { title: 'Sense data secreta', assigneeId: mia.userId, estimateMinutes: 60 })
    expect((await capacity(bo, { weeks: 4 }, now)).people.find(x => x.userId === mia.userId)!.noDue).toBe(0)
    expect((await capacity(mia, { weeks: 4 }, now)).people.find(x => x.userId === mia.userId)!.noDue).toBe(1)
    const asBo = JSON.stringify(await capacityWeek(bo, mia.userId, '2026-12-01', now))
    expect(asBo).not.toMatch(/Confidencial|Secret/)
    const asMia = await capacityWeek(mia, mia.userId, '2026-12-01', now)
    expect(asMia.days.find(d => d.estimates.length)!.estimates[0]).toMatchObject({ taskTitle: 'Confidencial', projectName: 'Secret' })
  })
})

describe('notices (capacity 04)', () => {
  it('a week that becomes overloaded tells its person, once', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: week([2, 2, 2, 2, 2, 0, 0]) })
    const area = await createArea(admin, { name: 'Estudi', visibility: 'all_internal' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web', status: 'active' })
    const now = new Date('2026-12-01T09:00:00Z')
    expect(await runCapacityNotices(now)).toBe(0)
    await createTask(admin, p.id, { title: 'Gran', assigneeId: mia.userId, estimateMinutes: 900, dueDate: '2026-12-04' })
    expect(await runCapacityNotices(now)).toBe(1)
    expect(await runCapacityNotices(now)).toBe(0)
    const [n] = await getDb().select().from(notifications).where(eq(notifications.kind, 'capacity_overload'))
    expect(n).toMatchObject({ userId: mia.userId, kind: 'capacity_overload', title: 'setmana del 30 de novembre: +5 h 00 min', path: '/planning?view=capacity' })
  })
})
