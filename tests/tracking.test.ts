// visual-redesign OR-3: the project's «Seguiment» (GET /projects/{id}/tracking) and «Canvia el pressupost»
// (PUT /projects/{id}/budget): free before the first session, a revision with a reason after; amounts only with finance.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, budgetRevisions, internalMemberships, monthCloseFixedAmounts, monthCloses, projectHourlyRates, projects, timeEntries } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import { reviseBudget } from '../server/services/budgets'
import { saveClient } from '../server/services/clients'
import { setCompanyPrice } from '../server/services/prices'
import { createProject } from '../server/services/projects'
import { getSettings } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { changeBudget, getProjectTracking } from '../server/services/tracking'
import { addDays, toZoned } from '../shared/utils/tz'
import { expectFail, makeUser, priceVersion, resetDb } from './helpers'

beforeEach(resetDb)

const DAY = 86_400_000
async function today() { return toZoned(new Date(), (await getSettings()).timezone).date }
async function setup() {
  const admin = await makeUser('admin', 'Admin')
  const ana = await makeUser('member', 'Ana')
  const fin = await makeUser('member', 'Fina')
  await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, fin.userId))
  const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
  for (const u of [admin, ana, fin]) await setAreaMember(admin, area.id, u.userId, true)
  return { admin, ana, fin: await loadActor(fin.userId), area }
}
let cursor = Date.now() - 2 * DAY
async function minutesOn(userId: string, taskId: string, minutes: number, open = false) {
  if (open) {
    await getDb().insert(timeEntries).values({ userId, taskId, startedAt: new Date(Date.now() - minutes * 60_000), endedAt: null, source: 'manual' })
    return
  }
  cursor -= minutes * 60_000 + 60_000
  await getDb().insert(timeEntries).values({ userId, taskId, startedAt: new Date(cursor), endedAt: new Date(cursor + minutes * 60_000), source: 'manual' })
}
const revisions = async (projectId: string) => getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, projectId)).orderBy(budgetRevisions.revision)
const version = async (projectId: string) => (await getDb().select({ v: projects.version }).from(projects).where(eq(projects.id, projectId)))[0]!.v

describe('project tracking (visual-redesign OR-3)', () => {
  it('counts closed and running hours against the budget, by person and week; amounts only with finance (B8)', async () => {
    const { admin, ana, fin, area } = await setup()
    await setCompanyPrice(admin, { hourlyAmount: '55.00', version: await priceVersion() })
    const client = await saveClient(admin, { name: 'Forn' })
    const p = await createProject(fin, { areaId: area.id, name: 'Web', clientId: client.id, contractType: 'hourly', budgetMinutes: 60 * 60, startDate: addDays(await today(), -20) })
    const t = await createTask(ana, p.id, { title: 'Disseny' })
    await minutesOn(ana.userId, t.id, 30 * 60)
    await minutesOn(fin.userId, t.id, 60)
    await minutesOn(ana.userId, t.id, 42, true)

    const forFin = await getProjectTracking(fin, p.id)
    expect(forFin.counter).toMatchObject({ usedMinutes: 31 * 60 + 42, runningMinutes: 42, budgetMinutes: 3600, warnMinutes: 2880, percent: '52.8', level: 'ok' })
    expect(forFin.people).toEqual([
      { userId: ana.userId, name: 'Ana', minutes: 30 * 60 + 42, running: true },
      { userId: fin.userId, name: 'Fina', minutes: 60, running: false },
    ])
    expect(forFin.weeks.at(-1)!.cumulativeMinutes).toBe(31 * 60 + 42)
    expect(forFin.weeks.every((w, i, a) => i === 0 || w.weekStart > a[i - 1]!.weekStart)).toBe(true)
    expect(forFin.hasSessions).toBe(true)
    // 60 h × 55 €/h: the inherited price and the computed amount.
    expect(forFin.money).toMatchObject({ hourlyAmount: '55.00', inheritedFrom: 'company', agreedAmount: '3300.00', accrued: '1705.00', available: null })

    const forAna = await getProjectTracking(ana, p.id)
    expect(forAna.money).toBeNull()
    expect(forAna.history.every(h => !('agreedAmount' in h) && !('reason' in h))).toBe(true)
    expect(JSON.stringify(forAna)).not.toContain('55.00')

    // A company price changed later is offered, never applied.
    await setCompanyPrice(admin, { hourlyAmount: '60.00', version: await priceVersion() })
    expect((await getProjectTracking(fin, p.id)).money).toMatchObject({ hourlyAmount: '55.00', available: { hourlyAmount: '60.00', source: 'company' } })
  })

  it('without a budget: no percent and no level; a project nobody sees is 404', async () => {
    const { admin, ana, area } = await setup()
    const p = await createProject(ana, { areaId: area.id, name: 'Sense' })
    expect((await getProjectTracking(ana, p.id)).counter).toMatchObject({ usedMinutes: 0, budgetMinutes: null, percent: null, level: null, warnMinutes: null })
    const outsider = await makeUser('member', 'Out')
    await expectFail(getProjectTracking(outsider, p.id), 404, 'not_found')
    expect((await getProjectTracking(admin, p.id)).hasSessions).toBe(false)
  })
})

