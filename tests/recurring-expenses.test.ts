// v0.27.0 accounting-expenses OR-6: recurring expenses (behaviour 8). A template repeats every N months, quarters or
// years: from 08:00 (installation time zone) the accounting people hear it `notice_days` before (once per renewal); on
// the day the scheduler makes one expense «to confirm» (no number, no direct cost, outside the totals) even if it runs
// twice at once, and moves the date on keeping the day of the month (the 31st falls on the last day). Confirming it
// with the real amounts records it: register number, duplicate checks and the project's direct cost.
import { and, eq, isNull } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, directCosts, expenses, internalMemberships, notifications, PUSH_DEFAULT_KINDS, recurringExpenses, TEAM_NOTIFICATION_KINDS } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory, updateExpenseCategory } from '../server/services/accounting/expense-categories'
import { runExpenseOverdueNotices } from '../server/services/accounting/overdue-notices'
import { confirmExpense, createExpense, getExpense, listExpenses, updateExpense } from '../server/services/accounting/expenses'
import {
  advanceDate, createRecurringExpense, getRecurringExpense, listRecurringExpenses, runRecurringExpenses, updateRecurringExpense,
} from '../server/services/accounting/recurring'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea } from '../server/services/areas'
import { getNotificationPreferences } from '../server/services/notifications'
import { createProject } from '../server/services/projects'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2030-01-10T10:00:00Z')) // 11:00 in Andorra: «today» is 2030-01-10
})
afterEach(() => { vi.useRealTimers() })

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function agentWith(admin: Actor, canManageAccounting: boolean) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (canManageAccounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

/** Minerva (EUR) pays Cloud Inc's software subscription (21 % VAT); the admin's area has the project Web. */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const vat21 = await createTaxRate(admin, minerva.id, { name: 'IVA 21', percent: '21' })
  const software = await createExpenseCategory(admin, { name: 'Programari' })
  const cloud = await createSupplier(admin, { name: 'Cloud Inc', country: 'US', defaultCategoryId: software.id })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  const web = await createProject(admin, { areaId: area.id, name: 'Web', status: 'active', currency: 'EUR' })
  return { admin, accountant, finance, minerva, vat21, software, cloud, area, web }
}
type World = Awaited<ReturnType<typeof world>>

/** A monthly subscription of 100 + 21 % from `nextOn`, told 3 days before by default. */
const recurring = (w: World, extra: Record<string, unknown> = {}, actor: Actor = w.accountant) => createRecurringExpense(actor, routes.createRecurringExpense.body.parse({
  legalEntityId: w.minerva.id, supplierId: w.cloud.id, documentKind: 'full', description: 'Subscripció', periodUnit: 'month', nextOn: '2030-01-31',
  lines: [{ base: '100', taxRateId: w.vat21.id }], ...extra,
}), undefined)
/** The scheduler at 09:00 UTC (10:00 in Andorra) on `day`. */
const runOn = (day: string, time = '09:00') => runRecurringExpenses(new Date(`${day}T${time}:00Z`))
const madeBy = (recurringId: string) => getDb().select().from(expenses).where(eq(expenses.recurringExpenseId, recurringId)).orderBy(expenses.issueDate)
const nextOf = async (recurringId: string) => (await getDb().select().from(recurringExpenses).where(eq(recurringExpenses.id, recurringId)))[0]!.nextOn
const noticesOf = (kind: 'expense_recurring_due' | 'expense_to_confirm') => getDb().select().from(notifications).where(eq(notifications.kind, kind))

describe('the next date', () => {
  it('keeps the day of the month: the 31st falls on the last day, leap years included, and comes back', () => {
    expect(advanceDate('2030-01-31', 'month', 1, 31)).toBe('2030-02-28')
    expect(advanceDate('2030-02-28', 'month', 1, 31)).toBe('2030-03-31')
    expect(advanceDate('2032-01-31', 'month', 1, 31)).toBe('2032-02-29')
    expect(advanceDate('2030-11-30', 'quarter', 1, 30)).toBe('2031-02-28')
    expect(advanceDate('2031-02-28', 'quarter', 1, 30)).toBe('2031-05-30')
    expect(advanceDate('2030-01-15', 'month', 2, 15)).toBe('2030-03-15')
    expect(advanceDate('2030-12-15', 'month', 18, 15)).toBe('2032-06-15')
    expect(advanceDate('2032-02-29', 'year', 1, 29)).toBe('2033-02-28')
    expect(advanceDate('2035-02-28', 'year', 1, 29)).toBe('2036-02-29')
  })
})

