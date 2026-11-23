// v0.18.0 (hour-bank 02–05): hour banks — the contract type, terms by months, the end, closed months and permissions.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, notifications } from '../server/database/schema'
import { runHourBankNotices } from '../server/services/hour-bank-notices'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createHourlyRate, setBilling } from '../server/services/hourly'
import { bankLedger, bankMonth, getHourBank, hourBankTermsView, setEnd, setTerms, unusedIncluded } from '../server/services/hour-bank'
import { closeDetailCsv, closeGroup, closeLinesCsv, groupDetail, reopenClose } from '../server/services/month-close'
import { createProject, getProject } from '../server/services/projects'
import { createTask } from '../server/services/tasks'
import { createEntry, getTimer, startTimer } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

/** «Suport Acme», an hour bank of Acme (no issuing company), with Mia in its area. */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const mia = await makeUser('member', 'Mia')
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, mia.userId, true)
  const acme = await saveClient(admin, { name: 'Acme' })
  const support = await createProject(admin, { areaId: area.id, clientId: acme.id, name: 'Suport', status: 'active', billingIncrementMinutes: 15 })
  await setBilling(admin, support.id, { version: support.version, contractType: 'hour_bank' })
  const task = await createTask(admin, support.id, { title: 'Tiquets' })
  return { admin, mia, area, acme, support, task, key: { clientId: acme.id, legalEntityId: null, currency: 'EUR' } }
}
const version = async (a: Awaited<ReturnType<typeof makeUser>>, id: string) => (await getProject(a, id)).version

describe('hour bank: contract type and terms (hour-bank 02)', () => {
  it('terms by months: a change applies from a month on and earlier months keep theirs; audited', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-01', includedMinutes: 1200, monthlyFee: '1100.00', reason: 'Contracte' })
    const v = await setTerms(w.admin, w.support.id, { validFrom: '2026-03', includedMinutes: 1500, monthlyFee: '1300', reason: 'Ampliació' })
    expect(v.terms.map(t => [t.validFrom, t.includedMinutes, t.monthlyFee, t.reason])).toEqual([['2026-01', 1200, '1100.00', 'Contracte'], ['2026-03', 1500, '1300.00', 'Ampliació']])
    // The same month again replaces its terms.
    const r = await setTerms(w.admin, w.support.id, { validFrom: '2026-03', includedMinutes: 1440, monthlyFee: '1250', reason: 'Correcció' })
    expect(r.terms.at(-1)).toMatchObject({ includedMinutes: 1440, monthlyFee: '1250.00', reason: 'Correcció' })
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'hour_bank.terms'))
    expect(audits).toHaveLength(3)
    expect(audits[2]!.changes).toMatchObject({ before: { includedMinutes: 1500, monthlyFee: '1300.00' } })
  })

  it('the end: set, cleared, never before the start nor before terms; terms after the end are refused', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-01', includedMinutes: 600, monthlyFee: '500', reason: 'Inici' })
    await setTerms(w.admin, w.support.id, { validFrom: '2026-06', includedMinutes: 600, monthlyFee: '550', reason: 'IPC' })
    await expectFail(setEnd(w.admin, w.support.id, { endMonth: '2025-12', version: await version(w.admin, w.support.id) }), 400, 'before_start')
    await expectFail(setEnd(w.admin, w.support.id, { endMonth: '2026-05', version: await version(w.admin, w.support.id) }), 400, 'terms_after_end')
    const e = await setEnd(w.admin, w.support.id, { endMonth: '2026-12', version: await version(w.admin, w.support.id) })
    expect(e.endMonth).toBe('2026-12')
    await expectFail(setTerms(w.admin, w.support.id, { validFrom: '2027-01', includedMinutes: 1, monthlyFee: '1', reason: 'x' }), 400, 'after_end')
    await expectFail(setEnd(w.admin, w.support.id, { endMonth: null, version: 1 }), 409, 'stale')
    expect((await setEnd(w.admin, w.support.id, { endMonth: null, version: e.version })).endMonth).toBeNull()
  })

  it('only hour banks have terms; only company areas can be hour banks; finance only; agents propose', async () => {
    const w = await world()
    const fixed = await createProject(w.admin, { areaId: w.area.id, name: 'Web' })
    await expectFail(setTerms(w.admin, fixed.id, { validFrom: '2026-01', includedMinutes: 60, monthlyFee: '1', reason: 'x' }), 409, 'not_hour_bank')
    const mine = (await getDb().execute<{ id: string }>(`select id from work_areas where kind = 'personal' and owner_user_id = '${w.admin.userId}'`)).rows[0]!
    const personal = await createProject(w.admin, { areaId: mine.id, name: 'Meu' })
    await expectFail(setBilling(w.admin, personal.id, { version: personal.version, contractType: 'hour_bank' }), 409, 'not_hourly')
    await expectFail(setTerms(w.mia, w.support.id, { validFrom: '2026-01', includedMinutes: 60, monthlyFee: '1', reason: 'x' }), 403, 'finance_forbidden')
    await expectFail(setTerms(w.admin, w.support.id, { validFrom: '2026-01', includedMinutes: 60, monthlyFee: '1', reason: ' ' }), 400, 'reason_required')
    expect(routes.setHourBankTerms.approval).toBe('finance')
    expect(routes.setHourBankEnd.approval).toBe('finance')
    // An hour bank may have hourly prices: the price of the hours over the bank.
    await createHourlyRate(w.admin, w.support.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
  })

  it('the team sees the hours; the fee only with the finance permission', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-01', includedMinutes: 600, monthlyFee: '500', reason: 'Inici' })
    const asMia = await hourBankTermsView(w.mia, w.support.id)
    expect(asMia.terms[0]).toMatchObject({ includedMinutes: 600 })
    expect(asMia.terms[0]).not.toHaveProperty('monthlyFee')
  })

  it('a closed month cannot change: neither its terms nor which side of the end it is on', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-08', includedMinutes: 600, monthlyFee: '500', reason: 'Inici' })
    for (const month of ['2026-08', '2026-09', '2026-10']) await closeGroup(w.admin, { month, ...w.key }) // the fee alone is enough to close
    await expectFail(setTerms(w.admin, w.support.id, { validFrom: '2026-09', includedMinutes: 1, monthlyFee: '1', reason: 'x' }), 409, 'period_locked')
    await expectFail(setEnd(w.admin, w.support.id, { endMonth: '2026-09', version: await version(w.admin, w.support.id) }), 409, 'period_locked')
    await setTerms(w.admin, w.support.id, { validFrom: '2026-11', includedMinutes: 900, monthlyFee: '700', reason: 'Nou any' })
    await setEnd(w.admin, w.support.id, { endMonth: '2026-12', version: await version(w.admin, w.support.id) })
  })
})

