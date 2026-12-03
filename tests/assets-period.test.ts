// v0.28.0 accounting-assets OR-6: the closed period protects depreciation too (behaviour 4). With a company's
// `expenses_closed_until` set, nothing that would change a closed month's quota goes through (409 period_closed with
// `closedUntil`): creating (by hand or from an expense, and converting an expense dated in the closed period), archiving, restoring or changing a fiscal field of an asset whose
// depreciation in Whitespring starts on or before the date (before or after the change), a revision from a month that
// starts on or before it, a disposal (or undoing it) dated on or before it, and a new proration while any asset
// depreciates in it. Name, category, person, serial number, location, notes and the investment-good fields always
// change. A close and an asset write serialise on the company row.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { internalMemberships, legalEntities } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { setAssetSettings } from '../server/services/accounting/asset-settings'
import { archiveAsset, createAsset, disposeAsset, getAsset, restoreAsset, reviseAsset, undisposeAsset, updateAsset } from '../server/services/accounting/assets'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { createExpense } from '../server/services/accounting/expenses'
import { setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createTaxRate } from '../server/services/accounting/taxes'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z')) // «today» is 2026-12-03 in Andorra
})
afterEach(() => { vi.useRealTimers() })

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await makeUser('member', 'Comptable')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, accountant.userId))
  const anna = await makeUser('member', 'Anna')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48 })
  const mobles = await createAssetCategory(admin, { name: 'Mobiliari', defaultLifeMonths: 120 })
  return { admin, accountant: await loadActor(accountant.userId), anna, minerva, equips, mobles }
}
type World = Awaited<ReturnType<typeof world>>

const asset = (w: World, over: Record<string, unknown> = {}) => createAsset(w.accountant, routes.createAsset.body.parse({
  legalEntityId: w.minerva.id, name: 'Portàtil', categoryId: w.equips.id, acquiredOn: '2026-06-01', cost: '1200', ...over,
}))
const close = (w: World, closedUntil: string | null, legalEntityId = w.minerva.id) => setExpensesPeriod(w.admin, legalEntityId, { closedUntil, reason: 'Tercer trimestre presentat' })
/** 409 period_closed with the closed date. */
async function closed(p: Promise<unknown>, closedUntil = '2026-09-30') {
  const err = await p.then(() => null, (e: unknown) => e as { statusCode?: number, data?: Record<string, unknown> })
  expect(err, 'expected the call to fail').not.toBeNull()
  expect([err!.statusCode, err!.data]).toEqual([409, { code: 'period_closed', closedUntil }])
}

describe('creating', () => {
  it('by hand: refused when depreciation starts on or before the closed date; an asset already in use counts from the day after its opening', async () => {
    const w = await world()
    await close(w, '2026-09-30')
    await closed(asset(w, { acquiredOn: '2026-09-30' }))
    await closed(asset(w, { acquiredOn: '2026-08-01', inServiceOn: '2026-09-30' }))
    await closed(asset(w, { acquiredOn: '2024-01-01', opening: { accumulated: '100', asOf: '2026-08-31' } }))
    expect((await asset(w, { acquiredOn: '2026-08-01', inServiceOn: '2026-10-01' })).inventoryNumber).toBe('A-0001')
    expect((await asset(w, { acquiredOn: '2024-01-01', opening: { accumulated: '100', asOf: '2026-09-30' } })).schedule[0]!.month).toBe('2026-10')
  })

  it('from an expense: refused when the expense is dated on or before the closed date, even with a later start of use', async () => {
    const w = await world()
    const vat = await createTaxRate(w.admin, w.minerva.id, { name: 'IGI 4,5', percent: '4.5' })
    const hardware = await createExpenseCategory(w.admin, { name: 'Maquinari' })
    const expense = (issueDate: string) => createExpense(w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, categoryId: hardware.id, documentKind: 'full', documentNumber: `F-${issueDate}`, issueDate, lines: [{ base: '1200', taxRateId: vat.id }],
    }))
    const inside = await expense('2026-09-15')
    const after = await expense('2026-10-05')
    await close(w, '2026-09-30')
    const rows = (extra: Record<string, unknown>) => routes.convertExpenseToAssets.body.parse({ assets: [{ name: 'Portàtil', categoryId: w.equips.id, ...extra }] })
    // Its cost would move from the closed period's costs to its investments.
    await closed(convertExpenseToAssets(w.accountant, inside.id, rows({})))
    await closed(convertExpenseToAssets(w.accountant, inside.id, rows({ inServiceOn: '2026-10-01' })))
    // An expense after the closed date converts.
    const r = await convertExpenseToAssets(w.accountant, after.id, rows({}))
    expect(r.assets.map(a => [a.acquiredOn, a.inServiceOn])).toEqual([['2026-10-05', '2026-10-05']])
    // Opened again, the earlier one converts too.
    await close(w, null)
    expect((await convertExpenseToAssets(w.accountant, inside.id, rows({ inServiceOn: '2026-10-01' }))).assets).toHaveLength(1)
  })
})

