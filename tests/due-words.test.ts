import { describe, expect, it } from 'vitest'
import { dueWording } from '../shared/utils/due-words'

describe('B1: how the wanted-by day reads', () => {
  const say = (due: string) => dueWording(due, '2027-01-08', 'ca')

  it('a day to come, today included, is «until»; days 1 and 11 take the apostrophe', () => {
    expect(say('2027-01-12')).toEqual({ key: 'until', date: '12 de gener', late: false })
    expect(say('2027-01-08')).toMatchObject({ key: 'until', late: false })
    expect(say('2027-01-11')).toMatchObject({ key: 'untilElided' })
    expect(say('2027-02-01')).toMatchObject({ key: 'untilElided' })
  })

  it('a day just gone is named by its weekday, an older one by its date', () => {
    expect(say('2027-01-04')).toEqual({ key: 'wasDay', date: 'dilluns', late: true })
    expect(say('2027-01-01')).toEqual({ key: 'wasElided', date: '1 de gener', late: true })
    expect(say('2026-12-20')).toEqual({ key: 'was', date: '20 de desembre', late: true })
  })
})