describe('the balance (hour-bank 03)', () => {
  const s = (id: string, minutes: number, price: bigint | null = 6000n) => ({ id, seconds: minutes * 60, date: '2026-10-05', priceCents: price })

  it('pure: carried hours first, then the month\'s, then over; a session crossing the limit counts its part beyond', () => {
    const m = bankMonth('2026-10', 10 * 3600, 2 * 3600, [s('a', 60), s('b', 600), s('c', 90)], 15)
    expect(m).toMatchObject({ includedSeconds: 36000, carriedSeconds: 7200, usedSeconds: 750 * 60, expiredSeconds: 0, overSeconds: 30 * 60, remainingSeconds: 0 })
    expect(m.sessions.map(x => [x.id, x.overSeconds, x.overCents])).toEqual([['a', 0, 0n], ['b', 0, 0n], ['c', 1800, 3000n]])
    // Unused included hours carry; unused carried ones expire.
    const quiet = bankMonth('2026-11', 10 * 3600, 2 * 3600, [s('d', 60)], 15)
    expect(quiet).toMatchObject({ usedSeconds: 3600, expiredSeconds: 3600, overSeconds: 0, remainingSeconds: 11 * 3600 })
    expect(unusedIncluded(quiet)).toBe(10 * 3600)
    expect(unusedIncluded(m)).toBe(0)
    // Rounding per session to the increment; over without a price is unknown, never 0.
    const r = bankMonth('2026-12', 0, 0, [s('e', 1, null)], 15)
    expect(r.sessions[0]).toMatchObject({ billedSeconds: 900, overSeconds: 900, overCents: null })
  })

  it('month by month: carried only one month; terms by month; outside the end nothing', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-08', includedMinutes: 600, monthlyFee: '500', reason: 'Inici' }) // 10 h
    await setTerms(w.admin, w.support.id, { validFrom: '2026-10', includedMinutes: 300, monthlyFee: '300', reason: 'Menys' }) // 5 h
    await createHourlyRate(w.admin, w.support.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
    const at = (iso: string, h: number) => createEntry(w.mia, { taskId: w.task.id, startedAt: new Date(iso), endedAt: new Date(new Date(iso).getTime() + h * 3_600_000) })
    await at('2026-08-05T08:00:00Z', 4) // August: 4 of 10 → 6 carry to September
    await at('2026-09-07T08:00:00Z', 1) // September: 1 of the 6 carried → 5 expire; 10 own carry to October
    await at('2026-10-06T08:00:00Z', 16) // October: 10 carried + 5 own → 1 h over
    const ledger = await bankLedger(getDb(), w.support.id, '2026-11')
    expect(ledger.map(m => [m.month, m.includedSeconds / 3600, m.carriedSeconds / 3600, m.usedSeconds / 3600, m.expiredSeconds / 3600, m.overSeconds / 3600, m.remainingSeconds / 3600])).toEqual([
      ['2026-08', 10, 0, 4, 0, 0, 6],
      ['2026-09', 10, 6, 1, 5, 0, 15],
      ['2026-10', 5, 10, 16, 0, 1, 0],
      ['2026-11', 5, 0, 0, 0, 0, 5],
    ])
    await setEnd(w.admin, w.support.id, { endMonth: '2026-10', version: await version(w.admin, w.support.id) })
    expect((await bankLedger(getDb(), w.support.id, '2026-11')).map(m => m.month)).toEqual(['2026-08', '2026-09', '2026-10'])
    const g = await getHourBank(w.admin, w.support.id, new Date('2026-10-20T10:00:00Z'))
    expect(g.months[0]).toMatchObject({ month: '2026-10', overSeconds: 3600, fee: '300.00', overAmount: '60.00', complete: true, closed: false })
    expect(g.months.map(m => m.month)).toEqual(['2026-10', '2026-09', '2026-08'])
  })

  it('the team sees the hours, not the money; the timer says what is left this month', async () => {
    const w = await world()
    const month = new Date().toISOString().slice(0, 7)
    await setTerms(w.admin, w.support.id, { validFrom: month, includedMinutes: 120, monthlyFee: '200', reason: 'Inici' })
    const g = await getHourBank(w.mia, w.support.id)
    expect(g.months[0]).toMatchObject({ remainingSeconds: 7200 })
    expect(g.months[0]).not.toHaveProperty('fee')
    expect(g.months[0]).not.toHaveProperty('overAmount')
    await startTimer(w.mia, w.task.id)
    expect((await getTimer(w.mia)).hourBank).toEqual({ month: expect.any(String), remainingSeconds: 7200, overSeconds: 0 })
    await expectFail(getHourBank(w.mia, (await createProject(w.admin, { areaId: w.area.id, name: 'Web' })).id), 409, 'not_hour_bank')
  })
})

