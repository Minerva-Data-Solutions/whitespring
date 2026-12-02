// v0.26.0 accounting-invoicing OR-6: payments and due dates (behaviours 7 and 10). Payments are registered on an
// issued invoice, never more than what is pending (total − issued credit notes − payments); the payment state is
// derived when reading; an overdue invoice is notified once to whoever has the accounting flag.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, notifications } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount } from '../server/services/accounting/config'
import { today } from '../server/services/accounting/documents'
import { createInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { runInvoiceOverdueNotices } from '../server/services/accounting/overdue-notices'
import { createInvoicePayment, deleteInvoicePayment, listInvoicePayments } from '../server/services/accounting/payments'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { approveProposal, createProposal, type Executor } from '../server/services/proposals'
import { saveLegalEntity, updateSettings } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => { vi.useRealTimers() })

async function flagged(role: 'member' | 'admin', name: string, flags: { canManageAccounting?: boolean, canViewFinance?: boolean }) {
  const u = await makeUser(role, name)
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, u.userId))
  return loadActor(u.userId)
}

const fiscal = { legalName: 'Minerva Data Solutions SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella' }
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await flagged('member', 'Mia', { canManageAccounting: true })
  const financeOnly = await flagged('member', 'Fina', { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
  await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '0', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', dueDays: 15 })
  const s = (await listNumberSeries(admin, minerva.id)).find(x => x.kind === 'invoice')!
  await updateNumberSeries(admin, s.id, { pattern: s.pattern, nextNumber: 400, resetYearly: false, version: s.version })
  return { admin, accountant, financeOnly, minerva, client, day: await today(getDb()) }
}
type World = Awaited<ReturnType<typeof world>>

/** An issued invoice for `amount` (0 % tax, so total = amount), issued on `issueDate` (due 15 days later unless `dueDate`). */
async function issued(w: World, amount = '100', issueDate = w.day, dueDate?: string) {
  const d = await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id, issueDate, ...(dueDate ? { dueDate } : {}), lines: [{ description: 'Feina', quantity: '1', unitPrice: amount }] }))
  return issueInvoice(w.accountant, d.id, { version: d.version })
}
const pay = (actor: Actor, invoiceId: string, amount: string, extra: Record<string, unknown> = {}, key?: string) =>
  createInvoicePayment(actor, invoiceId, routes.createInvoicePayment.body.parse({ amount, method: 'transfer', ...extra }), key)
const state = async (w: World, id: string) => {
  const i = await getInvoice(w.accountant, id)
  return [i.paidTotal, i.pendingTotal, i.paymentStatus, i.overdue]
}

