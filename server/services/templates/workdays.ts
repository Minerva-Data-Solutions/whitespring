// Working days for templates (v0.23.0, project-templates 02/03): a day is not a working day when the company's schedule
// (`work_schedules` without a person) gives it no minutes, or it is a company holiday. Without any company schedule
// every day counts as one (and the preview says so). A date the template puts on a non-working day moves to the next.
import { and, gte, isNull, lte } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { holidays, workSchedules } from '../../database/schema'
import { addDays } from '../../../shared/utils/tz'
import { scheduledMinutes, type ScheduleRow } from '../capacity/forecast'

/** How far a date may move forward (a long closure still ends somewhere). */
const MAX_SHIFT = 60

export interface Workdays {
  known: boolean
  next: (date: string) => string
  /** Working days after `from` up to `to` inclusive (project-health: how many working days a request or a task waits). */
  after: (from: string, to: string) => number
}

/** A count never walks further than this (ten years). */
const MAX_COUNT = 3660

/** The calendar for dates from `from` up to `to` (plus room to move forward). */
export async function workdays(db: DbOrTx, from: string, to: string): Promise<Workdays> {
  const [company, off] = await Promise.all([
    db.select({ userId: workSchedules.userId, validFrom: workSchedules.validFrom, minutes: workSchedules.minutes }).from(workSchedules).where(isNull(workSchedules.userId)),
    db.select({ date: holidays.date }).from(holidays).where(and(gte(holidays.date, from), lte(holidays.date, addDays(to, MAX_SHIFT)))),
  ])
  return workdaysFrom(company, new Set(off.map(h => h.date)))
}

/** Pure: the next working day on or after `date`. */
export function workdaysFrom(company: ScheduleRow[], holidayDates: Set<string>): Workdays {
  const working = (d: string) => {
    if (holidayDates.has(d)) return false
    const m = scheduledMinutes(d, [], company)
    return m == null || m > 0 // before the first schedule row the day is unknown: not skipped
  }
  return {
    known: company.length > 0,
    next(date) {
      let d = date
      for (let i = 0; i < MAX_SHIFT && !working(d); i++) d = addDays(d, 1)
      return d
    },
    after(from, to) {
      let n = 0
      for (let d = addDays(from, 1), i = 0; d <= to && i < MAX_COUNT; d = addDays(d, 1), i++) if (working(d)) n++
      return n
    },
  }
}