describe('a recurring expense (API)', () => {
  it('is saved with its template, the supplier\'s category and an estimate; the next date must not be past', async () => {
    const w = await world()
    const r = await recurring(w, { projectId: w.web.id, rebillable: true }, w.admin)
    expect(r).toMatchObject({
      legalEntity: { id: w.minerva.id, name: 'Minerva' }, supplier: { id: w.cloud.id, name: 'Cloud Inc' }, category: { id: w.software.id, name: 'Programari' },
      currency: 'EUR', lines: [{ base: '100.00', regime: 'normal', taxRateId: w.vat21.id, percent: null }], estimatedTotal: '121.00',
      periodUnit: 'month', every: 1, nextOn: '2030-01-31', noticeDays: 3, project: { id: w.web.id, name: 'Web' }, rebillable: true, active: true, version: 1,
    })
    expect(await listRecurringExpenses(w.admin, {})).toEqual([r])
    expect(await getRecurringExpense(w.admin, r.id)).toEqual(r)
    await expectFail(recurring(w, { nextOn: '2030-01-09' }), 400, 'next_on_past')
    expect((await recurring(w, { nextOn: '2030-01-10', projectId: null, rebillable: true })).rebillable).toBe(false)
    expect(routes.createRecurringExpense.body.safeParse({ documentKind: 'full', periodUnit: 'month', every: 25, nextOn: '2030-02-01', lines: [{ base: '1' }] }).success).toBe(false)
    expect(routes.createRecurringExpense.body.safeParse({ documentKind: 'full', periodUnit: 'week', nextOn: '2030-02-01', lines: [{ base: '1' }] }).success).toBe(false)
    expect(routes.createRecurringExpense.body.safeParse({ documentKind: 'full', periodUnit: 'month', noticeDays: 31, nextOn: '2030-02-01', lines: [{ base: '1' }] }).success).toBe(false)
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'recurring_expense.create'))
    expect(a).toMatchObject({ resourceType: 'recurring_expense', resourceId: r.id, actorId: w.admin.userId })
  })

  it('a project of a members-only area is accepted only from its members and named only to them', async () => {
    const w = await world()
    await expectFail(recurring(w, { projectId: w.web.id }), 400, 'invalid_project')
    const r = await recurring(w, { projectId: w.web.id }, w.admin)
    expect((await getRecurringExpense(w.accountant, r.id)).project).toEqual({ id: w.web.id, name: null })
    // The accountant can still edit it, and its expenses are made with the project (checked when it was set).
    const edited = await updateRecurringExpense(w.accountant, r.id, { noticeDays: 5, version: r.version })
    expect(edited).toMatchObject({ noticeDays: 5, project: { id: w.web.id, name: null } })
    await runOn('2030-01-31')
    expect((await madeBy(r.id)).map(e => e.projectId)).toEqual([w.web.id])
  })
})

