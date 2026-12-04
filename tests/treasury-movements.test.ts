// v0.29.0 accounting-treasury OR-3: movements and balance of a treasury account (behaviour 5). The balance is the
// opening balance plus the movements from the opening date: payments received (+), recorded expenses paid from it (−
// what the bank charged, else what was payable), transfers (− leaving, + arriving) and adjustments (signed). Movements
// before the opening date or not in the account's currency do not count and are counted. Transfers and adjustments are
// direct (agents too), never between companies or currencies; deleting one undoes it. Audited without amounts.
import { eq, inArray, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb, type Tx } from '../server/database'
import { auditEvents, bankAccounts, internalMemberships, treasuryMovements } from '../server/database/schema'
import { inputSchemaFor, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount, listBankAccounts, updateBankAccount } from '../server/services/accounting/config'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { archiveExpense, createExpense, payExpense } from '../server/services/accounting/expenses'
import { createInvoice } from '../server/services/accounting/invoices'
import { issueInvoice } from '../server/services/accounting/issue'
import { createInvoicePayment } from '../server/services/accounting/payments'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { accountBalances, accountMovementsCsv, createTreasuryMovement, deleteTreasuryMovement, getBankAccount, listAccountMovements } from '../server/services/accounting/treasury'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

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

const iban = 'AD1200012030200359100100'
const fiscal = { taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', country: 'AD', active: true }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva SL', currency: 'EUR', ...fiscal })
  const other = await saveLegalEntity(admin, { name: 'Altra', legalName: 'Altra SL', currency: 'EUR', ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga SA', taxId: 'A-1', addressLine1: 'C/ 1', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  const category = await createExpenseCategory(admin, { name: 'Programari' })
  const supplier = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  const account = (legalEntityId: string, body: Record<string, unknown>) => createBankAccount(admin, legalEntityId, routes.createBankAccount.body.parse(body))
  const bank = await account(minerva.id, { name: 'Banc', iban, openingBalance: '1000', openingDate: '2026-11-01' })
  const cash = await account(minerva.id, { name: 'Caixa', kind: 'cash', openingBalance: '50', openingDate: '2026-11-01' })
  const usd = await account(minerva.id, { name: 'Dòlars', kind: 'card', currency: 'USD', openingDate: '2026-11-01' })
  const foreign = await account(other.id, { name: 'Compte de l\'altra', iban, openingDate: '2026-11-01' })
  return { admin, accountant, minerva, other, igi, client, category, supplier, bank, cash, usd, foreign }
}
type World = Awaited<ReturnType<typeof world>>

/** An issued invoice of 100 + 4.5 % IGI = 104.50. */
async function invoice(w: World, issueDate = '2026-11-02') {
  const d = await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.minerva.id, clientId: w.client.id, issueDate, lines: [{ description: 'Feina', quantity: '1', unitPrice: '100', taxRateId: w.igi.id }] }))
  return issueInvoice(w.accountant, d.id, { version: d.version })
}
const payInvoice = (w: World, invoiceId: string, amount: string, paidOn: string, bankAccountId: string) =>
  createInvoicePayment(w.accountant, invoiceId, routes.createInvoicePayment.body.parse({ amount, paidOn, method: 'transfer', bankAccountId }))
let n = 0
/** A recorded expense of 40.00 (no tax), paid from `bankAccountId` on `paidOn`. */
async function paidExpense(w: World, paidOn: string, bankAccountId: string, extra: Record<string, unknown> = {}) {
  const e = await createExpense(w.accountant, routes.createExpense.body.parse({ legalEntityId: w.minerva.id, supplierId: w.supplier.id, categoryId: w.category.id, documentKind: 'full', issueDate: '2026-10-20', documentNumber: `F-${++n}`, lines: [{ base: '40' }] }))
  return payExpense(w.accountant, e.id, routes.payExpense.body.parse({ method: 'card', version: e.version, paidOn, bankAccountId, ...extra }))
}
const move = (actor: Actor, legalEntityId: string, body: Record<string, unknown>, key?: string) =>
  createTreasuryMovement(actor, legalEntityId, routes.createTreasuryMovement.body.parse(body), key)
const NOV = { from: '2026-11-01', to: '2026-11-30' }

