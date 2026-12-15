// v0.41.0 payroll-dividends: payrolls and distributions to partners in the accounting module. A payroll records what its
// payslip says and the server checks it adds up (net = gross − worker CASS − IRPF − other deductions; CASS = base ×
// percent unless sent; defaults 6.5 % and 15.5 %); its net leaves the account it was paid from, and its cost (gross +
// employer CASS) is a personnel expense of the accounting home and the expense summary, never a tax line. A
// distribution moves its account too, but is never an expense nor part of the result. Only with the accounting flag;
// direct for agents; the closed period holds; audited without amounts nor personal data.
import { eq, inArray } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, payrolls } from '../server/database/schema'
import { parseToolsets, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount } from '../server/services/accounting/config'
import { accountingDashboard } from '../server/services/accounting/dashboard'
import { createDistribution, deleteDistribution, distributionNet, listDistributions, previewDistribution, updateDistribution } from '../server/services/accounting/distributions'
import { createEmployee, listEmployees, updateEmployee } from '../server/services/accounting/employees'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { expenseRegister, expenseSummary, expenseWithholdings } from '../server/services/accounting/expense-exports'
import { setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createPartner, updatePartner } from '../server/services/accounting/partners'
import { createPayroll, deletePayroll, getPayrollSettings, listPayrolls, payrollAmounts, previewPayroll, setPayrollSettings, updatePayroll } from '../server/services/accounting/payroll'
import { getBankAccount, listAccountMovements } from '../server/services/accounting/treasury'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

const iban = 'AD1200012030200359100100'
const fiscal = { taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', country: 'AD', active: true }
const withFlag = async (actor: Actor) => {
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, actor.userId))
  return loadActor(actor.userId)
}

async function world() {
  const admin = await withFlag(await makeUser('admin', 'Admin'))
  const accountant = await withFlag(await makeUser('member', 'Comptable'))
  const plain = await makeUser('member', 'Sense marca')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva SL', currency: 'EUR', ...fiscal })
  const other = await saveLegalEntity(admin, { name: 'Altra', legalName: 'Altra SL', currency: 'EUR', ...fiscal })
  const account = (legalEntityId: string, body: Record<string, unknown>) => createBankAccount(admin, legalEntityId, routes.createBankAccount.body.parse(body))
  const bank = await account(minerva.id, { name: 'MoraBanc', iban, openingBalance: '10000', openingDate: '2026-01-01' })
  const card = await account(minerva.id, { name: 'Targeta 0105', kind: 'card', openingDate: '2026-01-01' })
  const usd = await account(minerva.id, { name: 'Dòlars', kind: 'bank', iban, currency: 'USD', openingDate: '2026-01-01' })
  const foreign = await account(other.id, { name: 'Banc de l\'altra', iban, openingDate: '2026-01-01' })
  const pol = await createEmployee(accountant, minerva.id, routes.createEmployee.body.parse({ name: 'Pol', nia: '987654Z', idDocument: 'X1234567', cassNumber: 'C-55', iban, userId: accountant.userId }))
  const ana = await createEmployee(accountant, minerva.id, routes.createEmployee.body.parse({ name: 'Anna' }))
  const partner = await createPartner(accountant, minerva.id, routes.createPartner.body.parse({ name: 'Pol', sharePercent: '100' }))
  return { admin, accountant, plain, minerva, other, bank, card, usd, foreign, pol, ana, partner }
}
type World = Awaited<ReturnType<typeof world>>

const payroll = (w: World, body: Record<string, unknown>, actor: Actor = w.accountant, key?: string) =>
  createPayroll(actor, routes.createPayroll.body.parse({ employeeId: w.pol.id, period: '2026-12', ...body }), key)
const distribution = (w: World, body: Record<string, unknown>, actor: Actor = w.accountant) =>
  createDistribution(actor, routes.createDistribution.body.parse({ partnerId: w.partner.id, paidOn: '2026-12-15', bankAccountId: w.card.id, ...body }))
const DEC = { from: '2026-12-01', to: '2026-12-31' }