describe('payments (behaviour 10)', () => {
  it('two partial payments leave the invoice paid; one more cent is rejected', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    expect(await state(w, inv.id)).toEqual(['0.00', '100.00', 'unpaid', false])
    const first = await pay(w.accountant, inv.id, '40', { paidOn: w.day, note: 'Primer termini' })
    expect(first).toMatchObject({ invoiceId: inv.id, amount: '40.00', method: 'transfer', paidOn: w.day, note: 'Primer termini', bankAccount: null, createdBy: w.accountant.userId })
    expect(await state(w, inv.id)).toEqual(['40.00', '60.00', 'partial', false])
    await expectFail(pay(w.accountant, inv.id, '60.01'), 409, 'overpaid')
    const err = await pay(w.accountant, inv.id, '61').catch((e: { data: { pendingTotal: string } }) => e.data.pendingTotal)
    expect(err).toBe('60.00')
    await pay(w.accountant, inv.id, '60', { method: 'cash' })
    expect(await state(w, inv.id)).toEqual(['100.00', '0.00', 'paid', false])
    await expectFail(pay(w.accountant, inv.id, '0.01'), 409, 'overpaid')
    const list = await listInvoicePayments(w.accountant, inv.id)
    expect(list).toMatchObject({ currency: 'EUR', paidTotal: '100.00', pendingTotal: '0.00', paymentStatus: 'paid', overdue: false })
    expect(list.items.map(p => [p.amount, p.method])).toEqual([['40.00', 'transfer'], ['60.00', 'cash']])
    const ev = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.payment'))
    expect(ev).toHaveLength(2)
    expect(ev[0]).toMatchObject({ resourceType: 'invoice', resourceId: inv.id, changes: expect.objectContaining({ number: 'F-2026-0400', method: 'transfer' }) })
  })

  it('an amount must be positive; only an issued invoice takes payments', async () => {
    const w = await world()
    expect(() => routes.createInvoicePayment.body.parse({ amount: '0.00', method: 'cash' })).toThrow()
    const draft = await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id, lines: [{ description: 'A', quantity: '1', unitPrice: '10' }] }))
    await expectFail(pay(w.accountant, draft.id, '1'), 409, 'not_payable')
    expect(await state(w, draft.id)).toEqual([null, null, null, false])
    const inv = await issued(w, '100')
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Error', full: true })
    const cnIssued = await issueInvoice(w.accountant, cn.id, { version: cn.version })
    await expectFail(pay(w.accountant, cnIssued.id, '1'), 409, 'not_payable')
    expect([cnIssued.paidTotal, cnIssued.pendingTotal, cnIssued.paymentStatus]).toEqual([null, null, null])
    // Cancelled by the credit note: nothing pending, no payment state.
    expect(await state(w, inv.id)).toEqual(['0.00', '0.00', null, false])
    await expectFail(pay(w.accountant, inv.id, '1'), 409, 'not_payable')
  })

  it('a partial credit note reduces what is pending', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    await pay(w.accountant, inv.id, '50')
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Descompte' })
    const filled = await updateInvoice(w.accountant, cn.id, routes.updateInvoice.body.parse({ version: cn.version, lines: [{ description: 'Descompte', quantity: '-1', unitPrice: '30' }] }))
    await issueInvoice(w.accountant, cn.id, { version: filled.version })
    expect(await state(w, inv.id)).toEqual(['50.00', '20.00', 'partial', false])
    await expectFail(pay(w.accountant, inv.id, '20.01'), 409, 'overpaid')
    await pay(w.accountant, inv.id, '20')
    expect(await state(w, inv.id)).toEqual(['70.00', '0.00', 'paid', false])
  })

  it('two payments at once never add up to more than the invoice', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    const results = await Promise.allSettled([pay(w.accountant, inv.id, '60'), pay(w.accountant, inv.id, '60'), pay(w.accountant, inv.id, '60')])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect((results.filter(r => r.status === 'rejected') as PromiseRejectedResult[]).map(r => r.reason.data.code)).toEqual(['overpaid', 'overpaid'])
    expect(await state(w, inv.id)).toEqual(['60.00', '40.00', 'partial', false])
  })

  it('the same Idempotency-Key registers one payment', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    const a = await pay(w.accountant, inv.id, '10', {}, 'k1')
    const b = await pay(w.accountant, inv.id, '10', {}, 'k1')
    expect(b.id).toBe(a.id)
    expect((await listInvoicePayments(w.accountant, inv.id)).items).toHaveLength(1)
  })

  it('the bank account is an active one of the issuing company, in its currency; the date is never in the future', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    const iban = 'AD1200012030200359100100'
    const acc = await createBankAccount(w.admin, w.minerva.id, routes.createBankAccount.body.parse({ name: 'Compte principal', iban, currency: 'EUR' }))
    const usd = await createBankAccount(w.admin, w.minerva.id, routes.createBankAccount.body.parse({ name: 'Dòlars', iban, currency: 'USD' }))
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD', active: true })
    const foreign = await createBankAccount(w.admin, other.id, routes.createBankAccount.body.parse({ name: 'Altra', iban, currency: 'EUR' }))
    await expectFail(pay(w.accountant, inv.id, '1', { bankAccountId: foreign.id }), 400, 'invalid_bank_account')
    await expectFail(pay(w.accountant, inv.id, '1', { bankAccountId: usd.id }), 400, 'currency_mismatch')
    await expectFail(pay(w.accountant, inv.id, '1', { paidOn: addDays(w.day, 1) }), 400, 'paid_on_future')
    const p = await pay(w.accountant, inv.id, '1', { bankAccountId: acc.id })
    expect(p.bankAccount).toEqual({ id: acc.id, name: 'Compte principal' })
  })

  it('deleting a payment puts the amount back as pending, audited', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    const p = await pay(w.accountant, inv.id, '100')
    expect((await getInvoice(w.accountant, inv.id)).paymentStatus).toBe('paid')
    await deleteInvoicePayment(w.accountant, p.id)
    expect(await state(w, inv.id)).toEqual(['0.00', '100.00', 'unpaid', false])
    await expectFail(deleteInvoicePayment(w.accountant, p.id), 404, 'not_found')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.payment_delete'))
    expect(ev).toMatchObject({ resourceId: inv.id, changes: expect.objectContaining({ paymentId: p.id, amount: '100.00' }) })
  })
})

