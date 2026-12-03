// v0.28.0 accounting-assets OR-8: what the tax adviser receives about the assets (behaviour 9). The register of a year
// has one row per asset the year concerns, with the accumulated at its start, the year's depreciation and the
// accumulated and net book value at its end (or on the disposal day), which reconcile with each other, with the schedule
// export and with the expense summary's depreciation. An asset already in use whose opening date falls in the year has
// unknown cells (empty, marked), never 0. JSON and CSV say the same; formulas are neutralised; archived assets are left
// out; everything is read in one snapshot. Agents with the flag read them, and over MCP they are JSON tools.
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb, type Tx } from '../server/database'
import { assetRevisions, assets, internalMemberships } from '../server/database/schema'
import { inputSchemaFor, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { assetRegister, assetRegisterCsv, assetScheduleCsv, assetScheduleExport } from '../server/services/accounting/asset-exports'
import { archiveAsset, createAsset, disposeAsset, reviseAsset } from '../server/services/accounting/assets'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { expenseSummary } from '../server/services/accounting/expense-exports'
import { createExpense } from '../server/services/accounting/expenses'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveLegalEntity } from '../server/services/settings'
import { fromCents, toCents } from '../shared/utils/money'
import { expectFail, makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48 })
  const mobles = await createAssetCategory(admin, { name: 'Mobiliari', defaultLifeMonths: 60 })
  return { admin, accountant, minerva, equips, mobles }
}
type World = Awaited<ReturnType<typeof world>>

const asset = (w: World, name: string, over: Record<string, unknown>) => createAsset(w.accountant, routes.createAsset.body.parse({
  legalEntityId: w.minerva.id, name, categoryId: w.equips.id, cost: '1200', ...over,
}))