describe('editing, archiving and restoring', () => {
  it('fiscal fields are locked when the start is in the closed period, before or after the change; the rest always change', async () => {
    const w = await world()
    const inside = await asset(w) // starts 2026-06-01
    const after = await asset(w, { acquiredOn: '2026-10-15' })
    await close(w, '2026-09-30')
    for (const patch of [{ cost: '1000' }, { residualValue: '100' }, { lifeMonths: 36 }, { acquiredOn: '2026-05-01' }, { inServiceOn: '2026-11-01' }, { opening: { accumulated: '100', asOf: '2026-10-31' } }]) {
      await closed(updateAsset(w.accountant, inside.id, { ...patch, version: inside.version }))
    }
    // Moving an open one into it is refused too.
    await closed(updateAsset(w.accountant, after.id, { inServiceOn: '2026-09-30', version: after.version }))
    // Within the open period, fine.
    const moved = await updateAsset(w.accountant, after.id, { inServiceOn: '2026-11-02', cost: '1300', version: after.version })
    expect([moved.inServiceOn, moved.cost]).toEqual(['2026-11-02', '1300.00'])
    // Non-fiscal fields, and the same fiscal values sent again, change in the closed period.
    const named = await updateAsset(w.accountant, inside.id, {
      name: 'Portàtil Anna', categoryId: w.mobles.id, assignedUserId: w.anna.userId, serialNumber: 'C02', location: 'Oficina', notes: 'Funda',
      investmentGood: true, regularizationUntil: '2030-12-31', cost: '1200', inServiceOn: '2026-06-01', version: inside.version,
    })
    expect(named).toMatchObject({ name: 'Portàtil Anna', category: { id: w.mobles.id }, assignedUser: { id: w.anna.userId }, serialNumber: 'C02', location: 'Oficina', notes: 'Funda', investmentGood: true, schedule: inside.schedule, periodClosedUntil: '2026-09-30' })
  })

  it('archiving and restoring are refused when the start is in the closed period', async () => {
    const w = await world()
    const inside = await asset(w)
    const later = await asset(w, { acquiredOn: '2026-11-01' })
    const archived = await archiveAsset(w.accountant, later.id, { reason: 'Error', version: later.version })
    await close(w, '2026-09-30')
    await closed(archiveAsset(w.accountant, inside.id, { reason: 'Error', version: inside.version }))
    const back = await restoreAsset(w.accountant, later.id, { version: archived.version })
    const again = await archiveAsset(w.accountant, later.id, { reason: 'Error', version: back.version })
    await close(w, '2026-11-30')
    await closed(restoreAsset(w.accountant, later.id, { version: again.version }), '2026-11-30')
    await close(w, null)
    expect((await restoreAsset(w.accountant, later.id, { version: again.version })).status).toBe('active')
  })

  it('made from an expense dated in the closed period: archiving, restoring or changing its cost is refused even when depreciation starts later (nasty judge r1)', async () => {
    const w = await world()
    const vat = await createTaxRate(w.admin, w.minerva.id, { name: 'IGI 4,5', percent: '4.5' })
    const hardware = await createExpenseCategory(w.admin, { name: 'Maquinari' })
    const e = await createExpense(w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, categoryId: hardware.id, documentKind: 'full', documentNumber: 'F-1', issueDate: '2026-09-15', lines: [{ base: '2400', taxRateId: vat.id }],
    }))
    const { assets: [kept, gone] } = await convertExpenseToAssets(w.accountant, e.id, routes.convertExpenseToAssets.body.parse({
      assets: [{ name: 'Portàtil', categoryId: w.equips.id, cost: '1200', inServiceOn: '2026-10-01' }, { name: 'Pantalla', categoryId: w.equips.id, cost: '1000', inServiceOn: '2026-10-01' }],
    }))
    const archived = await archiveAsset(w.accountant, gone!.id, { reason: 'Error', version: gone!.version })
    await close(w, '2026-09-30')
    // Each would move part of September's investments to its costs (or back).
    await closed(archiveAsset(w.accountant, kept!.id, { reason: 'Error', version: kept!.version }))
    await closed(restoreAsset(w.accountant, gone!.id, { version: archived.version }))
    await closed(updateAsset(w.accountant, kept!.id, { cost: '1000', version: kept!.version }))
    // What does not touch the cost still changes: its depreciation starts in the open period.
    const edited = await updateAsset(w.accountant, kept!.id, { lifeMonths: 36, name: 'Portàtil Anna', version: kept!.version })
    expect([edited.lifeMonths, edited.name, edited.cost]).toEqual([36, 'Portàtil Anna', '1200.00'])
    await close(w, null)
    expect((await updateAsset(w.accountant, kept!.id, { cost: '1100', version: edited.version })).cost).toBe('1100.00')
  })
})

