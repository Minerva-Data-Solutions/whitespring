// v0.28.0 accounting-assets OR-4: an expense becomes one or more assets (behaviours 3 and 6). Its assets never add up
// to more than its cost — two conversions at once neither —, never from an expense that is to confirm, archived,
// incomplete or charged to a project; afterwards the expense takes no project, is not archived and does not drop below
// what became assets (also when an asset's cost is raised or an archived one restored). The expense says which assets
// it has, how much is capitalized and whether converting it is suggested. The expense summary leaves the capitalized
// part out of the costs, adds it up as an investment and adds the period's depreciation per asset category.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { setAssetSettings } from '../server/services/accounting/asset-settings'
import { archiveAsset, createAsset, getAsset, listAssets, restoreAsset, updateAsset } from '../server/services/accounting/assets'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { expenseSummary } from '../server/services/accounting/expense-exports'
import { archiveExpense, createExpense, getExpense, insertExpense, listExpenses, restoreExpense, updateExpense } from '../server/services/accounting/expenses'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createProject } from '../server/services/projects'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const anna = await makeUser('member', 'Anna')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const vat = await createTaxRate(admin, minerva.id, { name: 'IGI 4,5', percent: '4.5' })
  const hardware = await createExpenseCategory(admin, { name: 'Maquinari' })
  const services = await createExpenseCategory(admin, { name: 'Serveis' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48 })
  const mobles = await createAssetCategory(admin, { name: 'Mobiliari', defaultLifeMonths: 120 })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, accountant.userId, true)
  const acme = await saveClient(admin, { name: 'Acme' })
  const web = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'Web', status: 'active', currency: 'EUR' })
  return { admin, accountant, anna, minerva, vat, hardware, services, equips, mobles, web }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
/** A full invoice of «Maquinari» on 2026-10-01: its tax is deductible, so its cost is the base. */
const expense = (w: World, base = '3600', extra: Record<string, unknown> = {}) => createExpense(w.accountant, routes.createExpense.body.parse({
  legalEntityId: w.minerva.id, categoryId: w.hardware.id, documentKind: 'full', documentNumber: `F-${++n}`, issueDate: '2026-10-01',
  lines: [{ base, taxRateId: w.vat.id }], ...extra,
}))
const rows = (w: World, list: Record<string, unknown>[]) => routes.convertExpenseToAssets.body.parse({ assets: list.map(r => ({ name: 'Portàtil', categoryId: w.equips.id, ...r })) })
/** expectFail, and the error's data too. */
async function failsWith(p: Promise<unknown>, status: number, code: string, data: Record<string, unknown>) {
  const err = await p.then(() => null, (e: unknown) => e as { statusCode?: number, data?: Record<string, unknown> })
  expect(err, 'expected the call to fail').not.toBeNull()
  expect([err!.statusCode, err!.data]).toEqual([status, { code, ...data }])
}
const convert = (w: World, expenseId: string, list: Record<string, unknown>[], key?: string, actor: Actor = w.accountant) => convertExpenseToAssets(actor, expenseId, rows(w, list), key)