describe('the calculation', () => {
  it('CASS = base × percent rounded half up to the cent; amounts sent win; net and cost', () => {
    const a = payrollAmounts({ gross: '2345.67', workerCassPercent: '6.5', employerCassPercent: '15.5', irpfWithholding: '40', otherDeductions: '10.00' })
    // 2345.67 × 6.5 % = 152.46855 → 152.47; × 15.5 % = 363.57885 → 363.58
    expect(a).toEqual({ gross: 234567n, cassBase: 234567n, workerCass: 15247n, employerCass: 36358n, irpf: 4000n, other: 1000n, net: 234567n - 15247n - 4000n - 1000n, employerCost: 234567n + 36358n })
    // A base of its own (a ceiling, an exempt concept) and the payslip's own rounding.
    expect(payrollAmounts({ gross: '3000', cassBase: '2500', workerCassPercent: '6.5', employerCassPercent: '15.5', employerCass: '387.49' }))
      .toMatchObject({ cassBase: 250000n, workerCass: 16250n, employerCass: 38749n, net: 300000n - 16250n })
    expect(distributionNet('810', null)).toBe(81000n)
    expect(distributionNet('1000', '150.50')).toBe(84950n)
  })

  it('deductions above the gross are refused (negative_net), and so is a withholding above a dividend', async () => {
    const w = await world()
    await expectFail(previewPayroll(w.accountant, { legalEntityId: w.minerva.id, gross: '100', irpfWithholding: '95' }), 400, 'negative_net')
    await expectFail(previewDistribution(w.accountant, { legalEntityId: w.minerva.id, gross: '100', withholding: '100.01' }), 400, 'negative_net')
  })

  it('the preview uses the company\'s percents (6.5 / 15.5 by default; an admin changes them for new payrolls only)', async () => {
    const w = await world()
    expect(await getPayrollSettings(w.accountant, w.minerva.id)).toEqual({ legalEntityId: w.minerva.id, currency: 'EUR', workerCassPercent: '6.500', employerCassPercent: '15.500' })
    expect(await previewPayroll(w.accountant, { legalEntityId: w.minerva.id, gross: '2300' })).toEqual({
      legalEntityId: w.minerva.id, currency: 'EUR', gross: '2300.00', cassBase: '2300.00', workerCassPercent: '6.500', workerCass: '149.50',
      employerCassPercent: '15.500', employerCass: '356.50', irpfWithholding: '0.00', otherDeductions: '0.00', net: '2150.50', employerCost: '2656.50',
    })
    const before = await payroll(w, { gross: '2300' })
    await expectFail(setPayrollSettings(w.accountant, w.minerva.id, { workerCassPercent: '7', employerCassPercent: '15' }), 403, 'forbidden')
    await setPayrollSettings(w.admin, w.minerva.id, { workerCassPercent: '7', employerCassPercent: '15' })
    expect((await previewPayroll(w.accountant, { legalEntityId: w.minerva.id, gross: '1000' })).workerCass).toBe('70.00')
    const kept = (await listPayrolls(w.accountant, { employeeId: w.pol.id })).items.find(p => p.id === before.id)!
    expect(kept.workerCassPercent).toBe('6.500')
  })
})

