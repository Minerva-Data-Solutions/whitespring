// v0.29.0 accounting-treasury OR-4: the accounting dashboard (behaviours 1–4). Every figure of one company's year is
// checked to the cent against a hand computation, for both bases: accrual (issued invoices and credit notes by invoice
// date — a cancelled invoice and the credit note that cancels it add up to 0 —, the expense summary's cost and the
// depreciation) and cash (payments and paid expenses by the day the money moved, adjustments; transfers never). Nothing
// is converted: another currency has its own income and no expenses (`expensesApply: false`); incomplete expenses are
// counted, not added. Receivables and payables are today's and match the lists' overdue filters. Only with the
// accounting flag; agents read it as an MCP tool.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { AccountingDashboard } from '../server/contracts/responses'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { internalMemberships } from '../server/database/schema'
import { toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { createBankAccount } from '../server/services/accounting/config'
import { accountingDashboard } from '../server/services/accounting/dashboard'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { expenseSummary } from '../server/services/accounting/expense-exports'
import { archiveExpense, createExpense, listExpenses, payExpense } from '../server/services/accounting/expenses'
import { createInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { createInvoicePayment } from '../server/services/accounting/payments'
import { invoiceRegister, paymentRegister } from '../server/services/accounting/sales-exports'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createTreasuryMovement } from '../server/services/accounting/treasury'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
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

const fiscal = { taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', country: 'AD', active: true }
const party = { addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' as const }
const YEAR = { from: '2026-01', to: '2026-12' }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva SL', currency: 'EUR', ...fiscal })
  const other = await saveLegalEntity(admin, { name: 'Altra', legalName: 'Altra SL', currency: 'EUR', ...fiscal })
  const vat = await createTaxRate(admin, minerva.id, { name: 'Impost 10', percent: '10', isDefault: true })
  const otherVat = await createTaxRate(admin, other.id, { name: 'Impost 10', percent: '10', isDefault: true })
  const botiga = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga SA', taxId: 'A-1', ...party })
  const estudi = await saveClient(admin, { name: 'Estudi', legalName: 'Estudi SL', taxId: 'B-2', ...party })
  const software = await createExpenseCategory(admin, { name: 'Programari' })
  const rent = await createExpenseCategory(admin, { name: 'Lloguer' })
  const hardware = await createExpenseCategory(admin, { name: 'Maquinari' })
  const equips = await createAssetCategory(admin, { name: 'Equips', defaultLifeMonths: 48 })
  const supplier = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  const account = (body: Record<string, unknown>) => createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse({ openingDate: '2026-01-01', ...body }))
  const bank = await account({ name: 'Banc', iban: 'AD1200012030200359100100', openingBalance: '1000' })
  const cash = await account({ name: 'Caixa', kind: 'cash' })
  const card = await account({ name: 'Targeta USD', kind: 'card', currency: 'USD' })
  return { admin, accountant, minerva, other, vat, otherVat, botiga, estudi, software, rent, hardware, equips, supplier, bank, cash, card }
}
type World = Awaited<ReturnType<typeof world>>

/** An issued invoice of `base` + 10 %. Issued in date order (the series numbers by date). */
async function invoice(w: World, clientId: string, issueDate: string, dueDate: string, base: string, extra: Record<string, unknown> = {}) {
  const d = await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.minerva.id, clientId, issueDate, dueDate, lines: [{ description: 'Feina', quantity: '1', unitPrice: base, taxRateId: w.vat.id }], ...extra }))
  return issueInvoice(w.accountant, d.id, { version: d.version })
}
async function creditNote(w: World, invoiceId: string, issueDate: string, body: Record<string, unknown>) {
  const draft = await createCreditNote(w.accountant, invoiceId, { reason: 'Correcció', ...body })
  const dated = await updateInvoice(w.accountant, draft.id, routes.updateInvoice.body.parse({ issueDate, version: draft.version }))
  return issueInvoice(w.accountant, dated.id, { version: dated.version })
}
const pay = (w: World, invoiceId: string, amount: string, paidOn: string, bankAccountId?: string) =>
  createInvoicePayment(w.accountant, invoiceId, routes.createInvoicePayment.body.parse({ amount, paidOn, method: 'transfer', bankAccountId }))
