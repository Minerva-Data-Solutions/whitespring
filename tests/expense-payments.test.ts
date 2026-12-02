// v0.27.0 accounting-expenses OR-3: paying an expense and its due date (behaviour 11). Paid ⇔ `paidOn` with a method,
// from an account of the same company; undoing it is a confirmed action. The payment state (pending, paid, overdue) is
// derived when reading; a recorded expense still pending past its due date is notified once to each active person with
// the accounting flag, by push too by default, with the supplier or the concept as title, never amounts.
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, notifications, PUSH_DEFAULT_KINDS, pushOutbox, pushSubscriptions, session, TEAM_NOTIFICATION_KINDS } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount, updateBankAccount } from '../server/services/accounting/config'
import { today } from '../server/services/accounting/documents'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { runExpenseOverdueNotices } from '../server/services/accounting/overdue-notices'
import { archiveExpense, createExpense, getExpense, insertExpense, listExpenses, payExpense, unpayExpense } from '../server/services/accounting/expenses'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createAgent, updateAgent } from '../server/services/agents'
import { getNotificationPreferences } from '../server/services/notifications'
import { generateVapidKeys } from '../server/services/push/vapid'
import { saveLegalEntity, updateSettings } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => {
  vi.useRealTimers()
  delete process.env.VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
})

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

const iban = 'AD1200012030200359100100'
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const other = await saveLegalEntity(admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
  const general = await createExpenseCategory(admin, { name: 'Programari' })
  const cloud = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  const account = await createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse({ name: 'Compte principal', iban }))
  const foreign = await createBankAccount(admin, other.id, routes.createBankAccount.body.parse({ name: 'Compte de l\'altra', iban }))
  return { admin, accountant, finance, minerva, other, general, cloud, account, foreign, day: await today(getDb()) }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
/** A recorded expense of 123.45 (no tax), due on `dueDate`. */
const expense = (w: World, dueDate: string | null = null, extra: Record<string, unknown> = {}) => createExpense(w.accountant, routes.createExpense.body.parse({
  legalEntityId: w.minerva.id, supplierId: w.cloud.id, categoryId: w.general.id, documentKind: 'full', issueDate: addDays(w.day, -40),
  documentNumber: `F-${++n}`, dueDate, lines: [{ base: '123.45' }], ...extra,
}))
const pay = (actor: Actor, e: { id: string, version: number }, extra: Record<string, unknown> = {}, key?: string) =>
  payExpense(actor, e.id, routes.payExpense.body.parse({ method: 'transfer', version: e.version, ...extra }), key)

