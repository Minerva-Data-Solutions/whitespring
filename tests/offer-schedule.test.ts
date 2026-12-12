// v0.37.0 offer-to-project OR-1: the pure date calculation shared by templates, «Prepara el projecte» and rescheduling
// (product/specs/offer-to-project.md, B3 and B4). No database.
import { describe, expect, it } from 'vitest'
import { workdaysFrom } from '../server/services/templates/workdays'
import { scheduleTasks, rescheduleChain, type SchedTask } from '../server/services/templates/schedule'

// Monday to Friday, 8 h; 2027-01-06 (Wednesday) is a holiday.
const week = [{ userId: null, validFrom: '2020-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] }]
const cal = workdaysFrom(week, new Set(['2027-01-06']))

const T = (key: string, more: Partial<SchedTask> = {}): SchedTask => ({ key, afterKey: null, lagMinDays: null, lagMaxDays: null, dueOffsetDays: null, dueDate: null, ...more })

describe('OR-1 Workdays.add', () => {
  it('counts working days after a date, skipping weekends and holidays; 0 is the same day', () => {
    expect(cal.add('2027-01-04', 0)).toBe('2027-01-04') // Monday
    expect(cal.add('2027-01-04', 1)).toBe('2027-01-05')
    expect(cal.add('2027-01-05', 1)).toBe('2027-01-07') // the holiday is skipped
    expect(cal.add('2027-01-07', 2)).toBe('2027-01-11') // Thursday + 2 = Monday
    expect(cal.add('2027-01-08', 5)).toBe('2027-01-15')
  })
})

describe('OR-1 scheduleTasks', () => {
  // The owner's «Formació»: index validation, syllabus 5–8 working days later, teaching with an open lag, certificates
  // and closing after it.
  const formacio = [
    T('index', { dueOffsetDays: 2 }),
    T('temari', { afterKey: 'index', lagMinDays: 5, lagMaxDays: 8 }),
    T('impart', { afterKey: 'temari', lagMinDays: null }),
    T('cert', { afterKey: 'impart', lagMinDays: 2, lagMaxDays: 2 }),
    T('close', { afterKey: 'cert', lagMinDays: 1 }),
  ]

  it('roots from the start (next working day), followers from the predecessor plus the minimum lag', () => {
    const r = scheduleTasks(formacio, { startDate: '2027-01-11', cal })
    expect(r.get('index')).toMatchObject({ dueDate: '2027-01-13', unscheduled: null })
    expect(r.get('temari')).toMatchObject({ dueDate: '2027-01-20', unscheduled: null })
    // An open lag leaves the task and everything after it without a date, «per programar».
    expect(r.get('impart')).toMatchObject({ dueDate: null, unscheduled: 'open_lag' })
    expect(r.get('cert')).toMatchObject({ dueDate: null, unscheduled: 'after_unscheduled' })
    expect(r.get('close')).toMatchObject({ dueDate: null, unscheduled: 'after_unscheduled' })
  })

  it('a date set by hand is kept, and warns outside the range or on a non-working day', () => {
    const tasks = formacio.map(t => (t.key === 'impart' ? { ...t, dueDate: '2027-02-01' } : t.key === 'temari' ? { ...t, dueDate: '2027-01-29' } : t))
    const r = scheduleTasks(tasks, { startDate: '2027-01-11', cal })
    expect(r.get('temari')).toMatchObject({ dueDate: '2027-01-29', warnings: ['lag_exceeded'] }) // max 8 → 2027-01-25
    expect(r.get('impart')).toMatchObject({ dueDate: '2027-02-01', unscheduled: null })
    expect(r.get('cert')).toMatchObject({ dueDate: '2027-02-03' })
    expect(r.get('close')).toMatchObject({ dueDate: '2027-02-04' })
    const early = scheduleTasks(tasks.map(t => (t.key === 'temari' ? { ...t, dueDate: '2027-01-14' } : t)), { startDate: '2027-01-11', cal })
    expect(early.get('temari')!.warnings).toEqual(['lag_too_short'])
    const sunday = scheduleTasks([T('a', { dueDate: '2027-01-10' })], { startDate: '2027-01-11', cal })
    expect(sunday.get('a')).toMatchObject({ dueDate: '2027-01-10', warnings: ['non_working_day'] })
  })

  it('a root on a non-working day moves to the next one and says so; without a start there are no dates', () => {
    const r = scheduleTasks([T('a', { dueOffsetDays: 5 })], { startDate: '2027-01-11', cal }) // Saturday 16th
    expect(r.get('a')).toMatchObject({ dueDate: '2027-01-18', moved: true })
    const none = scheduleTasks(formacio, { startDate: null, cal })
    expect(none.get('index')!.dueDate).toBeNull()
    expect(none.get('temari')).toMatchObject({ dueDate: null, unscheduled: 'after_unscheduled' })
  })

  it('order of the input does not matter; a cycle is dependency_cycle', () => {
    const r = scheduleTasks([...formacio].reverse(), { startDate: '2027-01-11', cal })
    expect(r.get('temari')!.dueDate).toBe('2027-01-20')
    expect(() => scheduleTasks([T('a', { afterKey: 'b', lagMinDays: 1 }), T('b', { afterKey: 'a', lagMinDays: 1 })], { startDate: '2027-01-11', cal }))
      .toThrow(expect.objectContaining({ statusCode: 400, data: expect.objectContaining({ code: 'dependency_cycle' }) }))
  })
})

describe('OR-1 rescheduleChain', () => {
  const tasks = [
    { key: 'a', afterKey: null, lagMinDays: null, lagMaxDays: null, dueDate: '2027-01-13', closed: false },
    { key: 'b', afterKey: 'a', lagMinDays: 5, lagMaxDays: 8, dueDate: '2027-01-21', closed: false }, // 6 working days after a
    { key: 'c', afterKey: 'b', lagMinDays: 2, lagMaxDays: 2, dueDate: '2027-01-25', closed: false },
    { key: 'd', afterKey: 'c', lagMinDays: null, lagMaxDays: null, dueDate: null, closed: false },
    { key: 'e', afterKey: 'a', lagMinDays: 1, lagMaxDays: null, dueDate: '2027-01-14', closed: true },
    { key: 'f', afterKey: 'e', lagMinDays: 1, lagMaxDays: null, dueDate: '2027-01-15', closed: false },
  ]

  it('moving a task keeps a range\'s distance, sets a fixed lag exactly, leaves open lags and closed tasks', () => {
    const changes = rescheduleChain(tasks, 'a', '2027-01-18', cal)
    expect(changes).toEqual([
      { key: 'a', from: '2027-01-13', to: '2027-01-18' },
      { key: 'b', from: '2027-01-21', to: '2027-01-26' }, // 6 working days kept
      { key: 'c', from: '2027-01-25', to: '2027-01-28' },
    ])
    // e is closed (it does not move); f follows e, which kept its date: nothing to do.
  })

  it('a fixed lag (no maximum) is exact even when the follower was moved further by hand', () => {
    const fixed = [
      { key: 'a', afterKey: null, lagMinDays: null, lagMaxDays: null, dueDate: '2027-01-04', closed: false },
      { key: 'b', afterKey: 'a', lagMinDays: 2, lagMaxDays: null, dueDate: '2027-01-15', closed: false }, // 9 working days after a, by hand
    ]
    expect(rescheduleChain(fixed, 'a', '2027-01-05', cal)).toEqual([
      { key: 'a', from: '2027-01-04', to: '2027-01-05' },
      { key: 'b', from: '2027-01-15', to: '2027-01-08' }, // Tuesday + 2 working days (the holiday skipped)
    ])
  })

  it('a range that no longer fits is clamped to the nearest limit; without a new date only the followers move', () => {
    const late = tasks.map(t => (t.key === 'b' ? { ...t, dueDate: '2027-02-15' } : t))
    expect(rescheduleChain(late, 'a', null, cal)).toEqual([
      { key: 'b', from: '2027-02-15', to: '2027-01-25' }, // max 8 after a
      { key: 'c', from: '2027-01-25', to: '2027-01-27' },
    ])
    expect(rescheduleChain(tasks, 'a', null, cal)).toEqual([])
  })
})
