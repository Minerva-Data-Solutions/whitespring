// All intervals start at the original anchor, even after a shorter month.
// Calculating a boundary directly keeps long-running and paused contracts cheap to inspect.
import { fromCents, toCents } from '../../../shared/utils/money'
import { addDays, addMonths, dayCount, lastDayOf } from '../../../shared/utils/tz'
import { divRound } from './totals'

interface Schedule {
  amount: string
  startOn: string
  endOn?: string | null
  count?: number | null
  unit: 'week' | 'month'
  every: number
  alignment: 'anniversary' | 'calendar'
  timing: 'advance' | 'arrears'
}

function boundary(r: Schedule, index: number) {
  if (r.unit === 'week') return addDays(r.startOn, index * r.every * 7)
  const month = addMonths(r.startOn, index * r.every)
  if (r.alignment === 'calendar') return month + '-01'
  const date = month + r.startOn.slice(7)
  const last = lastDayOf(month)
  return date > last ? last : date
}

export function periodFor(r: Schedule, index: number) {
  if (r.count != null && index >= r.count) return null
  const first = boundary(r, index)
  const startOn = index === 0 ? r.startOn : first
  if (r.endOn && r.endOn < startOn) return null
  const last = addDays(boundary(r, index + 1), -1)
  const endOn = r.endOn && r.endOn < last ? r.endOn : last
  const covered = BigInt(dayCount(startOn, endOn))
  const amount = fromCents(divRound(toCents(r.amount) * covered, BigInt(dayCount(first, last))))
  return { startOn, endOn, issueOn: r.timing === 'advance' ? startOn : addDays(endOn, 1), amount }
}