describe('paying and undoing (behaviour 11)', () => {
  it('paid with an account and the amount charged; undone, it is pending again; audited without amounts', async () => {
    const w = await world()
    const e = await expense(w, addDays(w.day, 10))
    expect([e.paymentStatus, e.paidOn, e.paymentMethod, e.bankAccount, e.chargedAmount]).toEqual(['pending', null, null, null, null])
    const paid = await pay(w.accountant, e, { paidOn: w.day, bankAccountId: w.account.id, chargedAmount: '124.10' })
    expect(paid).toMatchObject({ paymentStatus: 'paid', paidOn: w.day, paymentMethod: 'transfer', bankAccount: { id: w.account.id, name: 'Compte principal' }, chargedAmount: '124.10', version: e.version + 1 })
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ paymentStatus: 'paid', chargedAmount: '124.10' })
    const undone = await unpayExpense(w.accountant, e.id, { version: paid.version })
    expect([undone.paymentStatus, undone.paidOn, undone.paymentMethod, undone.bankAccount, undone.chargedAmount, undone.version]).toEqual(['pending', null, null, null, null, paid.version + 1])
    const events = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, e.id))
    const pays = events.filter(a => a.action === 'expense.pay' || a.action === 'expense.unpay')
    expect(pays.map(a => a.action).sort()).toEqual(['expense.pay', 'expense.unpay'])
    expect(pays.find(a => a.action === 'expense.pay')!.changes).toEqual({ registerNumber: e.registerNumber, paidOn: w.day, method: 'transfer', bankAccountId: w.account.id })
    expect(pays.find(a => a.action === 'expense.unpay')!.changes).toEqual({ registerNumber: e.registerNumber, paidOn: w.day, method: 'transfer' })
  })

  it('without a date it is paid today; a date in the future is refused', async () => {
    const w = await world()
    const e = await expense(w)
    await expectFail(pay(w.accountant, e, { paidOn: addDays(w.day, 1) }), 400, 'paid_on_future')
    expect((await pay(w.accountant, e, { method: 'card' })).paidOn).toBe(w.day)
  })

  it('the account must be an active one of the same company (400 invalid_bank_account)', async () => {
    const w = await world()
    const e = await expense(w)
    await expectFail(pay(w.accountant, e, { bankAccountId: w.foreign.id }), 400, 'invalid_bank_account')
    await expectFail(pay(w.accountant, e, { bankAccountId: randomUUID() }), 400, 'invalid_bank_account')
    await updateBankAccount(w.admin, w.account.id, routes.updateBankAccount.body.parse({ active: false, version: w.account.version }))
    await expectFail(pay(w.accountant, e, { bankAccountId: w.account.id }), 400, 'invalid_bank_account')
    expect((await getExpense(w.accountant, e.id)).paymentStatus).toBe('pending')
  })

  it('paying twice is 409 already_paid; undoing an unpaid one is 409 not_paid; an old version is 409 stale', async () => {
    const w = await world()
    const e = await expense(w)
    await expectFail(unpayExpense(w.accountant, e.id, { version: e.version }), 409, 'not_paid')
    const paid = await pay(w.accountant, e)
    await expectFail(pay(w.accountant, paid), 409, 'already_paid')
    await expectFail(unpayExpense(w.accountant, e.id, { version: e.version }), 409, 'stale')
    await expectFail(pay(w.accountant, e), 409, 'already_paid')
  })

  it('the same Idempotency-Key pays once and answers the same', async () => {
    const w = await world()
    const e = await expense(w)
    const first = await pay(w.accountant, e, {}, 'pay-key-1')
    const again = await pay(w.accountant, e, {}, 'pay-key-1')
    expect(again).toEqual(JSON.parse(JSON.stringify(first)))
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.pay'))).length).toBe(1)
  })

  it('an archived expense is neither paid nor unpaid (409 expense_archived)', async () => {
    const w = await world()
    const e = await expense(w)
    const paid = await pay(w.accountant, e)
    const archived = await archiveExpense(w.accountant, e.id, { version: paid.version, reason: 'Duplicada' })
    await expectFail(unpayExpense(w.accountant, e.id, { version: archived.version }), 409, 'expense_archived')
    const other = await expense(w)
    const gone = await archiveExpense(w.accountant, other.id, { version: other.version, reason: 'Error' })
    await expectFail(pay(w.accountant, gone), 409, 'expense_archived')
  })

  it('without the accounting flag, 403; an agent with it pays directly and undoing is a destructive confirmation', async () => {
    const w = await world()
    const e = await expense(w)
    await expectFail(pay(w.finance, e), 403, 'accounting_forbidden')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    expect(needsApproval(routes.payExpense, bot, { method: 'card', version: 1 })).toBe(false)
    expect(needsApproval(routes.unpayExpense, bot, {})).toBe(false)
    expect([(routes.payExpense as { confirm?: string }).confirm, routes.unpayExpense.confirm]).toEqual([undefined, 'destructive'])
    const paid = await pay(bot, e, { method: 'card' })
    expect(paid.paymentStatus).toBe('paid')
  })
})