describe('the scheduler (behaviour 8)', () => {
  it('tells `noticeDays` before from 08:00, once per renewal, without amounts, by push by default', async () => {
    const w = await world()
    const r = await recurring(w)
    expect(await runOn('2030-01-27')).toEqual({ created: 0, notices: 0 })
    expect(await runOn('2030-01-28', '06:00')).toEqual({ created: 0, notices: 0 }) // 07:00 local
    expect(await runOn('2030-01-28')).toEqual({ created: 0, notices: 2 }) // the admin and the accountant
    expect(await runOn('2030-01-29')).toEqual({ created: 0, notices: 0 })
    const rows = await noticesOf('expense_recurring_due')
    expect(rows.map(x => x.userId).sort()).toEqual([w.admin.userId, w.accountant.userId].sort())
    for (const x of rows) expect(x).toMatchObject({ title: 'Cloud Inc', resourceType: 'recurring_expense', resourceId: r.id, path: '/accounting/expenses?tab=recurring' })
    for (const kind of ['expense_recurring_due', 'expense_to_confirm'] as const) {
      expect(TEAM_NOTIFICATION_KINDS).toContain(kind)
      expect(PUSH_DEFAULT_KINDS).toContain(kind)
      expect((await getNotificationPreferences(w.accountant)).find(p => p.kind === kind)).toMatchObject({ email: true, push: true })
    }
    // 0 days: no notice before, only when the expense is made.
    await updateRecurringExpense(w.accountant, r.id, { noticeDays: 0, nextOn: '2030-02-05', version: r.version })
    expect(await runOn('2030-02-04')).toEqual({ created: 0, notices: 0 })
  })

  it('on the day it makes the expense to confirm (no number, no direct cost, outside the totals) and moves the 31st on', async () => {
    const w = await world()
    const r = await recurring(w, { projectId: w.web.id, rebillable: true }, w.admin)
    expect(await runOn('2030-01-30')).toMatchObject({ created: 0 })
    expect(await runOn('2030-01-31', '06:30')).toMatchObject({ created: 0 }) // 07:30 local
    expect(await runOn('2030-01-31')).toMatchObject({ created: 1 })
    expect(await nextOf(r.id)).toBe('2030-02-28')
    const [made] = await madeBy(r.id)
    const e = await getExpense(w.admin, made!.id)
    expect(e).toMatchObject({
      status: 'to_confirm', registerNumber: null, issueDate: '2030-01-31', supplier: { id: w.cloud.id }, category: { id: w.software.id }, description: 'Subscripció',
      documentTotal: '121.00', project: { id: w.web.id, name: 'Web' }, rebillable: true, directCostId: null, needsReview: false, createdBy: w.admin.userId,
    })
    expect(await getDb().select().from(directCosts).where(eq(directCosts.expenseId, e.id))).toEqual([])
    const list = await listExpenses(w.accountant, { status: ['to_confirm'] })
    expect(list.items.map(i => i.id)).toEqual([e.id])
    expect(list.summary).toEqual({ totals: [], incompleteCount: 0 })
    // Told once, to each person with the flag; the audit has no actor.
    const told = await noticesOf('expense_to_confirm')
    expect(told.map(x => x.userId).sort()).toEqual([w.admin.userId, w.accountant.userId].sort())
    for (const x of told) expect(x).toMatchObject({ title: 'Cloud Inc', resourceType: 'expense', resourceId: e.id, path: `/accounting/expenses/${e.id}` })
    const [created] = await getDb().select().from(auditEvents).where(and(eq(auditEvents.action, 'expense.create'), eq(auditEvents.resourceId, e.id)))
    expect(created).toMatchObject({ actorId: null, changes: expect.objectContaining({ status: 'to_confirm', recurringExpenseId: r.id }) })
    // Due and unpaid, it is no overdue expense to pay until confirmed.
    expect(await runExpenseOverdueNotices(new Date('2030-03-01T09:00:00Z'))).toBe(0)

    // February ends on the 28th; March goes back to the 31st.
    expect(await runOn('2030-02-28')).toMatchObject({ created: 1 })
    expect(await nextOf(r.id)).toBe('2030-03-31')
    expect((await madeBy(r.id)).map(x => x.issueDate)).toEqual(['2030-01-31', '2030-02-28'])
  })

  it('in a leap year February ends on the 29th; quarterly and every N months keep their day', async () => {
    const w = await world()
    vi.setSystemTime(new Date('2032-01-10T10:00:00Z'))
    const leap = await recurring(w, { nextOn: '2032-01-31' })
    await runOn('2032-01-31')
    expect(await nextOf(leap.id)).toBe('2032-02-29')
    await runOn('2032-02-29')
    expect(await nextOf(leap.id)).toBe('2032-03-31')

    const quarterly = await recurring(w, { nextOn: '2032-11-30', periodUnit: 'quarter', noticeDays: 0 })
    const twoMonths = await recurring(w, { nextOn: '2032-11-15', every: 2, noticeDays: 0 })
    await runOn('2032-11-30')
    expect([await nextOf(quarterly.id), await nextOf(twoMonths.id)]).toEqual(['2033-02-28', '2033-01-15'])
    await runOn('2033-02-28')
    expect([await nextOf(quarterly.id), await nextOf(twoMonths.id)]).toEqual(['2033-05-30', '2033-03-15'])
    expect((await madeBy(quarterly.id)).map(e => e.issueDate)).toEqual(['2032-11-30', '2033-02-28'])
    expect((await madeBy(twoMonths.id)).map(e => e.issueDate)).toEqual(['2032-11-15', '2033-01-15'])
  })

  it('makes one expense per renewal even when two runs go at once or it runs again', async () => {
    const w = await world()
    const r = await recurring(w)
    const results = await Promise.all([runOn('2030-01-31'), runOn('2030-01-31'), runOn('2030-01-31', '10:00')])
    expect(results.reduce((a, x) => a + x.created, 0)).toBe(1)
    expect(await runOn('2030-01-31', '11:00')).toMatchObject({ created: 0 })
    expect((await madeBy(r.id)).map(e => e.issueDate)).toEqual(['2030-01-31'])
    expect(await nextOf(r.id)).toBe('2030-02-28')
    expect(await noticesOf('expense_to_confirm')).toHaveLength(2)
  })

  it('after the scheduler was down it makes every missed renewal, each on its own date', async () => {
    const w = await world()
    const r = await recurring(w)
    expect(await runOn('2030-04-02')).toMatchObject({ created: 3 })
    expect((await madeBy(r.id)).map(e => e.issueDate)).toEqual(['2030-01-31', '2030-02-28', '2030-03-31'])
    expect(await nextOf(r.id)).toBe('2030-04-30')
  })

  it('a renewal is its own date, not the expense\'s: moving an expense\'s date onto the next renewal skips nothing', async () => {
    const w = await world()
    const r = await recurring(w)
    await runOn('2030-01-31')
    const [first] = await madeBy(r.id)
    expect(first!.renewalDate).toBe('2030-01-31')
    // The real invoice came dated 28 February: someone moves it there (and later confirms it with that date).
    const moved = await updateExpense(w.accountant, first!.id, routes.updateExpense.body.parse({ version: first!.version, issueDate: '2030-02-28' }))
    expect(moved.issueDate).toBe('2030-02-28')
    expect(await runOn('2030-02-28')).toMatchObject({ created: 1 })
    expect((await madeBy(r.id)).map(e => [e.issueDate, e.renewalDate])).toEqual([['2030-02-28', '2030-01-31'], ['2030-02-28', '2030-02-28']])
    expect(await nextOf(r.id)).toBe('2030-03-31')
    // Two expenses of the same recurring expense may share a date (the index is per renewal).
    const second = (await madeBy(r.id)).find(e => e.renewalDate === '2030-02-28')!
    const back = await confirmExpense(w.accountant, second.id, routes.confirmExpense.body.parse({ version: second.version, issueDate: '2030-02-27' }))
    expect(back).toMatchObject({ status: 'recorded', issueDate: '2030-02-27' })
    // The renewal date never comes from input.
    expect(routes.updateExpense.body.safeParse({ version: 1, renewalDate: '2030-01-01' }).data).not.toHaveProperty('renewalDate')
  })

  it('archiving stops it; brought back late, it moves on to the first renewal from today', async () => {
    const w = await world()
    const r = await recurring(w)
    const archived = await updateRecurringExpense(w.accountant, r.id, { active: false, version: r.version })
    expect(archived.active).toBe(false)
    expect(await runOn('2030-01-28')).toEqual({ created: 0, notices: 0 })
    expect(await runOn('2030-03-01')).toEqual({ created: 0, notices: 0 })
    expect(await madeBy(r.id)).toEqual([])
    expect((await listRecurringExpenses(w.accountant, { active: true }))).toEqual([])

    vi.setSystemTime(new Date('2030-03-05T10:00:00Z'))
    const back = await updateRecurringExpense(w.accountant, r.id, { active: true, version: archived.version })
    expect(back).toMatchObject({ active: true, nextOn: '2030-03-31' })
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, r.id))).map(a => a.action).sort()
    expect(actions).toEqual(['recurring_expense.archive', 'recurring_expense.create', 'recurring_expense.restore'])
    await expectFail(updateRecurringExpense(w.accountant, r.id, { noticeDays: 1, version: archived.version }), 409, 'stale')
    await expectFail(updateRecurringExpense(w.accountant, r.id, { nextOn: '2030-03-04', version: back.version }), 400, 'next_on_past')
  })

  it('a template that no longer resolves is skipped (and tried again), the others go on', async () => {
    const w = await world()
    const other = await createExpenseCategory(w.admin, { name: 'Lloguer' })
    const broken = await recurring(w, { supplierId: null, categoryId: other.id })
    const fine = await recurring(w)
    await updateExpenseCategory(w.admin, other.id, { active: false, version: 1 })
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await runOn('2030-01-31')).toMatchObject({ created: 1 })
    expect(errors).toHaveBeenCalledWith('[recurring-expenses] renewal failed', 'invalid_category')
    errors.mockRestore()
    expect([await nextOf(broken.id), await nextOf(fine.id)]).toEqual(['2030-01-31', '2030-02-28'])
  })
})