let n = 0
const expense = (w: World, categoryId: string, issueDate: string, base: string, extra: Record<string, unknown> = {}) =>
  createExpense(w.accountant, routes.createExpense.body.parse({ legalEntityId: w.minerva.id, supplierId: w.supplier.id, categoryId, documentKind: 'full', documentNumber: `F-${++n}`, issueDate, lines: [{ base }], ...extra }))
const payE = (w: World, e: { id: string, version: number }, paidOn: string, extra: Record<string, unknown> = {}) =>
  payExpense(w.accountant, e.id, routes.payExpense.body.parse({ method: 'card', version: e.version, paidOn, ...extra }))
const move = (w: World, body: Record<string, unknown>) => createTreasuryMovement(w.accountant, w.minerva.id, routes.createTreasuryMovement.body.parse(body))

/**
 * A company's 2026, today 3 December. Invoices (base + 10 %), in EUR unless said:
 *   I0  Botiga  2025-12-20  50  due 2026-01-10  unpaid                       → 55 pending, 327 days late
 *   I5  Botiga  02-01      500                   cancelled by CN2 (05-02, −500)
 *   I1  Botiga  03-10     1000  due 04-10       paid 500 (04-05, bank) + 600 (12-01, no account)
 *   I2  Estudi  06-15     2000  due 07-15       paid 200 (07-01, bank)  → 2000 pending, 141 days late
 *   U1  Estudi  08-10     1000 USD due 09-10    paid 100 USD (08-20, card) → 1000 USD pending, 84 days late
 *   I4  Estudi  09-01      400  due 09-30       CN1 (11-05) −100 base    → 330 pending, 64 days late
 *   I3  Botiga  10-20      300  due 11-20       unpaid                   → 330 pending, 13 days late
 *   I6  Botiga  11-25      150  due 12-25       unpaid                   → 165 open
 *   a draft (never counted) and an invoice of another company.
 * Expenses (no tax, EUR):
 *   E1 Programari 01-15 100 paid 01-20 (bank) · E2 Lloguer 03-01 800 paid 03-05 (bank, charged 805)
 *   E3 Maquinari 04-10 2600, 2400 of it an asset (48 months from 05-01: 50 a month), unpaid, due 10-01 (63 days late)
 *   E4 Programari 11-10 60 unpaid due 11-15 (18 days late) · E5 Lloguer 12-01 300 unpaid, no due date
 *   E6 Programari 06-01 50 USD without rate (incomplete), unpaid · E7 Programari 07-01 30 USD without rate, paid 07-05
 *   (no account) · E8 archived (never counted)
 * Treasury: transfer bank → cash 300 (09-10), +25 cash (10-05), −12.50 bank (11-30), −5 USD card (10-10).
 */
