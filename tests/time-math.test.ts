import { describe, expect, it } from 'vitest'
import { entryFormFields, entryInstants, isAmbiguous, movedBlock, NonexistentTimeError } from '../app/utils/time-math'
import { secondsByLocalDay } from '../shared/utils/tz'

const tz = 'Europe/Andorra'

describe('#7 editing a session keeps untouched instants', () => {
  it('a note-only edit sends no instants, even across the DST fall-back hour', () => {
    // 00:30Z = 02:30 CEST and 02:30Z = 03:30 CET on 2026-10-25: wall-clock rebuilding would lose an hour.
    const original = entryFormFields('2026-10-25T00:30:00Z', '2026-10-25T02:30:00Z', tz)
    expect(entryInstants({ ...original }, original, tz, false)).toEqual({})
  })

  it('keeps seconds and multi-day ends when only the start changes', () => {
    const original = entryFormFields('2026-11-02T08:00:17Z', '2026-11-04T10:00:45Z', tz)
    expect(original.endDate).toBe('2026-11-04')
    const out = entryInstants({ ...original, start: '08:30' }, original, tz, false)
    expect(out).toEqual({ startedAt: '2026-11-02T07:30:00.000Z' })
  })

  it('a new session builds both instants, end on another date', () => {
    const out = entryInstants({ date: '2026-11-02', start: '22:00', endDate: '2026-11-03', end: '01:00' }, null, tz, false)
    expect(out).toEqual({ startedAt: '2026-11-02T21:00:00.000Z', endedAt: '2026-11-03T00:00:00.000Z' })
  })
})

describe('#8 moving a block that crosses midnight keeps its duration', () => {
  it('23:00–01:00 moved one day keeps two hours', () => {
    const b = { startsAt: '2026-11-09T22:00:00Z', endsAt: '2026-11-10T00:00:00Z' } // 23:00–01:00 CET
    const moved = movedBlock(b, 'move', 0, 1, tz)
    expect(moved).toEqual({ startsAt: '2026-11-10T22:00:00.000Z', endsAt: '2026-11-11T00:00:00.000Z' })
  })

  it('resizing extends from the real end, not the clipped one', () => {
    const b = { startsAt: '2026-11-09T22:00:00Z', endsAt: '2026-11-10T00:00:00Z' }
    expect(movedBlock(b, 'resize', 30, 0, tz).endsAt).toBe('2026-11-10T00:30:00.000Z')
  })
})

describe('#9 weekly and daily totals split sessions at local midnight', () => {
  it('Sunday 23:00 → Monday 01:00 counts one hour in each week', () => {
    const e = [{ startedAt: '2026-11-15T22:00:00Z', endedAt: '2026-11-16T00:00:00Z' }] // Sun 23:00 – Mon 01:00 CET
    const lastWeek = secondsByLocalDay(e, '2026-11-09', '2026-11-16', tz)
    const thisWeek = secondsByLocalDay(e, '2026-11-16', '2026-11-23', tz)
    expect([...lastWeek.entries()]).toEqual([['2026-11-15', 3600]])
    expect([...thisWeek.entries()]).toEqual([['2026-11-16', 3600]])
  })

  it('ignores open sessions', () => {
    expect(secondsByLocalDay([{ startedAt: '2026-11-15T10:00:00Z', endedAt: null }], '2026-11-09', '2026-11-16', tz).size).toBe(0)
  })
})

describe('review 2 #5: DST gaps and repeated hours are never resolved silently', () => {
  it('a nonexistent spring-forward time is rejected', () => {
    // 2026-03-29 02:30 does not exist in Europe/Andorra
    expect(() => entryInstants({ date: '2026-03-29', start: '02:30', endDate: '2026-03-29', end: '04:00' }, null, tz, false)).toThrow(NonexistentTimeError)
  })
  it('a repeated fall-back time is detected and each occurrence can be chosen', () => {
    expect(isAmbiguous('2026-10-25', '02:30', tz)).toBe(true)
    expect(isAmbiguous('2026-10-25', '04:30', tz)).toBe(false)
    const form = { date: '2026-10-25', start: '02:30', endDate: '2026-10-25', end: '04:00' }
    expect(entryInstants(form, null, tz, false, { start: 0 }).startedAt).toBe('2026-10-25T00:30:00.000Z')
    expect(entryInstants(form, null, tz, false, { start: 1 }).startedAt).toBe('2026-10-25T01:30:00.000Z')
  })
})