describe('balance and movements (behaviour 5)', () => {
  it('balance = opening + movements since the opening date, oldest first with the running balance; transfers move both accounts', async () => {
    const w = await world()
    const inv = await invoice(w)
    await payInvoice(w, inv.id, '104.50', '2026-11-05', w.bank.id)
    await paidExpense(w, '2026-11-03', w.bank.id) // − payable 40.00
    await paidExpense(w, '2026-11-05', w.bank.id, { chargedAmount: '41.20' }) // − what the bank charged
    const t = await move(w.accountant, w.minerva.id, { kind: 'transfer', accountId: w.bank.id, toAccountId: w.cash.id, movedOn: '2026-11-10', amount: '200', concept: 'Caixa de la setmana' })
    await move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-30', amount: '-12.50', concept: 'Comissió del banc' })

    const list = await listAccountMovements(w.accountant, w.bank.id, NOV)
    expect(list).toMatchObject({ account: { id: w.bank.id, name: 'Banc', kind: 'bank', currency: 'EUR' }, openingBalance: '1000.00', openingDate: '2026-11-01', ...NOV, balanceBefore: '1000.00', balanceAfter: '810.80', beforeOpening: 0, currencyMismatch: 0 })
    expect(list.movements.map(m => [m.date, m.type, m.amount, m.balance, m.concept])).toEqual([
      ['2026-11-03', 'expense', '-40.00', '960.00', 'Cloud Inc'],
      ['2026-11-05', 'payment', '104.50', '1064.50', 'Botiga'],
      ['2026-11-05', 'expense', '-41.20', '1023.30', 'Cloud Inc'],
      ['2026-11-10', 'transfer_out', '-200.00', '823.30', 'Caixa de la setmana'],
      ['2026-11-30', 'adjustment', '-12.50', '810.80', 'Comissió del banc'],
    ])
    expect(list.movements[1]).toMatchObject({ document: { kind: 'invoice', id: inv.id, number: inv.number }, counterAccount: null })
    expect(list.movements[0]!.document).toMatchObject({ kind: 'expense', number: expect.any(String) })
    expect(list.movements[3]).toMatchObject({ id: t.id, counterAccount: { id: w.cash.id, name: 'Caixa' }, document: null })

    expect(await getBankAccount(w.accountant, w.bank.id)).toMatchObject({ id: w.bank.id, balance: '810.80', beforeOpening: 0, currencyMismatch: 0 })
    expect((await listAccountMovements(w.accountant, w.cash.id, NOV)).movements.map(m => [m.type, m.amount, m.balance, m.counterAccount?.name])).toEqual([['transfer_in', '200.00', '250.00', 'Banc']])
    expect((await listBankAccounts(w.accountant, w.minerva.id)).map(a => [a.name, a.balance])).toEqual([['Banc', '810.80'], ['Caixa', '250.00'], ['Dòlars', '0.00']])
    // For the dashboard: the active accounts of the company with their balance at a day (and whether each is the default
    // one, which the dashboard orders by).
    expect(await accountBalances(getDb(), w.minerva.id, '2026-11-05')).toEqual([
      { id: w.bank.id, name: 'Banc', kind: 'bank', currency: 'EUR', balance: '1023.30', isDefault: false },
      { id: w.cash.id, name: 'Caixa', kind: 'cash', currency: 'EUR', balance: '50.00', isDefault: false },
      { id: w.usd.id, name: 'Dòlars', kind: 'card', currency: 'USD', balance: '0.00', isDefault: false },
    ])

    // A shorter range starts from the balance before it.
    const late = await listAccountMovements(w.accountant, w.bank.id, { from: '2026-11-06', to: '2026-11-30' })
    expect([late.balanceBefore, late.movements.length, late.balanceAfter]).toEqual(['1023.30', 2, '810.80'])
  })

  it('what is before the opening date does not count but is counted; archived or to-confirm expenses never count', async () => {
    const w = await world()
    const inv = await invoice(w, '2026-10-01')
    await payInvoice(w, inv.id, '50', '2026-10-15', w.bank.id) // before 1 November
    await payInvoice(w, inv.id, '54.50', '2026-11-02', w.bank.id)
    const archived = await paidExpense(w, '2026-11-04', w.bank.id)
    await archiveExpense(w.accountant, archived.id, { version: archived.version, reason: 'Duplicada' })
    const list = await listAccountMovements(w.accountant, w.bank.id, { from: '2026-10-01', to: '2026-11-30' })
    expect(list.movements.map(m => [m.date, m.amount, m.balance])).toEqual([['2026-11-02', '54.50', '1054.50']])
    expect([list.balanceBefore, list.beforeOpening]).toEqual(['1000.00', 1])
    expect(await getBankAccount(w.accountant, w.bank.id)).toMatchObject({ balance: '1054.50', beforeOpening: 1 })
    // Moving the opening date back counts it.
    const b = await getBankAccount(w.accountant, w.bank.id)
    await updateBankAccount(w.admin, w.bank.id, { openingDate: '2026-10-01', version: b.version })
    expect(await getBankAccount(w.accountant, w.bank.id)).toMatchObject({ balance: '1104.50', beforeOpening: 0 })
  })

  it('nothing is converted: what is not in the account\'s currency does not add up and is counted apart', async () => {
    const w = await world()
    // A paid expense (company currency, EUR) from the USD card: not added.
    await paidExpense(w, '2026-11-03', w.usd.id, { chargedAmount: '43.10' })
    expect(await getBankAccount(w.accountant, w.usd.id)).toMatchObject({ balance: '0.00', currencyMismatch: 1 })
    expect((await listAccountMovements(w.accountant, w.usd.id, NOV)).movements).toEqual([])
    // An account whose currency changed after a payment in euros arrived (before v0.29.0 the API allowed it; now it is
    // 409 currency_in_use, tests/treasury-accounts.test.ts).
    const inv = await invoice(w)
    await payInvoice(w, inv.id, '104.50', '2026-11-05', w.cash.id)
    await getDb().update(bankAccounts).set({ currency: 'USD' }).where(eq(bankAccounts.id, w.cash.id))
    expect(await getBankAccount(w.accountant, w.cash.id)).toMatchObject({ balance: '50.00', currencyMismatch: 1 })
  })

  it('deleting a transfer or an adjustment undoes it, audited without the amount nor the concept', async () => {
    const w = await world()
    const t = await move(w.accountant, w.minerva.id, { kind: 'transfer', accountId: w.bank.id, toAccountId: w.cash.id, movedOn: '2026-11-10', amount: '200' })
    const a = await move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.cash.id, amount: '25', concept: 'Aportació del soci' })
    expect(a).toMatchObject({ kind: 'adjustment', accountId: w.cash.id, toAccountId: null, movedOn: '2026-12-03', amount: '25.00', concept: 'Aportació del soci', createdBy: w.accountant.userId })
    expect((await getBankAccount(w.accountant, w.cash.id)).balance).toBe('275.00')
    expect(await deleteTreasuryMovement(w.accountant, t.id)).toEqual({ ok: true })
    await deleteTreasuryMovement(w.accountant, a.id)
    expect([(await getBankAccount(w.accountant, w.bank.id)).balance, (await getBankAccount(w.accountant, w.cash.id)).balance]).toEqual(['1000.00', '50.00'])
    await expectFail(deleteTreasuryMovement(w.accountant, t.id), 404, 'not_found')

    const events = await getDb().select().from(auditEvents).where(inArray(auditEvents.resourceId, [t.id, a.id]))
    expect(events.map(e => e.action).sort()).toEqual(['treasury_movement.create', 'treasury_movement.create', 'treasury_movement.delete', 'treasury_movement.delete'])
    expect(events.find(e => e.resourceId === t.id && e.action === 'treasury_movement.create')!.changes).toEqual({ legalEntityId: w.minerva.id, kind: 'transfer', accountId: w.bank.id, toAccountId: w.cash.id, movedOn: '2026-11-10' })
    // Never the amount nor the concept (the ids may contain any digits: look at the keys and the text).
    for (const e of events) {
      expect(Object.keys(e.changes as object).sort()).toEqual(['accountId', 'kind', 'legalEntityId', 'movedOn', 'toAccountId'])
      expect(JSON.stringify(e.changes)).not.toMatch(/Aportació/)
    }
  })
})

