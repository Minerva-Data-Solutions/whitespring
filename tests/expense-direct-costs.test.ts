// v0.27.0 accounting-expenses OR-5: an expense charged to a project is that project's direct cost (behaviour 6). A
// recorded, active and complete expense with a project has exactly one live direct cost (its cost — base + non-deductible
// tax — in the company's currency, on the document date); it is born, changes and goes away with the expense in the same
// transaction, under the month lock of the old and the new month (409 period_locked); the project side cannot touch it
// (409 managed_by_expense). The accounting flag authorises it: the accountant sees the projects as a projection only.
import { and, eq, isNull } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, directCosts, expenses, internalMemberships, projects, workAreas } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory, updateExpenseCategory } from '../server/services/accounting/expense-categories'
import { listAccountingProjects } from '../server/services/accounting/expense-direct-costs'
import { archiveExpense, createExpense, getExpense, insertExpense, listExpenses, restoreExpense, updateExpense } from '../server/services/accounting/expenses'
import { createRecurringExpense, getRecurringExpense, updateRecurringExpense } from '../server/services/accounting/recurring'
import { createSupplier, updateSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createArea, setAreaMember } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { projectFinance } from '../server/services/finance'
import { closeGroup, groupDetail, reopenClose } from '../server/services/month-close'
import { moveProject } from '../server/services/project-move'
import { createProject } from '../server/services/projects'
import { addDirectCost, deleteDirectCost, listDirectCosts, updateDirectCost } from '../server/services/rates'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

/**
 * Minerva (EUR) receives the expenses; Acme's projects Web and App (EUR) and Global (USD) live in a members-only area
 * the accountant belongs to (as a member, not a participant of the projects). «Programari» deducts half of the tax.
 */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const vat21 = await createTaxRate(admin, minerva.id, { name: 'IVA 21', percent: '21' })
  const software = await createExpenseCategory(admin, { name: 'Programari', taxDeductiblePercent: '50' })
  const cloud = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  await setAreaMember(admin, area.id, accountant.userId, true)
  const acme = await saveClient(admin, { name: 'Acme' })
  const web = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'Web', status: 'active', currency: 'EUR' })
  const app = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'App', status: 'active', currency: 'EUR' })
  const global = await createProject(admin, { areaId: area.id, clientId: acme.id, legalEntityId: minerva.id, name: 'Global', status: 'active', currency: 'USD' })
  const key = { clientId: acme.id, legalEntityId: minerva.id, currency: 'EUR' }
  return { admin, accountant, finance, minerva, vat21, software, cloud, area, acme, web, app, global, key }
}
type World = Awaited<ReturnType<typeof world>>

let n = 0
/** 100 + 21 % VAT on a full invoice of «Programari»: cost = 100 + 10.50 (half the tax is not deductible) = 110.50. */
const expense = (w: World, extra: Record<string, unknown> = {}, actor: Actor = w.accountant) => createExpense(actor, routes.createExpense.body.parse({
  legalEntityId: w.minerva.id, supplierId: w.cloud.id, categoryId: w.software.id, documentKind: 'full', issueDate: '2026-10-10',
  documentNumber: `F-${++n}`, projectId: w.web.id, lines: [{ base: '100.00', taxRateId: w.vat21.id }], ...extra,
}))
const patch = (w: World, e: { id: string, version: number }, body: Record<string, unknown>, actor: Actor = w.accountant) =>
  updateExpense(actor, e.id, routes.updateExpense.body.parse({ ...body, version: e.version }))
/** Every direct cost row of an expense, live or retired, oldest first. */
const rowsOf = (expenseId: string) => getDb().select().from(directCosts).where(eq(directCosts.expenseId, expenseId)).orderBy(directCosts.createdAt)
const liveOf = async (expenseId: string) => (await rowsOf(expenseId)).filter(r => r.deletedAt == null)

