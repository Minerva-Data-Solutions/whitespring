// v0.27.0 accounting-expenses OR-7: the closed period (behaviour 7). What the tax adviser has filed is not touched: with
// a company's expenses closed until a day, creating, confirming, archiving or restoring an expense dated on or before it,
// or changing its fiscal fields (before or after the change), answers 409 period_closed — before the direct cost moves —
// while its payment, notes and receipts still change. Only an admin person with the accounting flag moves the date, with
// a reason; a close and an expense write serialise on the company row. The scheduler skips a renewal in a closed period
// and tells it, as it tells (once per renewal) a template that no longer resolves.
import { and, eq, isNull } from 'drizzle-orm'
import { createApp, createRouter, eventHandler, getRouterParam, toWebHandler } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, directCosts, expenses, internalMemberships, legalEntities, notifications, TEAM_NOTIFICATION_KINDS, PUSH_DEFAULT_KINDS } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory, updateExpenseCategory } from '../server/services/accounting/expense-categories'
import { receiveExpenseFile } from '../server/services/accounting/expense-files'
import {
  archiveExpense, confirmExpense, createExpense, getExpense, payExpense, restoreExpense, unpayExpense, updateExpense,
} from '../server/services/accounting/expenses'
import { closedUntilOf, getExpensesPeriod, setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createRecurringExpense, runRecurringExpenses } from '../server/services/accounting/recurring'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createWithholdingType } from '../server/services/accounting/withholdings'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, setAreaMember } from '../server/services/areas'
import { getNotificationPreferences } from '../server/services/notifications'
import { createProject } from '../server/services/projects'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z')) // «today» is 2026-12-02 in Andorra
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
  const vat21 = await createTaxRate(admin, minerva.id, { name: 'IVA 21', percent: '21' })
  const general = await createExpenseCategory(admin, { name: 'Serveis' })
  const other = await createExpenseCategory(admin, { name: 'Altres' })
  const irpf = await createWithholdingType(admin, minerva.id, { name: 'IRPF', kind: 'professional', percent: '15' })
  const lawyer = await createSupplier(admin, { name: 'Advocada Puig', taxId: '12345678Z', defaultCategoryId: general.id })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, accountant.userId, true)
  const web = await createProject(admin, { areaId: area.id, name: 'Web', status: 'active', currency: 'EUR' })
  return { admin, accountant, minerva, vat21, general, other, irpf, lawyer, web }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
const lines = (w: World, base = '100.00') => [{ base, regime: 'normal' as const, taxRateId: w.vat21.id }]
const expense = (w: World, extra: Record<string, unknown> = {}) => createExpense(w.accountant, routes.createExpense.body.parse({
  legalEntityId: w.minerva.id, supplierId: w.lawyer.id, documentKind: 'full', issueDate: '2026-09-15', documentNumber: `F-${++n}`, lines: lines(w), ...extra,
}))
const close = (w: World, closedUntil: string | null, actor: Actor = w.admin) => setExpensesPeriod(actor, w.minerva.id, { closedUntil, reason: 'Tercer trimestre presentat' })
const closed = (p: Promise<unknown>) => expectFail(p, 409, 'period_closed')