describe('confirming', () => {
  async function toConfirm(w: World, extra: Record<string, unknown> = {}) {
    const r = await recurring(w, extra, w.admin)
    await runOn('2030-01-31')
    const [made] = await madeBy(r.id)
    return getExpense(w.admin, made!.id)
  }

  it('records it with the real values: register number, duplicate checks and the project\'s direct cost', async () => {
    const w = await world()
    const e = await toConfirm(w, { projectId: w.web.id, rebillable: true })
    const done = await confirmExpense(w.admin, e.id, routes.confirmExpense.body.parse({
      version: e.version, documentNumber: 'INV-1', lines: [{ base: '110.00', taxRateId: w.vat21.id }],
    }))
    expect(done).toMatchObject({ status: 'recorded', registerNumber: 'D-2030-0001', documentNumber: 'INV-1', documentTotal: '133.10', cost: '110.00', warnings: [] })
    const live = await getDb().select().from(directCosts).where(and(eq(directCosts.expenseId, e.id), isNull(directCosts.deletedAt)))
    expect(live).toEqual([expect.objectContaining({ projectId: w.web.id, amount: '110.00', incurredOn: '2030-01-31', rebillable: true })])
    expect(done.directCostId).toBe(live[0]!.id)
    expect((await listExpenses(w.accountant, {})).summary.totals).toEqual([expect.objectContaining({ currency: 'EUR', count: 1, total: '133.10' })])
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.confirm'))
    expect(a).toMatchObject({ actorId: w.admin.userId, resourceId: e.id, changes: { registerNumber: 'D-2030-0001', fields: ['documentNumber', 'lines'] } })

    // Only once; a registered expense is not «to confirm».
    await expectFail(confirmExpense(w.admin, e.id, { version: done.version }), 409, 'not_to_confirm')
    const plain = await createExpense(w.accountant, routes.createExpense.body.parse({ legalEntityId: w.minerva.id, supplierId: w.cloud.id, documentKind: 'ticket', issueDate: '2030-01-05', lines: [{ base: '5' }] }))
    await expectFail(confirmExpense(w.accountant, plain.id, { version: plain.version }), 409, 'not_to_confirm')
  })

  it('without values it keeps the estimate; a stale version or the same supplier\'s number change nothing', async () => {
    const w = await world()
    const e = await toConfirm(w)
    await expectFail(confirmExpense(w.accountant, e.id, { version: e.version + 1 }), 409, 'stale')
    const taken = await createExpense(w.accountant, routes.createExpense.body.parse({ legalEntityId: w.minerva.id, supplierId: w.cloud.id, documentKind: 'full', issueDate: '2030-01-05', documentNumber: 'INV-9', lines: [{ base: '5' }] }))
    await expectFail(confirmExpense(w.accountant, e.id, routes.confirmExpense.body.parse({ version: e.version, documentNumber: 'inv-9' })), 409, 'duplicate_expense')
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ status: 'to_confirm', registerNumber: null, version: e.version })
    const done = await confirmExpense(w.accountant, e.id, { version: e.version })
    expect(done).toMatchObject({ status: 'recorded', registerNumber: 'D-2030-0002', documentTotal: '121.00' })
    expect(taken.registerNumber).toBe('D-2030-0001')
  })
})

