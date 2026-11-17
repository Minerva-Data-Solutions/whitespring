// v0.11.0 OR-2 (quick-list-goals 07): repeating items — the six patterns, one open repetition at a time, the next one
// replacing a missed one, editing from the next, stopping and deleting.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { quickItems, quickSeries, type RepeatRule } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { completeItem, createItem, deleteItem, getQuickList, listDone, reopenItem, stopSeries, updateSeries } from '../server/services/quick-list/items'
import { fallsOn, firstOnOrAfter, latestOnOrBefore } from '../server/services/quick-list/repeat'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

// Noon in the installation time zone (Europe/Madrid, CET in November).
const on = (day: string) => new Date(`${day}T12:00:00+01:00`)
const rule = (r: Partial<RepeatRule> & Pick<RepeatRule, 'freq'>): RepeatRule => ({ interval: 1, ...r })
const items = async (ownerId: string) => (await getDb().select().from(quickItems).where(eq(quickItems.ownerId, ownerId))).sort((a, b) => (a.occurrenceOn ?? '').localeCompare(b.occurrenceOn ?? ''))

describe('repeat rules (quick-list-goals OR-2)', () => {
  it('six patterns, each «every N», on civil dates', () => {
    const days = (r: RepeatRule, start: string, list: string[]) => list.filter(d => fallsOn(r, start, d))
    expect(days(rule({ freq: 'daily', interval: 2 }), '2026-11-16', ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18'])).toEqual(['2026-11-16', '2026-11-18'])
    expect(days(rule({ freq: 'weekdays' }), '2026-11-16', ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'])).toEqual(['2026-11-20', '2026-11-23'])
    expect(days(rule({ freq: 'weekly', interval: 2, weekdays: [1, 3] }), '2026-11-16', ['2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30'])).toEqual(['2026-11-16', '2026-11-18', '2026-11-30'])
    expect(days(rule({ freq: 'monthly', monthDay: 'last' }), '2026-01-31', ['2026-02-27', '2026-02-28', '2026-04-30', '2026-05-30'])).toEqual(['2026-02-28', '2026-04-30'])
    expect(days(rule({ freq: 'monthly', monthDay: 31 }), '2026-01-31', ['2026-02-28', '2026-03-31', '2026-04-30'])).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
    expect(days(rule({ freq: 'quarterly' }), '2026-01-15', ['2026-02-15', '2026-04-15', '2026-07-15', '2026-10-14'])).toEqual(['2026-04-15', '2026-07-15'])
    expect(days(rule({ freq: 'yearly' }), '2026-03-01', ['2026-03-01', '2027-03-01', '2027-04-01'])).toEqual(['2026-03-01', '2027-03-01'])
    expect(latestOnOrBefore(rule({ freq: 'weekdays' }), '2026-11-16', '2026-11-22')).toBe('2026-11-20')
    expect(firstOnOrAfter(rule({ freq: 'weekdays' }), '2026-11-16', '2026-11-21')).toBe('2026-11-23')
    expect(latestOnOrBefore(rule({ freq: 'monthly' }), '2026-11-16', '2026-11-15')).toBeNull()
  })
})

describe('repeating items (quick-list-goals OR-2)', () => {
  it('one open repetition: the next replaces a missed one, which stays «missed» in the history', async () => {
    const ana = await makeUser('member', 'Ana')
    const first = await createItem(ana, { title: 'Revisar els correus', day: '2026-11-16', repeat: rule({ freq: 'weekdays' }) })
    expect(first).toMatchObject({ day: '2026-11-16', occurrenceOn: '2026-11-16', status: 'open', series: { rule: { freq: 'weekdays', interval: 1 } } })
    // Tomorrow's is planned, not created yet.
    const mon = await getQuickList(ana, on('2026-11-16'))
    expect(mon.days[0]!.items.map(i => i.title)).toEqual(['Revisar els correus'])
    expect(mon.days[1]!.upcoming).toEqual([{ seriesId: first.series!.id, title: 'Revisar els correus' }])
    // Not done on Monday: on Tuesday Monday's is missed and Tuesday's is the only open one; two reads at once create it once.
    const [tue] = await Promise.all([getQuickList(ana, on('2026-11-17')), getQuickList(ana, on('2026-11-17'))])
    expect(tue.days[0]!.items.map(i => [i.occurrenceOn, i.carriedDays])).toEqual([['2026-11-17', 0]])
    expect((await items(ana.userId)).map(i => [i.occurrenceOn, i.status])).toEqual([['2026-11-16', 'missed'], ['2026-11-17', 'open']])
    expect((await listDone(ana, { status: ['missed'] })).map(i => i.occurrenceOn)).toEqual(['2026-11-16'])
    // Done on Wednesday; read on Saturday: Friday's is created (Thursday's day passed unread), never a pile.
    const wed = (await getQuickList(ana, on('2026-11-18'))).days[0]!.items[0]!
    await completeItem(ana, wed.id, { version: wed.version })
    const sat = await getQuickList(ana, on('2026-11-21'))
    expect(sat.days[0]!.items.map(i => [i.occurrenceOn, i.carriedDays])).toEqual([['2026-11-20', 1]])
    expect(sat.days[2]!.upcoming.map(u => u.title)).toEqual(['Revisar els correus']) // Monday
    expect((await items(ana.userId)).filter(i => i.status === 'open')).toHaveLength(1)
    // A missed one can still be done; reopening it while another is open is refused.
    const [missed] = await listDone(ana, { status: ['missed'] })
    await expectFail(reopenItem(ana, missed!.id, { version: missed!.version }), 409, 'quick_series_open')
    expect(await completeItem(ana, missed!.id, { version: missed!.version })).toMatchObject({ status: 'done' })
  })

  it('a repetition is never sent to «needs a decision»: it waits for the next one', async () => {
    const ana = await makeUser('member', 'Ana')
    await createItem(ana, { title: 'Informe setmanal', day: '2026-11-16', repeat: rule({ freq: 'weekly', weekdays: [1] }) })
    const sun = await getQuickList(ana, on('2026-11-22'))
    expect(sun.decide).toEqual([])
    expect(sun.days[0]!.items.map(i => [i.title, i.carriedDays])).toEqual([['Informe setmanal', 6]])
    expect(sun.days[1]!.upcoming.map(u => u.title)).toEqual(['Informe setmanal'])
  })

  it('editing applies from the next; stopping leaves the open one as a plain item; deleting one or the whole series', async () => {
    const ana = await makeUser('member', 'Ana')
    const first = await createItem(ana, { title: 'Trucar a la gestoria', day: '2026-11-16', repeat: rule({ freq: 'daily' }) })
    const s = await updateSeries(ana, first.series!.id, { title: 'Trucar a la gestoria (Marta)', version: first.series!.version })
    expect((await getQuickList(ana, on('2026-11-16'))).days[0]!.items.map(i => i.title)).toEqual(['Trucar a la gestoria'])
    expect((await getQuickList(ana, on('2026-11-17'))).days[0]!.items.map(i => i.title)).toEqual(['Trucar a la gestoria (Marta)'])
    // Only this one: the series goes on tomorrow.
    const tue = (await getQuickList(ana, on('2026-11-17'))).days[0]!.items[0]!
    await deleteItem(ana, tue.id)
    expect((await getQuickList(ana, on('2026-11-17'))).days[0]!.items).toEqual([])
    expect((await getQuickList(ana, on('2026-11-18'))).days[0]!.items.map(i => i.occurrenceOn)).toEqual(['2026-11-18'])
    // Stop: today's stays as a plain item and no more come.
    const stopped = await stopSeries(ana, s.id, { version: s.version })
    expect(stopped.stoppedAt).not.toBeNull()
    const after = await getQuickList(ana, on('2026-11-20'))
    expect(after.days[0]!.items.map(i => [i.title, i.series, i.carriedDays])).toEqual([['Trucar a la gestoria (Marta)', null, 2]])
    await expectFail(updateSeries(ana, s.id, { title: 'x', version: stopped.version }), 409, 'quick_series_stopped')
    // The whole series: its open one goes, the history stays unlinked.
    const other = await createItem(ana, { title: 'Regar les plantes', day: '2026-11-16', repeat: rule({ freq: 'daily' }) })
    await getQuickList(ana, on('2026-11-17'))
    const open = (await items(ana.userId)).find(i => i.seriesId === other.series!.id && i.status === 'open')!
    await deleteItem(ana, open.id, { series: true })
    expect(await getDb().select().from(quickSeries).where(eq(quickSeries.id, other.series!.id))).toEqual([])
    expect((await items(ana.userId)).filter(i => i.title === 'Regar les plantes').map(i => [i.status, i.seriesId])).toEqual([['missed', null]])
  })

  it('private: another person or a company agent never reaches a series', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const bot = await createAgent(admin, { name: 'Ajudant', scope: 'write', expiresInDays: null })
    const agent: Actor = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' }
    const it1 = await createItem(ana, { title: 'Privat', day: '2026-11-16', repeat: rule({ freq: 'daily' }) })
    await expectFail(updateSeries(admin, it1.series!.id, { title: 'x', version: 1 }), 404)
    await expectFail(stopSeries(admin, it1.series!.id, { version: 1 }), 404)
    await expectFail(updateSeries(agent, it1.series!.id, { title: 'x', version: 1 }), 403, 'agent_not_allowed')
  })
})