/** A company with one asset of every case the register has to handle. */
async function fleet(w: World) {
  const a = await asset(w, 'Portàtil A', { acquiredOn: '2025-03-15' }) // in use before the year, depreciating
  const b = await asset(w, '=SUM(A1)', { acquiredOn: '2026-06-10' }) // starts in the year; a formula as a name
  const c = await asset(w, 'Taula', { categoryId: w.mobles.id, acquiredOn: '2025-01-01', cost: '1000', lifeMonths: 60 })
  await disposeAsset(w.accountant, c.id, routes.disposeAsset.body.parse({ disposedOn: '2026-08-20', kind: 'sale', proceeds: '500', version: c.version }))
  const d = await asset(w, 'Mòbil vell', { acquiredOn: '2024-01-01' })
  await disposeAsset(w.accountant, d.id, routes.disposeAsset.body.parse({ disposedOn: '2025-05-01', kind: 'scrap', version: d.version })) // gone before
  await asset(w, 'Impressora', { acquiredOn: '2020-01-01', lifeMonths: 12 }) // fully depreciated to 0 before: not concerned
  const f = await asset(w, 'Servidor', { acquiredOn: '2020-01-01', cost: '1100', residualValue: '100', lifeMonths: 12 }) // a residual left
  const g = await asset(w, 'Furgoneta', { acquiredOn: '2022-01-01', cost: '1000', lifeMonths: 60, opening: { accumulated: '400', asOf: '2025-12-31' } })
  const h = await asset(w, 'Màquina', { acquiredOn: '2023-01-01', cost: '2000', lifeMonths: 60, opening: { accumulated: '500', asOf: '2026-06-30' } })
  const i = await asset(w, 'Error', { acquiredOn: '2026-02-01' })
  await archiveAsset(w.accountant, i.id, { reason: 'Error', version: i.version })
  const j = await asset(w, 'Pantalla', { acquiredOn: '2026-12-20', inServiceOn: '2027-01-04' }) // bought in the year, in use the next
  const k = await asset(w, 'Portàtil K', { acquiredOn: '2026-01-01', cost: '2400' })
  await reviseAsset(w.accountant, k.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-07', lifeMonths: 24, reason: 'Es renova', version: k.version }))
  // From an expense: its register number and supplier.
  const vat = await createTaxRate(w.admin, w.minerva.id, { name: 'IGI', percent: '4.5' })
  const hardware = await createExpenseCategory(w.admin, { name: 'Maquinari' })
  const shop = await createSupplier(w.admin, { name: 'Botiga Informàtica', country: 'AD' })
  const e = await createExpense(w.accountant, routes.createExpense.body.parse({
    legalEntityId: w.minerva.id, supplierId: shop.id, categoryId: hardware.id, documentKind: 'full', documentNumber: 'F-9', issueDate: '2026-04-10', lines: [{ base: '1500', taxRateId: vat.id }],
  }))
  const [x] = (await convertExpenseToAssets(w.accountant, e.id, routes.convertExpenseToAssets.body.parse({ assets: [{ name: 'Portàtil X', categoryId: w.equips.id }] }))).assets
  return { a, b, c, f, g, h, j, k, x: x!, expense: e }
}

const register = (actor: Actor, w: World, year = 2026) => assetRegister(actor, { legalEntityId: w.minerva.id, year })
const plus = (...v: (string | null)[]) => fromCents(v.reduce((s, x) => s + toCents(x!), 0n))

describe('the register of a year (behaviour 9)', () => {
  it('one row per asset the year concerns, in inventory order, with the values of the year and the disposal', async () => {
    const w = await world()
    const s = await fleet(w)
    const rows = await register(w.accountant, w)
    expect(rows.map(r => r.name)).toEqual(['Portàtil A', '=SUM(A1)', 'Taula', 'Servidor', 'Furgoneta', 'Màquina', 'Pantalla', 'Portàtil K', 'Portàtil X'])
    const by = (n: string) => rows.find(r => r.name === n)!
    // In use since mid-March 2025, 48 months by days: 238.71 at the start, a year of 25.00 a month.
    expect(by('Portàtil A')).toMatchObject({
      assetId: s.a.id, inventoryNumber: 'A-0001', category: 'Equips informàtics', acquiredOn: '2025-03-15', inServiceOn: '2025-03-15', cost: '1200.00',
      residualValue: '0.00', lifeMonths: 48, currency: 'EUR', openingAccumulated: null, openingAsOf: null,
      accumulatedStart: '238.71', depreciation: '300.00', accumulatedEnd: '538.71', netBookValueEnd: '661.29',
      disposedOn: null, disposalKind: null, disposalProceeds: null, disposalResult: null, investmentGood: false, expenseRegisterNumber: null, supplierName: null, unknown: false,
    })
    // Sold on 20 August: up to that day, the net book value then and the result.
    expect(by('Taula')).toMatchObject({
      accumulatedStart: '200.00', depreciation: '127.42', accumulatedEnd: '327.42', netBookValueEnd: '672.58',
      disposedOn: '2026-08-20', disposalKind: 'sale', disposalProceeds: '500.00', disposalResult: '-172.58',
    })
    // Fully depreciated before the year but with a residual: still on the books.
    expect(by('Servidor')).toMatchObject({ accumulatedStart: '1000.00', depreciation: '0.00', accumulatedEnd: '1000.00', netBookValueEnd: '100.00', residualValue: '100.00' })
    // Already in use, opening at the end of the previous year: known from it.
    expect(by('Furgoneta')).toMatchObject({ openingAccumulated: '400.00', openingAsOf: '2025-12-31', accumulatedStart: '400.00', depreciation: '600.00', accumulatedEnd: '1000.00', netBookValueEnd: '0.00', unknown: false })
    // Opening in the middle of the year: the start and the year are unknown (empty, never 0); the end is known.
    const h = by('Màquina')
    expect(h).toMatchObject({ openingAccumulated: '500.00', openingAsOf: '2026-06-30', accumulatedStart: null, depreciation: null, unknown: true })
    expect(toCents(h.accumulatedEnd!)).toBeGreaterThan(toCents('500'))
    // Bought in the year, in use the next: on the books at cost.
    expect(by('Pantalla')).toMatchObject({ accumulatedStart: '0.00', depreciation: '0.00', accumulatedEnd: '0.00', netBookValueEnd: '1200.00', unknown: false })
    // The life in force at the end of the year (a revision); the expense it came from.
    expect(by('Portàtil K')).toMatchObject({ lifeMonths: 24, accumulatedStart: '0.00' })
    expect(by('Portàtil X')).toMatchObject({ cost: '1500.00', acquiredOn: '2026-04-10', expenseRegisterNumber: s.expense.registerNumber, supplierName: 'Botiga Informàtica' })
  })

  it('start + year = end and net = cost − end; the year adds up to the schedule export and to the expense summary', async () => {
    const w = await world()
    await fleet(w)
    const rows = await register(w.accountant, w)
    for (const r of rows.filter(r => !r.unknown)) {
      expect(plus(r.accumulatedStart, r.depreciation), r.name).toBe(r.accumulatedEnd)
      expect(fromCents(toCents(r.cost) - toCents(r.accumulatedEnd!)), r.name).toBe(r.netBookValueEnd)
    }
    // The schedule of the year: per asset, its quotas are the year's depreciation and its last row the end.
    const schedule = await assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2026-01', to: '2026-12' })
    for (const r of rows) {
      const months = schedule.filter(m => m.assetId === r.assetId)
      const quotas = plus('0', ...months.map(m => m.quota))
      if (r.unknown) expect(quotas, r.name).toBe(fromCents(toCents(r.accumulatedEnd!) - toCents(r.openingAccumulated!))) // Whitespring's part
      else expect(quotas, r.name).toBe(r.depreciation)
      if (months.length) expect(months.at(-1)!.accumulated, r.name).toBe(r.accumulatedEnd)
    }
    // The expense summary for the year: the known depreciation plus Whitespring's part of the unknown ones, and as
    // many unknowns as the register marks.
    const summary = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-01-01', to: '2026-12-31' })
    const known = plus('0', ...rows.filter(r => !r.unknown).map(r => r.depreciation))
    const partial = plus('0', ...rows.filter(r => r.unknown).map(r => fromCents(toCents(r.accumulatedEnd!) - toCents(r.openingAccumulated!))))
    expect(summary.depreciation.total).toBe(plus(known, partial))
    expect(summary.depreciation.unknownCount).toBe(rows.filter(r => r.unknown).length)
  })

  it('the next year: what left before is out, what ended at zero too, and the opening asset is known', async () => {
    const w = await world()
    await fleet(w)
    const rows = await register(w.accountant, w, 2027)
    expect(rows.map(r => r.name)).not.toEqual(expect.arrayContaining(['Taula']))
    expect(rows.map(r => r.name)).not.toContain('Furgoneta') // fully depreciated in 2026, no residual
    expect(rows.find(r => r.name === 'Màquina')).toMatchObject({ unknown: false })
    expect(rows.find(r => r.name === 'Pantalla')!.depreciation).not.toBe('0.00')
    // A year before anything: nothing.
    expect(await register(w.accountant, w, 2019)).toEqual([])
  })

  it('CSV and JSON say the same, snake_case headers, formulas neutralised, unknown cells empty', async () => {
    const w = await world()
    await fleet(w)
    const rows = await register(w.accountant, w)
    const lines = assetRegisterCsv(rows).replace(/^﻿/, '').split('\r\n')
    expect(lines[0]).toBe('inventory_number,name,category,acquired_on,in_service_on,cost,residual_value,life_months,currency,opening_accumulated,opening_as_of,accumulated_start,depreciation,accumulated_end,net_book_value_end,disposed_on,disposal_kind,disposal_proceeds,disposal_result,investment_good,regularization_until,expense_register_number,supplier_name,unknown')
    expect(lines).toHaveLength(rows.length + 2) // header, rows, trailing newline
    expect(lines[1]).toBe('A-0001,Portàtil A,Equips informàtics,2025-03-15,2025-03-15,1200.00,0.00,48,EUR,,,238.71,300.00,538.71,661.29,,,,,false,,,,false')
    expect(lines[2]!.split(',')[1]).toBe('\'=SUM(A1)')
    const h = rows.findIndex(r => r.name === 'Màquina')
    expect(lines[h + 1]).toMatch(/,500\.00,2026-06-30,,,\d+\.\d{2},/)
    expect(lines[h + 1]!.endsWith(',true')).toBe(true)

    const schedule = await assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2026-11', to: '2026-12' })
    const sl = assetScheduleCsv(schedule).replace(/^﻿/, '').split('\r\n')
    expect(sl[0]).toBe('inventory_number,name,category,month,quota,accumulated,net_book_value,currency')
    expect(sl[1]).toBe('A-0001,Portàtil A,Equips informàtics,2026-11,25.00,513.71,686.29,EUR')
    expect(sl[2]).toBe('A-0001,Portàtil A,Equips informàtics,2026-12,25.00,538.71,661.29,EUR')
    expect(sl).toHaveLength(schedule.length + 2)
    expect(schedule.every(r => r.month >= '2026-11' && r.month <= '2026-12')).toBe(true)
  })

  it('one consistent read: an edit committed during the export does not mix an asset\'s old values with its new revision', async () => {
    const w = await world()
    const s = await fleet(w)
    const before = await register(w.accountant, w)
    let result!: Promise<Awaited<ReturnType<typeof register>>>
    await getDb().transaction(async (tx: Tx) => {
      // The export reads the assets, then waits on the revisions while this one changes both and commits.
      await tx.execute(sql.raw('lock table asset_revisions in access exclusive mode'))
      result = register(w.accountant, w)
      result.catch(() => {})
      for (let i = 0; ; i++) {
        const { rows } = await getDb().execute<{ n: number }>(sql`select count(*)::int as n from pg_locks where not granted and relation = 'asset_revisions'::regclass`)
        if (rows[0]!.n > 0) break
        if (i > 500) throw new Error('the export never waited')
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      await tx.update(assets).set({ cost: '2000.00' }).where(eq(assets.id, s.a.id))
      await tx.insert(assetRevisions).values({ assetId: s.a.id, effectiveMonth: '2026-06-01', lifeMonths: 12, residualValue: '0', reason: 'x', createdBy: w.admin.userId })
    })
    expect(await result).toEqual(before)
  })
})

describe('the schedule export', () => {
  it('one row per asset and month of its schedule within the range; archived ones out; a range of 1–120 months', async () => {
    const w = await world()
    const s = await fleet(w)
    const rows = await assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2026-08', to: '2026-09' })
    // Sold in August: its last row is August, with the quota by days.
    expect(rows.filter(r => r.assetId === s.c.id)).toEqual([{ assetId: s.c.id, inventoryNumber: s.c.inventoryNumber, name: 'Taula', category: 'Mobiliari', month: '2026-08', quota: '10.75', accumulated: '327.42', netBookValue: '672.58', currency: 'EUR' }])
    expect(rows.some(r => r.name === 'Error')).toBe(false)
    expect(rows.filter(r => r.assetId === s.a.id).map(r => r.month)).toEqual(['2026-08', '2026-09'])
    await expectFail(assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2026-09', to: '2026-08' }), 400, 'invalid_month_range')
    await expectFail(assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2016-01', to: '2026-01' }), 400, 'invalid_month_range')
    expect(await assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2016-02', to: '2026-01' })).not.toHaveLength(0)
    expect(routes.exportAssetSchedule.query.safeParse({ legalEntityId: w.minerva.id, from: '2026-13', to: '2026-12' }).success).toBe(false)
  })
})

describe('who reads them', () => {
  it('only with the accounting flag; agents with the flag (a read token is enough); the company must exist', async () => {
    const w = await world()
    await fleet(w)
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    await expectFail(register(finance, w), 403, 'accounting_forbidden')
    await expectFail(assetScheduleExport(finance, { legalEntityId: w.minerva.id, from: '2026-01', to: '2026-12' }), 403, 'accounting_forbidden')
    await expectFail(assetRegister(w.accountant, { legalEntityId: '00000000-0000-4000-8000-000000000000', year: 2026 }), 404, 'not_found')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'read', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    for (const c of [routes.exportAssetRegister, routes.exportAssetSchedule]) expect(() => authorize(c, agent)).not.toThrow()
    expect(await register(agent, w)).toHaveLength(9)
    expect([routes.exportAssetRegister.produces, routes.exportAssetSchedule.produces]).toEqual(['text/csv', 'text/csv'])
    expect(routes.exportAssetRegister.query.parse({ legalEntityId: w.minerva.id, year: '2026', format: 'json' })).toMatchObject({ year: 2026, format: 'json' })
  })

  it('over MCP: JSON tools without `format`, the same rows as the service', async () => {
    const w = await world()
    await fleet(w)
    const created = await createAgent(w.admin, { name: 'Grok', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    const tools = toolsFor(bot, new Set(['Accounting']))
    for (const n of ['exportAssetRegister', 'exportAssetSchedule']) {
      const t = tools.find(t => t.name === n)
      expect(t, n).toBeDefined()
      expect(Object.keys(inputSchemaFor(t!.contract).shape), n).not.toContain('format')
    }
    const mcp = await connect(created.token!, 'Accounting')
    const listed = await mcp.tools()
    expect(Object.keys(listed.find(t => t.name === 'exportAssetRegister')!.inputSchema.properties).sort()).toEqual(['legalEntityId', 'year'])
    const reg = (await mcp.call('exportAssetRegister', { legalEntityId: w.minerva.id, year: 2026 })).ok
    expect(reg).toEqual(JSON.parse(JSON.stringify(await register(w.accountant, w))))
    const sch = (await mcp.call('exportAssetSchedule', { legalEntityId: w.minerva.id, from: '2026-12', to: '2026-12', format: 'csv' })).ok
    expect(sch).toEqual(JSON.parse(JSON.stringify(await assetScheduleExport(w.accountant, { legalEntityId: w.minerva.id, from: '2026-12', to: '2026-12' }))))
    const bad = (await mcp.call('exportAssetSchedule', { legalEntityId: w.minerva.id, from: '2026-12', to: '2026-01' })).error
    expect(bad).toMatchObject({ code: 'invalid_month_range' })
  })
})
