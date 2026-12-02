// v0.27.0 accounting-expenses OR-2: expenses with tax lines, withholding and currency. The server computes every total;
// a recorded expense takes the next register number of its company (consecutive under concurrency); the same supplier
// and document number twice is refused; another currency without a rate is incomplete (out of the totals, counted);
// archived, never deleted. Anyone with the accounting flag, agents included, registers directly; agents' are «to review».
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, expenseCategories, expenses, internalMemberships } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { archiveExpense, createExpense, getExpense, listExpenses, previewExpense, restoreExpense, updateExpense } from '../server/services/accounting/expenses'
import { createInvoice } from '../server/services/accounting/invoices'
import { createQuote } from '../server/services/accounting/quotes'
import { createSupplier } from '../server/services/accounting/suppliers'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createWithholdingType } from '../server/services/accounting/withholdings'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function agentWith(admin: Actor, canManageAccounting: boolean) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (canManageAccounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const vat21 = await createTaxRate(admin, minerva.id, { name: 'IVA 21', percent: '21', isDefault: true })
  const vat10 = await createTaxRate(admin, minerva.id, { name: 'IVA 10', percent: '10' })
  const general = await createExpenseCategory(admin, { name: 'Serveis professionals' })
  const attentions = await createExpenseCategory(admin, { name: 'Atencions a clients', kind: 'entertainment', taxDeductiblePercent: '0' })
  const irpf = await createWithholdingType(admin, minerva.id, { name: 'IRPF', kind: 'professional', percent: '15' })
  const lawyer = await createSupplier(admin, { name: 'Advocada Puig', taxId: '12345678Z', defaultCategoryId: general.id, defaultWithholdingTypeId: irpf.id })
  const cloud = await createSupplier(admin, { name: 'Cloud Inc', country: 'US' })
  return { admin, accountant, finance, minerva, vat21, vat10, general, attentions, irpf, lawyer, cloud }
}
type World = Awaited<ReturnType<typeof world>>

const full = (w: World, extra: Partial<Parameters<typeof createExpense>[1]> = {}) => ({
  supplierId: w.lawyer.id, documentKind: 'full' as const, issueDate: '2026-11-20', documentNumber: 'A-1',
  lines: [{ base: '100.00', regime: 'normal' as const, taxRateId: w.vat21.id }], ...extra,
})
const parse = (b: unknown) => routes.createExpense.body.parse(b)