async function year(w: World) {
  const i0 = await invoice(w, w.botiga.id, '2025-12-20', '2026-01-10', '50')
  const i5 = await invoice(w, w.botiga.id, '2026-02-01', '2026-03-01', '500')
  const i1 = await invoice(w, w.botiga.id, '2026-03-10', '2026-04-10', '1000')
  const cn2 = await creditNote(w, i5.id, '2026-05-02', { full: true })
  const i2 = await invoice(w, w.estudi.id, '2026-06-15', '2026-07-15', '2000')
  const u1 = await invoice(w, w.estudi.id, '2026-08-10', '2026-09-10', '1000', { currency: 'USD' })
  const i4 = await invoice(w, w.estudi.id, '2026-09-01', '2026-09-30', '400')
  const i3 = await invoice(w, w.botiga.id, '2026-10-20', '2026-11-20', '300')
  const cn1 = await creditNote(w, i4.id, '2026-11-05', { lines: [{ invoiceLineId: i4.lines[0]!.id, reduceBy: '100' }] })
  const i6 = await invoice(w, w.botiga.id, '2026-11-25', '2026-12-25', '150')
  await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.minerva.id, clientId: w.botiga.id, issueDate: '2026-11-30', lines: [{ description: 'Esborrany', quantity: '1', unitPrice: '999', taxRateId: w.vat.id }] }))
  const od = await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.other.id, clientId: w.botiga.id, issueDate: '2026-06-01', lines: [{ description: 'Altra', quantity: '1', unitPrice: '777', taxRateId: w.otherVat.id }] }))
  const o = await issueInvoice(w.accountant, od.id, { version: od.version })
  await pay(w, i1.id, '500', '2026-04-05', w.bank.id)
  await pay(w, i1.id, '600', '2026-12-01')
  await pay(w, i2.id, '200', '2026-07-01', w.bank.id)
  await pay(w, u1.id, '100', '2026-08-20', w.card.id)
  await pay(w, o.id, '50', '2026-06-10')

  const e1 = await payE(w, await expense(w, w.software.id, '2026-01-15', '100'), '2026-01-20', { bankAccountId: w.bank.id })
  const e2 = await payE(w, await expense(w, w.rent.id, '2026-03-01', '800'), '2026-03-05', { bankAccountId: w.bank.id, chargedAmount: '805' })
  const e3 = await expense(w, w.hardware.id, '2026-04-10', '2600', { dueDate: '2026-10-01' })
  await convertExpenseToAssets(w.accountant, e3.id, routes.convertExpenseToAssets.body.parse({ assets: [{ name: 'Servidor', categoryId: w.equips.id, cost: '2400', inServiceOn: '2026-05-01' }] }))
  const e4 = await expense(w, w.software.id, '2026-11-10', '60', { dueDate: '2026-11-15' })
  const e5 = await expense(w, w.rent.id, '2026-12-01', '300', { supplierId: null, description: 'Oficina' })
  const e6 = await expense(w, w.software.id, '2026-06-01', '50', { currency: 'USD' })
  const e7 = await payE(w, await expense(w, w.software.id, '2026-07-01', '30', { currency: 'USD' }), '2026-07-05')
  const e8 = await payE(w, await expense(w, w.software.id, '2026-02-02', '999'), '2026-02-03', { bankAccountId: w.bank.id })
  await archiveExpense(w.accountant, e8.id, { version: e8.version, reason: 'Duplicada' })

  await move(w, { kind: 'transfer', accountId: w.bank.id, toAccountId: w.cash.id, movedOn: '2026-09-10', amount: '300' })
  await move(w, { kind: 'adjustment', accountId: w.cash.id, movedOn: '2026-10-05', amount: '25', concept: 'Aportació' })
  await move(w, { kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-30', amount: '-12.50', concept: 'Comissió' })
  await move(w, { kind: 'adjustment', accountId: w.card.id, movedOn: '2026-10-10', amount: '-5', concept: 'Comissió' })
  return { i0, i1, i2, i3, i4, i5, i6, u1, cn1, cn2, e1, e2, e3, e4, e5, e6, e7 }
}

const read = (actor: Actor, w: World, q: Record<string, unknown> = {}) => accountingDashboard(actor, routes.accountingDashboard.query.parse({ legalEntityId: w.minerva.id, ...q }))
/** `[month, a, b]` of each month: the two columns asked for. */
const cols = (r: Awaited<ReturnType<typeof read>>, a: 'income' | 'cashIn', b: 'expenses' | 'cashOut') => r.months.map(m => [m.month.slice(5), m[a], m[b]])
const zeroAging = (amounts: [string, number][]) => amounts.map(([amount, count], k) => ({ fromDays: [1, 31, 61, 91][k], toDays: [30, 60, 90, null][k], amount, count }))

describe('the year, to the cent (behaviour 2)', () => {
  it('accrual: invoices − credit notes by invoice date; expense cost without assets + depreciation', async () => {
    const w = await world()
    const y = await year(w)
    const r = await read(w.accountant, w, YEAR)
    expect(AccountingDashboard.strict().safeParse(JSON.parse(JSON.stringify(r))).error).toBeUndefined()
    expect(r).toMatchObject({ legalEntity: { id: w.minerva.id, name: 'Minerva', currency: 'EUR' }, ...YEAR, basis: 'accrual', currency: 'EUR', today: '2026-12-03', expensesApply: true })
    expect(r.figures).toEqual({ income: '3750.00', expenses: '1860.00', result: '1890.00', depreciation: '400.00', investments: '2400.00', adjustmentsIn: null, adjustmentsOut: null, recordedExpenses: '1460.00', personnel: '0.00', distributions: '0.00' })
    // Something happened in the period (the home shows its figures, not its first steps).
    expect(r.hasActivity).toBe(true)
    // E6 and E7 have no rate: counted, never added.
    expect([r.incompleteExpenses, r.unknownDepreciation]).toEqual([2, 0])
    expect(cols(r, 'income', 'expenses')).toEqual([
      ['01', '0.00', '100.00'], ['02', '500.00', '0.00'], ['03', '1000.00', '800.00'], ['04', '0.00', '200.00'],
      ['05', '-500.00', '50.00'], ['06', '2000.00', '50.00'], ['07', '0.00', '50.00'], ['08', '0.00', '50.00'],
      ['09', '400.00', '50.00'], ['10', '300.00', '50.00'], ['11', '50.00', '110.00'], ['12', '0.00', '350.00'],
    ])
    // November: I6, CN1 and E4 by accrual; the bank's commission by cash (records, whatever they add up to).
    expect(r.months[10]).toEqual({ month: '2026-11', income: '50.00', expenses: '110.00', result: '-60.00', cashIn: '0.00', cashOut: '12.50', net: '-12.50', accrualCount: 3, cashCount: 1 })
    // December: E5 by accrual (depreciation is not a record) and I1's payment by cash; February: I5 (E8 is archived).
    expect([r.months[11]!.accrualCount, r.months[11]!.cashCount, r.months[1]!.accrualCount]).toEqual([1, 1, 1])
    expect(r.firstSteps).toBe(false)
    expect(r.expensesByCategory).toEqual([
      { kind: 'category', category: { id: w.rent.id, name: 'Lloguer' }, amount: '1100.00' },
      { kind: 'category', category: { id: w.hardware.id, name: 'Maquinari' }, amount: '200.00' },
      { kind: 'category', category: { id: w.software.id, name: 'Programari' }, amount: '160.00' },
    ])
    expect(r.incomeByClient).toEqual([{ clientId: w.estudi.id, name: 'Estudi', amount: '2300.00' }, { clientId: w.botiga.id, name: 'Botiga', amount: '1450.00' }])

    // The same as the lists: the register of issued invoices (base) and the expense summary (cost + depreciation).
    const register = await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, from: '2026-01-01', to: '2026-12-31' })
    expect(register.totals.find(t => t.currency === 'EUR')!.base).toBe(r.figures.income)
    const summary = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-01-01', to: '2026-12-31' })
    expect([summary.totals.cost, summary.depreciation.total, summary.investments.cost]).toEqual(['1460.00', r.figures.depreciation, r.figures.investments])
    expect(summary.incompleteCount).toBe(r.incompleteExpenses)

    // `pending`: what is still to collect, as the invoice list says (I4 less its credit note, I2 less its payment).
    expect(r.latest.invoices.map(i => [i.number, i.kind, i.date, i.name, i.amount, i.pending, i.state])).toEqual([
      [y.i6.number, 'invoice', '2026-11-25', 'Botiga', '165.00', '165.00', 'unpaid'],
      [y.cn1.number, 'credit_note', '2026-11-05', 'Estudi', '-110.00', null, 'issued'],
      [y.i3.number, 'invoice', '2026-10-20', 'Botiga', '330.00', '330.00', 'overdue'],
      [y.i4.number, 'invoice', '2026-09-01', 'Estudi', '440.00', '330.00', 'overdue'],
      [y.i2.number, 'invoice', '2026-06-15', 'Estudi', '2200.00', '2000.00', 'overdue'],
    ])
    expect(r.latest.invoices[0]!.id).toBe(y.i6.id)
    expect(r.latest.expenses.map(e => [e.id, e.date, e.name, e.amount, e.state])).toEqual([
      [y.e5.id, '2026-12-01', 'Oficina', '300.00', 'pending'],
      [y.e4.id, '2026-11-10', 'Cloud Inc', '60.00', 'overdue'],
      [y.e7.id, '2026-07-01', 'Cloud Inc', null, 'paid'], // incomplete: unknown, never 0
      [y.e6.id, '2026-06-01', 'Cloud Inc', null, 'pending'],
      [y.e3.id, '2026-04-10', 'Cloud Inc', '2600.00', 'overdue'],
    ])
    expect(r.latest.payments.map(p => [p.invoiceId, p.number, p.date, p.name, p.amount, p.method])).toEqual([
      [y.i1.id, y.i1.number, '2026-12-01', 'Botiga', '600.00', 'transfer'],
      [y.i2.id, y.i2.number, '2026-07-01', 'Estudi', '200.00', 'transfer'],
      [y.i1.id, y.i1.number, '2026-04-05', 'Botiga', '500.00', 'transfer'],
    ])
    expect(r.accounts).toEqual([
      { id: w.bank.id, name: 'Banc', kind: 'bank', currency: 'EUR', balance: '482.50' },
      { id: w.cash.id, name: 'Caixa', kind: 'cash', currency: 'EUR', balance: '325.00' },
      { id: w.card.id, name: 'Targeta USD', kind: 'card', currency: 'USD', balance: '95.00' },
    ])
    // I1's December payment and E7 went to no account.
    expect(r.unassigned).toEqual({ payments: 1, expenses: 1, currencies: ['EUR', 'USD'] }) // E7 is a USD document: the notice says «in every currency»
    expect(r.currencies).toEqual(['EUR', 'USD'])
  })

  it('cash: payments and paid expenses by the day the money moved, adjustments; transfers never', async () => {
    const w = await world()
    await year(w)
    const r = await read(w.accountant, w, { ...YEAR, basis: 'cash' })
    expect(AccountingDashboard.strict().safeParse(JSON.parse(JSON.stringify(r))).error).toBeUndefined()
    expect(r.figures).toEqual({ income: '1325.00', expenses: '917.50', result: '407.50', depreciation: null, investments: null, adjustmentsIn: '25.00', adjustmentsOut: '12.50', recordedExpenses: '905.00', personnel: '0.00', distributions: '0.00' })
    // E7 was paid without a known amount.
    expect([r.incompleteExpenses, r.unknownDepreciation]).toEqual([1, 0])
    expect(cols(r, 'income', 'expenses')).toEqual(cols(r, 'cashIn', 'cashOut'))
    expect(cols(r, 'cashIn', 'cashOut')).toEqual([
      ['01', '0.00', '100.00'], ['02', '0.00', '0.00'], ['03', '0.00', '805.00'], ['04', '500.00', '0.00'],
      ['05', '0.00', '0.00'], ['06', '0.00', '0.00'], ['07', '200.00', '0.00'], ['08', '0.00', '0.00'],
      ['09', '0.00', '0.00'], ['10', '25.00', '0.00'], ['11', '0.00', '12.50'], ['12', '600.00', '0.00'],
    ])
    expect(r.months.map(m => m.net)).toEqual(r.months.map(m => m.result))
    // Categories + adjustments = expenses.
    expect(r.expensesByCategory).toEqual([
      { kind: 'category', category: { id: w.rent.id, name: 'Lloguer' }, amount: '805.00' },
      { kind: 'category', category: { id: w.software.id, name: 'Programari' }, amount: '100.00' },
    ])
    expect(r.incomeByClient).toEqual([{ clientId: w.botiga.id, name: 'Botiga', amount: '1100.00' }, { clientId: w.estudi.id, name: 'Estudi', amount: '200.00' }])
    // The same as the payments register.
    const payments = await paymentRegister(w.accountant, { legalEntityId: w.minerva.id, from: '2026-01-01', to: '2026-12-31' })
    expect(payments.totals.find(t => t.currency === 'EUR')!.amount).toBe('1300.00')
    // The cash-flow columns are the same whatever the basis.
    const accrual = await read(w.accountant, w, YEAR)
    expect(accrual.months.map(m => [m.cashIn, m.cashOut, m.net])).toEqual(r.months.map(m => [m.cashIn, m.cashOut, m.net]))
    // The cash flow's totals (accounting-home-glance): the cash figures, whatever the basis.
    expect(r.cashTotals).toEqual({ in: r.figures.income, out: r.figures.expenses, net: r.figures.result })
    expect(accrual.cashTotals).toEqual(r.cashTotals)
  })
})