describe('closing the period', () => {
  it('an admin person with the flag closes and opens it with a reason; audited with from, to and the reason', async () => {
    const w = await world()
    expect(await getExpensesPeriod(w.accountant, w.minerva.id)).toEqual({ legalEntityId: w.minerva.id, closedUntil: null, lastChange: null })
    const p = await close(w, '2026-09-30')
    expect(p).toMatchObject({ legalEntityId: w.minerva.id, closedUntil: '2026-09-30', lastChange: { by: { id: w.admin.userId, name: 'Admin' }, reason: 'Tercer trimestre presentat' } })
    expect(await getExpensesPeriod(w.accountant, w.minerva.id)).toEqual(p)
    const [entity] = await getDb().select().from(legalEntities).where(eq(legalEntities.id, w.minerva.id))
    expect(entity!.expensesClosedUntil).toBe('2026-09-30')
    await setExpensesPeriod(w.admin, w.minerva.id, { closedUntil: null, reason: 'Una factura arribada tard' })
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expenses_period.update')).orderBy(auditEvents.at)
    expect(trail.map(a => [a.resourceType, a.resourceId, a.actorId, a.changes])).toEqual([
      ['legal_entity', w.minerva.id, w.admin.userId, { from: null, to: '2026-09-30', reason: 'Tercer trimestre presentat' }],
      ['legal_entity', w.minerva.id, w.admin.userId, { from: '2026-09-30', to: null, reason: 'Una factura arribada tard' }],
    ])
    expect((await getExpensesPeriod(w.admin, w.minerva.id)).closedUntil).toBeNull()
  })

  it('never in the future, always with a reason; only an admin person with the flag; reading it needs the flag', async () => {
    const w = await world()
    await expectFail(close(w, '2026-12-03'), 400, 'closed_until_future')
    expect((await close(w, '2026-12-02')).closedUntil).toBe('2026-12-02')
    expect(routes.setExpensesPeriod.body.safeParse({ closedUntil: '2026-09-30' }).success).toBe(false)
    expect(routes.setExpensesPeriod.body.safeParse({ closedUntil: '2026-09-30', reason: ' ' }).success).toBe(false)
    await expectFail(close(w, '2026-09-30', w.accountant), 403, 'forbidden')
    const noFlag = await setFlags(w.admin.userId, { canManageAccounting: false })
    await expectFail(close(w, '2026-09-30', noFlag), 403, 'accounting_forbidden')
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    await expectFail(getExpensesPeriod(finance, w.minerva.id), 403, 'accounting_forbidden')
    await expectFail(getExpensesPeriod(w.accountant, '00000000-0000-4000-8000-000000000000'), 404, 'not_found')
    // An agent with the flag reads it but never moves it.
    const admin = await setFlags(w.admin.userId, { canManageAccounting: true })
    const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(admin, created.agent.id, { canManageAccounting: true })
    const agent = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    expect(() => authorize(routes.getExpensesPeriod, agent)).not.toThrow()
    expect(() => authorize(routes.setExpensesPeriod, agent)).toThrow()
  })
})

