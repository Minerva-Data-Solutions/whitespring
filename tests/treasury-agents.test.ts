// v0.29.0 accounting-treasury OR-7, behaviour 9, over MCP: an external agent with a token and the accounting flag reads
// the accounting home by accrual and by cash, the accounts with their balances, an account's movements (also as the
// export, always JSON) and the sales registers; it notes a transfer (a retry with the same key notes one) and a bank
// fee — direct, no proposal: a movement records what happened and moves no money —, audited as the agent and without
// amounts. Creating and editing accounts stays with an admin in person. Without the flag nothing is offered and the
// routes answer 403 accounting_forbidden. The in-app assistant notes a movement directly but holds a deletion until
// the person confirms it in the thread.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, proposals, treasuryMovements } from '../server/database/schema'
import { parseToolsets, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor } from '../server/services/access/actor'
import { createBankAccount } from '../server/services/accounting/config'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { createExpense, payExpense } from '../server/services/accounting/expenses'
import { createInvoice } from '../server/services/accounting/invoices'
import { issueInvoice } from '../server/services/accounting/issue'
import { createInvoicePayment } from '../server/services/accounting/payments'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createTreasuryMovement, getBankAccount } from '../server/services/accounting/treasury'
import { createAgent, updateAgent } from '../server/services/agents'
import { confirmAction } from '../server/services/assistant/actions'
import { runTurn } from '../server/services/assistant/loop'
import { acceptNotice, getAssistantSettings, updateAssistantSettings } from '../server/services/assistant/settings'
import { createThread } from '../server/services/assistant/threads'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { fakeModel } from './fake-model'
import { makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'
import { calls, serviceExecutor, serviceRunner } from './route-runner'

beforeEach(resetDb)
const closers: (() => Promise<void>)[] = []
afterEach(async () => { while (closers.length) await closers.pop()!(); calls.length = 0 })

const iban = 'AD1200012030200359100100'
const fiscal = { taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', country: 'AD', active: true }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const member = await makeUser('member', 'Pol')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, member.userId))
  const owner = await loadActor(member.userId)
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva SL', currency: 'EUR', ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga SA', taxId: 'A-1', addressLine1: 'C/ 1', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  const category = await createExpenseCategory(admin, { name: 'Programari' })
  const supplier = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  const account = (body: Record<string, unknown>) => createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse(body))
  const bank = await account({ name: 'Banc', iban, openingBalance: '1000', openingDate: '2026-11-01' })
  const card = await account({ name: 'Targeta', kind: 'card', openingDate: '2026-11-01' })

  // November: an invoice of 100 + 4.5 % IGI collected into the bank, and an expense of 40.00 paid from it.
  const draft = await createInvoice(owner, routes.createInvoice.body.parse({ legalEntityId: minerva.id, clientId: client.id, issueDate: '2026-11-02', lines: [{ description: 'Feina', quantity: '1', unitPrice: '100', taxRateId: igi.id }] }))
  const invoice = await issueInvoice(owner, draft.id, { version: draft.version })
  const payment = await createInvoicePayment(owner, invoice.id, routes.createInvoicePayment.body.parse({ amount: '104.50', paidOn: '2026-11-05', method: 'transfer', bankAccountId: bank.id }))
  const expense = await createExpense(owner, routes.createExpense.body.parse({ legalEntityId: minerva.id, supplierId: supplier.id, categoryId: category.id, documentKind: 'full', issueDate: '2026-11-20', documentNumber: 'F-1', lines: [{ base: '40' }] }))
  await payExpense(owner, expense.id, routes.payExpense.body.parse({ method: 'card', version: expense.version, paidOn: '2026-11-25', bankAccountId: bank.id }))

  const bot = await createAgent(admin, { name: 'Grok', scope: 'write', expiresInDays: null })
  await updateAgent(admin, bot.agent.id, { canManageAccounting: true })
  const plain = await createAgent(admin, { name: 'Sense marca', scope: 'write', expiresInDays: null })
  return { admin, owner, minerva, bank, card, invoice, payment, bot: bot.token!, plain: plain.token! }
}