describe('changing the budget (visual-redesign OR-3, B7)', () => {
  it('before any session the revision in force is corrected; the same budget writes nothing; per hores the amount is hours × price', async () => {
    const { fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60 })
    let v = await version(p.id)
    const same = await changeBudget(fin, p.id, { version: v, budgetMinutes: 50 * 60 })
    expect(same).toEqual({ unchanged: true, revision: 1, version: v })

    const r = await changeBudget(fin, p.id, { version: v, budgetMinutes: 60 * 60, hourlyAmount: '55.00' })
    expect(r).toMatchObject({ unchanged: false, revision: 1, version: v + 1 })
    expect((await revisions(p.id)).map(x => [x.revision, x.budgetMinutes, x.agreedAmount])).toEqual([[1, 3600, '3300.00']])
    const prices = await getDb().select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, p.id))
    expect(prices.map(x => [x.hourlyAmount, x.validTo])).toEqual([['55.00', null]])
    await expectFail(changeBudget(fin, p.id, { version: v, budgetMinutes: 10 }), 409, 'stale')
    v = await version(p.id)
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, p.id))
    expect(audits.map(a => a.action)).toContain('budget.update')
  })

  it('with sessions: a reason is required and it makes revision N+1; the new price runs from today', async () => {
    const { ana, fin, area } = await setup()
    const d = await today()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60, startDate: addDays(d, -30) })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 120)
    const v = await version(p.id)
    await expectFail(changeBudget(fin, p.id, { version: v, budgetMinutes: 60 * 60 }), 400, 'reason_required')
    await expectFail(changeBudget(fin, p.id, { version: v, budgetMinutes: 60 * 60, reason: '   ' }), 400, 'reason_required')
    const r = await changeBudget(fin, p.id, { version: v, budgetMinutes: 60 * 60, hourlyAmount: '50.00', reason: 'Ampliació de l\'abast' })
    expect(r).toMatchObject({ unchanged: false, revision: 2 })
    const revs = await revisions(p.id)
    expect(revs.map(x => [x.revision, x.budgetMinutes, x.agreedAmount, x.reason])).toEqual([[1, 3000, null, 'initial'], [2, 3600, '3000.00', 'Ampliació de l\'abast']])
    const prices = await getDb().select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, p.id)).orderBy(projectHourlyRates.validFrom)
    expect(prices.map(x => [x.hourlyAmount, x.validFrom, x.validTo])).toEqual([['48.00', addDays(d, -30), addDays(d, -1)], ['50.00', d, null]])
    // The tracking history: with finance every revision with its reason; without, no amounts.
    const fin2 = (await getProjectTracking(fin, p.id)).history
    expect(fin2.map(h => [h.revision, h.current, h.reason])).toEqual([[1, false, null], [2, true, 'Ampliació de l\'abast']])
  })

  it('without finance a revision with the same hours folds into the newest; switching to preu tancat keeps the amount sent', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60 })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '52.00', reason: 'Preu nou' })
    expect((await getProjectTracking(ana, p.id)).history.map(h => [h.revision, h.budgetMinutes, h.current])).toEqual([[2, 3000, true]])
    expect((await getProjectTracking(fin, p.id)).history).toHaveLength(2)

    const r = await changeBudget(fin, p.id, { version: await version(p.id), mode: 'fixed_price', budgetMinutes: 40 * 60, agreedAmount: '2000.00', reason: 'Tancat' })
    expect(r.revision).toBe(3)
    const [row] = await getDb().select({ contractType: projects.contractType }).from(projects).where(eq(projects.id, p.id))
    expect(row!.contractType).toBe('fixed_price')
    expect((await revisions(p.id)).at(-1)).toMatchObject({ budgetMinutes: 2400, agreedAmount: '2000.00' })
  })

  it('the same amount written differently («48», «48.0», «48.00») is no change', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60 })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    const v = await version(p.id)
    for (const hourlyAmount of ['48', '48.0', '48.00']) expect(await changeBudget(fin, p.id, { version: v, budgetMinutes: 50 * 60, hourlyAmount })).toMatchObject({ unchanged: true })
    const fixed = await createProject(fin, { areaId: area.id, name: 'Tancat', budgetMinutes: 600, agreedAmount: '2000.00' })
    expect(await changeBudget(fin, fixed.id, { version: await version(fixed.id), budgetMinutes: 600, agreedAmount: '2000' })).toMatchObject({ unchanged: true })
  })

  it('each revision keeps the price it was made with, even with two changes the same day', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60, startDate: addDays(await today(), -30) })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '50.00', reason: 'Preu nou' })
    await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '55.00', reason: 'Correcció' })
    expect((await getProjectTracking(fin, p.id)).history.map(h => [h.revision, h.hourlyAmount])).toEqual([[1, '48.00'], [2, '50.00'], [3, '55.00']])
  })

  it('the initial revision keeps its price when the price changes the day the project starts', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60, startDate: await today() })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '55.00', reason: 'Preu nou' })
    expect((await getProjectTracking(fin, p.id)).history.map(h => [h.revision, h.hourlyAmount])).toEqual([[1, '48.00'], [2, '55.00']])
  })

  it('a revision made without a price never shows a price set later; the older endpoint keeps the price too', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', budgetMinutes: 50 * 60, startDate: await today() })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '50.00', reason: 'Preu' })
    await reviseBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 60 * 60, reason: 'Més hores' })
    expect((await getProjectTracking(fin, p.id)).history.map(h => [h.revision, h.hourlyAmount])).toEqual([[1, null], [2, '50.00'], [3, '50.00']])
  })

  it('switching the contract type is refused with a closed month that holds a monthly amount, even without sessions', async () => {
    const { fin, area } = await setup()
    const d = await today()
    const client = await saveClient(fin, { name: 'Forn' })
    const p = await createProject(fin, { areaId: area.id, name: 'Tancat', clientId: client.id, budgetMinutes: 600, agreedAmount: '2000.00' })
    await getDb().insert(monthCloseFixedAmounts).values({ projectId: p.id, month: d.slice(0, 7), amount: '500.00', reason: 'Quota', updatedBy: fin.userId })
    await getDb().insert(monthCloses).values({
      month: d.slice(0, 7), clientId: client.id, currency: 'EUR', startsAt: new Date(Date.now() - 40 * DAY), endsAt: new Date(Date.now() + 40 * DAY),
      timezone: 'Europe/Andorra', total: '500.00', closedBy: fin.userId,
    })
    await expectFail(changeBudget(fin, p.id, { version: await version(p.id), mode: 'hourly', budgetMinutes: 600 }), 409, 'period_locked')
  })

  it('a project edit racing the budget change: exactly one wins, the other gets 409 stale', async () => {
    const { fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60 })
    const v = await version(p.id)
    const results = await Promise.allSettled([
      changeBudget(fin, p.id, { version: v, budgetMinutes: 60 * 60 }),
      reviseBudget(fin, p.id, { version: v, budgetMinutes: 70 * 60, reason: 'Altra pestanya' }),
    ])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const [failed] = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    expect(failed!.reason).toMatchObject({ statusCode: 409, data: { code: 'stale' } })
    expect(await version(p.id)).toBe(v + 1)
  })

  it('a price change never reaches into a closed month (409 period_locked)', async () => {
    const { ana, fin, area } = await setup()
    const d = await today()
    const client = await saveClient(fin, { name: 'Forn' })
    const p = await createProject(fin, { areaId: area.id, name: 'Web', clientId: client.id, contractType: 'hourly', hourlyAmount: '48.00', budgetMinutes: 50 * 60, startDate: addDays(d, -40) })
    const t = await createTask(ana, p.id, { title: 'A' })
    await minutesOn(ana.userId, t.id, 60)
    await getDb().insert(monthCloses).values({
      month: d.slice(0, 7), clientId: client.id, currency: 'EUR', startsAt: new Date(Date.now() - 40 * DAY), endsAt: new Date(Date.now() + 40 * DAY),
      timezone: 'Europe/Andorra', total: '0', closedBy: fin.userId,
    })
    await expectFail(changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 50 * 60, hourlyAmount: '55.00', reason: 'Preu nou' }), 409, 'period_locked')
    expect((await getDb().select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, p.id))).map(r => r.hourlyAmount)).toEqual(['48.00'])
    // Only the hours: no price is touched, so it goes through.
    expect(await changeBudget(fin, p.id, { version: await version(p.id), budgetMinutes: 60 * 60, reason: 'Més hores' })).toMatchObject({ unchanged: false, revision: 2 })
  })

  it('finance only: anyone else gets 403; an hour bank cannot switch mode', async () => {
    const { ana, fin, area } = await setup()
    const p = await createProject(fin, { areaId: area.id, name: 'Web', budgetMinutes: 600 })
    await expectFail(changeBudget(ana, p.id, { version: await version(p.id), budgetMinutes: 700 }), 403, 'finance_forbidden')
    const bank = await createProject(fin, { areaId: area.id, name: 'Bossa', contractType: 'hour_bank' })
    await expectFail(changeBudget(fin, bank.id, { version: await version(bank.id), mode: 'hourly', budgetMinutes: 600 }), 409, 'not_hourly')
  })
})