describe('receivables and payables: today, as the lists filter them (behaviour 4)', () => {
  it('open, overdue and overdue by age; the overdue part is what the lists show with their overdue filters', async () => {
    const w = await world()
    await year(w)
    const r = await read(w.accountant, w, { from: '2026-11', to: '2026-11' })
    expect(r.receivables).toEqual({
      currency: 'EUR', total: '2880.00', count: 5, open: '165.00', openCount: 1, overdue: '2715.00', overdueCount: 4,
      aging: zeroAging([['330.00', 1], ['0.00', 0], ['330.00', 1], ['2055.00', 2]]),
    })
    expect(r.payables).toEqual({
      currency: 'EUR', total: '2960.00', count: 3, open: '300.00', openCount: 1, overdue: '2660.00', overdueCount: 2,
      aging: zeroAging([['60.00', 1], ['0.00', 0], ['2600.00', 1], ['0.00', 0]]), incompleteCount: 1,
    })
    const overdueInvoices = (await listInvoices(w.accountant, { legalEntityId: w.minerva.id, paymentStatus: ['overdue'] })).items.filter(i => i.currency === 'EUR')
    expect(overdueInvoices).toHaveLength(r.receivables.overdueCount)
    expect(overdueInvoices.reduce((s, i) => s + Math.round(Number(i.pendingTotal) * 100), 0) / 100).toBe(Number(r.receivables.overdue))
    const overdueExpenses = await listExpenses(w.accountant, { legalEntityId: w.minerva.id, status: ['recorded'], payment: ['overdue'] })
    expect([overdueExpenses.items.length, overdueExpenses.summary.totals[0]!.payable]).toEqual([r.payables.overdueCount, r.payables.overdue])
    // Not the period's: the same whatever the range or the basis.
    const other = await read(w.accountant, w, { from: '2024-01', to: '2024-03', basis: 'cash' })
    expect([other.receivables, other.payables]).toEqual([r.receivables, r.payables])
  })
})

