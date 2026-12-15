// v0.15.0 OR-1 (planning-calendar): the planning grid's geometry, pure.
import { describe, expect, it } from 'vitest'
import { blockLayout, blockPieces, clickRange, columnAt, draftRange, durationLabel, freeHour, intervalPieces, openingScroll, overlapping, plannedMark, slotAt } from '../app/utils/planning-grid'
import { fromZoned } from '../shared/utils/tz'

const tz = 'Europe/Andorra'
const days = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']
const at = (date: string, h: number, m = 0) => fromZoned(date, h * 60 + m, tz).toISOString()

describe('planning grid', () => {
  it('a block is one piece per day it touches; the first is the one moved; overlaps of the same person are marked', () => {
    const blocks = [
      { id: 'a', userId: 'u', startsAt: at('2026-11-17', 23), endsAt: at('2026-11-18', 1) },
      { id: 'b', userId: 'u', startsAt: at('2026-11-18', 0, 30), endsAt: at('2026-11-18', 2) },
      { id: 'c', userId: 'v', startsAt: at('2026-11-18', 0, 30), endsAt: at('2026-11-18', 2) },
      { id: 'd', userId: 'u', startsAt: at('2026-11-15', 22), endsAt: at('2026-11-16', 9) },
    ]
    const p = blockPieces(blocks, days, tz).map(x => [x.id, x.day, x.start, x.end, x.main, x.overlap])
    expect(p).toEqual([
      ['a', 1, 1380, 1440, true, true], ['a', 2, 0, 60, false, true],
      ['b', 2, 30, 120, true, true], ['c', 2, 30, 120, true, false],
      ['d', 0, 0, 540, true, false],
    ])
  })

  it('intervals are cut per day; one ending at midnight does not touch the next day; an open one ends now', () => {
    const items = [
      { startsAt: at('2026-11-16', 22), endsAt: at('2026-11-17', 0) },
      { startsAt: at('2026-11-19', 10), endsAt: null },
    ]
    expect(intervalPieces(items, days, tz, new Date(at('2026-11-19', 11, 40))).map(x => [x.index, x.day, x.start, x.end]))
      .toEqual([[0, 0, 1320, 1440], [1, 3, 600, 700]])
  })

  it('what a block shows depends on its height at 60 px per hour', () => {
    expect([blockLayout(15), blockLayout(30), blockLayout(45), blockLayout(60), blockLayout(120)]).toEqual([1, 1, 2, 3, 3])
    expect([durationLabel(30), durationLabel(60), durationLabel(90), durationLabel(150)]).toEqual(['30 min', '1 h', '1 h 30 min', '2 h 30 min'])
  })

  it('slots snap to 15 minutes inside the day; the grid opens half an hour before the workday start', () => {
    expect([slotAt(0), slotAt(14), slotAt(615), slotAt(2000)]).toEqual([0, 0, 615, 1425])
    expect([openingScroll('09:00'), openingScroll('00:15'), openingScroll('07:30')]).toEqual([510, 0, 420])
  })

  it('a draft goes from the slot pressed to the one under the pointer, either way; staying in the slot is a click of one hour', () => {
    expect(draftRange(600, 600)).toBeNull()
    expect(draftRange(600, 660)).toEqual({ start: 600, end: 675 })
    expect(draftRange(600, 540)).toEqual({ start: 540, end: 615 })
    expect(draftRange(1380, 1425)).toEqual({ start: 1380, end: 1440 })
    expect([clickRange(600), clickRange(1410)]).toEqual([{ start: 600, end: 660 }, { start: 1410, end: 1440 }])
  })

  it('a new block warns about what it overlaps; touching ends do not count', () => {
    const items = [{ start: 540, end: 600 }, { start: 660, end: 720 }, { start: 700, end: 800 }]
    expect(overlapping({ start: 600, end: 660 }, items)).toEqual([])
    expect(overlapping({ start: 590, end: 670 }, items)).toEqual([items[0], items[1]])
  })
  // v0.40.0 OR-1 (plan-due-tasks): dropping a due task on the calendar.
  it('the day column under the pointer: seven on a wide week, the one shown on a phone or in the day view, none outside', () => {
    expect([columnAt(0, 700, 7, 0), columnAt(99, 700, 7, 0), columnAt(100, 700, 7, 0), columnAt(699, 700, 7, 0)]).toEqual([0, 0, 1, 6])
    expect([columnAt(-1, 700, 7, 0), columnAt(700, 700, 7, 0), columnAt(10, 0, 7, 0)]).toEqual([null, null, null])
    expect([columnAt(0, 350, 1, 3), columnAt(349, 350, 1, 3)]).toEqual([3, 3])
  })

  it('a due task says when it is planned: its first block, whichever day; nothing without one', () => {
    const blocks = [
      { taskId: 't', startsAt: at('2026-11-18', 16) },
      { taskId: 't', startsAt: at('2026-11-17', 10) },
      { taskId: 'u', startsAt: at('2026-11-16', 8) },
    ]
    expect(plannedMark('t', blocks, tz)).toEqual({ date: '2026-11-17', minutes: 600 })
    expect(plannedMark('x', blocks, tz)).toBeNull()
  })

  it('«Planifica» proposes the first free hour of the workday; today, from the next quarter after now', () => {
    const day = [{ start: 540, end: 600 }, { start: 615, end: 690 }]
    expect(freeHour(day, 540, null)).toBe(690)
    expect(freeHour([], 540, null)).toBe(540)
    expect(freeHour([], 540, 611)).toBe(615)
    expect(freeHour(day, 540, 480)).toBe(690)
    // A workday start off the quarter starts at the next one (the time field steps by 15 minutes).
    expect(freeHour([], 550, null)).toBe(555)
    // Nothing free from there on: the first quarter searched, never one already past (saving it warns of the overlap).
    expect(freeHour([{ start: 540, end: 1440 }], 540, null)).toBe(540)
    expect(freeHour([{ start: 615, end: 1440 }], 540, 600)).toBe(615)
    // Not even an hour left before midnight: the workday start.
    expect(freeHour([], 540, 1430)).toBe(540)
    // A workday start in the last quarter: 23:45, never 24:00.
    expect(freeHour([], 1430, 1435)).toBe(1425)
  })
})