describe('payrolls', () => {
  it('records the payslip with its computed amounts; `net` sent is a check; concept for other deductions', async () => {
    const w = await world()
    const p = await payroll(w, { gross: '2300', irpfWithholding: '0', net: '2150.50', paidOn: '2026-12-15', bankAccountId: w.bank.id })
    expect(p).toMatchObject({
      legalEntityId: w.minerva.id, currency: 'EUR', employee: { id: w.pol.id, name: 'Pol' }, period: '2026-12', kind: 'ordinary',
      gross: '2300.00', workerCass: '149.50', employerCass: '356.50', net: '2150.50', employerCost: '2656.50',
      paidOn: '2026-12-15', bankAccount: { id: w.bank.id, name: 'MoraBanc', kind: 'bank' }, version: 1,
    })
    await expectFail(payroll(w, { employeeId: w.ana.id, gross: '1000', net: '1000' }), 400, 'net_mismatch')
    await expectFail(payroll(w, { employeeId: w.ana.id, gross: '1000', otherDeductions: '50' }), 400, 'concept_required')
    const advance = await payroll(w, { employeeId: w.ana.id, gross: '1000', otherDeductions: '50', otherDeductionsConcept: 'Bestreta' })
    expect(advance).toMatchObject({ net: '885.00', otherDeductions: '50.00', otherDeductionsConcept: 'Bestreta', paidOn: null, bankAccount: null })
  })

  it('one ordinary payroll per employee and month; extras and settlements apart; a retry with the same key records one', async () => {
    const w = await world()
    const first = await payroll(w, { gross: '2300' }, w.accountant, 'nomina-12')
    expect((await payroll(w, { gross: '2300' }, w.accountant, 'nomina-12')).id).toBe(first.id)
    await expectFail(payroll(w, { gross: '2300' }), 409, 'duplicate_payroll')
    await payroll(w, { kind: 'extra', gross: '2300' })
    await payroll(w, { kind: 'settlement', gross: '500' })
    expect(await getDb().select().from(payrolls)).toHaveLength(3)
  })

  it('employee and account must be usable: active, of the company, in its currency; never paid in the future', async () => {
    const w = await world()
    await updateEmployee(w.accountant, w.ana.id, { active: false, version: w.ana.version })
    await expectFail(payroll(w, { employeeId: w.ana.id, gross: '1000' }), 400, 'invalid_employee')
    await expectFail(payroll(w, { gross: '1000', paidOn: '2026-12-15', bankAccountId: w.foreign.id }), 400, 'invalid_account')
    await expectFail(payroll(w, { gross: '1000', paidOn: '2026-12-15', bankAccountId: w.usd.id }), 400, 'invalid_account')
    await expectFail(payroll(w, { gross: '1000', paidOn: '2026-12-16', bankAccountId: w.bank.id }), 400, 'paid_on_future')
    expect(() => routes.createPayroll.body.parse({ employeeId: w.pol.id, period: '2026-12', gross: '1', paidOn: '2026-12-15' })).toThrow()
  })

  it('editing: a CASS amount is computed again when its base moves or it is sent as null; the payment can be noted and undone; stale versions refused', async () => {
    const w = await world()
    const p = await payroll(w, { gross: '2000', employerCass: '310.10' })
    const raised = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ gross: '2300', version: p.version }))
    // The base followed the gross, so both CASS amounts were computed again.
    expect(raised).toMatchObject({ gross: '2300.00', cassBase: '2300.00', workerCass: '149.50', employerCass: '356.50', net: '2150.50', version: 2 })
    const irpf = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ irpfWithholding: '20', version: 2 }))
    expect(irpf).toMatchObject({ workerCass: '149.50', net: '2130.50' })
    await expectFail(updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ notes: 'x', version: 2 })), 409, 'stale')
    const paid = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ paidOn: '2026-12-15', bankAccountId: w.bank.id, version: 3 }))
    expect((await getBankAccount(w.accountant, w.bank.id)).balance).toBe('7869.50')
    const unpaid = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ paidOn: null, bankAccountId: null, version: paid.version }))
    expect((await getBankAccount(w.accountant, w.bank.id)).balance).toBe('10000.00')
    // A form sends null for «as computed»: a base of its own and a typed CASS amount go back to the gross and base × percent.
    const own = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ cassBase: '2000', workerCass: '140', version: unpaid.version }))
    expect(own).toMatchObject({ cassBase: '2000.00', workerCass: '140.00', employerCass: '310.00' })
    const computed = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ cassBase: null, workerCass: null, employerCass: null, version: own.version }))
    expect(computed).toMatchObject({ cassBase: '2300.00', workerCass: '149.50', employerCass: '356.50' })
  })
})