describe('registering an expense', () => {
  it('a full invoice with two rates: tax, deductible, register number and the supplier\'s defaults', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse({
      supplierId: w.lawyer.id, documentKind: 'full', issueDate: '2026-11-20', documentNumber: 'F-77',
      lines: [{ base: '100', taxRateId: w.vat21.id }, { base: '50', taxRateId: w.vat10.id, deductiblePercent: '50' }],
    }))
    expect(e.registerNumber).toMatch(/^D-\d{4}-0001$/)
    expect([e.status, e.category.id, e.withholding?.typeId, e.withholding?.base]).toEqual(['recorded', w.general.id, w.irpf.id, '150.00'])
    expect(e.lines.map(l => [l.percent, l.tax, l.deductibleTax])).toEqual([['21.000', '21.00', '21.00'], ['10.000', '5.00', '2.50']])
    expect([e.baseTotal, e.taxTotal, e.deductibleTax, e.nonDeductibleTax, e.total, e.withholdingAmount, e.payable, e.cost])
      .toEqual(['150.00', '26.00', '23.50', '2.50', '176.00', '22.50', '153.50', '152.50'])
    expect([e.needsReview, e.warnings]).toEqual([false, []])
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ total: '176.00', lines: [{ taxRateId: w.vat21.id }, { taxRateId: w.vat10.id }] })
  })

  it('a ticket at a restaurant: its tax is not deductible and the response says why', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse({
      categoryId: w.attentions.id, documentKind: 'ticket', issueDate: '2026-11-20', description: 'Dinar amb client',
      lines: [{ base: '40', percent: '10', tax: '4.00' }],
    }))
    expect(e.supplier).toBeNull()
    expect(e.lines[0]).toMatchObject({ tax: '4.00', deductibleTax: '0.00', nonDeductibleTax: '4.00', deductibleReason: 'document_kind', deductiblePercent: '0.00' })
    expect([e.total, e.cost, e.withholding]).toEqual(['44.00', '44.00', null])
  })

  it('in USD with reverse charge: self-assessed with the company\'s default rate, converted at the rate', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse({
      supplierId: w.cloud.id, categoryId: w.general.id, documentKind: 'full', issueDate: '2026-11-20', documentNumber: 'INV-9',
      currency: 'USD', exchangeRate: '0.9', lines: [{ base: '100', regime: 'reverse_charge' }],
    }))
    expect(e.lines[0]).toMatchObject({ taxRateId: w.vat21.id, percent: '21.000', tax: '21.00', deductibleTax: '21.00' })
    expect([e.exchangeRate, e.rateSource, e.documentTotal, e.baseTotal, e.taxTotal, e.selfAssessedTax, e.total, e.cost])
      .toEqual(['0.90000000', 'manual', '100.00', '90.00', '0.00', '18.90', '90.00', '90.00'])
  })

  it('a supplier\'s withholding of another company is not applied; an explicit one of another company is refused', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    const free = [{ base: '100', percent: '21' }]
    const e = await createExpense(w.accountant, parse({ ...full(w, { lines: free }), legalEntityId: other.id }))
    expect([e.withholding, e.registerNumber]).toEqual([null, expect.stringMatching(/0001$/)])
    await expectFail(createExpense(w.accountant, parse({ ...full(w, { documentNumber: 'A-2', lines: free }), legalEntityId: other.id, withholdingTypeId: w.irpf.id })), 400, 'invalid_withholding_type')
    // A tax rate of another company is refused too.
    await expectFail(createExpense(w.accountant, parse({ ...full(w, { documentNumber: 'A-3' }), legalEntityId: other.id })), 400, 'invalid_tax_rate')
  })

  it('a printed tax further than 0.02 from the computation is refused (400 tax_mismatch); within it, kept', async () => {
    const w = await world()
    await expectFail(createExpense(w.accountant, parse(full(w, { lines: [{ base: '33.33', taxRateId: w.vat21.id, tax: '7.03' }] }))), 400, 'tax_mismatch')
    const e = await createExpense(w.accountant, parse(full(w, { lines: [{ base: '33.33', taxRateId: w.vat21.id, tax: '7.02' }] })))
    expect(e.taxTotal).toBe('7.02')
  })

  it('reverse charge without a percent and no default rate: 409 tax_rate_required', async () => {
    const w = await world()
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    await expectFail(createExpense(w.accountant, parse({ legalEntityId: other.id, categoryId: w.general.id, documentKind: 'full', issueDate: '2026-11-20', lines: [{ base: '10', regime: 'reverse_charge' }] })), 409, 'tax_rate_required')
  })

  it('without a category and a supplier without a default: 400 category_required; archived ones are refused', async () => {
    const w = await world()
    await expectFail(createExpense(w.accountant, parse({ supplierId: w.cloud.id, documentKind: 'ticket', issueDate: '2026-11-20', lines: [{ base: '5' }] })), 400, 'category_required')
    await getDb().update(expenseCategories).set({ active: false }).where(eq(expenseCategories.id, w.attentions.id))
    await expectFail(createExpense(w.accountant, parse({ categoryId: w.attentions.id, documentKind: 'ticket', issueDate: '2026-11-20', lines: [{ base: '5' }] })), 400, 'invalid_category')
  })

  it('the preview computes the same thing and writes nothing', async () => {
    const w = await world()
    const p = await previewExpense(w.accountant, routes.previewExpense.body.parse({ supplierId: w.lawyer.id, documentKind: 'full', lines: [{ base: '100', taxRateId: w.vat21.id }] }))
    expect([p.categoryId, p.total, p.withholdingAmount, p.payable]).toEqual([w.general.id, '121.00', '15.00', '106.00'])
    expect(await getDb().select().from(expenses)).toEqual([])
  })
})

