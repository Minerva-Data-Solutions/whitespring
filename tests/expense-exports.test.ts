// v0.27.0 accounting-expenses OR-8: what the tax adviser receives (behaviour 12). The purchase ledger has one row per tax
// line of each recorded expense (to confirm left out, archived only when asked and marked), in the company's currency
// with the original one beside it; an expense without a rate is flagged incomplete with no company amounts (never 0);
// formulas are neutralised. Withholdings add up per payee and type for a quarter; the summary adds up per category and
// gives the year's entertainment total. Read with the accounting flag, agents included.
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb, type Tx } from '../server/database'
import { expenses, expenseTaxLines, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { expenseRegister, expenseRegisterCsv, expenseSummary, expenseWithholdings, expenseWithholdingsCsv } from '../server/services/accounting/expense-exports'
import { archiveExpense, createExpense, insertExpense } from '../server/services/accounting/expenses'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createWithholdingType } from '../server/services/accounting/withholdings'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'ES' })
  const vat21 = await createTaxRate(admin, minerva.id, { name: 'IVA 21', percent: '21', isDefault: true })
  const vat10 = await createTaxRate(admin, minerva.id, { name: 'IVA 10', percent: '10' })
  const services = await createExpenseCategory(admin, { name: 'Serveis professionals' })
  const meals = await createExpenseCategory(admin, { name: 'Atencions a clients', kind: 'entertainment', taxDeductiblePercent: '0' })
  const irpf = await createWithholdingType(admin, minerva.id, { name: 'IRPF professionals', kind: 'professional', percent: '15' })
  const rent = await createWithholdingType(admin, minerva.id, { name: 'Lloguer', kind: 'rent', percent: '19' })
  const lawyer = await createSupplier(admin, { name: 'Advocada Puig', taxId: '12345678Z', country: 'ES', defaultCategoryId: services.id, defaultWithholdingTypeId: irpf.id })
  const landlord = await createSupplier(admin, { name: 'Immobles Sol', taxId: 'B11111111', country: 'ES', defaultCategoryId: services.id })
  const cloud = await createSupplier(admin, { name: 'Cloud Inc', country: 'US', defaultCategoryId: services.id })
  return { admin, accountant, minerva, vat21, vat10, services, meals, irpf, rent, lawyer, landlord, cloud }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
const record = (w: World, extra: Record<string, unknown> = {}) => createExpense(w.accountant, routes.createExpense.body.parse({
  legalEntityId: w.minerva.id, supplierId: w.lawyer.id, documentKind: 'full', issueDate: '2026-10-10', documentNumber: `F-${++n}`,
  lines: [{ base: '100', taxRateId: w.vat21.id }], ...extra,
}))
const register = (w: World, q: Partial<Parameters<typeof expenseRegister>[1]> = {}) => expenseRegister(w.accountant, { legalEntityId: w.minerva.id, includeArchived: false, ...q })

/**
 * An edit committed in the middle of an export, deterministically: another connection holds `table` ACCESS EXCLUSIVE,
 * so the export runs its first queries and then waits to read `table`; meanwhile that connection edits and commits.
 */