/** Every route of the treasury phase an agent may use (OR-2…OR-6), and the two that stay with an admin in person. */
const AGENT_TOOLS = ['accountingDashboard', 'listBankAccounts', 'getBankAccount', 'listAccountMovements', 'exportAccountMovements',
  'createTreasuryMovement', 'deleteTreasuryMovement', 'exportInvoiceRegister', 'exportPaymentRegister']
const PERSON_ONLY = ['createBankAccount', 'updateBankAccount']
const EXPORTS = ['exportAccountMovements', 'exportInvoiceRegister', 'exportPaymentRegister']

const call = (token: string, method: string, path: string, body?: unknown) => serviceRunner({ method, path: `/api/v1${path}`, body, headers: {} }, token)
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))
const YEAR = { from: '2026-01', to: '2026-12' }
const NOV = { from: '2026-11-01', to: '2026-11-30' }

describe('treasury over MCP (OR-7)', () => {
  it('the Accounting tools carry the home, the accounts, the movements and the registers, with summaries a model can follow', async () => {
    const w = await world()
    const mcp = await connect(w.bot, 'Accounting')
    const tools = await mcp.tools()
    const names = tools.map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(AGENT_TOOLS))
    // Adding or editing an account is an admin's, in person.
    for (const n of PERSON_ONLY) expect(names, n).not.toContain(n)
    // The exports are tools in JSON: the model never picks the CSV.
    for (const n of EXPORTS) expect(Object.keys(tools.find(t => t.name === n)!.inputSchema.properties), n).not.toContain('format')

    const about = (n: string) => tools.find(t => t.name === n)!.description
    expect(about('accountingDashboard')).toMatch(/basis=accrual.*by invoice date.*basis=cash.*by the day the money moved.*transfers never count/)
    expect(about('accountingDashboard')).toMatch(/at most 36/)
    expect(about('createTreasuryMovement')).toMatch(/moves no money/)
    expect(about('createTreasuryMovement')).toMatch(/direct for agents/)
    expect(about('createTreasuryMovement')).toMatch(/never note them again/)
    expect(about('createTreasuryMovement')).toMatch(/Pass idempotencyKey/)
    expect(about('deleteTreasuryMovement')).toMatch(/listAccountMovements/)
    expect(about('listAccountMovements')).toMatch(/default the last 90 days; at most 366/)
    expect(about('listBankAccounts')).toMatch(/admin in the app/)
    for (const n of ['exportInvoiceRegister', 'exportPaymentRegister', 'exportAccountMovements']) expect(about(n), n).toMatch(/always the JSON/)
    const input = (n: string) => tools.find(t => t.name === n)!.inputSchema.properties
    expect(input('createTreasuryMovement').amount!.description).toMatch(/Decimal string.*"-12.50"/)
    expect(input('accountingDashboard').basis!.description).toMatch(/accrual.*cash/)
    for (const t of tools.filter(t => AGENT_TOOLS.includes(t.name)))
      expect(t.description, t.name).toMatch(/Error codes: .*accounting_forbidden/)

    const init = await mcp.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    for (const n of ['accountingDashboard', 'listBankAccounts', 'createTreasuryMovement', 'exportInvoiceRegister', 'exportPaymentRegister'])
      expect(init.instructions, n).toContain(n)
  })

  it('behaviour 9: the home by both bases, balances, a transfer (once per key) and a bank fee, movements and registers as JSON; no proposal, audited without amounts', async () => {
    const w = await world()
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    const mcp = await connect(w.bot, 'Accounting')

    // The home: accrual counts the invoice's base and the expense's cost; cash, the money in and out.
    const accrual = (await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, ...YEAR })).ok!
    expect(accrual).toMatchObject({ basis: 'accrual', currency: 'EUR', expensesApply: true, figures: { income: '100.00', expenses: '40.00', result: '60.00', depreciation: '0.00' } })
    const cash = (await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, ...YEAR, basis: 'cash' })).ok!
    expect(cash).toMatchObject({ basis: 'cash', figures: { income: '104.50', expenses: '40.00', result: '64.50', depreciation: null } })
    expect(cash.accounts.map((a: { name: string, kind: string, balance: string }) => [a.name, a.kind, a.balance])).toEqual([['Banc', 'bank', '1064.50'], ['Targeta', 'card', '0.00']])
    expect((await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, from: '2023-12', to: '2026-12' })).error).toMatchObject({ code: 'invalid_month_range' })

    // The accounts with today's balance.
    const accounts = (await mcp.call('listBankAccounts', { id: w.minerva.id, active: 'true' })).ok!
    expect(accounts.map((a: { id: string, balance: string }) => [a.id, a.balance])).toEqual([[w.bank.id, '1064.50'], [w.card.id, '0.00']])

    // «Passa 500 € del banc a la targeta»: one transfer, even if the agent retries with the same key.
    const args = { id: w.minerva.id, kind: 'transfer', accountId: w.bank.id, toAccountId: w.card.id, movedOn: '2026-11-28', amount: '500.00', concept: 'Targeta de l\'equip', idempotencyKey: 'tr-1' }
    const transfer = (await mcp.call('createTreasuryMovement', args)).ok!
    expect(transfer).toMatchObject({ kind: 'transfer', accountId: w.bank.id, toAccountId: w.card.id, amount: '500.00', createdBy: bot.userId })
    expect((await mcp.call('createTreasuryMovement', args)).ok!.id).toBe(transfer.id)
    expect(await getDb().select().from(treasuryMovements)).toHaveLength(1)
    // «Apunta la comissió del banc»: a negative adjustment with its concept.
    const fee = (await mcp.call('createTreasuryMovement', { id: w.minerva.id, kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-30', amount: '-12.50', concept: 'Comissió del banc', idempotencyKey: 'fee-1' })).ok!
    expect(fee).toMatchObject({ kind: 'adjustment', toAccountId: null, amount: '-12.50' })
    // What the contract says: never to the same account, never in the future.
    expect((await mcp.call('createTreasuryMovement', { ...args, toAccountId: w.bank.id, idempotencyKey: 'tr-2' })).error).toMatchObject({ code: 'invalid_account' })
    expect((await mcp.call('createTreasuryMovement', { ...args, movedOn: '2999-01-01', idempotencyKey: 'tr-3' })).error).toMatchObject({ code: 'moved_on_future' })

    // The balances moved on both accounts; the cash basis counts the fee but not the transfer.
    expect((await mcp.call('getBankAccount', { id: w.bank.id })).ok).toMatchObject({ balance: '552.00', beforeOpening: 0, currencyMismatch: 0 })
    expect((await mcp.call('getBankAccount', { id: w.card.id })).ok).toMatchObject({ balance: '500.00' })
    const after = (await mcp.call('accountingDashboard', { legalEntityId: w.minerva.id, ...YEAR, basis: 'cash' })).ok!
    expect(after.figures).toMatchObject({ income: '104.50', expenses: '52.50', result: '52.00', adjustmentsOut: '12.50' })
    expect(after.months.find((m: { month: string }) => m.month === '2026-11')).toMatchObject({ cashIn: '104.50', cashOut: '52.50', net: '52.00' })

    // The account's movements, and the export as the same JSON (the model cannot ask for the CSV).
    const movements = (await mcp.call('listAccountMovements', { id: w.bank.id, ...NOV })).ok!
    expect(movements).toMatchObject({ balanceBefore: '1000.00', balanceAfter: '552.00' })
    expect(movements.movements.map((m: { type: string, amount: string, balance: string }) => [m.type, m.amount, m.balance])).toEqual([
      ['payment', '104.50', '1104.50'], ['expense', '-40.00', '1064.50'], ['transfer_out', '-500.00', '564.50'], ['adjustment', '-12.50', '552.00'],
    ])
    expect(movements.movements[2]).toMatchObject({ id: transfer.id, counterAccount: { id: w.card.id, name: 'Targeta' } })
    expect((await mcp.call('exportAccountMovements', { id: w.bank.id, ...NOV, format: 'csv' })).ok).toEqual(movements)
    expect((await mcp.call('listAccountMovements', { id: w.bank.id, from: '2025-01-01', to: '2026-11-30' })).error).toMatchObject({ code: 'invalid_date_range' })

    // For the adviser: the quarter's registers of issued invoices and of payments, as JSON.
    const Q4 = { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-12-31' }
    const invoices = (await mcp.call('exportInvoiceRegister', Q4)).ok!
    expect(invoices.rows).toEqual([expect.objectContaining({ invoiceId: w.invoice.id, number: w.invoice.number, base: '100.00', tax: '4.50', total: '104.50', paidTotal: '104.50', pendingTotal: '0.00' })])
    expect(invoices.totals).toEqual([expect.objectContaining({ currency: 'EUR', documents: 1, base: '100.00', total: '104.50' })])
    const payments = (await mcp.call('exportPaymentRegister', Q4)).ok!
    expect(payments.rows).toEqual([expect.objectContaining({ paymentId: w.payment.id, paidOn: '2026-11-05', amount: '104.50', bankAccountName: 'Banc' })])
    expect((await mcp.call('exportPaymentRegister', { ...Q4, to: '2027-12-31' })).error).toMatchObject({ code: 'invalid_date_range' })

    // A fee noted by mistake: the agent deletes it (over MCP there is no thread to confirm in) and the balance goes back.
    expect((await mcp.call('deleteTreasuryMovement', { id: fee.id })).ok).toEqual({ ok: true })
    expect((await mcp.call('getBankAccount', { id: w.bank.id })).ok).toMatchObject({ balance: '564.50' })

    // Nothing waited for a person, and the audit has the agent and never an amount or a concept.
    expect(await getDb().select().from(proposals)).toEqual([])
    expect(calls).not.toContain('createProposal')
    const created = await audits('treasury_movement.create')
    expect(created.map(e => [e.actorId, e.resourceId])).toEqual(expect.arrayContaining([[bot.userId, transfer.id], [bot.userId, fee.id]]))
    expect(created).toHaveLength(2)
    expect((await audits('treasury_movement.delete')).map(e => [e.actorId, e.resourceId])).toEqual([[bot.userId, fee.id]])
    for (const e of [...created, ...await audits('treasury_movement.delete')]) {
      expect(Object.keys(e.changes as object).sort(), e.action).toEqual(['accountId', 'kind', 'legalEntityId', 'movedOn', 'toAccountId'])
      expect(JSON.stringify(e.changes), e.action).not.toMatch(/500\.00|12\.50|Comissió|Targeta de l/)
    }
  })

  it('without the flag: no treasury tool and 403 accounting_forbidden; with it, accounts stay with an admin in person; nothing asks for an approval', async () => {
    const w = await world()
    const plain = await actorFromBearer(`Bearer ${w.plain}`)
    expect(toolsFor(plain, parseToolsets('all')).filter(t => [...AGENT_TOOLS, ...PERSON_ONLY].includes(t.name))).toEqual([])
    expect((await connect(w.plain, 'Accounting,Projects').then(m => m.tools())).filter(t => AGENT_TOOLS.includes(t.name))).toEqual([])
    const movement = await createTreasuryMovement(w.owner, w.minerva.id, routes.createTreasuryMovement.body.parse({ kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-30', amount: '-3', concept: 'Comissió' }))
    const range = `legalEntityId=${w.minerva.id}&from=2026-10-01&to=2026-12-31`
    for (const [method, path, body] of [
      ['GET', `/accounting/dashboard?legalEntityId=${w.minerva.id}`, undefined], ['GET', `/legal-entities/${w.minerva.id}/bank-accounts`, undefined],
      ['GET', `/bank-accounts/${w.bank.id}`, undefined], ['GET', `/bank-accounts/${w.bank.id}/movements`, undefined],
      ['GET', `/bank-accounts/${w.bank.id}/movements/export?format=json`, undefined], ['GET', `/invoices/register?${range}&format=json`, undefined],
      ['GET', `/invoice-payments/register?${range}&format=json`, undefined], ['DELETE', `/treasury-movements/${movement.id}`, undefined],
      ['POST', `/legal-entities/${w.minerva.id}/treasury-movements`, { kind: 'transfer', accountId: w.bank.id, toAccountId: w.card.id, amount: '1' }],
    ] as const)
      expect(await call(w.plain, method, path, body), `${method} ${path}`).toMatchObject({ status: 403, json: { data: { code: 'accounting_forbidden' } } })
    expect((await getBankAccount(w.owner, w.bank.id)).balance).toBe('1061.50') // the movement is still there

    // With the flag, an agent still cannot add or edit an account: that is an admin's, in person.
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    expect(toolsFor(bot, parseToolsets('all')).map(t => t.name)).not.toEqual(expect.arrayContaining(PERSON_ONLY))
    expect(await call(w.bot, 'POST', `/legal-entities/${w.minerva.id}/bank-accounts`, { name: 'Caixa', kind: 'cash' })).toMatchObject({ status: 403, json: { data: { code: 'agent_not_allowed' } } })
    expect(await call(w.bot, 'PATCH', `/bank-accounts/${w.bank.id}`, { name: 'Banc nou', version: w.bank.version })).toMatchObject({ status: 403, json: { data: { code: 'agent_not_allowed' } } })

    // A movement records what happened and moves no money: no treasury route waits for an approval, for an agent either.
    for (const n of AGENT_TOOLS) {
      expect((routes as Record<string, Contract>)[n]!.approval, n).toBeUndefined()
      expect(needsApproval((routes as Record<string, Contract>)[n]!, bot, { kind: 'transfer', amount: '1' }), n).toBe(false)
    }
  })

  it('the in-app assistant notes a movement directly and holds its deletion until the person confirms it in the thread', async () => {
    const w = await world()
    const wrong = await createTreasuryMovement(w.admin, w.minerva.id, routes.createTreasuryMovement.body.parse({ kind: 'transfer', accountId: w.bank.id, toAccountId: w.card.id, movedOn: '2026-11-28', amount: '50' }))
    const script = [
      { tools: [{ name: 'searchTools', args: { query: 'transferència comissió del banc' } }] },
      { tools: [
        { name: 'createTreasuryMovement', args: { id: w.minerva.id, kind: 'adjustment', accountId: w.bank.id, movedOn: '2026-11-30', amount: '-12.50', concept: 'Comissió del banc' } },
        { name: 'deleteTreasuryMovement', args: { id: wrong.id } },
      ] },
      { text: 'He apuntat la comissió; esborrar la transferència ho has de confirmar.' },
    ]
    const model = await fakeModel(script)
    closers.push(model.close)
    Object.assign(process.env, { AI_API_KEY: 'sk-test-secret', AI_BASE_URL: model.url, AI_MODEL: 'test-model', AI_ALLOW_PRIVATE_ADDRESS: 'on' })
    const s = await getAssistantSettings(w.admin)
    await updateAssistantSettings(w.admin, { version: s.version, enabled: true, acceptNotice: true })
    await acceptNotice(w.admin)

    const t = await createThread(w.admin, {})
    const res = await runTurn(w.admin, t.id, { text: 'Apunta la comissió del banc i esborra la transferència d\'ahir' }, { runner: serviceRunner })
    expect(res.error).toBeNull()
    // The adjustment ran (direct); the deletion waits in the thread as a destructive action.
    expect(calls).toContain('createTreasuryMovement')
    expect(calls).not.toContain('deleteTreasuryMovement')
    expect(res.thread.actions.map(a => [a.kind, a.operation, a.status])).toEqual([['destructive', 'deleteTreasuryMovement', 'pending']])
    expect((await getBankAccount(w.admin, w.bank.id)).balance).toBe('1002.00') // 1064.50 − 50 − 12.50
    expect(JSON.stringify(model.requests[2]!.body.messages)).toContain('waiting_for_confirmation')

    // The person confirms: it runs as the person and the transfer is undone.
    expect((await confirmAction(w.admin, res.thread.actions[0]!.id, serviceExecutor)).status).toBe('confirmed')
    expect((await getBankAccount(w.admin, w.bank.id)).balance).toBe('1052.00')
    expect((await audits('treasury_movement.delete')).map(e => [e.actorId, e.resourceId])).toEqual([[w.admin.userId, wrong.id]])
  })
})