describe('register numbers', () => {
  it('two expenses registered at once get consecutive numbers', async () => {
    const w = await world()
    const [a, b] = await Promise.all([
      createExpense(w.accountant, parse(full(w, { documentNumber: 'X-1' }))),
      createExpense(w.admin, parse(full(w, { documentNumber: 'X-2' }))),
    ])
    const numbers = [a.registerNumber!, b.registerNumber!].map(n => Number(n.slice(-4))).sort()
    expect(numbers).toEqual([1, 2])
    // A refused one does not use a number.
    await expectFail(createExpense(w.accountant, parse(full(w, { documentNumber: 'X-1' }))), 409, 'duplicate_expense')
    const c = await createExpense(w.accountant, parse(full(w, { documentNumber: 'X-3' })))
    expect(c.registerNumber!.slice(-4)).toBe('0003')
  })

  it('archiving does not free the number', async () => {
    const w = await world()
    const a = await createExpense(w.accountant, parse(full(w)))
    await archiveExpense(w.accountant, a.id, { version: a.version, reason: 'Entrada per error' })
    const b = await createExpense(w.accountant, parse(full(w)))
    expect(b.registerNumber!.slice(-4)).toBe('0002')
  })
})

describe('duplicates', () => {
  it('same supplier and document number (any case) → 409 duplicate_expense with the expense; archived ones do not count', async () => {
    const w = await world()
    const a = await createExpense(w.accountant, parse(full(w, { documentNumber: 'F-1' })))
    const err = await createExpense(w.accountant, parse(full(w, { documentNumber: 'f-1' }))).catch((e: { statusCode: number, data: Record<string, unknown> }) => e)
    expect([(err as { statusCode: number }).statusCode, (err as { data: Record<string, unknown> }).data]).toEqual([409, { code: 'duplicate_expense', expenseId: a.id }])
    const archived = await archiveExpense(w.accountant, a.id, { version: a.version, reason: 'Duplicada' })
    const b = await createExpense(w.accountant, parse(full(w, { documentNumber: 'F-1' })))
    // Restoring the first one now collides with the second.
    await expectFail(restoreExpense(w.accountant, a.id, { version: archived.version }), 409, 'duplicate_expense')
    // Editing another expense into that number is refused too.
    const c = await createExpense(w.accountant, parse(full(w, { documentNumber: 'F-2' })))
    await expectFail(updateExpense(w.accountant, c.id, { documentNumber: 'F-1', version: c.version }), 409, 'duplicate_expense')
    expect(b.registerNumber).not.toBeNull()
  })

  it('without a document number: same date, supplier and total is saved with a possible_duplicate warning', async () => {
    const w = await world()
    const body = parse({ categoryId: w.attentions.id, documentKind: 'ticket', issueDate: '2026-11-20', lines: [{ base: '40', percent: '10' }] })
    const a = await createExpense(w.accountant, body)
    const b = await createExpense(w.accountant, body)
    expect(b.warnings).toEqual([{ code: 'possible_duplicate', expenseId: a.id }])
    const c = await createExpense(w.accountant, { ...body, issueDate: '2026-11-21' })
    expect(c.warnings).toEqual([])
  })
})