describe('what a movement may be', () => {
  it('only between active accounts of the company, two different ones in the same currency (400 invalid_account)', async () => {
    const w = await world()
    const transfer = (accountId: string, toAccountId: string) => move(w.accountant, w.minerva.id, { kind: 'transfer', accountId, toAccountId, amount: '10' })
    await expectFail(transfer(w.bank.id, w.foreign.id), 400, 'invalid_account')
    await expectFail(move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.foreign.id, amount: '1', concept: 'X' }), 400, 'invalid_account')
    await expectFail(transfer(w.bank.id, w.usd.id), 400, 'invalid_account')
    await expectFail(transfer(w.bank.id, w.bank.id), 400, 'invalid_account')
    await expectFail(transfer(w.bank.id, '00000000-0000-4000-8000-000000000000'), 400, 'invalid_account')
    const cash = await getBankAccount(w.accountant, w.cash.id)
    await updateBankAccount(w.admin, w.cash.id, { active: false, version: cash.version })
    await expectFail(transfer(w.bank.id, w.cash.id), 400, 'invalid_account')
    // An archived account keeps its balance.
    expect((await getBankAccount(w.accountant, w.cash.id)).balance).toBe('50.00')
    await expectFail(move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-12-04', amount: '1', concept: 'Demà' }), 400, 'moved_on_future')
    await expectFail(move(w.accountant, '00000000-0000-4000-8000-000000000000', { kind: 'adjustment', accountId: w.bank.id, amount: '1', concept: 'X' }), 404, 'not_found')
    expect(await getDb().select().from(treasuryMovements)).toEqual([])
  })

  it('the body: a transfer needs a destination and an amount > 0; an adjustment a concept and an amount ≠ 0', () => {
    const body = routes.createTreasuryMovement.body
    const a = '00000000-0000-4000-8000-000000000001'
    const b = '00000000-0000-4000-8000-000000000002'
    expect(body.safeParse({ kind: 'transfer', accountId: a, amount: '10' }).success).toBe(false)
    expect(body.safeParse({ kind: 'transfer', accountId: a, toAccountId: b, amount: '-10' }).success).toBe(false)
    expect(body.safeParse({ kind: 'transfer', accountId: a, toAccountId: b, amount: '0' }).success).toBe(false)
    expect(body.safeParse({ kind: 'transfer', accountId: a, toAccountId: b, amount: '10.5' }).success).toBe(true)
    expect(body.safeParse({ kind: 'adjustment', accountId: a, amount: '-3' }).success).toBe(false)
    expect(body.safeParse({ kind: 'adjustment', accountId: a, amount: '0.00', concept: 'X' }).success).toBe(false)
    expect(body.safeParse({ kind: 'adjustment', accountId: a, toAccountId: b, amount: '3', concept: 'X' }).success).toBe(false)
    expect(body.safeParse({ kind: 'adjustment', accountId: a, amount: '-3', concept: 'Comissió' }).success).toBe(true)
  })

  it('the same Idempotency-Key records it once', async () => {
    const w = await world()
    const body = { kind: 'adjustment', accountId: w.bank.id, amount: '-3', concept: 'Comissió' }
    const [one, two] = [await move(w.accountant, w.minerva.id, body, 'k-1'), await move(w.accountant, w.minerva.id, body, 'k-1')]
    expect(two.id).toBe(one.id)
    expect(await getDb().select().from(treasuryMovements)).toHaveLength(1)
    expect(routes.createTreasuryMovement.idempotencyKey).toBe(true)
  })

  it('locks the company before the accounts: a movement recorded while the account is being edited waits, never deadlocks', async () => {
    const w = await world()
    let result!: Promise<unknown>
    await getDb().transaction(async (tx: Tx) => {
      // What updateBankAccount does: the company FOR UPDATE, then the account FOR UPDATE.
      await tx.execute(sql`select id from legal_entities where id = ${w.minerva.id} for update`)
      result = move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, amount: '-3', concept: 'Comissió' })
      result.catch(() => {})
      // The movement waits on the company (a row lock: it waits on this transaction's id)…
      for (let i = 0; ; i++) {
        const { rows } = await getDb().execute<{ n: number }>(sql`select count(*)::int as n from pg_locks where not granted and locktype = 'transactionid'`)
        if (rows[0]!.n > 0) break
        if (i > 500) throw new Error('the movement never waited for the company')
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      // …without holding the account: the edit takes it at once (before the fix: a deadlock, one of the two aborted).
      await tx.execute(sql.raw(`set local lock_timeout = '2s'`))
      await tx.execute(sql`select id from bank_accounts where id = ${w.bank.id} for update`)
      await tx.update(bankAccounts).set({ name: 'Banc nou' }).where(eq(bankAccounts.id, w.bank.id))
    })
    await expect(result).resolves.toMatchObject({ kind: 'adjustment', accountId: w.bank.id })
    expect(await getDb().select().from(treasuryMovements)).toHaveLength(1)
  })
})