describe('treasury', () => {
  it('a paid payroll takes its net out of the account; a pending one does not; deleting gives it back', async () => {
    const w = await world()
    const p = await payroll(w, { gross: '2300', paidOn: '2026-12-15', bankAccountId: w.bank.id })
    await payroll(w, { employeeId: w.ana.id, gross: '1000' })
    const list = await listAccountMovements(w.accountant, w.bank.id, DEC)
    expect(list.movements.map(m => [m.type, m.date, m.amount, m.balance, m.concept, m.document])).toEqual([
      ['payroll', '2026-12-15', '-2150.50', '7849.50', 'Pol', { kind: 'payroll', id: p.id, number: '2026-12' }],
    ])
    await deletePayroll(w.accountant, p.id)
    expect((await getBankAccount(w.accountant, w.bank.id)).balance).toBe('10000.00')
  })

  it('a dividend paid with the company card moves the card by its net; editing and deleting follow', async () => {
    const w = await world()
    const d = await distribution(w, { gross: '810', fiscalYear: 2025 })
    expect(d).toMatchObject({ partner: { id: w.partner.id, name: 'Pol' }, kind: 'dividend', fiscalYear: 2025, gross: '810.00', withholding: '0.00', net: '810.00', bankAccount: { id: w.card.id, kind: 'card' } })
    const moves = await listAccountMovements(w.accountant, w.card.id, DEC)
    expect(moves.movements.map(m => [m.type, m.amount, m.concept, m.document?.kind])).toEqual([['distribution', '-810.00', 'Pol', 'distribution']])
    expect(moves.balanceAfter).toBe('-810.00')
    const moved = await updateDistribution(w.accountant, d.id, routes.updateDistribution.body.parse({ bankAccountId: w.bank.id, withholding: '10', version: d.version }))
    expect(moved.net).toBe('800.00')
    expect((await getBankAccount(w.accountant, w.card.id)).balance).toBe('0.00')
    expect((await getBankAccount(w.accountant, w.bank.id)).balance).toBe('9200.00')
    await deleteDistribution(w.accountant, d.id)
    expect((await getBankAccount(w.accountant, w.bank.id)).balance).toBe('10000.00')
    expect((await listDistributions(w.accountant, { legalEntityId: w.minerva.id })).totals).toEqual({ count: 0, gross: '0.00', withholding: '0.00', net: '0.00' })
  })
})

describe('reports', () => {
  it('the home: the personnel cost is an expense (accrual by month, cash the net paid), a «personnel» row; dividends never', async () => {
    const w = await world()
    await payroll(w, { gross: '2300', paidOn: '2026-12-15', bankAccountId: w.bank.id })
    await distribution(w, { gross: '810' })
    const accrual = await accountingDashboard(w.accountant, { legalEntityId: w.minerva.id, from: '2026-12', to: '2026-12' })
    expect(accrual.figures).toMatchObject({ income: '0.00', expenses: '2656.50', result: '-2656.50', personnel: '2656.50', distributions: '810.00', recordedExpenses: '2656.50' })
    expect(accrual.expensesByCategory).toEqual([{ kind: 'personnel', category: null, amount: '2656.50' }])
    expect(accrual.months[0]).toMatchObject({ expenses: '2656.50', cashOut: '2150.50', accrualCount: 1, cashCount: 1 })
    const cash = await accountingDashboard(w.accountant, { legalEntityId: w.minerva.id, from: '2026-12', to: '2026-12', basis: 'cash' })
    expect(cash.figures).toMatchObject({ expenses: '2150.50', result: '-2150.50', personnel: '2150.50', distributions: '810.00' })
    expect(cash.cashTotals).toEqual({ in: '0.00', out: '2150.50', net: '-2150.50' })
    expect(cash.hasActivity).toBe(true)
    // The card still went down by the dividend.
    expect(cash.accounts.find(a => a.id === w.card.id)!.balance).toBe('-810.00')
  })

  it('the expense summary adds the payrolls apart; the purchase ledger, the withholdings and every tax figure stay out (no IGI)', async () => {
    const w = await world()
    await createExpenseCategory(w.accountant, { name: 'Sous i salaris' })
    await payroll(w, { gross: '2300', irpfWithholding: '100', paidOn: '2026-12-15', bankAccountId: w.bank.id })
    await distribution(w, { gross: '810' })
    const summary = await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, ...DEC })
    expect(summary.personnel).toEqual({ count: 1, gross: '2300.00', employerCass: '356.50', cost: '2656.50' })
    expect(summary.categories).toEqual([])
    expect(summary.totals).toEqual({ count: 0, baseTotal: '0.00', deductibleTax: '0.00', nonDeductibleTax: '0.00', cost: '0.00' })
    // A payroll of the month counts in any range that touches its month.
    expect((await expenseSummary(w.accountant, { legalEntityId: w.minerva.id, from: '2026-12-20', to: '2026-12-31' })).personnel.count).toBe(1)
    expect(await expenseRegister(w.accountant, { legalEntityId: w.minerva.id, ...DEC })).toEqual([])
    expect(await expenseWithholdings(w.accountant, { legalEntityId: w.minerva.id, year: 2026 })).toEqual([])
  })
})