describe('currency', () => {
  it('another currency without a rate is saved incomplete: out of the totals, counted apart; the rate completes it', async () => {
    const w = await world()
    await createExpense(w.accountant, parse(full(w)))
    const usd = await createExpense(w.accountant, parse({ supplierId: w.cloud.id, categoryId: w.general.id, documentKind: 'full', issueDate: '2026-11-20', currency: 'USD', lines: [{ base: '50', percent: '0' }] }))
    expect([usd.complete, usd.total, usd.documentTotal, usd.registerNumber !== null]).toEqual([false, null, '50.00', true])
    let list = await listExpenses(w.accountant, {})
    expect(list.summary).toEqual({ incompleteCount: 1, totals: [expect.objectContaining({ currency: 'EUR', count: 1, total: '121.00', payable: '106.00' })] })
    expect((await listExpenses(w.accountant, { incomplete: true })).items.map(i => i.id)).toEqual([usd.id])
    const done = await updateExpense(w.accountant, usd.id, { exchangeRate: '0.5', rateSource: 'bank', version: usd.version })
    expect([done.complete, done.total, done.rateSource]).toEqual([true, '25.00', 'bank'])
    list = await listExpenses(w.accountant, {})
    expect([list.summary.incompleteCount, list.summary.totals[0]!.total]).toEqual([0, '146.00'])
  })

  it('a company with expenses, invoices or quotes keeps its currency (409 currency_in_use); without them it may change', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse(full(w)))
    const base = { name: 'Minerva', country: 'AD' }
    await expectFail(saveLegalEntity(w.admin, { ...base, currency: 'USD' }, w.minerva.id), 409, 'currency_in_use')
    // The expense keeps its totals in the company's currency, the detail and the list alike.
    expect(await getExpense(w.accountant, e.id)).toMatchObject({ companyCurrency: 'EUR', complete: true, total: '121.00' })
    expect((await listExpenses(w.accountant, {})).summary.totals).toEqual([expect.objectContaining({ currency: 'EUR', total: '121.00' })])
    // The same currency (any other field) still saves; an archived expense still counts.
    expect((await saveLegalEntity(w.admin, { ...base, name: 'Minerva SL', currency: 'EUR' }, w.minerva.id)).name).toBe('Minerva SL')
    await archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Duplicada' })
    await expectFail(saveLegalEntity(w.admin, { ...base, currency: 'USD' }, w.minerva.id), 409, 'currency_in_use')

    // A company without documents may change it; a draft invoice or quote is enough to keep it.
    const empty = await saveLegalEntity(w.admin, { name: 'Buida', currency: 'EUR', country: 'AD' })
    expect((await saveLegalEntity(w.admin, { name: 'Buida', currency: 'USD', country: 'AD' }, empty.id)).currency).toBe('USD')
    const client = await saveClient(w.admin, { name: 'Acme' })
    const invoicing = await saveLegalEntity(w.admin, { name: 'Factura', currency: 'EUR', country: 'AD' })
    await createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId: client.id, legalEntityId: invoicing.id }))
    await expectFail(saveLegalEntity(w.admin, { name: 'Factura', currency: 'USD', country: 'AD' }, invoicing.id), 409, 'currency_in_use')
    const quoting = await saveLegalEntity(w.admin, { name: 'Pressupost', currency: 'EUR', country: 'AD' })
    await createQuote(w.accountant, routes.createQuote.body.parse({ clientId: client.id, legalEntityId: quoting.id }))
    await expectFail(saveLegalEntity(w.admin, { name: 'Pressupost', currency: 'USD', country: 'AD' }, quoting.id), 409, 'currency_in_use')
  })
})

describe('editing, archiving and restoring', () => {
  it('editing recomputes (document kind), keeps lines and refuses a stale version', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse(full(w)))
    const t = await updateExpense(w.accountant, e.id, { documentKind: 'ticket', version: e.version })
    expect([t.deductibleTax, t.nonDeductibleTax, t.lines.length]).toEqual(['0.00', '21.00', 1])
    await expectFail(updateExpense(w.accountant, e.id, { notes: 'x', version: e.version }), 409, 'stale')
    const two = await updateExpense(w.accountant, e.id, { lines: [{ base: '200', regime: 'normal', percent: '21' }, { base: '10', regime: 'exempt' }], version: t.version })
    expect([two.baseTotal, two.taxTotal, two.withholding?.base, two.registerNumber]).toEqual(['210.00', '42.00', '210.00', e.registerNumber])
    const audits = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'expense.update'))
    expect(audits.map(a => a.changes)).toEqual([{ fields: ['documentKind'] }, { fields: ['lines'] }])
  })

  it('a rate archived after it was used does not block editing other fields', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse(full(w, { lines: [{ base: '100', taxRateId: w.vat10.id }] })))
    const { updateTaxRate } = await import('../server/services/accounting/taxes')
    await updateTaxRate(w.admin, w.vat10.id, { active: false, version: w.vat10.version })
    const u = await updateExpense(w.accountant, e.id, { notes: 'Revisat', version: e.version })
    expect([u.notes, u.lines[0]!.percent]).toEqual(['Revisat', '10.000'])
  })

  it('archive (with a reason, out of the totals and the list) and restore', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse(full(w)))
    await expectFail(archiveExpense(w.accountant, e.id, { version: e.version + 1, reason: 'x' }), 409, 'stale')
    const a = await archiveExpense(w.accountant, e.id, { version: e.version, reason: 'Duplicada' })
    expect([a.archiveReason, a.archivedBy, !!a.archivedAt]).toEqual(['Duplicada', w.accountant.userId, true])
    expect((await listExpenses(w.accountant, {})).items).toEqual([])
    const withArchived = await listExpenses(w.accountant, { includeArchived: true })
    expect([withArchived.items.length, withArchived.summary.totals]).toEqual([1, []])
    await expectFail(updateExpense(w.accountant, e.id, { notes: 'x', version: a.version }), 409, 'expense_archived')
    await expectFail(archiveExpense(w.accountant, e.id, { version: a.version, reason: 'x' }), 409, 'expense_archived')
    const r = await restoreExpense(w.accountant, e.id, { version: a.version })
    expect([r.archivedAt, r.archiveReason]).toEqual([null, null])
    await expectFail(restoreExpense(w.accountant, e.id, { version: r.version }), 409, 'not_archived')
    const actions = (await getDb().select().from(auditEvents)).map(x => x.action).filter(x => x.startsWith('expense.'))
    expect(actions).toEqual(['expense.create', 'expense.archive', 'expense.restore'])
  })

  it('list filters: supplier, category, dates, text', async () => {
    const w = await world()
    const a = await createExpense(w.accountant, parse(full(w, { description: 'Assessorament novembre' })))
    const b = await createExpense(w.accountant, parse({ categoryId: w.attentions.id, documentKind: 'ticket', issueDate: '2026-10-02', lines: [{ base: '12' }] }))
    const ids = async (f: Parameters<typeof listExpenses>[1]) => (await listExpenses(w.accountant, f)).items.map(i => i.id)
    expect(await ids({ supplierId: w.lawyer.id })).toEqual([a.id])
    expect(await ids({ categoryId: w.attentions.id })).toEqual([b.id])
    expect(await ids({ to: '2026-10-31' })).toEqual([b.id])
    expect(await ids({ q: 'puig' })).toEqual([a.id])
    expect(await ids({ q: 'novembre' })).toEqual([a.id])
    const page = await listExpenses(w.accountant, { limit: 1 })
    expect(page.items.map(i => i.id)).toEqual([b.id])
    expect((await listExpenses(w.accountant, { limit: 1, cursor: page.nextCursor! })).items.map(i => i.id)).toEqual([a.id])
  })
})