describe('ranges and export', () => {
  it('at most 366 days, `to` not before `from`; by default the last 90 days', async () => {
    const w = await world()
    await expectFail(listAccountMovements(w.accountant, w.bank.id, { from: '2025-12-01', to: '2026-12-02' }), 400, 'invalid_date_range')
    await expectFail(listAccountMovements(w.accountant, w.bank.id, { from: '2026-11-02', to: '2026-11-01' }), 400, 'invalid_date_range')
    expect(await listAccountMovements(w.accountant, w.bank.id, { from: '2024-01-01', to: '2024-12-31' })).toMatchObject({ balanceBefore: '1000.00', balanceAfter: '1000.00', movements: [] })
    expect(await listAccountMovements(w.accountant, w.bank.id, {})).toMatchObject({ from: '2026-09-05', to: '2026-12-03' })
    await expectFail(listAccountMovements(w.accountant, '00000000-0000-4000-8000-000000000000', {}), 404, 'not_found')
  })

  it('the CSV says what the JSON says, formulas neutralised', async () => {
    const w = await world()
    await move(w.accountant, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-02', amount: '-1.50', concept: '=HYPERLINK("x")' })
    const inv = await invoice(w)
    await payInvoice(w, inv.id, '104.50', '2026-11-05', w.bank.id)
    const json = await listAccountMovements(w.accountant, w.bank.id, NOV)
    const [head, ...lines] = accountMovementsCsv(json).trim().split(/\r?\n/)
    expect(head).toBe('date,type,concept,document,counter_account,amount,balance,currency')
    expect(lines).toEqual([
      `2026-11-02,adjustment,"'=HYPERLINK(""x"")",,,-1.50,998.50,EUR`,
      `2026-11-05,payment,Botiga,${inv.number},,104.50,1103.00,EUR`,
    ])
  })
})

describe('who', () => {
  it('only with the accounting flag (finance is not enough); an agent with the flag records and deletes directly', async () => {
    const w = await world()
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    await expectFail(getBankAccount(finance, w.bank.id), 403, 'accounting_forbidden')
    await expectFail(listAccountMovements(finance, w.bank.id, {}), 403, 'accounting_forbidden')
    await expectFail(listBankAccounts(finance, w.minerva.id), 403, 'accounting_forbidden')
    await expectFail(move(finance, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, amount: '1', concept: 'X' }), 403, 'accounting_forbidden')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    const noFlag = await actorFromBearer(`Bearer ${created.token}`)
    await expectFail(move(noFlag, w.minerva.id, { kind: 'adjustment', accountId: w.bank.id, amount: '1', concept: 'X' }), 403, 'accounting_forbidden')
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    for (const c of [routes.getBankAccount, routes.listAccountMovements, routes.exportAccountMovements, routes.createTreasuryMovement, routes.deleteTreasuryMovement]) expect(() => authorize(c, bot)).not.toThrow()
    const body = { kind: 'transfer', accountId: w.bank.id, toAccountId: w.cash.id, amount: '20' }
    expect(needsApproval(routes.createTreasuryMovement, bot, body)).toBe(false)
    expect(needsApproval(routes.deleteTreasuryMovement, bot, {})).toBe(false)
    expect(routes.deleteTreasuryMovement.confirm).toBe('destructive')
    const t = await move(bot, w.minerva.id, body)
    expect((await getBankAccount(bot, w.cash.id)).balance).toBe('70.00')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, t.id))
    expect(ev).toMatchObject({ action: 'treasury_movement.create', actorId: created.agent.id })
    await deleteTreasuryMovement(bot, t.id)
    // The reads are MCP tools (the export answers JSON, without `format`).
    const tools = toolsFor(bot, new Set(['Accounting']))
    for (const name of ['getBankAccount', 'listAccountMovements', 'exportAccountMovements', 'createTreasuryMovement', 'deleteTreasuryMovement']) expect(tools.find(t => t.name === name), name).toBeDefined()
    expect(Object.keys(inputSchemaFor(tools.find(t => t.name === 'exportAccountMovements')!.contract).shape)).not.toContain('format')
  })
})
