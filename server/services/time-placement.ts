// Where forgotten time goes (task-hours-by-day 07). Pure: given a person's sessions, their workday start, the zone and
// the time now, each row gets a start and an end, or the reason it does not fit. Nothing is ever split or moved to
// another day; rows of the same day chain, each one after the row before.
import { addDays, fromZoned, parseHhmm, toZoned, zonedCandidates } from '../../shared/utils/tz'

export interface PlacementRow { date: string, minutes: number, startTime?: string | null }
export interface Busy { start: number, end: number }
export type RowError = { code: 'no_gap', largestGapMinutes: number } | { code: 'crosses_midnight' | 'future_interval' | 'overlap' | 'invalid_interval' }
export type Placed = { start: Date, end: Date, error: null } | { start: null, end: null, error: RowError }

const MIN = 60_000

/** Free intervals of [from, to) around the busy ones. */
function gaps(busy: Busy[], from: number, to: number): Busy[] {
  const out: Busy[] = []
  let at = from
  for (const b of [...busy].sort((a, c) => a.start - c.start)) {
    if (b.end <= at) continue
    if (b.start >= to) break
    if (b.start > at) out.push({ start: at, end: b.start })
    at = Math.max(at, b.end)
  }
  if (at < to) out.push({ start: at, end: to })
  return out
}

const overlaps = (busy: Busy[], s: number, e: number) => busy.some(b => b.start < e && s < b.end)

/**
 * `busy`: the person's sessions as instants (an open one ends now). Rows are placed in order and each placed row
 * becomes busy for the next. Search for a row without a start time:
 * - a day with time: right after its last session; today, ending now; else the first gap from the workday start
 *   (last, just before it, ending where an earlier gap ends);
 * - an empty day: at the workday start; today, ending now; last, just before the workday start.
 * A typed start time is kept as it is: if it overlaps, is in the future or crosses midnight, the row fails.
 */
export function placeRows(rows: PlacementRow[], busyIn: Busy[], workdayStart: string, tz: string, now: Date): Placed[] {
  const busy = [...busyIn]
  const nowMs = now.getTime()
  const today = toZoned(now, tz).date
  const wsMinutes = parseHhmm(workdayStart)
  return rows.map((row): Placed => {
    const fail = (error: RowError): Placed => ({ start: null, end: null, error })
    const dur = row.minutes * MIN
    if (!Number.isInteger(row.minutes) || row.minutes <= 0) return fail({ code: 'invalid_interval' })
    if (row.date > today) return fail({ code: 'future_interval' })
    const dayStart = fromZoned(row.date, 0, tz).getTime()
    const dayEnd = fromZoned(addDays(row.date, 1), 0, tz).getTime()
    const limit = row.date === today ? Math.min(dayEnd, nowMs) : dayEnd
    const accept = (s: number): Placed => {
      busy.push({ start: s, end: s + dur })
      return { start: new Date(s), end: new Date(s + dur), error: null }
    }

    if (row.startTime) {
      const at = zonedCandidates(row.date, parseHhmm(row.startTime), tz)[0]?.getTime()
      if (at === undefined) return fail({ code: 'invalid_interval' })
      if (at + dur > dayEnd) return fail({ code: 'crosses_midnight' })
      if (at + dur > nowMs) return fail({ code: 'future_interval' })
      if (overlaps(busy, at, at + dur)) return fail({ code: 'overlap' })
      return accept(at)
    }

    const fits = (s: number) => s >= dayStart && s + dur <= limit && !overlaps(busy, s, s + dur)
    const free = gaps(busy, dayStart, limit)
    const wsAt = fromZoned(row.date, wsMinutes, tz).getTime()
    const after = free.find(g => g.end - Math.max(g.start, wsAt) >= dur)
    const fromWorkday = after ? Math.max(after.start, wsAt) : undefined
    // Last resort, room only before the workday start: as late as it can, ending where that gap ends.
    const before = free.filter(g => Math.min(g.end, wsAt) - g.start >= dur).at(-1)
    const beforeWorkday = before ? Math.min(before.end, wsAt) - dur : undefined
    const inDay = busy.filter(b => b.start < dayEnd && b.end > dayStart)
    const endingNow = row.date === today ? limit - dur : undefined
    const candidates = inDay.length
      ? [Math.max(...inDay.map(b => b.end)), endingNow, fromWorkday, beforeWorkday]
      : [fromWorkday, endingNow, beforeWorkday]
    const start = candidates.find((s): s is number => s !== undefined && fits(s))
    if (start !== undefined) return accept(start)
    const largest = free.reduce((m, g) => Math.max(m, g.end - g.start), 0)
    return fail({ code: 'no_gap', largestGapMinutes: Math.floor(largest / MIN) })
  })
}