describe('one currency at a time (behaviour 3)', () => {
  it('another currency has its own income and receivables; expenses do not apply (0, said), except its own account adjustments in cash', async () => {
    const w = await world()
    const y = await year(w)
    const usd = await read(w.accountant, w, { ...YEAR, currency: 'USD' })
    expect(usd).toMatchObject({ currency: 'USD', expensesApply: false, incompleteExpenses: 0, expensesByCategory: [], incomeByClient: [{ clientId: w.estudi.id, name: 'Estudi', amount: '1000.00' }] })
    expect(usd.figures).toEqual({ income: '1000.00', expenses: '0.00', result: '1000.00', depreciation: '0.00', investments: '0.00', adjustmentsIn: null, adjustmentsOut: null, recordedExpenses: null, personnel: null, distributions: null })
    expect(usd.months.filter(m => m.income !== '0.00').map(m => [m.month, m.income])).toEqual([['2026-08', '1000.00']])
    expect(usd.receivables).toMatchObject({ currency: 'USD', total: '1000.00', count: 1, open: '0.00', overdue: '1000.00', overdueCount: 1 })
    expect(usd.receivables.aging[2]).toEqual({ fromDays: 61, toDays: 90, amount: '1000.00', count: 1 })
    // Payables only exist in the company's currency, whichever is chosen.
    expect(usd.payables.currency).toBe('EUR')
    expect(usd.latest).toEqual({
      invoices: [{ id: y.u1.id, kind: 'invoice', number: y.u1.number, date: '2026-08-10', name: 'Estudi', amount: '1100.00', pending: '1000.00', state: 'overdue' }],
      expenses: [],
      payments: [expect.objectContaining({ invoiceId: y.u1.id, date: '2026-08-20', amount: '100.00' })],
    })
    // Balances are always every account's, each in its own currency; the chosen currency's first.
    expect(usd.accounts.map(a => [a.currency, a.balance])).toEqual([['USD', '95.00'], ['EUR', '482.50'], ['EUR', '325.00']])

    const usdCash = await read(w.accountant, w, { ...YEAR, currency: 'USD', basis: 'cash' })
    expect(usdCash.figures).toEqual({ income: '100.00', expenses: '5.00', result: '95.00', depreciation: null, investments: null, adjustmentsIn: '0.00', adjustmentsOut: '5.00', recordedExpenses: null, personnel: null, distributions: null })

    // A currency with nothing: zeros, every month still there.
    const gbp = await read(w.accountant, w, { ...YEAR, currency: 'GBP' })
    expect([gbp.figures.income, gbp.months.length, gbp.receivables.total, gbp.incomeByClient, gbp.latest.invoices, gbp.hasActivity]).toEqual(['0.00', 12, '0.00', [], [], false])
  })
})

