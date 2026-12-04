// Periods of civil days (accounting-treasury refactor): the presets the exports and an account's movements offer, worked
// out from today. The range rule (at most 366 days, both ends counted) is `dayRangeOk` in `shared/utils/tz.ts`, the same
// the server checks.
import { addDays, lastDayOf, monthIndex, monthOfIndex } from '#shared/utils/tz'

/** Every day preset; each screen offers the ones that fit it (`custom` = the dates as typed). */
export const DAY_PRESETS = ['last90', 'thisMonth', 'thisQuarter', 'lastQuarter', 'thisYear', 'lastYear', 'custom'] as const
export type DayPreset = typeof DAY_PRESETS[number]

/** The first and last day (`YYYY-MM-DD`) of a preset on `today`. Months and quarters are whole (they may end later). */
export function dayPeriod(p: Exclude<DayPreset, 'custom'>, today: string): { from: string, to: string } {
  const now = monthIndex(today)
  const year = Math.floor(now / 12)
  const months = (first: number, last: number) => ({ from: `${monthOfIndex(first)}-01`, to: lastDayOf(monthOfIndex(last)) })
  const quarter = now - (now % 3)
  switch (p) {
    case 'last90': return { from: addDays(today, -89), to: today }
    case 'thisMonth': return months(now, now)
    case 'thisQuarter': return months(quarter, quarter + 2)
    case 'lastQuarter': return months(quarter - 3, quarter - 1)
    case 'thisYear': return { from: `${year}-01-01`, to: `${year}-12-31` }
    case 'lastYear': return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` }
  }
}