describe('an expense in a closed period (behaviour 7)', () => {
  it('creating one dated in it is refused with the closed date; after it, fine', async () => {
    const w = await world()
    await close(w, '2026-09-30')
    const err = await expense(w).catch((e: { statusCode: number, data: unknown }) => e)
    expect([(err as { statusCode: number }).statusCode, (err as { data: unknown }).data]).toEqual([409, { code: 'period_closed', closedUntil: '2026-09-30' }])
    await closed(expense(w, { issueDate: '2026-09-30' }))
    expect((await expense(w, { issueDate: '2026-10-01' })).registerNumber).toMatch(/0001$/)
    expect(await getDb().select().from(expenses)).toHaveLength(1)
  })

  it('its fiscal fields are locked; description, due date, notes and the same values sent again are not', async () => {
    const w = await world()
    const e = await expense(w, { operationDate: '2026-09-14' })
    await close(w, '2026-09-30')
    expect((await getExpense(w.accountant, e.id)).periodClosedUntil).toBe('2026-09-30')
    const patch = (body: Record<string, unknown>, version = e.version) => updateExpense(w.accountant, e.id, routes.updateExpense.body.parse({ ...body, version }))
    for (const body of [
      { lines: lines(w, '120.00') }, { issueDate: '2026-10-05' }, { operationDate: '2026-09-13' }, { categoryId: w.other.id }, { supplierId: null },
      { documentNumber: 'F-999' }, { documentKind: 'ticket' }, { withholdingTypeId: w.irpf.id }, { currency: 'USD' }, { projectId: w.web.id },
    ]) await closed(patch(body))
    // What the form sends when only the notes changed: every field with its same value, the lines included.
    const same = await patch({
      supplierId: w.lawyer.id, categoryId: w.general.id, documentKind: 'full', documentNumber: e.documentNumber, issueDate: '2026-09-15', operationDate: '2026-09-14',
      currency: 'EUR', exchangeRate: null, withholdingTypeId: null, projectId: null, rebillable: false, lines: lines(w), notes: 'Revisada pel gestor',
      description: 'Assessorament', dueDate: '2026-12-31',
    })
    expect([same.notes, same.description, same.dueDate, same.total, same.registerNumber]).toEqual(['Revisada pel gestor', 'Assessorament', '2026-12-31', '121.00', e.registerNumber])
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.update'))
    expect(trail).toHaveLength(1)
  })

  it('moving an open expense into the closed period is refused too', async () => {
    const w = await world()
    const e = await expense(w, { issueDate: '2026-10-05' })
    await close(w, '2026-09-30')
    await closed(updateExpense(w.accountant, e.id, { issueDate: '2026-09-20', version: e.version }))
    expect((await updateExpense(w.accountant, e.id, { issueDate: '2026-10-06', version: e.version })).issueDate).toBe('2026-10-06')
  })

  it('archiving and restoring a recorded one are refused; paying, undoing it and adding a receipt work', async () => {
    const w = await world()
    const kept = await expense(w)
    const gone = await expense(w)
    const archived = await archiveExpense(w.accountant, gone.id, { version: gone.version, reason: 'Duplicada' })
    await close(w, '2026-09-30')
    await closed(archiveExpense(w.accountant, kept.id, { version: kept.version, reason: 'Error' }))
    await closed(restoreExpense(w.accountant, gone.id, { version: archived.version }))
    const paid = await payExpense(w.accountant, kept.id, routes.payExpense.body.parse({ method: 'transfer', paidOn: '2026-10-02', version: kept.version }))
    expect(paid.paymentStatus).toBe('paid')
    const unpaid = await unpayExpense(w.accountant, kept.id, { version: paid.version })
    expect(unpaid.paymentStatus).toBe('pending')
    const handle = toWebHandler(createApp().use(createRouter().post('/e/:id', eventHandler(ev => receiveExpenseFile(w.accountant, getRouterParam(ev, 'id')!, ev)))))
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n'))], { type: 'application/pdf' }), 'factura.pdf')
    const res = await handle(new Request(`http://localhost/e/${kept.id}`, { method: 'POST', body: form }))
    expect(res.status).toBe(200)
    expect((await getExpense(w.accountant, kept.id)).hasReceipt).toBe(true)
  })

  it('the project\'s direct cost does not move: 409 period_closed, never period_locked', async () => {
    const w = await world()
    const e = await expense(w, { projectId: w.web.id })
    await close(w, '2026-09-30')
    await closed(updateExpense(w.accountant, e.id, { projectId: null, version: e.version }))
    await closed(archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Error' }))
    const live = await getDb().select().from(directCosts).where(and(eq(directCosts.expenseId, e.id), isNull(directCosts.deletedAt)))
    expect(live.map(c => [c.projectId, c.amount])).toEqual([[w.web.id, '100.00']])
  })

  it('other companies are not affected', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    await close(w, '2026-09-30')
    const e = await expense(w, { legalEntityId: other.id, lines: [{ base: '10', percent: '21' }] })
    expect(e.periodClosedUntil).toBeNull()
  })

  it('a close waits for an expense write in progress on the same company (the row is shared, then updated)', async () => {
    const w = await world()
    let release!: () => void
    const held = new Promise<void>((r) => { release = r })
    let reading!: () => void
    const read = new Promise<void>((r) => { reading = r })
    const writer = getDb().transaction(async (tx) => {
      expect(await closedUntilOf(tx, w.minerva.id)).toBeNull()
      reading()
      await held
    })
    await read
    let done = false
    const closing = close(w, '2026-09-30').then(() => { done = true })
    await new Promise(r => setTimeout(r, 300))
    expect(done).toBe(false)
    release()
    await writer
    await closing
    expect(done).toBe(true)
  })
})

