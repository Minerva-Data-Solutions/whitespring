// Planning grid geometry (planning-calendar OR-1): what goes where, pure, so it can be tested apart from the page.
// Minutes are local minutes of a day in the installation's zone; `px` is pixels per minute.
import { parseHhmm, toZoned } from '../../shared/utils/tz'
import { firstFree } from './today'

const MINUTE = 60_000

export const PX = 1 // 60 px per hour (planning-calendar 05)
export const SNAP = 15

export interface GridBlock { id: string, userId: string, startsAt: string, endsAt: string }
export type Piece<B> = B & { key: string, day: number, start: number, end: number, overlap: boolean, from: number, to: number, main: boolean }

/**
 * One piece per day a block touches: a block from 23:00 to 01:00 shows on both days, and one that started before the
 * week still shows on Monday. The first piece (`main`) is the one dragged and moved with the keyboard.
 */
export function blockPieces<B extends GridBlock>(blocks: B[], days: string[], tz: string): Piece<B>[] {
  return blocks.flatMap((b) => {
    const s = toZoned(b.startsAt, tz)
    const e = toZoned(b.endsAt, tz)
    const overlap = blocks.some(o => o.id !== b.id && o.userId === b.userId && o.startsAt < b.endsAt && o.endsAt > b.startsAt)
    const pieces = days.map((d, day) => {
      if (s.date > d || e.date < d) return null
      const start = s.date === d ? s.minutes : 0
      const end = e.date === d ? e.minutes : 1440
      return end > start ? { ...b, key: `${b.id}-${day}`, day, start, end, overlap, from: s.minutes, to: e.minutes, main: false } : null
    }).filter(x => x !== null)
    return pieces.map((p, i) => ({ ...p, main: i === 0 }))
  })
}

/** Intervals (busy time, sessions) cut per day column; an interval ending at midnight does not touch the next day. */
export function intervalPieces(items: { startsAt: string, endsAt: string | null }[], days: string[], tz: string, now = new Date()) {
  return items.flatMap((b, i) => days.map((d, day) => {
    const s = toZoned(b.startsAt, tz)
    const e = toZoned(b.endsAt ?? now, tz)
    if (s.date > d || e.date < d || (e.date === d && e.minutes === 0 && s.date !== d)) return null
    const start = s.date === d ? s.minutes : 0
    const end = e.date === d ? e.minutes : 1440
    return end > start ? { key: `${i}-${day}`, index: i, day, start, end } : null
  }).filter(x => x !== null))
}

/** What a block shows at its height: 1 = title and time on one line; 2 = title, then time; 3 = title, time, project. */
export function blockLayout(heightPx: number): 1 | 2 | 3 {
  if (heightPx >= 56) return 3
  if (heightPx >= 38) return 2
  return 1
}

/** «2 h», «45 min», «1 h 30 min». */
export function durationLabel(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`
}

/** The slot (local minutes, snapped down) under a vertical offset in a day column. */
export function slotAt(offsetY: number, px = PX, snap = SNAP) {
  return Math.min(Math.max(Math.floor(offsetY / px / snap) * snap, 0), 1440 - snap)
}

/** Where the grid opens: a little above the workday start, so the first hour is not glued to the top. */
export function openingScroll(workdayStart: string, px = PX) {
  return Math.max(parseHhmm(workdayStart) * px - 30 * px, 0)
}

/**
 * The draft block while dragging over empty slots (planning-calendar 04): from the slot pressed to the slot under the
 * pointer, either way, always at least one slot. `null` while it is still a click (the pointer stayed in its slot).
 */
export function draftRange(anchor: number, current: number, snap = SNAP) {
  if (current === anchor) return null
  return { start: Math.min(anchor, current), end: Math.min(Math.max(anchor, current) + snap, 1440) }
}

/** A click (or a tap) on an empty slot: one hour from that slot, cut at midnight. */
export function clickRange(slot: number) {
  return { start: slot, end: Math.min(slot + 60, 1440) }
}

/** The intervals (minutes of the same day) a new block would overlap, to warn before saving. */
export function overlapping<T extends { start: number, end: number }>(range: { start: number, end: number }, items: T[]) {
  return items.filter(x => x.start < range.end && x.end > range.start)
}

/**
 * The day column (index in the week) under a horizontal offset in the grid (plan-due-tasks): `cols` columns are shown,
 * the first being day `first` (a phone and the day view show one). `null` outside the grid.
 */
export function columnAt(offsetX: number, width: number, cols: number, first: number) {
  if (width <= 0 || offsetX < 0 || offsetX >= width) return null
  const day = first + Math.floor(offsetX / (width / cols))
  return day >= 0 && day < 7 ? day : null
}

/** When a due task is planned, as its chip says it (plan-due-tasks): its first block among those given, any day. */
export function plannedMark(taskId: string, blocks: { taskId: string, startsAt: string }[], tz: string) {
  const first = blocks.filter(b => b.taskId === taskId).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
  if (!first) return null
  const { date, minutes } = toZoned(first.startsAt, tz)
  return { date, minutes }
}

/**
 * The hour «Planifica» proposes on a day (plan-due-tasks): the first free hour, in quarters, from the workday start
 * or, today, from the next quarter after now. With none left that day, that first quarter all the same (saving it
 * warns of the overlap), never an hour already past; the workday start when not even that fits before midnight. `taken` are the day's blocks and busy time, in minutes; `now` is null on another day.
 */
export function freeHour(taken: { start: number, end: number }[], workdayStart: number, now: number | null) {
  const start = Math.min(Math.ceil(workdayStart / SNAP) * SNAP, 1440 - SNAP) // the last quarter at most, never 24:00
  const from = now === null ? start : Math.max(start, Math.ceil((now + 1) / SNAP) * SNAP)
  if (from + 60 > 1440) return start
  const busy = taken.map(x => ({ startsAt: x.start * MINUTE, endsAt: x.end * MINUTE }))
  const found = firstFree(busy, 60 * MINUTE, from * MINUTE, { from: from * MINUTE, to: 1440 * MINUTE })
  return found.free ? found.at / MINUTE : from
}