describe('converting an expense', () => {
  it('three laptops: three assets of the company, numbered in order, acquired on the document date and linked both ways', async () => {
    const w = await world()
    const e = await expense(w)
    expect([e.cost, e.assets, e.capitalizedCost, e.assetSuggested]).toEqual(['3600.00', [], '0.00', false])
    const r = await convert(w, e.id, [
      { name: 'Portàtil 1', cost: '1200', assignedUserId: w.anna.userId, serialNumber: 'S1' },
      { name: 'Portàtil 2', cost: '1200', inServiceOn: '2026-10-15' },
      { name: 'Portàtil 3', cost: '1200', lifeMonths: 36, location: 'Oficina' },
    ])
    expect(r.assets.map(a => [a.inventoryNumber, a.name, a.cost, a.acquiredOn, a.inServiceOn, a.lifeMonths, a.legalEntity.id, a.expense?.id])).toEqual([
      ['A-0001', 'Portàtil 1', '1200.00', '2026-10-01', '2026-10-01', 48, w.minerva.id, e.id],
      ['A-0002', 'Portàtil 2', '1200.00', '2026-10-01', '2026-10-15', 48, w.minerva.id, e.id],
      ['A-0003', 'Portàtil 3', '1200.00', '2026-10-01', '2026-10-01', 36, w.minerva.id, e.id],
    ])
    expect(r.assets[0]).toMatchObject({ monthlyQuota: '25.00', assignedUser: { id: w.anna.userId, name: 'Anna' }, serialNumber: 'S1', warnings: [] })
    expect(r.assets[0]!.expense).toEqual({ id: e.id, registerNumber: e.registerNumber, issueDate: '2026-10-01', supplierName: null })
    expect(r.expense).toMatchObject({ id: e.id, capitalizedCost: '3600.00', assetSuggested: false, version: e.version })
    expect(r.expense.assets.map(a => a.inventoryNumber)).toEqual(['A-0001', 'A-0002', 'A-0003'])
    expect(await getExpense(w.accountant, e.id)).toEqual(r.expense)
    expect((await listAssets(w.accountant, { expenseId: e.id })).items).toHaveLength(3)
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'asset.create'))
    expect(audits.map(a => (a.changes as { origin: string }).origin)).toEqual(['expense', 'expense', 'expense'])
    // The list filter.
    const other = await expense(w, '50')
    expect((await listExpenses(w.accountant, { capitalized: true })).items.map(i => i.id)).toEqual([e.id])
    expect((await listExpenses(w.accountant, { capitalized: false })).items.map(i => i.id)).toEqual([other.id])
  })

  it('one row without a cost takes what is left; several need one each; never more than the expense\'s cost', async () => {
    const w = await world()
    const e = await expense(w, '1000')
    await expectFail(convert(w, e.id, [{ cost: '600' }, {}]), 400, 'asset_cost_required')
    await failsWith(convert(w, e.id, [{ cost: '600' }, { cost: '400.01' }]), 409, 'asset_cost_exceeds_expense', { available: '1000.00' })
    await convert(w, e.id, [{ cost: '600' }])
    const rest = await convert(w, e.id, [{ name: 'Pantalla' }])
    expect([rest.assets[0]!.cost, rest.assets[0]!.inventoryNumber, rest.expense.capitalizedCost]).toEqual(['400.00', 'A-0002', '1000.00'])
    await failsWith(convert(w, e.id, [{}]), 409, 'asset_cost_exceeds_expense', { available: '0.00' })
    await failsWith(convert(w, e.id, [{ cost: '0.01' }]), 409, 'asset_cost_exceeds_expense', { available: '0.00' })
    // An archived asset does not count: its part is available again.
    await archiveAsset(w.accountant, rest.assets[0]!.id, { reason: 'Error', version: rest.assets[0]!.version })
    expect((await convert(w, e.id, [{}])).assets[0]).toMatchObject({ cost: '400.00', inventoryNumber: 'A-0003' })
    for (const bad of [{ assets: [] }, { assets: Array.from({ length: 21 }, () => ({ name: 'x', categoryId: w.equips.id, cost: '1' })) }, { assets: [{ name: 'x', categoryId: w.equips.id, cost: '0' }] }]) {
      expect(routes.convertExpenseToAssets.body.safeParse(bad).success).toBe(false)
    }
  })

  it('two conversions at once never pass the expense\'s cost', async () => {
    const w = await world()
    const e = await expense(w, '1000')
    const results = await Promise.allSettled(Array.from({ length: 4 }, (_, i) => convert(w, e.id, [{ name: `P${i}`, cost: '400' }])))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(2)
    for (const r of results.filter(r => r.status === 'rejected')) {
      expect((r as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409, data: { code: 'asset_cost_exceeds_expense', available: '200.00' } })
    }
    expect((await getExpense(w.accountant, e.id)).capitalizedCost).toBe('800.00')
  })

  it('an idempotent retry makes nothing new', async () => {
    const w = await world()
    const e = await expense(w, '1000')
    const once = await convert(w, e.id, [{ cost: '500' }], 'k-1')
    const again = await convert(w, e.id, [{ cost: '500' }], 'k-1')
    expect(again.assets.map(a => a.id)).toEqual(once.assets.map(a => a.id))
    expect((await getExpense(w.accountant, e.id)).capitalizedCost).toBe('500.00')
  })

  it('only a recorded, active, complete expense without a project; with the accounting flag (agents too, directly)', async () => {
    const w = await world()
    const toConfirm = await getDb().transaction(tx => insertExpense(tx, w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, categoryId: w.hardware.id, documentKind: 'full', issueDate: '2026-10-01', lines: [{ base: '1000' }],
    }), { status: 'to_confirm' }))
    await expectFail(convert(w, toConfirm.id, [{}]), 409, 'expense_not_recorded')
    const archived = await expense(w, '1000')
    await archiveExpense(w.accountant, archived.id, { reason: 'Error', version: archived.version })
    await expectFail(convert(w, archived.id, [{}]), 409, 'expense_archived')
    const incomplete = await expense(w, '1000', { currency: 'USD' })
    await expectFail(convert(w, incomplete.id, [{}]), 409, 'expense_incomplete')
    const project = await expense(w, '1000', { projectId: w.web.id })
    await expectFail(convert(w, project.id, [{}]), 409, 'expense_has_project')
    await expectFail(convert(w, '00000000-0000-4000-8000-000000000000', [{}]), 404, 'not_found')
    const e = await expense(w, '1000')
    await expectFail(convert(w, e.id, [{ assignedUserId: 'nobody' }]), 400, 'invalid_user')
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    await expectFail(convert(w, e.id, [{}], undefined, finance), 403, 'accounting_forbidden')
    // An agent with the flag converts directly: no approval, nothing destructive to confirm.
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' }
    expect(() => authorize(routes.convertExpenseToAssets, agent)).not.toThrow()
    expect([routes.convertExpenseToAssets.approval, routes.convertExpenseToAssets.confirm]).toEqual([undefined, undefined])
    expect((await convert(w, e.id, [{}], undefined, agent)).assets[0]!.createdBy).toBe(agent.userId)
  })
})