async function editWhileReading<T>(table: string, read: () => Promise<T>, edit: (tx: Tx) => Promise<unknown>) {
  let result!: Promise<T>
  await getDb().transaction(async (tx) => {
    await tx.execute(sql.raw(`lock table ${table} in access exclusive mode`))
    result = read()
    result.catch(() => {}) // awaited below
    for (let i = 0; ; i++) {
      const { rows } = await getDb().execute<{ n: number }>(sql`select count(*)::int as n from pg_locks where not granted and relation = ${table}::regclass`)
      if (rows[0]!.n > 0) break
      if (i > 500) throw new Error(`the export never waited on ${table}`)
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    await edit(tx)
  })
  return result
}

describe('the purchase ledger (behaviour 12)', () => {
  it('one row per tax line, with the withholding and the total on the first line only; the CSV has the documented columns', async () => {
    const w = await world()
    const e = await record(w, { lines: [{ base: '100', taxRateId: w.vat21.id }, { base: '50', taxRateId: w.vat10.id }], operationDate: '2026-10-09' })
    const rows = await register(w)
    expect(rows).toEqual([
      {
        registerNumber: e.registerNumber, issueDate: '2026-10-10', operationDate: '2026-10-09', supplierName: 'Advocada Puig', supplierTaxId: '12345678Z', supplierCountry: 'ES',
        documentNumber: e.documentNumber, documentKind: 'full', category: 'Serveis professionals', line: 1, regime: 'normal', percent: '21.000',
        base: '100.00', tax: '21.00', deductibleTax: '21.00', nonDeductibleTax: '0.00', withholdingType: 'IRPF professionals', withholdingPercent: '15.000',
        withholdingAmount: '22.50', total: '176.00', currency: 'EUR', documentCurrency: 'EUR', documentBase: '100.00', documentTax: '21.00',
        exchangeRate: null, rateSource: null, rateDate: null, incomplete: false, archived: false,
      },
      expect.objectContaining({ line: 2, percent: '10.000', base: '50.00', tax: '5.00', withholdingAmount: null, total: null, withholdingType: 'IRPF professionals' }),
    ])
    const csv = expenseRegisterCsv(rows).replace(/^﻿/, '').split('\r\n')
    expect(csv[0]).toBe('register_number,issue_date,operation_date,supplier_name,supplier_tax_id,supplier_country,document_number,document_kind,category,line,regime,tax_percent,base,tax,deductible_tax,non_deductible_tax,withholding_type,withholding_percent,withholding_amount,total,currency,document_currency,document_base,document_tax,exchange_rate,rate_source,rate_date,incomplete,archived')
    expect(csv[1]).toBe(`${e.registerNumber},2026-10-10,2026-10-09,Advocada Puig,12345678Z,ES,${e.documentNumber},full,Serveis professionals,1,normal,21.000,100.00,21.00,21.00,0.00,IRPF professionals,15.000,22.50,176.00,EUR,EUR,100.00,21.00,,,,false,false`)
    expect(csv).toHaveLength(4) // header, two lines, trailing newline
  })

  it('in another currency each line is converted at the rate; reverse charge shows its regime; without a rate it is incomplete, never 0', async () => {
    const w = await world()
    await record(w, { supplierId: w.cloud.id, currency: 'USD', exchangeRate: '0.9', rateSource: 'ecb', rateDate: '2026-10-10', lines: [{ base: '100', regime: 'reverse_charge' }] })
    await record(w, { supplierId: w.cloud.id, currency: 'USD', lines: [{ base: '20', percent: '21' }] })
    const [usd, open] = await register(w)
    expect(usd).toMatchObject({ regime: 'reverse_charge', percent: '21.000', base: '90.00', tax: '18.90', deductibleTax: '18.90', total: '90.00', documentCurrency: 'USD', documentBase: '100.00', exchangeRate: '0.90000000', rateSource: 'ecb', rateDate: '2026-10-10', incomplete: false })
    expect(open).toMatchObject({ base: null, tax: null, deductibleTax: null, total: null, withholdingAmount: null, documentBase: '20.00', documentTax: '4.20', incomplete: true })
    const csv = expenseRegisterCsv([open!]).split('\r\n')[1]!
    expect(csv).toContain(',normal,21.000,,,,,')
    expect(csv.endsWith(',true,false')).toBe(true)
  })

  it('only recorded expenses of the period; to confirm never; archived only when asked, marked', async () => {
    const w = await world()
    const kept = await record(w)
    const gone = await record(w)
    await archiveExpense(w.accountant, gone.id, { version: gone.version, reason: 'Duplicada' })
    await record(w, { issueDate: '2026-07-01' })
    await getDb().transaction(tx => insertExpense(tx, w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, supplierId: w.lawyer.id, documentKind: 'full', issueDate: '2026-10-15', lines: [{ base: '30', taxRateId: w.vat21.id }],
    }), { status: 'to_confirm' }))
    const q4 = { from: '2026-10-01', to: '2026-12-31' }
    expect((await register(w, q4)).map(r => r.registerNumber)).toEqual([kept.registerNumber])
    const all = await register(w, { ...q4, includeArchived: true })
    expect(all.map(r => [r.registerNumber, r.archived])).toEqual([[kept.registerNumber, false], [gone.registerNumber, true]])
    expect(await register(w)).toHaveLength(2) // the one of July too
    // Another company's expenses never.
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    expect(await expenseRegister(w.accountant, { legalEntityId: other.id, includeArchived: true })).toEqual([])
  })

  it('formulas in any text are neutralised in the CSV', async () => {
    const w = await world()
    const evil = await createSupplier(w.admin, { name: '=HYPERLINK("http://x","clic")', taxId: '+34 600', defaultCategoryId: w.services.id })
    await record(w, { supplierId: evil.id, documentNumber: '@SUM(A1)' })
    const line = expenseRegisterCsv(await register(w)).split('\r\n')[1]!
    expect(line).toContain(`"'=HYPERLINK(""http://x"",""clic"")"`)
    expect(line).toContain(',\'+34 600,')
    expect(line).toContain(',\'@SUM(A1),')
  })

  it('reads one moment: an edit committed between the headers and the tax lines never mixes old totals with new lines', async () => {
    const w = await world()
    const e = await record(w, { supplierId: w.landlord.id })
    // The export has read the header (total 121) and waits for the lines; the edit makes it 200 + 42 = 242 and commits.
    const rows = await editWhileReading('expense_tax_lines', () => register(w), async (tx) => {
      await tx.update(expenseTaxLines).set({ base: '200.00', tax: '42.00', deductible: '42.00' }).where(eq(expenseTaxLines.expenseId, e.id))
      await tx.update(expenses).set({ baseTotal: '200.00', taxTotal: '42.00', deductibleTax: '42.00', total: '242.00', payable: '242.00', cost: '200.00' }).where(eq(expenses.id, e.id))
    })
    expect(rows.map(r => [r.base, r.tax, r.total])).toEqual([['100.00', '21.00', '121.00']])
    expect((await register(w)).map(r => [r.base, r.tax, r.total])).toEqual([['200.00', '42.00', '242.00']])
  })
})