describe('revisions and disposal', () => {
  it('a revision from a month that starts on or before the closed date is refused; from the month after, fine', async () => {
    const w = await world()
    const a = await asset(w)
    await close(w, '2026-09-30')
    await closed(reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-09', lifeMonths: 36, reason: 'x', version: a.version })))
    const r = await reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-10', lifeMonths: 36, reason: 'x', version: a.version }))
    expect(r.schedule.slice(0, 4)).toEqual(a.schedule.slice(0, 4))
    // Mid-month dates close the whole of that month for a revision.
    await close(w, '2026-11-15', w.minerva.id)
    await closed(reviseAsset(w.accountant, a.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-11', residualValue: '100', reason: 'x', version: r.version })), '2026-11-15')
  })

  it('a disposal dated on or before the closed date, or undoing one, is refused', async () => {
    const w = await world()
    const a = await asset(w)
    const old = await asset(w)
    const before = await disposeAsset(w.accountant, old.id, routes.disposeAsset.body.parse({ disposedOn: '2026-08-31', kind: 'scrap', version: old.version }))
    await close(w, '2026-09-30')
    await closed(disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2026-09-30', kind: 'scrap', version: a.version })))
    await closed(undisposeAsset(w.accountant, old.id, { version: before.version }))
    const d = await disposeAsset(w.accountant, a.id, routes.disposeAsset.body.parse({ disposedOn: '2026-10-01', kind: 'scrap', version: a.version }))
    expect(d.status).toBe('disposed')
    expect((await undisposeAsset(w.accountant, a.id, { version: d.version })).status).toBe('active')
  })
})

describe('the company', () => {
  it('a new proration is refused while an asset depreciates in the closed period; the threshold still changes', async () => {
    const w = await world()
    const inside = await asset(w)
    const opening = await asset(w, { acquiredOn: '2024-01-01', opening: { accumulated: '100', asOf: '2026-09-30' } })
    await close(w, '2026-09-30')
    await closed(setAssetSettings(w.admin, w.minerva.id, { proration: 'whole_month', suggestThreshold: null }))
    expect((await setAssetSettings(w.admin, w.minerva.id, { proration: 'daily', suggestThreshold: '500' })).suggestThreshold).toBe('500.00')
    // Archived, it no longer depreciates; an asset already in use only from the day after its opening.
    await close(w, null)
    await archiveAsset(w.accountant, inside.id, { reason: 'Error', version: inside.version })
    await close(w, '2026-09-30')
    expect((await setAssetSettings(w.admin, w.minerva.id, { proration: 'whole_month', suggestThreshold: null })).proration).toBe('whole_month')
    expect((await getAsset(w.accountant, opening.id)).proration).toBe('whole_month')
  })

  it('its currency is fixed once it has an asset, archived included (409 currency_in_use; nasty judge r1)', async () => {
    const w = await world()
    const base = { name: 'Minerva', country: 'AD' }
    const a = await asset(w)
    await expectFail(saveLegalEntity(w.admin, { ...base, currency: 'USD' }, w.minerva.id), 409, 'currency_in_use')
    await archiveAsset(w.accountant, a.id, { reason: 'Error', version: a.version })
    await expectFail(saveLegalEntity(w.admin, { ...base, currency: 'USD' }, w.minerva.id), 409, 'currency_in_use')
    expect((await getAsset(w.accountant, a.id)).currency).toBe('EUR')
  })

  it('other companies are not affected; the asset says the closed date', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    await close(w, '2026-09-30')
    const a = await asset(w, { legalEntityId: other.id })
    expect(a.periodClosedUntil).toBeNull()
    expect((await updateAsset(w.accountant, a.id, { cost: '1000', version: a.version })).cost).toBe('1000.00')
    expect((await asset(w, { acquiredOn: '2026-10-01' })).periodClosedUntil).toBe('2026-09-30')
  })

  it('a close and an asset write do not cross: a write that comes while the company row is being closed waits and sees the new date', async () => {
    const w = await world()
    const a = await asset(w)
    let release!: () => void
    const held = new Promise<void>((r) => { release = r })
    let locked!: () => void
    const isLocked = new Promise<void>((r) => { locked = r })
    // A close in progress: the company row held FOR UPDATE, the date moved but not committed yet.
    const closing = getDb().transaction(async (tx) => {
      await tx.select().from(legalEntities).where(eq(legalEntities.id, w.minerva.id)).for('update')
      await tx.update(legalEntities).set({ expensesClosedUntil: '2026-09-30' }).where(eq(legalEntities.id, w.minerva.id))
      locked()
      await held
    })
    await isLocked
    let settled = false
    const edit = updateAsset(w.accountant, a.id, { cost: '1000', version: a.version }).finally(() => { settled = true })
    const outcome = edit.then(() => null, e => e as { data?: { code?: string } })
    await new Promise(r => setTimeout(r, 300))
    expect(settled).toBe(false)
    release()
    await closing
    expect((await outcome)?.data?.code).toBe('period_closed')
    expect((await getAsset(w.accountant, a.id)).cost).toBe('1200.00')
  })
})