describe('the period', () => {
  it('defaults to this year up to this month; `to` alone starts in January of its year; at most 36 months', async () => {
    const w = await world()
    await year(w)
    const d = await read(w.accountant, w)
    expect([d.from, d.to, d.basis, d.currency, d.months.length, d.figures.income]).toEqual(['2026-01', '2026-12', 'accrual', 'EUR', 12, '3750.00'])
    const last = await read(w.accountant, w, { to: '2025-12' })
    expect([last.from, last.months.length, last.figures.income, last.months[11]!.income]).toEqual(['2025-01', 12, '50.00', '50.00'])
    const nov = await read(w.accountant, w, { from: '2026-11', to: '2026-11' })
    expect([nov.months.length, nov.figures.income, nov.figures.expenses, nov.figures.depreciation]).toEqual([1, '50.00', '110.00', '50.00'])
    expect((await read(w.accountant, w, { from: '2024-01', to: '2026-12' })).months).toHaveLength(36)
    // A quiet period has nothing to show in either basis (the home offers its first steps only then).
    expect([nov.hasActivity, (await read(w.accountant, w, { from: '2024-01', to: '2024-03', basis: 'cash' })).hasActivity]).toEqual([true, false])
    await expectFail(read(w.accountant, w, { from: '2023-12', to: '2026-12' }), 400, 'invalid_month_range')
    await expectFail(read(w.accountant, w, { from: '2026-05', to: '2026-04' }), 400, 'invalid_month_range')
    expect(routes.accountingDashboard.query.safeParse({ from: '2026-13' }).success).toBe(false)
    expect(routes.accountingDashboard.query.safeParse({ basis: 'cashflow' }).success).toBe(false)
    expect(routes.accountingDashboard.query.safeParse({ currency: 'eur' }).success).toBe(false)
  })

  it('the company defaults to the first active one by name; an unknown one is 404', async () => {
    const w = await world()
    await year(w)
    // «Altra» comes first by name: its own figures (its invoice of June).
    const d = await accountingDashboard(w.accountant, routes.accountingDashboard.query.parse({}))
    expect([d.legalEntity.name, d.figures.income, d.accounts]).toEqual(['Altra', '777.00', []])
    await saveLegalEntity(w.admin, { name: 'Altra', legalName: 'Altra SL', currency: 'EUR', ...fiscal, active: false }, w.other.id)
    expect((await accountingDashboard(w.accountant, {})).legalEntity.name).toBe('Minerva')
    await expectFail(accountingDashboard(w.accountant, { legalEntityId: '00000000-0000-4000-8000-000000000000' }), 404, 'not_found')
  })

  it('income per client: the first five and the rest together', async () => {
    const w = await world()
    for (const [k, base] of ['100', '700', '300', '600', '200', '500', '400'].entries()) {
      const c = await saveClient(w.admin, { name: `Client ${k}`, legalName: `Client ${k} SA`, taxId: `C-${k}`, ...party })
      await invoice(w, c.id, `2026-03-${String(k + 1).padStart(2, '0')}`, '2026-04-30', base)
    }
    const r = await read(w.accountant, w, YEAR)
    expect(r.incomeByClient.map(c => [c.name, c.amount])).toEqual([
      ['Client 1', '700.00'], ['Client 3', '600.00'], ['Client 5', '500.00'], ['Client 6', '400.00'], ['Client 2', '300.00'], [null, '300.00'],
    ])
    expect(r.incomeByClient[5]!.clientId).toBeNull()
  })
})