describe('withholdings by payee (behaviour 12)', () => {
  it('add up per payee and type for the quarter, in the company\'s currency; other quarters, archived and incomplete ones apart', async () => {
    const w = await world()
    await record(w, { issueDate: '2026-10-05' })
    await record(w, { issueDate: '2026-11-20', lines: [{ base: '200', taxRateId: w.vat21.id }] })
    await record(w, { issueDate: '2026-09-30' }) // Q3
    const archived = await record(w, { issueDate: '2026-12-01' })
    await archiveExpense(w.accountant, archived.id, { version: archived.version, reason: 'Error' })
    await record(w, { supplierId: w.landlord.id, withholdingTypeId: w.rent.id, issueDate: '2026-10-01', lines: [{ base: '1000', taxRateId: w.vat21.id }] })
    await record(w, { supplierId: w.cloud.id, withholdingTypeId: w.irpf.id, currency: 'USD', exchangeRate: '0.5', issueDate: '2026-12-02', lines: [{ base: '10', percent: '0' }] })
    await record(w, { supplierId: w.cloud.id, withholdingTypeId: w.irpf.id, currency: 'USD', issueDate: '2026-12-02', lines: [{ base: '10', percent: '0' }] })
    const rows = await expenseWithholdings(w.accountant, { legalEntityId: w.minerva.id, year: 2026, quarter: 4 })
    expect(rows.map(r => [r.supplierName, r.supplierTaxId, r.withholdingType, r.kind, r.percent, r.base, r.amount, r.count, r.incompleteCount])).toEqual([
      ['Advocada Puig', '12345678Z', 'IRPF professionals', 'professional', '15.000', '300.00', '45.00', 2, 0],
      ['Cloud Inc', null, 'IRPF professionals', 'professional', '15.000', '5.00', '0.75', 1, 1],
      ['Immobles Sol', 'B11111111', 'Lloguer', 'rent', '19.000', '1000.00', '190.00', 1, 0],
    ])
    expect(rows[0]).toMatchObject({ currency: 'EUR', from: '2026-10-01', to: '2026-12-31' })
    const year = await expenseWithholdings(w.accountant, { legalEntityId: w.minerva.id, year: 2026 })
    expect(year[0]).toMatchObject({ base: '400.00', amount: '60.00', count: 3, from: '2026-01-01', to: '2026-12-31' })
    const csv = expenseWithholdingsCsv(rows).replace(/^﻿/, '').split('\r\n')
    expect(csv[0]).toBe('supplier_name,supplier_tax_id,supplier_country,withholding_type,kind,percent,base,amount,currency,expenses,incomplete,from,to')
    expect(csv[1]).toBe('Advocada Puig,12345678Z,ES,IRPF professionals,professional,15.000,300.00,45.00,EUR,2,0,2026-10-01,2026-12-31')
    const q2 = await expenseWithholdings(w.accountant, { legalEntityId: w.minerva.id, year: 2026, quarter: 2 })
    expect(q2).toEqual([])
    expect(routes.exportExpenseWithholdings.query.safeParse({ legalEntityId: w.minerva.id, year: '2026', quarter: '5' }).success).toBe(false)
  })
})