describe('the direct cost of an expense (behaviour 6)', () => {
  it('with a project it is born with the cost (base + non-deductible tax), the document date and «category · supplier»', async () => {
    const w = await world()
    const e = await expense(w, { rebillable: true })
    expect(e).toMatchObject({ cost: '110.50', project: { id: w.web.id, name: 'Web' }, rebillable: true })
    const [cost] = await liveOf(e.id)
    expect(cost).toMatchObject({ projectId: w.web.id, amount: '110.50', currency: 'EUR', incurredOn: '2026-10-10', rebillable: true, description: 'Programari · Cloud Inc', createdBy: w.accountant.userId })
    expect(e.directCostId).toBe(cost!.id)
    // The project shows it (finance people who see the project), marked as coming from the expense, and counts it.
    expect(await listDirectCosts(w.admin, w.web.id)).toEqual([expect.objectContaining({ id: cost!.id, amount: '110.50', expenseId: e.id })])
    expect((await projectFinance(w.admin, w.web.id)).directCosts).toBe('110.50')
    // Audited with ids only.
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.direct_cost'))
    expect(a).toMatchObject({ resourceType: 'expense', resourceId: e.id, changes: { action: 'create', directCostId: cost!.id, projectId: w.web.id } })
    // The list filters by project and names it.
    const list = await listExpenses(w.accountant, { projectId: w.web.id })
    expect(list.items.map(i => [i.id, i.project, i.rebillable])).toEqual([[e.id, { id: w.web.id, name: 'Web' }, true]])
    expect((await listExpenses(w.accountant, { projectId: w.app.id })).items).toEqual([])
  })

  it('without a project, or without a description and supplier, the text is the category; rebillable needs a project', async () => {
    const w = await world()
    const none = await expense(w, { projectId: null, rebillable: true })
    expect([none.project, none.rebillable, none.directCostId]).toEqual([null, false, null])
    expect(await rowsOf(none.id)).toEqual([])
    const ticket = await expense(w, { supplierId: null, documentNumber: null, description: 'Llicència anual' })
    expect((await liveOf(ticket.id))[0]!.description).toBe('Programari · Llicència anual')
    const bare = await expense(w, { supplierId: null, documentNumber: null, issueDate: '2026-10-11' })
    expect((await liveOf(bare.id))[0]!.description).toBe('Programari')
  })

  it('changing the amount, the date, the rebillable mark or the project keeps it in step; clearing the project retires it', async () => {
    const w = await world()
    let e = await expense(w)
    const [first] = await liveOf(e.id)
    e = await patch(w, e, { lines: [{ base: '200.00', taxRateId: w.vat21.id }] })
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ id: first!.id, amount: '221.00' })])
    e = await patch(w, e, { issueDate: '2026-11-03', rebillable: true })
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ id: first!.id, incurredOn: '2026-11-03', rebillable: true })])
    // Notes alone do not touch it.
    const before = (await liveOf(e.id))[0]!.updatedAt
    e = await patch(w, e, { notes: 'Pagat amb targeta' })
    expect((await liveOf(e.id))[0]!.updatedAt).toEqual(before)

    // Another project: the old cost is retired (kept, out of the sums) and a new one is born there.
    e = await patch(w, e, { projectId: w.app.id })
    const rows = await rowsOf(e.id)
    expect(rows.map(r => [r.projectId, r.deletedAt != null, r.deletedBy])).toEqual([[w.web.id, true, w.accountant.userId], [w.app.id, false, null]])
    expect(e.directCostId).toBe(rows[1]!.id)
    expect(rows[1]).toMatchObject({ amount: '221.00', incurredOn: '2026-11-03', rebillable: true })
    expect(await listDirectCosts(w.admin, w.web.id)).toEqual([])
    expect((await projectFinance(w.admin, w.web.id)).directCosts).toBe('0.00')

    e = await patch(w, e, { projectId: null })
    expect([e.project, e.rebillable, e.directCostId]).toEqual([null, false, null])
    expect(await liveOf(e.id)).toEqual([])
    const actions = (await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.direct_cost'))).map(a => (a.changes as { action: string }).action)
    expect(actions.sort()).toEqual(['create', 'create', 'retire', 'retire', 'update', 'update'])
  })

  it('archiving takes it out of the project and restoring brings it back', async () => {
    const w = await world()
    const e = await expense(w, { rebillable: true })
    const archived = await archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Duplicada' })
    expect(archived.directCostId).toBeNull()
    expect(await liveOf(e.id)).toEqual([])
    expect((await projectFinance(w.admin, w.web.id)).directCosts).toBe('0.00')
    const restored = await restoreExpense(w.accountant, e.id, { version: archived.version })
    const live = await liveOf(e.id)
    expect(live).toEqual([expect.objectContaining({ projectId: w.web.id, amount: '110.50', rebillable: true })])
    expect(restored.directCostId).toBe(live[0]!.id)
  })

  it('an incomplete expense and one to confirm have none; the rate makes it complete and the cost appears', async () => {
    const w = await world()
    let usd = await expense(w, { currency: 'USD', lines: [{ base: '50.00' }] })
    expect([usd.complete, usd.directCostId]).toEqual([false, null])
    expect(await rowsOf(usd.id)).toEqual([])
    usd = await patch(w, usd, { exchangeRate: '0.9' })
    expect(await liveOf(usd.id)).toEqual([expect.objectContaining({ amount: '45.00', currency: 'EUR' })])

    const pending = await getDb().transaction(tx => insertExpense(tx, w.accountant, routes.createExpense.body.parse({
      legalEntityId: w.minerva.id, categoryId: w.software.id, documentKind: 'full', issueDate: '2026-10-12', projectId: w.web.id, lines: [{ base: '10.00' }],
    }), { status: 'to_confirm' }))
    expect([pending.project?.id, pending.directCostId]).toEqual([w.web.id, null])
    expect(await rowsOf(pending.id)).toEqual([])
  })

  it('the project must be of a company area and in the company\'s currency; nothing is written otherwise', async () => {
    const w = await world()
    const before = (await getDb().select().from(expenses)).length
    await expectFail(expense(w, { projectId: w.global.id }), 409, 'currency_mismatch')
    await expectFail(expense(w, { projectId: '00000000-0000-4000-8000-000000000000' }), 400, 'invalid_project')
    const [personal] = await getDb().select().from(workAreas).where(and(eq(workAreas.kind, 'personal'), eq(workAreas.ownerUserId, w.accountant.userId)))
    const mine = await createProject(w.accountant, { areaId: personal!.id, name: 'Meu', currency: 'EUR' })
    await expectFail(expense(w, { projectId: mine.id }), 400, 'invalid_project')
    expect((await getDb().select().from(expenses)).length).toBe(before)
    // Not even an incomplete one may point at a project in another currency.
    await expectFail(expense(w, { projectId: w.global.id, currency: 'USD', lines: [{ base: '5.00' }] }), 409, 'currency_mismatch')

    const e = await expense(w)
    await expectFail(patch(w, e, { projectId: w.global.id }), 409, 'currency_mismatch')
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ version: e.version, project: { id: w.web.id } })
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ projectId: w.web.id })])
  })
})