describe('activity and first steps come from records, not amounts (code review round 5)', () => {
  it('an invoice and the credit note that cancels it in the same month are activity, though they add up to 0', async () => {
    const w = await world()
    const i = await invoice(w, w.botiga.id, '2026-03-10', '2026-04-10', '100')
    await creditNote(w, i.id, '2026-03-20', { full: true })
    const r = await read(w.accountant, w, { from: '2026-03', to: '2026-03' })
    expect([r.figures.income, r.months[0]!.income, r.months[0]!.accrualCount, r.hasActivity, r.firstSteps]).toEqual(['0.00', '0.00', 2, true, false])
  })

  it('first steps only for a company that never recorded anything; offsetting historic adjustments are not «nothing»', async () => {
    const w = await world()
    // Minerva has accounts: the bank's opening balance is a record of money.
    expect((await read(w.accountant, w, YEAR)).firstSteps).toBe(false)
    // «Altra» has nothing at all: first steps, whatever the period.
    const empty = await accountingDashboard(w.accountant, routes.accountingDashboard.query.parse({ legalEntityId: w.other.id }))
    expect([empty.firstSteps, empty.hasActivity, empty.accounts]).toEqual([true, false, []])
    // An account with a zero opening balance is still nothing; two adjustments that cancel out, years ago, are not.
    const box = await createBankAccount(w.admin, w.other.id, routes.createBankAccount.body.parse({ name: 'Caixa', kind: 'cash', openingDate: '2024-01-01' }))
    expect((await accountingDashboard(w.accountant, { legalEntityId: w.other.id })).firstSteps).toBe(true)
    const adjust = (amount: string) => createTreasuryMovement(w.accountant, w.other.id, routes.createTreasuryMovement.body.parse({ kind: 'adjustment', accountId: box.id, movedOn: '2024-03-01', amount, concept: 'Ajust' }))
    await adjust('100')
    await adjust('-100')
    const quiet = await accountingDashboard(w.accountant, routes.accountingDashboard.query.parse({ legalEntityId: w.other.id, ...YEAR }))
    expect([quiet.firstSteps, quiet.hasActivity, quiet.accounts.map(a => a.balance)]).toEqual([false, false, ['0.00']])
  })

  it('accounts: the default one first, then those below zero, then the chosen currency by the size of the balance', async () => {
    const w = await world()
    await year(w)
    const main = await createBankAccount(w.admin, w.minerva.id, routes.createBankAccount.body.parse({ name: 'Principal', iban: 'AD1400080001001234567890', openingDate: '2026-01-01', openingBalance: '10', isDefault: true }))
    const red = await createBankAccount(w.admin, w.minerva.id, routes.createBankAccount.body.parse({ name: 'Visa', kind: 'card', openingDate: '2026-01-01', openingBalance: '-40' }))
    const big = await createBankAccount(w.admin, w.minerva.id, routes.createBankAccount.body.parse({ name: 'Estalvi', kind: 'cash', openingDate: '2026-01-01', openingBalance: '5000' }))
    const r = await read(w.accountant, w, YEAR)
    expect(r.accounts.map(a => [a.id, a.balance])).toEqual([
      [main.id, '10.00'], [red.id, '-40.00'], [big.id, '5000.00'], [w.bank.id, '482.50'], [w.cash.id, '325.00'], [w.card.id, '95.00'],
    ])
    // In dollars, the dollar account comes before the euro ones.
    expect((await read(w.accountant, w, { ...YEAR, currency: 'USD' })).accounts.map(a => a.name)).toEqual(['Principal', 'Visa', 'Targeta USD', 'Estalvi', 'Banc', 'Caixa'])
  })
})

