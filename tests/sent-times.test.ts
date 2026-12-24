import { describe, expect, it } from 'vitest'
import { sentTimes } from '../shared/utils/sent-times'

const minute = (at: string) => at.slice(11, 16)
const second = (at: string) => at.slice(11, 19)
const file = (id: string, at: string, name = 'foto.jpg') => ({ id, name, createdAt: `2026-12-24T${at}Z` })

describe('U9 files with one name are told apart', () => {
  it('by the minute alone when that is enough', () => {
    const times = sentTimes([file('a', '10:00:01.000'), file('b', '10:01:01.000'), file('c', '10:00:05.000', 'logo.png')], minute, second)
    expect(Object.fromEntries(times)).toEqual({ a: '10:00', b: '10:01', c: '10:00' })
  })

  it('by the seconds within one minute, and by their order of arrival within one second', () => {
    const times = sentTimes([file('late', '10:00:09.900'), file('b', '10:00:02.500'), file('a', '10:00:02.100')], minute, second)
    expect(Object.fromEntries(times)).toEqual({ late: '10:00:09', a: '10:00:02 (1)', b: '10:00:02 (2)' })
  })
})
