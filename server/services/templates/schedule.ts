// Dates of a chain of tasks (v0.37.0, offer-to-project 03/04): one pure calculation for a service template, «Prepara el
// projecte» and rescheduling a project. A task without a predecessor is due `dueOffsetDays` after the start (moved to the
// next working day, as in v0.23.0); a task «after» another is due `lagMinDays` working days after the predecessor's due
// date (0 = the same day). An open lag (null minimum) or a predecessor without a date leaves it «per programar». A date set
// by hand is kept, with a warning when it falls outside the lag or on a non-working day. Nothing here reads the database.
import { fail } from '../errors'
import type { UnscheduledReason } from '../../../shared/utils/offer'
import { addDays } from '../../../shared/utils/tz'
import type { Workdays } from './workdays'

export interface SchedTask {
  key: string
  afterKey: string | null
  lagMinDays: number | null
  lagMaxDays: number | null
  /** Days from the start, for a task without a predecessor. */
  dueOffsetDays: number | null
  /** Set by hand: kept as it is. */
  dueDate: string | null
}

export type SchedWarning = 'lag_too_short' | 'lag_exceeded' | 'non_working_day'
export interface Scheduled { dueDate: string | null, unscheduled: UnscheduledReason | null, moved: boolean, warnings: SchedWarning[] }

/** Keys in an order where each task comes after its predecessor; a cycle is 400 dependency_cycle with its keys. */
export function chainOrder<T extends { key: string, afterKey: string | null }>(tasks: T[]): T[] {
  const byKey = new Map(tasks.map(t => [t.key, t]))
  const out: T[] = []
  const state = new Map<string, 'visiting' | 'done'>()
  const visit = (t: T, path: string[]) => {
    const s = state.get(t.key)
    if (s === 'done') return
    if (s === 'visiting') fail(400, 'dependency_cycle', { keys: path.slice(path.indexOf(t.key)) })
    state.set(t.key, 'visiting')
    const p = t.afterKey ? byKey.get(t.afterKey) : undefined
    if (p) visit(p, [...path, t.key])
    state.set(t.key, 'done')
    out.push(t)
  }
  for (const t of tasks) visit(t, [])
  return out
}

/** What a date set by hand warns about: outside the lag after its predecessor's date, or on a non-working day. */
export function dateWarnings(due: string, predDue: string | null, lag: { lagMinDays: number | null, lagMaxDays: number | null }, cal: Workdays): SchedWarning[] {
  const out: SchedWarning[] = []
  if (predDue && lag.lagMinDays != null) {
    // No maximum = a fixed lag: exactly the minimum.
    if (due < cal.add(predDue, lag.lagMinDays)) out.push('lag_too_short')
    else if (due > cal.add(predDue, lag.lagMaxDays ?? lag.lagMinDays)) out.push('lag_exceeded')
  }
  if (cal.known && cal.next(due) !== due) out.push('non_working_day')
  return out
}

/** Every task's date from `startDate` (null = no dates) and the working-day calendar. */
export function scheduleTasks(tasks: SchedTask[], opts: { startDate: string | null, cal: Workdays }): Map<string, Scheduled> {
  const { cal, startDate } = opts
  const out = new Map<string, Scheduled>()
  for (const t of chainOrder(tasks)) {
    const pred = t.afterKey ? out.get(t.afterKey) : undefined
    const warnings: SchedWarning[] = []
    if (t.dueDate) {
      out.set(t.key, { dueDate: t.dueDate, unscheduled: null, moved: false, warnings: dateWarnings(t.dueDate, pred?.dueDate ?? null, t, cal) })
      continue
    }
    if (pred) {
      if (!pred.dueDate) out.set(t.key, { dueDate: null, unscheduled: 'after_unscheduled', moved: false, warnings })
      else if (t.lagMinDays == null) out.set(t.key, { dueDate: null, unscheduled: 'open_lag', moved: false, warnings })
      else out.set(t.key, { dueDate: cal.add(pred.dueDate, t.lagMinDays), unscheduled: null, moved: false, warnings })
      continue
    }
    if (t.afterKey && t.lagMinDays == null) { out.set(t.key, { dueDate: null, unscheduled: 'open_lag', moved: false, warnings }); continue }
    if (!startDate || t.dueOffsetDays == null) { out.set(t.key, { dueDate: null, unscheduled: null, moved: false, warnings }); continue }
    const raw = addDays(startDate, t.dueOffsetDays)
    const d = cal.next(raw)
    out.set(t.key, { dueDate: d, unscheduled: null, moved: d !== raw, warnings })
  }
  return out
}

export interface ChainTask { key: string, afterKey: string | null, lagMinDays: number | null, lagMaxDays: number | null, dueDate: string | null, closed: boolean }
export interface ChainChange { key: string, from: string | null, to: string }

/**
 * What moving `rootKey` to `newDate` (null = leave it, recompute what follows it) does to the tasks after it. A closed
 * task never moves (what follows it counts from its date); an open lag never moves; a fixed lag is set exactly; a range
 * keeps the distance it had in working days when it still fits, else goes to the nearest limit. Returns the changes in
 * chain order.
 */
export function rescheduleChain(tasks: ChainTask[], rootKey: string, newDate: string | null, cal: Workdays): ChainChange[] {
  const byKey = new Map(tasks.map(t => [t.key, t]))
  const children = new Map<string, ChainTask[]>()
  for (const t of tasks) if (t.afterKey && byKey.has(t.afterKey)) children.set(t.afterKey, [...(children.get(t.afterKey) ?? []), t])
  const old = new Map(tasks.map(t => [t.key, t.dueDate]))
  const now = new Map(old)
  const changes: ChainChange[] = []
  const root = byKey.get(rootKey)
  if (!root) return []
  if (newDate && newDate !== root.dueDate) { now.set(rootKey, newDate); changes.push({ key: rootKey, from: root.dueDate, to: newDate }) }
  const signed = (from: string, to: string) => (to >= from ? cal.after(from, to) : -cal.after(to, from))
  const queue = [rootKey]
  const seen = new Set(queue)
  while (queue.length) {
    const p = queue.shift()!
    for (const s of children.get(p) ?? []) {
      if (seen.has(s.key)) continue
      seen.add(s.key)
      queue.push(s.key)
      const pNew = now.get(p) ?? null
      const pOld = old.get(p) ?? null
      const sOld = s.dueDate
      if (s.closed || s.lagMinDays == null || !pNew) continue
      const d = pOld && sOld ? signed(pOld, sOld) : null
      const max = s.lagMaxDays ?? s.lagMinDays // no maximum = a fixed lag: exactly the minimum
      const fits = d != null && d >= s.lagMinDays && d <= max
      if (fits && pNew === pOld) continue
      const target = fits ? cal.add(pNew, d!) : d != null && d > max ? cal.add(pNew, max) : cal.add(pNew, s.lagMinDays)
      if (target === sOld) continue
      now.set(s.key, target)
      changes.push({ key: s.key, from: sOld, to: target })
    }
  }
  return changes
}