describe('due dates and overdue', () => {
  it('an invoice with something pending past its due date is overdue; the list filters by payment state', async () => {
    const w = await world()
    const late = await issued(w, '100', addDays(w.day, -40)) // due 25 days ago
    const latePart = await issued(w, '100', addDays(w.day, -30))
    await pay(w.accountant, latePart.id, '30')
    const latePaid = await issued(w, '100', addDays(w.day, -20))
    await pay(w.accountant, latePaid.id, '100')
    const current = await issued(w, '100', w.day) // due in 15 days
    const draft = await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: w.client.id, issueDate: addDays(w.day, -60), lines: [] }))
    expect(late.dueDate).toBe(addDays(w.day, -25))
    expect(await state(w, late.id)).toEqual(['0.00', '100.00', 'unpaid', true])
    expect(await state(w, latePart.id)).toEqual(['30.00', '70.00', 'partial', true])
    expect(await state(w, latePaid.id)).toEqual(['100.00', '0.00', 'paid', false])
    expect(await state(w, current.id)).toEqual(['0.00', '100.00', 'unpaid', false])
    const ids = async (paymentStatus: string, limit?: number) => (await listInvoices(w.accountant, routes.listInvoices.query.parse({ paymentStatus, ...(limit ? { limit: String(limit) } : {}) }))).items.map(i => i.id)
    expect(await ids('overdue')).toEqual([latePart.id, late.id])
    expect(await ids('unpaid')).toEqual([current.id, late.id])
    expect(await ids('paid')).toEqual([latePaid.id])
    expect(await ids('partial,paid')).toEqual([latePaid.id, latePart.id])
    expect(await ids('unpaid,partial,paid')).not.toContain(draft.id)
    // Filtering happens in the query, so pages stay full and the cursor continues them.
    const page = await listInvoices(w.accountant, routes.listInvoices.query.parse({ paymentStatus: 'unpaid,partial', limit: '2' }))
    expect(page.items.map(i => i.id)).toEqual([current.id, latePart.id])
    const next = await listInvoices(w.accountant, routes.listInvoices.query.parse({ paymentStatus: 'unpaid,partial', limit: '2', cursor: page.nextCursor! }))
    expect(next.items.map(i => i.id)).toEqual([late.id])
    const item = (await listInvoices(w.accountant, {})).items.find(i => i.id === latePart.id)!
    expect([item.paidTotal, item.pendingTotal, item.paymentStatus, item.overdue]).toEqual(['30.00', '70.00', 'partial', true])
  })

  it('«today» is the installation\'s: just after local midnight the invoice is already overdue', async () => {
    const w = await world()
    const inv = await issued(w, '100', '2026-11-20', '2026-11-30')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-30T23:30:00Z')) // 00:30 on 1 December in Andorra (UTC+1)
    expect((await getInvoice(w.accountant, inv.id)).overdue).toBe(true)
    await updateSettings(w.admin, { timezone: 'UTC' })
    expect((await getInvoice(w.accountant, inv.id)).overdue).toBe(false)
  })

  it('an overdue invoice is notified once, from 08:00, to each person with the accounting flag, without amounts', async () => {
    const w = await world()
    const late = await issued(w, '123.45', addDays(w.day, -40))
    const paid = await issued(w, '100', addDays(w.day, -40))
    await pay(w.accountant, paid.id, '100')
    await issued(w, '100', w.day)
    expect(await runInvoiceOverdueNotices(new Date(`${w.day}T05:00:00Z`))).toBe(0) // 06:00 local
    expect(await runInvoiceOverdueNotices(new Date(`${w.day}T10:00:00Z`))).toBe(2)
    expect(await runInvoiceOverdueNotices(new Date(`${w.day}T11:00:00Z`))).toBe(0)
    const rows = await getDb().select().from(notifications)
    expect(rows.map(r => r.userId).sort()).toEqual([w.admin.userId, w.accountant.userId].sort())
    for (const r of rows) expect(r).toMatchObject({ kind: 'invoice_overdue', title: late.number, resourceType: 'invoice', resourceId: late.id, path: `/accounting/invoices/${late.id}` })
    expect(rows.some(r => r.title.includes('123'))).toBe(false)
  })
})

