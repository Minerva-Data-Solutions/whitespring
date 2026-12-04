// Civil-date arithmetic shared by the server and the UI (`shared/utils/tz.ts`): day and month ranges, month ends.
import { describe, expect, it } from 'vitest'
import { addDays, dayCount, dayRangeOk, lastDayOf, MAX_RANGE_DAYS, monthCount, monthIndex, monthOfIndex } from '../shared/utils/tz'

describe('day ranges', () => {
  it('counts both ends', () => {
    expect(dayCount('2026-03-10', '2026-03-10')).toBe(1)
    expect(dayCount('2026-01-01', '2026-12-31')).toBe(365)
    expect(dayCount('2024-01-01', '2024-12-31')).toBe(366)
    expect(dayCount('2026-03-10', '2026-03-09')).toBe(0)
  })

  it('crosses a DST change and a leap day as whole days', () => {
    expect(dayCount('2026-03-28', '2026-03-30')).toBe(3)
    expect(dayCount('2024-02-28', '2024-03-01')).toBe(3)
    expect(dayCount('2025-02-28', '2025-03-01')).toBe(2)
  })

  it('accepts one to 366 days, both counted', () => {
    expect(MAX_RANGE_DAYS).toBe(366)
    expect(dayRangeOk('2026-05-01', '2026-05-01')).toBe(true)
    expect(dayRangeOk('2024-01-01', '2024-12-31')).toBe(true)
    expect(dayRangeOk('2026-01-01', '2027-01-01')).toBe(true)
    expect(dayRangeOk('2026-01-01', '2027-01-02')).toBe(false)
    expect(dayRangeOk('2026-05-02', '2026-05-01')).toBe(false)
    expect(dayRangeOk('2026-05-01', '2026-05-10', 9)).toBe(false)
    expect(dayRangeOk('2026-05-01', 'not-a-date')).toBe(false)
  })

  it('moves a day across month and year ends', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2026-03-31', -89)).toBe('2026-01-01')
  })
})

describe('months', () => {
  it('indexes months and back', () => {
    expect(monthIndex('2026-01')).toBe(2026 * 12)
    expect(monthIndex('2026-12-31')).toBe(2026 * 12 + 11)
    expect(monthOfIndex(monthIndex('2026-12') + 1)).toBe('2027-01')
    expect(monthOfIndex(monthIndex('2026-01') - 1)).toBe('2025-12')
  })

  it('counts both ends', () => {
    expect(monthCount('2026-01', '2026-01')).toBe(1)
    expect(monthCount('2025-11', '2026-02')).toBe(4)
    expect(monthCount('2026-02', '2026-01')).toBe(0)
  })

  it('gives the last day of a month, leap years included', () => {
    expect(lastDayOf('2026-01')).toBe('2026-01-31')
    expect(lastDayOf('2026-04')).toBe('2026-04-30')
    expect(lastDayOf('2024-02')).toBe('2024-02-29')
    expect(lastDayOf('2025-02')).toBe('2025-02-28')
    expect(lastDayOf('2100-02')).toBe('2100-02-28')
    expect(lastDayOf('2026-12')).toBe('2026-12-31')
  })
})
