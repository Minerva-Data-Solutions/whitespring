// Pure time calculations used by the Time and Planning pages (tested in tests/time-math.test.ts).
import { addDays, fromZoned, hhmm, parseHhmm, toZoned, zonedCandidates } from './tz'

export interface EntryForm { date: string, start: string, endDate: string, end: string }

/** Which occurrence of a repeated (DST fall-back) wall-clock time: 0 = first (summer time), 1 = second. */
export interface Folds { start?: 0 | 1, end?: 0 | 1 }

/** Wall-clock fields for an existing session, as the form shows them. */
export function entryFormFields(startedAt: string | Date, endedAt: string | Date | null, tz: string): EntryForm {
  const s = toZoned(startedAt, tz)
  const e = endedAt ? toZoned(endedAt, tz) : null
  return { date: s.date, start: hhmm(s.minutes), endDate: e?.date ?? s.date, end: e ? hhmm(e.minutes) : '' }
}

/**
 * Instants to send for a session form. Fields the user did not touch are NOT re-derived from wall-clock time, so editing
 * only a note keeps seconds, multi-day ends and DST-ambiguous instants exactly as stored.
 */
export function entryInstants(form: EntryForm, original: EntryForm | null, tz: string, open: boolean, folds: Folds = {}) {
  const out: { startedAt?: string, endedAt?: string } = {}
  if (!original || form.date !== original.date || form.start !== original.start) {
    out.startedAt = pick(form.date, form.start, tz, folds.start)
  }
  if (!open && (!original || form.endDate !== original.endDate || form.end !== original.end)) {
    out.endedAt = pick(form.endDate, form.end, tz, folds.end)
  }
  return out
}

/** Thrown for a wall-clock time that does not exist (DST spring-forward gap). Never shifted silently. */
export class NonexistentTimeError extends Error {}

function pick(date: string, time: string, tz: string, fold: 0 | 1 = 0) {
  const c = zonedCandidates(date, parseHhmm(time), tz)
  if (!c.length) throw new NonexistentTimeError(`${date} ${time}`)
  return (c[fold] ?? c[0]!).toISOString()
}

/** True when the wall-clock time happens twice (DST fall-back), so the form must ask which one. */
export function isAmbiguous(date: string, time: string, tz: string) {
  return !!date && !!time && zonedCandidates(date, parseHhmm(time), tz).length > 1
}

/** Seconds per local day inside [fromDate, toDate), splitting sessions at local midnight. Open sessions are excluded. */
export function secondsByLocalDay(entries: { startedAt: string | Date, endedAt: string | Date | null }[], fromDate: string, toDate: string, tz: string) {
  const out = new Map<string, number>()
  for (const e of entries) {
    if (!e.endedAt) continue
    let cursor = new Date(e.startedAt).getTime()
    const end = new Date(e.endedAt).getTime()
    while (cursor < end) {
      const day = toZoned(new Date(cursor), tz).date
      const next = Math.min(end, fromZoned(addDays(day, 1), 0, tz).getTime())
      if (day >= fromDate && day < toDate) out.set(day, (out.get(day) ?? 0) + (next - cursor) / 1000)
      cursor = next
    }
  }
  return out
}

/**
 * New instants for a dragged block. Duration comes from the stored instants, not from the visually clipped height,
 * so a block crossing midnight keeps its length when moved.
 */
export function movedBlock(b: { startsAt: string, endsAt: string }, mode: 'move' | 'resize', dMin: number, dDay: number, tz: string, snap = 15) {
  const start = toZoned(b.startsAt, tz)
  const duration = Math.round((new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000)
  if (mode === 'resize') {
    const startsAt = new Date(b.startsAt)
    const minutes = Math.max(duration + dMin, snap)
    return { startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + minutes * 60000).toISOString() }
  }
  const minutes = Math.min(Math.max(start.minutes + dMin, 0), 1440 - snap)
  const startsAt = fromZoned(addDays(start.date, dDay), minutes, tz)
  return { startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + duration * 60000).toISOString() }
}