describe('afterwards', () => {
  it('the expense takes no project, is not archived and does not drop below its assets (nor becomes unknown)', async () => {
    const w = await world()
    const e = await expense(w, '1000')
    const { assets: [a] } = await convert(w, e.id, [{ cost: '800' }])
    await expectFail(updateExpense(w.accountant, e.id, { projectId: w.web.id, version: e.version }), 409, 'expense_has_assets')
    await expectFail(archiveExpense(w.accountant, e.id, { reason: 'x', version: e.version }), 409, 'expense_has_assets')
    await failsWith(updateExpense(w.accountant, e.id, { lines: [{ base: '799.99', regime: 'normal', taxRateId: w.vat.id }], version: e.version }), 409, 'asset_cost_exceeds_expense', { capitalizedCost: '800.00' })
    await expectFail(updateExpense(w.accountant, e.id, { currency: 'USD', version: e.version }), 409, 'asset_cost_exceeds_expense')
    // Down to exactly what became assets, and the rest of the expense, still change.
    const ok = await updateExpense(w.accountant, e.id, { lines: [{ base: '800', regime: 'normal', taxRateId: w.vat.id }], notes: 'Tres portàtils', version: e.version })
    expect([ok.cost, ok.capitalizedCost]).toEqual(['800.00', '800.00'])
    // Once its asset is archived, all of that is possible again.
    await archiveAsset(w.accountant, a!.id, { reason: 'Error', version: a!.version })
    const withProject = await updateExpense(w.accountant, e.id, { projectId: w.web.id, version: ok.version })
    expect(withProject).toMatchObject({ assets: [], capitalizedCost: '0.00', project: { id: w.web.id } })
  })

  it('raising an asset\'s cost or restoring one must still fit in the expense', async () => {
    const w = await world()
    const e = await expense(w, '1000')
    const { assets: [a, b] } = await convert(w, e.id, [{ name: 'A', cost: '600' }, { name: 'B', cost: '400' }])
    await failsWith(updateAsset(w.accountant, a!.id, { cost: '600.01', version: a!.version }), 409, 'asset_cost_exceeds_expense', { available: '600.00' })
    const lower = await updateAsset(w.accountant, a!.id, { cost: '500', version: a!.version })
    const higher = await updateAsset(w.accountant, a!.id, { cost: '600', version: lower.version })
    expect(higher.cost).toBe('600.00')
    // Archived, its part goes to another asset; then it cannot come back.
    const gone = await archiveAsset(w.accountant, b!.id, { reason: 'Error', version: b!.version })
    const { assets: [c] } = await convert(w, e.id, [{ name: 'C', cost: '100' }])
    await failsWith(restoreAsset(w.accountant, b!.id, { version: gone.version }), 409, 'asset_cost_exceeds_expense', { available: '300.00' })
    await archiveAsset(w.accountant, c!.id, { reason: 'Error', version: c!.version })
    expect((await restoreAsset(w.accountant, b!.id, { version: gone.version })).archivedAt).toBeNull()
    // Nor into an expense that took a project or was archived meanwhile.
    const b2 = await getAsset(w.accountant, b!.id)
    const a2 = await getAsset(w.accountant, a!.id)
    const b3 = await archiveAsset(w.accountant, b2.id, { reason: 'x', version: b2.version })
    const a3 = await archiveAsset(w.accountant, a2.id, { reason: 'x', version: a2.version })
    const cur = await getExpense(w.accountant, e.id)
    const charged = await updateExpense(w.accountant, e.id, { projectId: w.web.id, version: cur.version })
    await expectFail(restoreAsset(w.accountant, b3.id, { version: b3.version }), 409, 'expense_has_project')
    const free = await updateExpense(w.accountant, e.id, { projectId: null, version: charged.version })
    const archived = await archiveExpense(w.accountant, e.id, { reason: 'x', version: free.version })
    await expectFail(restoreAsset(w.accountant, a3.id, { version: a3.version }), 409, 'expense_archived')
    await restoreExpense(w.accountant, e.id, { version: archived.version })
    expect((await restoreAsset(w.accountant, a3.id, { version: a3.version })).archivedAt).toBeNull()
  })
})