describe('the bank in the month close (hour-bank 04)', () => {
  /** 5 h for 300 € a month from September, over at 60 €/h. */
  async function bank() {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-09', includedMinutes: 300, monthlyFee: '300', reason: 'Contracte' })
    await createHourlyRate(w.admin, w.support.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
    const at = (iso: string, h: number) => createEntry(w.mia, { taskId: w.task.id, startedAt: new Date(iso), endedAt: new Date(new Date(iso).getTime() + h * 3_600_000) })
    return { ...w, at }
  }

  it('the fee even without work; the hours over it as an hours line; the balance frozen with the close', async () => {
    const w = await bank()
    let sep = await groupDetail(w.admin, '2026-09', w.key)
    expect(sep.bank).toEqual([{ project: { id: w.support.id, name: 'Suport' }, fee: '300.00', includedSeconds: 18000, carriedSeconds: 0, usedSeconds: 0, expiredSeconds: 0, overSeconds: 0 }])
    expect(sep).toMatchObject({ total: '300.00', canClose: true })
    sep = await closeGroup(w.admin, { month: '2026-09', ...w.key })
    expect(sep.bank[0]).toMatchObject({ fee: '300.00', includedSeconds: 18000 })
    // October: 5 carried + 5 own; 11 h of work → 1 h over at 60 €.
    await w.at('2026-10-05T08:00:00Z', 11)
    const oct = await groupDetail(w.admin, '2026-10', w.key)
    expect(oct.bank[0]).toMatchObject({ carriedSeconds: 18000, usedSeconds: 39600, overSeconds: 3600 })
    expect(oct.hours.map(h => [h.project.name, h.hourlyAmount, h.billedSeconds, h.amount])).toEqual([['Suport', '60.00', 3600, '60.00']])
    expect(oct.total).toBe('360.00')
    const closed = await closeGroup(w.admin, { month: '2026-10', ...w.key })
    const csv = await closeLinesCsv(w.admin, closed.id!)
    expect(csv).toContain('Suport,hour_bank,"included 5.00 h; carried 5.00 h; used 11.00 h; expired 0.00 h; over 1.00 h",,11.00,,300.00')
    const detail = (await closeDetailCsv(w.admin, closed.id!)).trim().split('\r\n')
    expect(detail[0]).toContain('billed_seconds,hour_bank,hourly_amount_net,amount_net')
    expect(detail[1]!.endsWith('39600,bank+over,60.00,60.00')).toBe(true)
  })

  it('months close in order and reopen in order', async () => {
    const w = await bank()
    await w.at('2026-10-05T08:00:00Z', 1)
    await expectFail(closeGroup(w.admin, { month: '2026-10', ...w.key }), 409, 'previous_month_open')
    const sep = await closeGroup(w.admin, { month: '2026-09', ...w.key })
    await closeGroup(w.admin, { month: '2026-10', ...w.key })
    await expectFail(reopenClose(w.admin, sep.id!, { version: sep.version!, reason: 'x' }), 409, 'next_month_closed')
  })

  it('outside its months the project is billed like an hourly one; the hours over a bank without a price stop the close', async () => {
    const w = await bank()
    await w.at('2026-08-05T08:00:00Z', 2) // before the bank
    const aug = await groupDetail(w.admin, '2026-08', w.key)
    expect(aug.bank).toEqual([])
    expect(aug.hours[0]).toMatchObject({ billedSeconds: 7200, amount: '120.00' })
    const noPrice = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, name: 'Sense preu', status: 'active' })
    await setBilling(w.admin, noPrice.id, { version: noPrice.version, contractType: 'hour_bank' })
    await setTerms(w.admin, noPrice.id, { validFrom: '2026-09', includedMinutes: 60, monthlyFee: '50', reason: 'x' })
    await createEntry(w.mia, { taskId: (await createTask(w.admin, noPrice.id, { title: 'Y' })).id, startedAt: new Date('2026-09-10T08:00:00Z'), endedAt: new Date('2026-09-10T10:00:00Z') })
    const sep = await groupDetail(w.admin, '2026-09', w.key)
    expect(sep.blockers).toContainEqual({ code: 'unpriced', count: 1, projectId: noPrice.id, projectName: 'Sense preu' })
  })
})