describe('permissions and agents', () => {
  it('without the accounting flag every route answers 403, finance permission included', async () => {
    const w = await world()
    const r = await recurring(w)
    const bot = await agentWith(w.admin, false)
    for (const actor of [w.finance, bot]) {
      await expectFail(listRecurringExpenses(actor, {}), 403, 'accounting_forbidden')
      await expectFail(getRecurringExpense(actor, r.id), 403, 'accounting_forbidden')
      await expectFail(recurring(w, {}, actor), 403, 'accounting_forbidden')
      await expectFail(updateRecurringExpense(actor, r.id, { active: false, version: r.version }), 403, 'accounting_forbidden')
      await expectFail(confirmExpense(actor, r.id, { version: 1 }), 403, 'accounting_forbidden')
    }
  })

  it('an agent with the flag manages them directly; what it confirms waits for review; archiving asks to confirm', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    const r = await recurring(w, {}, bot)
    expect(r.createdBy).toBe(bot.userId)
    await runOn('2030-01-31')
    const [made] = await madeBy(r.id)
    expect(made).toMatchObject({ createdBy: bot.userId, needsReview: false })
    const done = await confirmExpense(bot, made!.id, { version: made!.version })
    expect(done).toMatchObject({ status: 'recorded', needsReview: true })
    expect(routes.updateRecurringExpense.confirm).toBe('destructive')
    expect(routes.updateRecurringExpense.confirmIf!({ active: false })).toBe(true)
    expect(routes.updateRecurringExpense.confirmIf!({ noticeDays: 2 })).toBe(false)
    for (const k of ['listRecurringExpenses', 'createRecurringExpense', 'getRecurringExpense', 'updateRecurringExpense', 'confirmExpense'] as const) {
      expect(routes[k]).toMatchObject({ auth: 'any', tag: 'Accounting' })
      expect('approval' in routes[k]).toBe(false)
    }
  })
})