describe('recurring expenses and the closed period', () => {
  beforeEach(() => { vi.setSystemTime(new Date('2030-01-10T10:00:00Z')) })
  const runOn = (day: string) => runRecurringExpenses(new Date(`${day}T09:00:00Z`))
  const recurring = (w: World, extra: Record<string, unknown> = {}) => createRecurringExpense(w.accountant, routes.createRecurringExpense.body.parse({
    legalEntityId: w.minerva.id, supplierId: w.lawyer.id, documentKind: 'full', periodUnit: 'month', nextOn: '2030-01-31', noticeDays: 0, lines: [{ base: '100', taxRateId: w.vat21.id }], ...extra,
  }), undefined)
  const failedNotices = () => getDb().select().from(notifications).where(eq(notifications.kind, 'expense_recurring_failed'))

  it('an expense to confirm dated in it cannot be confirmed, but can be archived', async () => {
    const w = await world()
    const r = await recurring(w)
    await runOn('2030-01-31')
    const [made] = await getDb().select().from(expenses).where(eq(expenses.recurringExpenseId, r.id))
    vi.setSystemTime(new Date('2030-02-05T10:00:00Z'))
    await close(w, '2030-01-31')
    await closed(confirmExpense(w.accountant, made!.id, { version: made!.version }))
    const archived = await archiveExpense(w.accountant, made!.id, { version: made!.version, reason: 'No arribarà' })
    expect(archived.archivedAt).not.toBeNull()
    expect((await restoreExpense(w.accountant, made!.id, { version: archived.version })).archivedAt).toBeNull()
  })

  it('a renewal dated in it is skipped: the date moves on, the trail says so and the accounting people hear it once', async () => {
    const w = await world()
    const r = await recurring(w)
    vi.setSystemTime(new Date('2030-02-02T10:00:00Z'))
    await close(w, '2030-01-31')
    expect(await runOn('2030-02-02')).toEqual({ created: 0, notices: 0 })
    expect(await getDb().select().from(expenses)).toEqual([])
    const [renew] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'recurring_expense.renew'))
    expect(renew).toMatchObject({ resourceId: r.id, actorId: null, changes: { issueDate: '2030-01-31', nextOn: '2030-02-28', expenseId: null, skipped: 'period_closed' } })
    const told = await failedNotices()
    expect(told.map(x => x.userId).sort()).toEqual([w.admin.userId, w.accountant.userId].sort())
    for (const x of told) expect(x).toMatchObject({ title: 'Advocada Puig', resourceType: 'recurring_expense', resourceId: r.id, path: '/accounting/expenses?tab=recurring' })
    await runOn('2030-02-03')
    expect(await failedNotices()).toHaveLength(2)
  })

  it('a template that no longer resolves is told and logged once per renewal, and tried again every run', async () => {
    const w = await world()
    const r = await recurring(w, { supplierId: null, categoryId: w.other.id, description: 'Lloguer' })
    await updateExpenseCategory(w.admin, w.other.id, { active: false, version: 1 })
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    await runOn('2030-01-31')
    await runOn('2030-02-01')
    await runOn('2030-02-02')
    expect(errors).toHaveBeenCalledTimes(1)
    expect(errors).toHaveBeenCalledWith('[recurring-expenses] renewal failed', 'invalid_category')
    errors.mockRestore()
    const told = await failedNotices()
    expect(told).toHaveLength(2)
    for (const x of told) expect(x).toMatchObject({ title: 'Lloguer', resourceId: r.id })
    const failed = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'recurring_expense.renew_failed'))
    expect(failed.map(a => a.changes)).toEqual([{ issueDate: '2030-01-31', code: 'invalid_category' }])
    // Fixed, it is made on the next run.
    await updateExpenseCategory(w.admin, w.other.id, { active: true, version: 2 })
    expect(await runOn('2030-02-03')).toMatchObject({ created: 1 })
  })

  it('the new notice kind is a team kind, off by push by default', async () => {
    const w = await world()
    expect(TEAM_NOTIFICATION_KINDS).toContain('expense_recurring_failed')
    expect(PUSH_DEFAULT_KINDS).not.toContain('expense_recurring_failed')
    expect((await getNotificationPreferences(w.accountant)).find(p => p.kind === 'expense_recurring_failed')).toMatchObject({ email: true, push: false })
  })
})
