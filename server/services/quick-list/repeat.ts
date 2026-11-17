// Repeat rules of the quick list (quick-list-goals 07): six fixed patterns, each «every N», on civil dates. Pure
// functions: which days a rule falls on, the latest one on or before a day and the first one after a day.
import type { RepeatRule } from '../../database/schema'
import { addDays, mondayOf } from '../../../shared/utils/tz'

const parts = (d: string) => d.split('-').map(Number) as [number, number, number]
const dayNumber = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000
const isoWeekday = (d: string) => ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const MONTHS: Partial<Record<RepeatRule['freq'], number>> = { monthly: 1, quarterly: 3, yearly: 12 }

/** Longest gap between two occurrences, in days: how far back or ahead a search has to look. */
const span = (r: RepeatRule) => (r.freq === 'daily' ? 1 : r.freq === 'weekly' || r.freq === 'weekdays' ? 7 : 31 * (MONTHS[r.freq] ?? 1)) * r.interval + 1

/** Does `rule`, anchored at `startsOn`, fall on day `d`? */
export function fallsOn(rule: RepeatRule, startsOn: string, d: string): boolean {
  if (d < startsOn) return false
  const n = Math.max(1, rule.interval)
  if (rule.freq === 'daily') return (dayNumber(d) - dayNumber(startsOn)) % n === 0
  if (rule.freq === 'weekly' || rule.freq === 'weekdays') {
    const days = rule.freq === 'weekdays' ? [1, 2, 3, 4, 5] : (rule.weekdays?.length ? rule.weekdays : [isoWeekday(startsOn)])
    if (!days.includes(isoWeekday(d))) return false
    return ((dayNumber(mondayOf(d)) - dayNumber(mondayOf(startsOn))) / 7) % n === 0
  }
  const step = (MONTHS[rule.freq] ?? 1) * n
  const [ys, ms, ds] = parts(startsOn)
  const [y, m, day] = parts(d)
  if (((y * 12 + m) - (ys * 12 + ms)) % step !== 0) return false
  const wanted = rule.monthDay ?? ds
  return day === (wanted === 'last' ? lastDayOf(y, m) : Math.min(wanted, lastDayOf(y, m)))
}

/** The latest occurrence on or before `d`, or null. */
export function latestOnOrBefore(rule: RepeatRule, startsOn: string, d: string): string | null {
  for (let i = 0, x = d; i <= span(rule) && x >= startsOn; i++, x = addDays(x, -1)) if (fallsOn(rule, startsOn, x)) return x
  return null
}

/** The first occurrence on or after `d`. */
export function firstOnOrAfter(rule: RepeatRule, startsOn: string, d: string): string | null {
  const from = d < startsOn ? startsOn : d
  for (let i = 0, x = from; i <= span(rule); i++, x = addDays(x, 1)) if (fallsOn(rule, startsOn, x)) return x
  return null
}