describe('closed months (month-close 03)', () => {
  /** October closed for Acme × Minerva × EUR with one rebillable expense cost in it. */
  async function closedOctober(w: World) {
    const e = await expense(w, { rebillable: true })
    const close = await closeGroup(w.admin, { month: '2026-10', ...w.key }) as { id: string, version: number }
    return { e, close }
  }

  it('the month close takes a rebillable expense cost at cost; a non-rebillable one stays out', async () => {
    const w = await world()
    const e = await expense(w, { rebillable: true })
    await expense(w, { issueDate: '2026-10-20' })
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.costs).toEqual([{ project: { id: w.web.id, name: 'Web' }, id: e.directCostId, description: 'Programari · Cloud Inc', incurredOn: '2026-10-10', amount: '110.50' }])
  })

  it('a closed month freezes it: editing, moving out or in, archiving and creating answer 409 period_locked and change nothing', async () => {
    const w = await world()
    const { e, close } = await closedOctober(w)
    const [cost] = await liveOf(e.id)
    const count = (await getDb().select().from(expenses)).length
    const lock = (p: Promise<unknown>) => expectFail(p, 409, 'period_locked')
    await lock(patch(w, e, { lines: [{ base: '300.00', taxRateId: w.vat21.id }] }))
    await lock(patch(w, e, { issueDate: '2026-11-02' }))
    await lock(patch(w, e, { projectId: w.app.id }))
    await lock(patch(w, e, { projectId: null }))
    await lock(patch(w, e, { rebillable: false }))
    await lock(archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Error' }))
    await lock(expense(w, { issueDate: '2026-10-25' }))
    expect((await getDb().select().from(expenses)).length).toBe(count)
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ version: e.version, cost: '110.50', issueDate: '2026-10-10', project: { id: w.web.id }, archivedAt: null })
    expect(await rowsOf(e.id)).toEqual([cost])
    // A field the cost does not carry still changes.
    const noted = await patch(w, e, { notes: 'Revisada' })
    expect(noted.notes).toBe('Revisada')

    // Moving an open month's expense into the closed month is refused too.
    const nov = await expense(w, { issueDate: '2026-11-05' })
    await lock(patch(w, nov, { issueDate: '2026-10-30' }))
    // Reopened, the change goes through.
    await reopenClose(w.admin, close.id, { version: close.version, reason: 'Correcció' })
    expect((await patch(w, noted, { issueDate: '2026-11-02' })).issueDate).toBe('2026-11-02')
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ id: cost!.id, incurredOn: '2026-11-02' })])
  })

  it('renaming the supplier or the category does not lock the expense: its text follows, its figures stay frozen', async () => {
    const w = await world()
    const { e } = await closedOctober(w)
    const [cost] = await liveOf(e.id)
    await updateSupplier(w.accountant, w.cloud.id, routes.updateSupplier.body.parse({ name: 'Cloud SL', version: w.cloud.version }))
    await updateExpenseCategory(w.accountant, w.software.id, routes.updateExpenseCategory.body.parse({ name: 'Software', version: w.software.version }))
    // Notes and due date: 200, the cost keeps its amount, date, project and rebillable mark; only its label follows.
    const noted = await patch(w, e, { notes: 'Revisada' })
    const due = await patch(w, noted, { dueDate: '2026-12-31' })
    expect(due).toMatchObject({ notes: 'Revisada', dueDate: '2026-12-31' })
    expect(await rowsOf(e.id)).toEqual([{ ...cost, description: 'Software · Cloud SL', updatedAt: expect.any(Date) }])
    // The close keeps the text it froze.
    expect((await groupDetail(w.admin, '2026-10', w.key)).costs).toEqual([expect.objectContaining({ description: 'Programari · Cloud Inc', amount: '110.50' })])
    // A figure still needs the month open.
    await expectFail(patch(w, due, { lines: [{ base: '300.00', taxRateId: w.vat21.id }] }), 409, 'period_locked')
    expect((await liveOf(e.id))[0]).toMatchObject({ amount: '110.50' })
  })
})