describe('due dates and the derived state', () => {
  it('pending past its due date is overdue, the due day itself is not; the list filters by payment', async () => {
    const w = await world()
    const late = await expense(w, addDays(w.day, -1))
    const dueToday = await expense(w, w.day)
    const noDue = await expense(w)
    const paidLate = await pay(w.accountant, await expense(w, addDays(w.day, -5)))
    expect([late, dueToday, noDue].map(e => e.paymentStatus)).toEqual(['overdue', 'pending', 'pending'])
    expect(paidLate.paymentStatus).toBe('paid')
    const ids = async (payment: string) => (await listExpenses(w.accountant, routes.listExpenses.query.parse({ payment }))).items.map(i => i.id).sort()
    expect(await ids('overdue')).toEqual([late.id])
    expect(await ids('pending')).toEqual([late.id, dueToday.id, noDue.id].sort())
    expect(await ids('paid')).toEqual([paidLate.id])
    expect(await ids('paid,overdue')).toEqual([late.id, paidLate.id].sort())
    const item = (await listExpenses(w.accountant, {})).items.find(i => i.id === late.id)!
    expect([item.paymentStatus, item.dueDate, item.paidOn]).toEqual(['overdue', late.dueDate, null])
  })

  it('«today» is the installation\'s: just after local midnight it is already overdue', async () => {
    const w = await world()
    const e = await expense(w, '2026-11-30')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-30T23:30:00Z')) // 00:30 on 1 December in Andorra (UTC+1)
    expect((await getExpense(w.accountant, e.id)).paymentStatus).toBe('overdue')
    await updateSettings(w.admin, { timezone: 'UTC' })
    expect((await getExpense(w.accountant, e.id)).paymentStatus).toBe('pending')
  })
})

describe('the overdue notice', () => {
  it('from 08:00, once per expense to each active person with the flag, without amounts, even if run twice', async () => {
    const w = await world()
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const late = await expense(w, addDays(w.day, -3))
    const noSupplier = await expense(w, addDays(w.day, -2), { supplierId: null, description: 'Dinar de feina', documentNumber: null })
    await pay(w.accountant, await expense(w, addDays(w.day, -3)))
    const archived = await expense(w, addDays(w.day, -3))
    await archiveExpense(w.accountant, archived.id, { version: archived.version, reason: 'Error' })
    await expense(w, w.day)
    await getDb().transaction(tx => insertExpense(tx, w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, supplierId: w.cloud.id, categoryId: w.general.id, documentKind: 'full', issueDate: addDays(w.day, -40), dueDate: addDays(w.day, -3), lines: [{ base: '9' }],
    }), { status: 'to_confirm' }))

    expect(await runExpenseOverdueNotices(new Date(`${w.day}T05:00:00Z`))).toBe(0) // 06:00 local
    expect(await runExpenseOverdueNotices(new Date(`${w.day}T10:00:00Z`))).toBe(4)
    expect(await runExpenseOverdueNotices(new Date(`${w.day}T11:00:00Z`))).toBe(0)
    const rows = await getDb().select().from(notifications).where(eq(notifications.kind, 'expense_payable_overdue'))
    expect(rows.map(r => `${r.userId}:${r.resourceId}`).sort()).toEqual(
      [w.admin.userId, w.accountant.userId].flatMap(u => [`${u}:${late.id}`, `${u}:${noSupplier.id}`]).sort(),
    )
    for (const r of rows) {
      expect(r).toMatchObject({ resourceType: 'expense', path: `/accounting/expenses/${r.resourceId}` })
      expect(r.title).toBe(r.resourceId === late.id ? 'Cloud Inc' : 'Dinar de feina')
    }
    expect(rows.some(r => /\d/.test(r.title))).toBe(false)
  })

  it('is on by push by default, and queued for the person\'s devices', async () => {
    const w = await world()
    expect(TEAM_NOTIFICATION_KINDS).toContain('expense_payable_overdue')
    expect(PUSH_DEFAULT_KINDS).toContain('expense_payable_overdue')
    expect((await getNotificationPreferences(w.accountant)).find(p => p.kind === 'expense_payable_overdue')).toMatchObject({ email: true, push: true })
    const k = generateVapidKeys()
    process.env.VAPID_PUBLIC_KEY = k.publicKey
    process.env.VAPID_PRIVATE_KEY = k.privateKey
    const sessionId = randomUUID()
    await getDb().insert(session).values({ id: sessionId, token: randomUUID(), userId: w.accountant.userId, expiresAt: new Date(Date.now() + 86_400_000) })
    await getDb().insert(pushSubscriptions).values({ userId: w.accountant.userId, sessionId, endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: 'p', auth: 'a' })
    await expense(w, addDays(w.day, -1))
    await runExpenseOverdueNotices(new Date(`${w.day}T10:00:00Z`))
    const [n] = await getDb().select().from(notifications).where(eq(notifications.userId, w.accountant.userId))
    expect(await getDb().select().from(pushOutbox).where(eq(pushOutbox.notificationId, n!.id))).toHaveLength(1)
  })
})