describe('closed period', () => {
  it('amounts, month and deletion of a closed month are held; its payment can still be noted; distributions are held too', async () => {
    const w = await world()
    const p = await payroll(w, { gross: '2300', period: '2026-11' })
    const d = await distribution(w, { gross: '100', paidOn: '2026-11-30' })
    await setExpensesPeriod(w.admin, w.minerva.id, { closedUntil: '2026-11-30', reason: 'Presentat' })
    await expectFail(payroll(w, { employeeId: w.ana.id, gross: '1000', period: '2026-11' }), 409, 'period_closed')
    await expectFail(updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ gross: '2400', version: p.version })), 409, 'period_closed')
    await expectFail(updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ period: '2026-12', version: p.version })), 409, 'period_closed')
    await expectFail(deletePayroll(w.accountant, p.id), 409, 'period_closed')
    // The form sends the same amounts in another spelling: still only a payment.
    const paid = await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ gross: '2300.00', workerCassPercent: '6.50', paidOn: '2026-12-01', bankAccountId: w.bank.id, version: p.version }))
    expect(paid.paidOn).toBe('2026-12-01')
    await expectFail(distribution(w, { gross: '100', paidOn: '2026-11-15' }), 409, 'period_closed')
    await expectFail(updateDistribution(w.accountant, d.id, routes.updateDistribution.body.parse({ paidOn: '2026-12-01', version: d.version })), 409, 'period_closed')
    await expectFail(deleteDistribution(w.accountant, d.id), 409, 'period_closed')
    await payroll(w, { employeeId: w.ana.id, gross: '1000', period: '2026-12' })
  })
})

describe('people', () => {
  it('partners add up to 100 % at most among the active ones; archiving frees the share', async () => {
    const w = await world()
    await expectFail(createPartner(w.accountant, w.minerva.id, routes.createPartner.body.parse({ name: 'Nou', sharePercent: '0.0001' })), 400, 'shares_exceed_total')
    const ghost = await createPartner(w.accountant, w.minerva.id, routes.createPartner.body.parse({ name: 'Sense percentatge' }))
    await expectFail(updatePartner(w.accountant, ghost.id, routes.updatePartner.body.parse({ sharePercent: '10', version: ghost.version })), 400, 'shares_exceed_total')
    const less = await updatePartner(w.accountant, w.partner.id, routes.updatePartner.body.parse({ sharePercent: '90', version: w.partner.version }))
    await updatePartner(w.accountant, ghost.id, routes.updatePartner.body.parse({ sharePercent: '10', version: ghost.version }))
    expect(less.sharePercent).toBe('90.0000')
    // Another company's partners do not count.
    await createPartner(w.accountant, w.other.id, routes.createPartner.body.parse({ name: 'Altre', sharePercent: '100' }))
    expect(() => routes.createPartner.body.parse({ name: 'X', sharePercent: '100.5' })).toThrow()
  })

  it('a team link is an internal person only; employees of another company are not offered', async () => {
    const w = await world()
    const bot = await createAgent(w.admin, { name: 'Bot', scope: 'write', expiresInDays: null })
    await expectFail(createEmployee(w.accountant, w.minerva.id, routes.createEmployee.body.parse({ name: 'X', userId: bot.agent.id })), 400, 'invalid_user')
    expect((await listEmployees(w.accountant, w.other.id)).length).toBe(0)
    expect((await listEmployees(w.accountant, w.minerva.id, { active: true })).map(e => e.name)).toEqual(['Anna', 'Pol'])
  })
})