describe('agents and permissions', () => {
  it('an agent with the flag registers directly and its expense waits for review; a person\'s does not', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    expect(() => authorize(routes.createExpense, bot)).not.toThrow()
    expect(() => authorize(routes.updateExpense, bot)).not.toThrow()
    const e = await createExpense(bot, parse(full(w)))
    expect(e.needsReview).toBe(true)
    expect((await listExpenses(w.accountant, { needsReview: true })).items.map(i => i.id)).toEqual([e.id])
    // An assistant acting through OAuth for a person counts as an agent; the in-app assistant does not.
    const viaOauth = await createExpense({ ...w.accountant, oauth: { grantId: crypto.randomUUID(), clientName: 'Claude' } }, parse(full(w, { documentNumber: 'O-1' })))
    const viaAssistant = await createExpense({ ...w.accountant, assistant: { threadId: crypto.randomUUID(), via: 'api' } }, parse(full(w, { documentNumber: 'O-2' })))
    expect([viaOauth.needsReview, viaAssistant.needsReview]).toEqual([true, false])
  })

  it('without the accounting flag every route answers 403, finance permission and agents included', async () => {
    const w = await world()
    const e = await createExpense(w.accountant, parse(full(w)))
    const bot = await agentWith(w.admin, false)
    for (const who of [w.finance, bot]) {
      await expectFail(createExpense(who, parse(full(w))), 403, 'accounting_forbidden')
      await expectFail(getExpense(who, e.id), 403, 'accounting_forbidden')
      await expectFail(listExpenses(who, {}), 403, 'accounting_forbidden')
      await expectFail(updateExpense(who, e.id, { notes: 'x', version: e.version }), 403, 'accounting_forbidden')
      await expectFail(archiveExpense(who, e.id, { reason: 'x', version: e.version }), 403, 'accounting_forbidden')
      await expectFail(restoreExpense(who, e.id, { version: e.version }), 403, 'accounting_forbidden')
      await expectFail(previewExpense(who, { lines: [{ base: '1', regime: 'normal' }] }), 403, 'accounting_forbidden')
    }
    // Archiving waits for confirmation in the assistant; no expense route needs an approval.
    expect(routes.archiveExpense.confirm).toBe('destructive')
    expect(['previewExpense', 'listExpenses', 'createExpense', 'getExpense', 'updateExpense', 'archiveExpense', 'restoreExpense'].filter(n => (routes as Record<string, { approval?: string }>)[n]!.approval)).toEqual([])
  })
})