describe('the summary', () => {
  it('per category: base, deductible and non-deductible tax and cost; the year\'s entertainment total; incomplete and to confirm counted', async () => {
    const w = await world()
    await record(w, { issueDate: '2026-10-10' })
    await record(w, { issueDate: '2026-11-10', lines: [{ base: '50', taxRateId: w.vat10.id }] })
    await record(w, { categoryId: w.meals.id, supplierId: null, documentKind: 'ticket', documentNumber: null, issueDate: '2026-10-20', lines: [{ base: '40', percent: '10' }] })
    await record(w, { categoryId: w.meals.id, supplierId: null, documentKind: 'ticket', documentNumber: null, issueDate: '2026-03-03', lines: [{ base: '60', percent: '10' }] })
    await record(w, { supplierId: w.cloud.id, currency: 'USD', issueDate: '2026-10-11', lines: [{ base: '10' }] })
    await getDb().transaction(tx => insertExpense(tx, w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, supplierId: w.lawyer.id, documentKind: 'full', issueDate: '2026-12-01', lines: [{ base: '30', taxRateId: w.vat21.id }],
    }), { status: 'to_confirm' }))
    const s = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-12-31' })
    expect(s).toEqual({
      legalEntityId: w.minerva.id, currency: 'EUR', from: '2026-10-01', to: '2026-12-31',
      categories: [
        { category: { id: w.services.id, name: 'Serveis professionals', kind: 'general' }, count: 2, baseTotal: '150.00', deductibleTax: '26.00', nonDeductibleTax: '0.00', cost: '150.00' },
        { category: { id: w.meals.id, name: 'Atencions a clients', kind: 'entertainment' }, count: 1, baseTotal: '40.00', deductibleTax: '0.00', nonDeductibleTax: '4.00', cost: '44.00' },
      ],
      totals: { count: 3, baseTotal: '190.00', deductibleTax: '26.00', nonDeductibleTax: '4.00', cost: '194.00' },
      entertainment: { year: 2026, count: 2, baseTotal: '100.00', deductibleTax: '0.00', nonDeductibleTax: '10.00', cost: '110.00' },
      incompleteCount: 1, toConfirmCount: 1,
      // No assets (accounting-assets OR-4: tests/asset-from-expense.test.ts).
      investments: { count: 0, cost: '0.00' }, personnel: { count: 0, gross: '0.00', employerCass: '0.00', cost: '0.00' }, depreciation: { total: '0.00', byCategory: [], unknownCount: 0 },
    })
    // Without dates: everything, and this year's entertainment.
    expect((await expenseSummary(w.accountant, { legalEntityId: w.minerva.id })).entertainment).toMatchObject({ year: 2026, cost: '110.00' })
    expect((await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, to: '2025-12-31' })).entertainment).toMatchObject({ year: 2025, count: 0, cost: '0.00' })
  })

  it('reads one moment: an archive committed while it reads is not in any of its figures', async () => {
    const w = await world()
    const e = await record(w)
    const q = { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-12-31' }
    // It has read the company and waits for the expenses; meanwhile the expense is archived.
    const s = await editWhileReading('expenses', () => expenseSummary(w.accountant, q), tx =>
      tx.update(expenses).set({ archivedAt: new Date(), archivedBy: w.accountant.userId, archiveReason: 'Error' }).where(eq(expenses.id, e.id)))
    expect(s.totals).toMatchObject({ count: 1, cost: '100.00' })
    expect((await expenseSummary(w.accountant, q)).totals).toMatchObject({ count: 0, cost: '0.00' })
  })
})

describe('who reads them', () => {
  it('only with the accounting flag; agents with the flag too (read); the company must exist', async () => {
    const w = await world()
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    const q = { legalEntityId: w.minerva.id }
    await expectFail(expenseRegister(finance, { ...q, includeArchived: false }), 403, 'accounting_forbidden')
    await expectFail(expenseWithholdings(finance, { ...q, year: 2026 }), 403, 'accounting_forbidden')
    await expectFail(expenseSummary(finance, q), 403, 'accounting_forbidden')
    await expectFail(expenseSummary(w.accountant, { legalEntityId: '00000000-0000-4000-8000-000000000000' }), 404, 'not_found')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'read', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    for (const c of [routes.exportExpenseRegister, routes.exportExpenseWithholdings, routes.expenseSummary]) expect(() => authorize(c, agent)).not.toThrow()
    await record(w)
    expect(await expenseRegister(agent, { ...q, includeArchived: false })).toHaveLength(1)
    expect([routes.exportExpenseRegister.produces, routes.exportExpenseWithholdings.produces]).toEqual(['text/csv', 'text/csv'])
    expect(routes.exportExpenseRegister.query.safeParse({}).success).toBe(false)
    expect(routes.exportExpenseRegister.query.parse({ legalEntityId: w.minerva.id, format: 'json', includeArchived: 'true' })).toMatchObject({ format: 'json', includeArchived: true })
  })
})