describe('notices (hour-bank 05)', () => {
  it('80 % and 100 % of the month to the project owner, once each; nothing below; no amounts', async () => {
    const w = await world()
    await setTerms(w.admin, w.support.id, { validFrom: '2026-10', includedMinutes: 600, monthlyFee: '500', reason: 'Inici' })
    const at = (iso: string, h: number) => createEntry(w.mia, { taskId: w.task.id, startedAt: new Date(iso), endedAt: new Date(new Date(iso).getTime() + h * 3_600_000) })
    const now = new Date('2026-10-20T10:00:00Z')
    await at('2026-10-05T08:00:00Z', 7)
    expect(await runHourBankNotices(now)).toBe(0) // 70 %
    await at('2026-10-06T08:00:00Z', 1)
    expect(await runHourBankNotices(now)).toBe(1) // 80 %
    expect(await runHourBankNotices(now)).toBe(0) // once
    await at('2026-10-07T08:00:00Z', 3)
    expect(await runHourBankNotices(now)).toBe(1) // 110 %: the 100 % one
    const rows = await getDb().select().from(notifications).orderBy(notifications.createdAt)
    expect(rows.map(r => [r.kind, r.userId, r.title])).toEqual([
      ['hour_bank_threshold', w.admin.userId, 'Suport: 80 % · octubre del 2026'],
      ['hour_bank_threshold', w.admin.userId, 'Suport: 100 % · octubre del 2026'],
    ])
  })
})