describe('permissions and audit', () => {
  it('only the accounting flag opens them: a member without it, an admin without it and an agent without it get 403', async () => {
    const w = await world()
    await getDb().update(internalMemberships).set({ canManageAccounting: false }).where(eq(internalMemberships.userId, w.admin.userId))
    const adminWithout = await loadActor(w.admin.userId)
    for (const actor of [w.plain, adminWithout]) {
      await expectFail(listPayrolls(actor, {}), 403, 'accounting_forbidden')
      await expectFail(payroll(w, { gross: '1' }, actor), 403, 'accounting_forbidden')
      await expectFail(listDistributions(actor, {}), 403, 'accounting_forbidden')
      await expectFail(distribution(w, { gross: '1' }, actor), 403, 'accounting_forbidden')
      await expectFail(listEmployees(actor, w.minerva.id), 403, 'accounting_forbidden')
      await expectFail(getPayrollSettings(actor, w.minerva.id), 403, 'accounting_forbidden')
    }
    const bot = await createAgent(w.admin, { name: 'Sense marca', scope: 'write', expiresInDays: null })
    await expectFail(listPayrolls(await actorFromBearer(`Bearer ${bot.token}`), {}), 403, 'accounting_forbidden')
  })

  it('an agent with the flag records a payroll and a dividend directly over MCP (no proposal); deleting is a confirmed action; settings stay with a person', async () => {
    const w = await world()
    const created = await createAgent(w.admin, { name: 'Grok', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    const names = toolsFor(bot, parseToolsets('Accounting')).map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(['listEmployees', 'createEmployee', 'listPartners', 'previewPayroll', 'createPayroll', 'listPayrolls', 'updatePayroll', 'deletePayroll', 'createDistribution', 'listDistributions', 'getPayrollSettings']))
    expect(names).not.toContain('setPayrollSettings')
    for (const op of ['createPayroll', 'updatePayroll', 'createDistribution', 'createEmployee', 'createPartner'] as const) expect(needsApproval(routes[op], bot, {}), op).toBe(false)
    expect(routes.deletePayroll.confirm).toBe('destructive')
    expect(routes.deleteDistribution.confirm).toBe('destructive')

    const mcp = await connect(created.token!, 'Accounting')
    const made = (await mcp.call('createPayroll', { employeeId: w.pol.id, period: '2026-12', gross: '2300', paidOn: '2026-12-15', bankAccountId: w.bank.id, idempotencyKey: 'p-1' })).ok!
    expect(made).toMatchObject({ net: '2150.50', createdBy: bot.userId })
    expect((await mcp.call('createPayroll', { employeeId: w.pol.id, period: '2026-12', gross: '2300', net: '2000' })).error).toMatchObject({ code: 'net_mismatch' })
    const div = (await mcp.call('createDistribution', { partnerId: w.partner.id, paidOn: '2026-12-15', gross: '810', bankAccountId: w.card.id })).ok!
    expect(div).toMatchObject({ net: '810.00', createdBy: bot.userId })
    const list = (await mcp.call('listPayrolls', { legalEntityId: w.minerva.id })).ok!
    expect(list.totals).toMatchObject({ count: 1, employerCost: '2656.50', unpaidCount: 0 })
    await expectFail(setPayrollSettings(bot, w.minerva.id, { workerCassPercent: '7', employerCassPercent: '15' }), 403)
  })

  it('the audit says who, what and when; never an amount nor the personal identifiers', async () => {
    const w = await world()
    const p = await payroll(w, { gross: '2300', irpfWithholding: '123.45', paidOn: '2026-12-15', bankAccountId: w.bank.id })
    await updatePayroll(w.accountant, p.id, routes.updatePayroll.body.parse({ gross: '2400', version: p.version }))
    const d = await distribution(w, { gross: '810' })
    await deleteDistribution(w.accountant, d.id)
    await updateEmployee(w.accountant, w.pol.id, routes.updateEmployee.body.parse({ nia: '111111A', version: w.pol.version }))
    const rows = await getDb().select().from(auditEvents).where(inArray(auditEvents.resourceType, ['payroll', 'distribution', 'employee', 'partner']))
    expect(rows.map(r => r.action).sort()).toEqual(['distribution.create', 'distribution.delete', 'employee.create', 'employee.create', 'employee.update', 'partner.create', 'payroll.create', 'payroll.update'])
    // Without the ids: a random UUID can contain «810».
    const text = JSON.stringify(rows.map(r => r.changes)).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, '')
    for (const secret of ['2300', '2400', '123.45', '810', '987654Z', '111111A', 'X1234567', 'C-55', iban]) expect(text, secret).not.toContain(secret)
    expect(rows.find(r => r.action === 'payroll.create')!.changes).toMatchObject({ employeeId: w.pol.id, period: '2026-12', paidOn: '2026-12-15', bankAccountId: w.bank.id })
  })
})