describe('who reads it (behaviour 1)', () => {
  it('only with the accounting flag: finance is not enough; an agent with the flag reads it, also as an MCP tool', async () => {
    const w = await world()
    await year(w)
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    const member = await loadActor((await makeUser('member', 'Membre')).userId)
    for (const who of [finance, member]) await expectFail(read(who, w, YEAR), 403, 'accounting_forbidden')
    // The admin has the flag by default.
    expect((await read(w.admin, w, YEAR)).figures.income).toBe('3750.00')

    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'read', expiresInDays: null })
    const noFlag: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    await expectFail(read(noFlag, w, YEAR), 403, 'accounting_forbidden')
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    expect(() => authorize(routes.accountingDashboard, agent)).not.toThrow()
    expect((await read(agent, w, YEAR)).figures.result).toBe('1890.00')

    const bot = await actorFromBearer(`Bearer ${created.token}`)
    expect(toolsFor(bot, new Set(['Accounting'])).map(t => t.name)).toContain('accountingDashboard')
    const mcp = await connect(created.token!, 'Accounting')
    const listed = (await mcp.tools()).find(t => t.name === 'accountingDashboard')!
    expect(Object.keys(listed.inputSchema.properties).sort()).toEqual(['basis', 'currency', 'from', 'legalEntityId', 'to'])
    const got = (await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, ...YEAR, basis: 'cash' })).ok
    expect(got).toEqual(JSON.parse(JSON.stringify(await read(w.accountant, w, { ...YEAR, basis: 'cash' }))))
    expect((await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, from: '2020-01', to: '2026-12' })).error).toMatchObject({ code: 'invalid_month_range' })
  })
})