describe('the suggestion', () => {
  it('a recorded, complete, active expense without a project nor assets whose cost reaches the company\'s threshold', async () => {
    const w = await world()
    const big = await expense(w, '1200')
    expect(big.assetSuggested).toBe(false) // no threshold yet
    await setAssetSettings(w.admin, w.minerva.id, { proration: 'daily', suggestThreshold: '1000' })
    expect((await getExpense(w.accountant, big.id)).assetSuggested).toBe(true)
    expect((await expense(w, '1000')).assetSuggested).toBe(true)
    expect((await expense(w, '999.99')).assetSuggested).toBe(false)
    expect((await expense(w, '5000', { projectId: w.web.id })).assetSuggested).toBe(false)
    expect((await expense(w, '5000', { currency: 'USD' })).assetSuggested).toBe(false)
    expect((await convert(w, big.id, [{ cost: '100' }])).expense.assetSuggested).toBe(false)
  })
})

describe('the expense summary', () => {
  it('leaves the capitalized part out of the costs, adds it up as investments and adds the period\'s depreciation', async () => {
    const w = await world()
    // 3600 of hardware: three laptops of 1200 from 2026-10-01 (25 a month each), one archived.
    const e = await expense(w, '3600')
    const { assets: made } = await convert(w, e.id, [{ cost: '1200' }, { cost: '1200' }, { cost: '1200' }])
    await archiveAsset(w.accountant, made[2]!.id, { reason: 'Error', version: made[2]!.version })
    await expense(w, '100', { categoryId: w.services.id })
    // Outside the period: its assets are not an investment of the period, but they depreciate in it.
    const old = await expense(w, '1200', { issueDate: '2026-11-01' })
    await convert(w, old.id, [{ name: 'Cadira', categoryId: w.mobles.id }])
    // Already in use before Whitespring, known from December: 10 a month; October and November are unknown.
    await createAsset(w.accountant, routes.createAsset.body.parse({
      legalEntityId: w.minerva.id, name: 'Taula', categoryId: w.mobles.id, acquiredOn: '2020-01-01', cost: '1300', residualValue: '100', lifeMonths: 120,
      opening: { accumulated: '830', asOf: '2026-11-30' },
    }))
    const s = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-10-31' })
    expect(s.categories.map(c => [c.category.name, c.count, c.baseTotal, c.cost])).toEqual([['Maquinari', 1, '3600.00', '1200.00'], ['Serveis', 1, '100.00', '100.00']])
    expect(s.totals).toMatchObject({ count: 2, baseTotal: '3700.00', cost: '1300.00' })
    expect(s.investments).toEqual({ count: 2, cost: '2400.00' })
    expect(s.depreciation).toEqual({
      total: '50.00', unknownCount: 1,
      byCategory: [{ category: { id: w.equips.id, name: 'Equips informàtics', kind: 'tangible' }, count: 2, amount: '50.00' }],
    })
    const q4 = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-12-31' })
    expect(q4.investments).toEqual({ count: 3, cost: '3600.00' })
    expect(q4.totals.cost).toBe('1300.00')
    expect(q4.depreciation).toEqual({
      total: '180.00', unknownCount: 1,
      byCategory: [
        { category: { id: w.equips.id, name: 'Equips informàtics', kind: 'tangible' }, count: 2, amount: '150.00' },
        { category: { id: w.mobles.id, name: 'Mobiliari', kind: 'tangible' }, count: 2, amount: '30.00' },
      ],
    })
    const next = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2027-01-01', to: '2027-01-31' })
    expect([next.investments, next.depreciation.total, next.depreciation.unknownCount]).toEqual([{ count: 0, cost: '0.00' }, '70.00', 0])
  })
})