describe('approval and permissions (behaviour 7)', () => {
  async function agent(admin: Actor) {
    const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(admin, created.agent.id, { canManageAccounting: true })
    return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
  }
  const executor: Executor = async (op, _c, ctx) => {
    if (op.operation === 'createInvoicePayment') return { ok: true, response: await createInvoicePayment(ctx.actor, op.params!.id as string, routes.createInvoicePayment.body.parse(op.body), ctx.idempotencyKey) }
    if (op.operation === 'deleteInvoicePayment') return { ok: true, response: await deleteInvoicePayment(ctx.actor, op.params!.id as string).then(() => ({ ok: true })) }
    return { ok: false, httpStatus: 400, code: 'unexpected' }
  }

  it('an agent reads payments directly and proposes registering and deleting them', async () => {
    const w = await world()
    const bot = await agent(w.admin)
    const inv = await issued(w, '100')
    expect(needsApproval(routes.createInvoicePayment, bot, { amount: '1', method: 'cash' })).toBe(true)
    expect(needsApproval(routes.deleteInvoicePayment, bot, {})).toBe(true)
    expect(needsApproval(routes.createInvoicePayment, w.accountant, { amount: '1', method: 'cash' })).toBe(false)
    expect(routes.deleteInvoicePayment.confirm).toBe('destructive')
    expect((await listInvoicePayments(bot, inv.id)).paymentStatus).toBe('unpaid')

    const p = await createProposal(bot, { title: 'Cobrament de Botiga', reason: 'Transferència rebuda', operations: [{ operation: 'createInvoicePayment', params: { id: inv.id }, body: { amount: '100', method: 'transfer' } }] })
    expect(p).toMatchObject({ status: 'pending', required: ['accounting'] })
    await expectFail(approveProposal(w.financeOnly, p.id, { version: p.version }, executor), 404)
    await approveProposal(w.accountant, p.id, { version: p.version }, executor)
    const [payment] = (await listInvoicePayments(w.accountant, inv.id)).items
    expect(payment).toMatchObject({ amount: '100.00', createdBy: w.accountant.userId })

    const d = await createProposal(bot, { title: 'Treu el cobrament', reason: 'Duplicat', operations: [{ operation: 'deleteInvoicePayment', params: { id: payment!.id } }] })
    await approveProposal(w.accountant, d.id, { version: d.version }, executor)
    expect((await getInvoice(w.accountant, inv.id)).paymentStatus).toBe('unpaid')
  })

  it('without the accounting flag every payment route answers 403', async () => {
    const w = await world()
    const inv = await issued(w, '100')
    const p = await pay(w.accountant, inv.id, '10')
    await expectFail(listInvoicePayments(w.financeOnly, inv.id), 403, 'accounting_forbidden')
    await expectFail(pay(w.financeOnly, inv.id, '10'), 403, 'accounting_forbidden')
    await expectFail(deleteInvoicePayment(w.financeOnly, p.id), 403, 'accounting_forbidden')
    await expectFail(listInvoices(w.financeOnly, { paymentStatus: ['overdue'] }), 403, 'accounting_forbidden')
  })
})
