// Planning grid geometry (planning-calendar OR-1): what goes where, pure, so it can be tested apart from the page.
// Minutes are local minutes of a day in the installation's zone; `px` is pixels per minute.
import { parseHhmm, toZoned } from '../../shared/utils/tz'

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