describe('from the project side and for the accountant', () => {
  it('the project cannot edit or withdraw a cost that comes from an expense (409 managed_by_expense); its own costs, yes', async () => {
    const w = await world()
    const e = await expense(w)
    await expectFail(updateDirectCost(w.admin, w.web.id, e.directCostId!, { rebillable: true }), 409, 'managed_by_expense')
    await expectFail(deleteDirectCost(w.admin, w.web.id, e.directCostId!), 409, 'managed_by_expense')
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ rebillable: false })])
    const own = await addDirectCost(w.admin, w.web.id, { description: 'Hosting', amount: '30.00', currency: 'EUR', incurredOn: '2026-10-01' })
    expect(own.expenseId).toBeNull()
    expect(await updateDirectCost(w.admin, w.web.id, own.id, { rebillable: true })).toMatchObject({ rebillable: true, expenseId: null })
    expect(await deleteDirectCost(w.admin, w.web.id, own.id)).toEqual({ ok: true })
  })

  it('an accountant outside the project charges it with the flag alone; the picker is a projection and the project stays closed to them', async () => {
    const w = await world()
    const e = await expense(w)
    expect(e.project).toEqual({ id: w.web.id, name: 'Web' })
    const [personal] = await getDb().select().from(workAreas).where(and(eq(workAreas.kind, 'personal'), eq(workAreas.ownerUserId, w.admin.userId)))
    await createProject(w.admin, { areaId: personal!.id, name: 'Privat', currency: 'EUR' })
    const archived = await createProject(w.admin, { areaId: w.area.id, clientId: w.acme.id, name: 'Antic', status: 'archived', currency: 'EUR' })

    const list = await listAccountingProjects(w.accountant, {})
    expect(list.map(p => p.name)).toEqual(['App', 'Global', 'Web'])
    for (const p of list) expect(Object.keys(p).sort()).toEqual(['client', 'currency', 'id', 'name', 'status'])
    expect(list.find(p => p.name === 'Web')).toEqual({ id: w.web.id, name: 'Web', client: { id: w.acme.id, name: 'Acme' }, currency: 'EUR', status: 'active' })
    expect((await listAccountingProjects(w.accountant, { includeArchived: true })).map(p => p.id)).toContain(archived.id)
    expect((await listAccountingProjects(w.accountant, { q: 'acm' })).length).toBe(3)
    expect((await listAccountingProjects(w.accountant, { q: 'we' })).map(p => p.name)).toEqual(['Web'])
    expect(await listAccountingProjects(w.accountant, { clientId: '00000000-0000-4000-8000-000000000000' })).toEqual([])
    await expectFail(listAccountingProjects(w.finance, {}), 403, 'accounting_forbidden')

    // The project's own routes still answer as before: no finance flag → 403; finance without membership → 404.
    await expectFail(listDirectCosts(w.accountant, w.web.id), 403, 'finance_forbidden')
    await expectFail(projectFinance(w.accountant, w.web.id), 403, 'finance_forbidden')
    await expectFail(listDirectCosts(w.finance, w.web.id), 404)
  })

  it('a members-only area\'s project is offered and accepted only to its members; the rest see the expense without its name', async () => {
    const w = await world()
    const outsider = await setFlags((await makeUser('member', 'Gestora')).userId, { canManageAccounting: true })
    const open = await createArea(w.admin, { name: 'Obert', visibility: 'all_internal' })
    const shared = await createProject(w.admin, { areaId: open.id, clientId: w.acme.id, name: 'Compartit', status: 'active', currency: 'EUR' })
    // Not a member of «Estudi»: its projects are neither listed nor accepted (the same answer as one that does not exist).
    expect((await listAccountingProjects(outsider, {})).map(p => p.name)).toEqual(['Compartit'])
    const before = (await getDb().select().from(expenses)).length
    await expectFail(expense(w, { projectId: w.web.id }, outsider), 400, 'invalid_project')
    expect((await getDb().select().from(expenses)).length).toBe(before)
    const mine = await expense(w, { projectId: shared.id }, outsider)
    await expectFail(patch(w, mine, { projectId: w.web.id }, outsider), 400, 'invalid_project')

    // A member charged it: the outsider reads and lists it with the project's id only, and may still edit other fields.
    const e = await expense(w)
    expect(e.project).toEqual({ id: w.web.id, name: 'Web' })
    expect((await getExpense(outsider, e.id)).project).toEqual({ id: w.web.id, name: null })
    expect((await listExpenses(outsider, { projectId: w.web.id })).items.map(i => i.project)).toEqual([{ id: w.web.id, name: null }])
    const noted = await patch(w, e, { notes: 'Revisada', lines: [{ base: '200.00', taxRateId: w.vat21.id }] }, outsider)
    expect([noted.project, noted.cost]).toEqual([{ id: w.web.id, name: null }, '221.00'])
    expect(await liveOf(e.id)).toEqual([expect.objectContaining({ projectId: w.web.id, amount: '221.00' })])

    // Joining the area opens it; an admin is not special.
    await setAreaMember(w.admin, w.area.id, outsider.userId, true)
    expect((await getExpense(outsider, e.id)).project).toEqual({ id: w.web.id, name: 'Web' })
    expect((await listAccountingProjects(outsider, {})).map(p => p.name)).toEqual(['App', 'Compartit', 'Global', 'Web'])
    const admin2 = await makeUser('admin', 'Admin 2')
    expect((await getExpense(admin2, e.id)).project).toEqual({ id: w.web.id, name: null })
    await expectFail(expense(w, { projectId: w.app.id }, admin2), 400, 'invalid_project')
  })

  it('a project with expenses cannot go to a personal area (blocker has_expenses); an expense never names a personal project', async () => {
    const w = await world()
    const outsider = await setFlags((await makeUser('member', 'Gestora')).userId, { canManageAccounting: true })
    const [personal] = await getDb().select().from(workAreas).where(and(eq(workAreas.kind, 'personal'), eq(workAreas.ownerUserId, w.accountant.userId)))
    const e = await expense(w)
    const v = async () => (await getDb().select({ v: projects.version }).from(projects).where(eq(projects.id, w.web.id)))[0]!.v
    // The preview says why; the move is refused and changes nothing.
    expect((await moveProject(w.accountant, w.web.id, { areaId: personal!.id, version: await v(), preview: true })).blockers).toEqual([{ code: 'has_expenses' }])
    const err = await moveProject(w.accountant, w.web.id, { areaId: personal!.id, version: await v() }).catch(x => x)
    expect([err.statusCode, err.data?.code, err.data?.blockers]).toEqual([409, 'move_blocked', [{ code: 'has_expenses' }]])
    expect((await getDb().select({ areaId: projects.areaId }).from(projects).where(eq(projects.id, w.web.id)))[0]!.areaId).toBe(w.area.id)
    // A recurring expense charged to it blocks it too; to another company area it moves.
    const archived = await archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Error' })
    const r = await createRecurringExpense(w.accountant, routes.createRecurringExpense.body.parse({
      legalEntityId: w.minerva.id, supplierId: w.cloud.id, categoryId: w.software.id, documentKind: 'full', periodUnit: 'month', nextOn: '2030-01-31',
      projectId: w.web.id, lines: [{ base: '100', taxRateId: w.vat21.id }],
    }))
    expect((await moveProject(w.accountant, w.web.id, { areaId: personal!.id, version: await v(), preview: true })).blockers).toEqual([{ code: 'has_expenses' }])
    await updateRecurringExpense(w.accountant, r.id, { active: false, version: r.version })

    // Archived expenses and inactive templates do not block; once moved, nobody reads the project through them.
    await moveProject(w.accountant, w.web.id, { areaId: personal!.id, version: await v() })
    for (const actor of [w.accountant, outsider]) {
      expect((await getExpense(actor, e.id)).project).toBeNull()
      expect((await listExpenses(actor, { includeArchived: true })).items.find(i => i.id === e.id)!.project).toBeNull()
      expect((await getRecurringExpense(actor, r.id)).project).toBeNull()
    }
    // Restoring it would put the cost back in a personal area: refused.
    await expectFail(restoreExpense(w.accountant, e.id, { version: archived.version }), 400, 'invalid_project')
  })

  it('two edits at once never leave two live costs', async () => {
    const w = await world()
    const e = await expense(w)
    const results = await Promise.allSettled([patch(w, e, { projectId: w.app.id }), patch(w, e, { issueDate: '2026-11-15', lines: [{ base: '20.00' }] })])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason.data?.code)).toEqual(['stale'])
    const live = await getDb().select().from(directCosts).where(and(eq(directCosts.expenseId, e.id), isNull(directCosts.deletedAt)))
    expect(live).toHaveLength(1)
    expect((await getExpense(w.accountant, e.id)).directCostId).toBe(live[0]!.id)
  })
})
