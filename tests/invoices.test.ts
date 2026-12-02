// v0.24.0 accounting-invoicing OR-3: invoice drafts. The server resolves every line (catalogue, proposed tax, checks)
// and computes the totals; the same unsaved document through POST /accounting/calculate gives the same numbers.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, invoices } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount } from '../server/services/accounting/config'
import { createCatalogItem } from '../server/services/accounting/catalog'
import { calculate, createInvoice, deleteInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createTaxExemption, createTaxRate, updateTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { routes } from '../server/contracts/routes'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function flagged(role: 'member' | 'admin', name: string, flags: { canManageAccounting?: boolean, canViewFinance?: boolean }) {
  const u = await makeUser(role, name)
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, u.userId))
  return loadActor(u.userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await flagged('member', 'Mia', { canManageAccounting: true })
  const financeOnly = await flagged('member', 'Fina', { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, defaultNotes: 'Gràcies!' })
  const general = await createTaxRate(admin, minerva.id, { name: 'IGI general', percent: '4.5', validFrom: '2026-01-01', isDefault: true })
  const reduced = await createTaxRate(admin, minerva.id, { name: 'IGI reduït', percent: '1' })
  const exempt = await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Client de fora', legalText: 'Operació no subjecta.', isForeignDefault: true })
  const bank = await createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse({ name: 'Principal', iban: 'AD1200012030200359100100', isDefault: true }))
  const andorran = await saveClient(admin, { name: 'Botiga', locale: 'ca', status: 'active', country: 'AD', dueDays: 15 })
  const spanish = await saveClient(admin, { name: 'Tienda', locale: 'es', status: 'active', country: 'ES' })
  const unknown = await saveClient(admin, { name: 'Sense país', locale: 'ca', status: 'active' })
  return { admin, accountant, financeOnly, minerva, general, reduced, exempt, bank, andorran, spanish, unknown }
}

async function agent(admin: Actor, accounting = true) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (accounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

const parse = (body: unknown) => routes.createInvoice.body.parse(body)

describe('creating a draft', () => {
  it('picks the only active company, its currency, default notes and bank account, and computes the due date', async () => {
    const w = await world()
    const inv = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-12-01', lines: [{ description: 'Disseny', quantity: '1', unitPrice: '100' }] }))
    expect([inv.status, inv.kind, inv.legalEntity, inv.currency, inv.notes, inv.bankAccountId]).toEqual(['draft', 'invoice', { id: w.minerva.id, name: 'Minerva' }, 'EUR', 'Gràcies!', w.bank.id])
    // The client's 15 days; a client without days gets the company's 30.
    expect(inv.dueDate).toBe('2026-12-16')
    const other = await createInvoice(w.accountant, parse({ clientId: w.spanish.id, operationDate: '2026-11-30' }))
    expect(other.dueDate).toBe('2026-12-30')
    expect((await createInvoice(w.accountant, parse({ clientId: w.spanish.id }))).dueDate).toBeNull()
    // The client comes as a projection: name and fiscal identity only.
    expect(inv.client).toEqual({ id: w.andorran.id, name: 'Botiga', legalName: null, taxId: null, country: 'AD' })
  })

  it('with several active companies the company must be named (400 legal_entity_required)', async () => {
    const w = await world()
    const es = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES', active: true })
    await expectFail(createInvoice(w.accountant, parse({ clientId: w.andorran.id })), 400, 'legal_entity_required')
    const inv = await createInvoice(w.accountant, parse({ legalEntityId: es.id, clientId: w.andorran.id }))
    expect(inv.legalEntity.id).toBe(es.id)
    await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES', active: false }, es.id)
    await expectFail(createInvoice(w.accountant, parse({ legalEntityId: es.id, clientId: w.andorran.id })), 400, 'invalid_legal_entity')
  })

  it('proposes the tax of a new line from the client\'s country: same → default rate; other → «no tax» reason; unknown → nothing', async () => {
    const w = await world()
    const line = { description: 'Hora', quantity: '1', unitPrice: '100' }
    const ad = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-12-01', lines: [line] }))
    expect([ad.lines[0]!.taxRateId, ad.lines[0]!.taxPercent, ad.lines[0]!.taxExemptionId, ad.total, ad.complete]).toEqual([w.general.id, '4.500', null, '104.50', true])
    const es = await createInvoice(w.accountant, parse({ clientId: w.spanish.id, lines: [line] }))
    expect([es.lines[0]!.taxRateId, es.lines[0]!.taxExemptionId, es.taxTotal, es.total]).toEqual([null, w.exempt.id, '0.00', '100.00'])
    expect(es.taxGroups).toEqual([{ kind: 'exempt', taxRateId: null, taxExemptionId: w.exempt.id, name: 'Client de fora', percent: null, base: '100.00', tax: null }])
    const unknown = await createInvoice(w.accountant, parse({ clientId: w.unknown.id, lines: [line] }))
    expect([unknown.lines[0]!.taxRateId, unknown.lines[0]!.taxExemptionId, unknown.complete, unknown.taxTotal, unknown.total, unknown.netTotal]).toEqual([null, null, false, null, null, '100.00'])
    // The default rate must be in force on the document date: before 2026 nothing is proposed.
    const old = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2025-12-31', lines: [line] }))
    expect(old.complete).toBe(false)
    // Both explicitly null: no proposal, the line stays without tax.
    const none = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-12-01', lines: [{ ...line, taxRateId: null, taxExemptionId: null }] }))
    expect(none.complete).toBe(false)
  })

  it('a catalogue line takes the item\'s text, unit and price; without a known price the price is required', async () => {
    const w = await world()
    const hour = await createCatalogItem(w.accountant, routes.createCatalogItem.body.parse({ name: 'Hora de consultoria', description: 'Consultoria', unit: 'hour', unitPrice: '65' }))
    const free = await createCatalogItem(w.accountant, { name: 'Disseny a mida', unit: 'unit' })
    const inv = await createInvoice(w.accountant, parse({ clientId: w.spanish.id, lines: [{ catalogItemId: hour.id, quantity: '2.5' }] }))
    expect(inv.lines[0]).toMatchObject({ catalogItemId: hour.id, description: 'Consultoria', unit: 'hour', quantity: '2.500', unitPrice: '65.00', amount: '162.50' })
    await expectFail(createInvoice(w.accountant, parse({ clientId: w.spanish.id, lines: [{ catalogItemId: free.id, quantity: '1' }] })), 400, 'price_required')
    await expectFail(createInvoice(w.accountant, parse({ clientId: w.spanish.id, lines: [{ quantity: '1', unitPrice: '1' }] })), 400, 'description_required')
  })
})

describe('the totals (behaviour 4 and 5)', () => {
  const doc = (w: Awaited<ReturnType<typeof world>>) => ({
    clientId: w.andorran.id, issueDate: '2026-12-01', discount: { kind: 'percent', value: '10' },
    lines: [
      { description: 'Desenvolupament', quantity: '10', unitPrice: '50', discountPercent: '5', taxRateId: w.general.id },
      { description: 'Llibres', quantity: '3', unitPrice: '33.33', taxRateId: w.reduced.id },
      { description: 'Servei a l\'estranger', quantity: '1', unitPrice: '200', taxExemptionId: w.exempt.id },
    ],
  })

  it('a draft with line and global discounts and two rates: the API and the calculation agree to the cent', async () => {
    const w = await world()
    const inv = await createInvoice(w.accountant, parse(doc(w)))
    // 500 − 5 % = 475.00; 99.99; 200.00 → subtotal 774.99; 10 % = 77.50 (77.499), spread 47.50 + 9.99 + 20.00 and
    // the leftover cent to the largest line: 47.51.
    expect(inv.lines.map(l => [l.amount, l.net, l.base, l.tax])).toEqual([
      ['500.00', '475.00', '427.49', '19.24'],
      ['99.99', '99.99', '90.00', '0.90'],
      ['200.00', '200.00', '180.00', null],
    ])
    expect(inv.taxGroups.map(g => [g.kind, g.name, g.percent, g.base, g.tax])).toEqual([
      ['rate', 'IGI general', '4.500', '427.49', '19.24'],
      ['rate', 'IGI reduït', '1.000', '90.00', '0.90'],
      ['exempt', 'Client de fora', null, '180.00', null],
    ])
    expect([inv.subtotal, inv.discountAmount, inv.netTotal, inv.taxTotal, inv.total, inv.complete]).toEqual(['774.99', '77.50', '697.49', '20.14', '717.63', true])
    expect(inv.discount).toEqual({ kind: 'percent', value: '10.000' })
    const again = await getInvoice(w.accountant, inv.id)
    expect(again).toEqual(inv)
    const calc = await calculate(w.accountant, routes.calculateDocument.body.parse(doc(w)))
    expect({ ...calc, lines: calc.lines.map(({ id: _, ...l }) => l) }).toEqual({
      legalEntityId: w.minerva.id, currency: 'EUR', lines: inv.lines.map(({ id: _, ...l }) => l), taxGroups: inv.taxGroups,
      subtotal: inv.subtotal, discountAmount: inv.discountAmount, netTotal: inv.netTotal, taxTotal: inv.taxTotal, total: inv.total, complete: true,
    })
    // The list shows the stored totals.
    expect((await listInvoices(w.accountant)).items.map(i => [i.netTotal, i.taxTotal, i.total, i.complete])).toEqual([['697.49', '20.14', '717.63', true]])
  })

  it('the calculation proposes taxes for new lines and writes nothing; a discount above the lines is refused', async () => {
    const w = await world()
    const calc = await calculate(w.accountant, routes.calculateDocument.body.parse({ clientId: w.spanish.id, lines: [{ description: 'X', quantity: '1', unitPrice: '10' }] }))
    expect([calc.lines[0]!.taxExemptionId, calc.total]).toEqual([w.exempt.id, '10.00'])
    expect(await getDb().select().from(invoices)).toEqual([])
    await expectFail(calculate(w.accountant, routes.calculateDocument.body.parse({ clientId: w.spanish.id, discount: { kind: 'amount', value: '10.01' }, lines: [{ description: 'X', quantity: '1', unitPrice: '10' }] })), 400, 'discount_too_large')
    expect(routes.calculateDocument.body.safeParse({ lines: [{ description: 'X', quantity: '1.0001', unitPrice: '1' }] }).success).toBe(false)
    expect(routes.calculateDocument.body.safeParse({ lines: [{ description: 'X', quantity: '1', unitPrice: '1', taxRateId: w.general.id, taxExemptionId: w.exempt.id }] }).success).toBe(false)
  })

  it('a rate must be the company\'s and in force on the document date; a reason must be the company\'s', async () => {
    const w = await world()
    const es = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES', active: true })
    const iva = await createTaxRate(w.admin, es.id, { name: 'IVA', percent: '21' })
    const esReason = await createTaxExemption(w.admin, es.id, { code: 'x', label: 'x', legalText: 'x' })
    const base = { legalEntityId: w.minerva.id, clientId: w.andorran.id, issueDate: '2026-12-01' }
    const line = { description: 'X', quantity: '1', unitPrice: '10' }
    await expectFail(createInvoice(w.accountant, parse({ ...base, lines: [{ ...line, taxRateId: iva.id }] })), 400, 'invalid_tax_rate')
    await expectFail(createInvoice(w.accountant, parse({ ...base, lines: [{ ...line, taxExemptionId: esReason.id }] })), 400, 'invalid_exemption')
    await expectFail(createInvoice(w.accountant, parse({ ...base, issueDate: '2025-06-01', lines: [{ ...line, taxRateId: w.general.id }] })), 400, 'invalid_tax_rate')
  })
})

describe('editing a draft', () => {
  it('replaces the lines in order; a saved line keeps its tax and its copy of the percentage; a new one gets the proposal', async () => {
    const w = await world()
    const inv = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-12-01', lines: [
      { description: 'A', quantity: '1', unitPrice: '100' },
      { description: 'B', quantity: '1', unitPrice: '50', taxRateId: w.reduced.id },
      { description: 'C', quantity: '1', unitPrice: '10' },
    ] }))
    const [a, b] = inv.lines
    // The rate changes afterwards: saved lines are not recalculated.
    await updateTaxRate(w.admin, w.general.id, { percent: '9.5', version: w.general.version })
    const edited = await updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: inv.version, lines: [
      { id: b!.id, description: 'B2', quantity: '2', unitPrice: '50' },
      { description: 'Nova', quantity: '1', unitPrice: '100' },
      { id: a!.id, description: 'A', quantity: '1', unitPrice: '100' },
    ] }))
    expect(edited.lines.map(l => [l.id, l.description, l.taxRateId, l.taxPercent])).toEqual([
      [b!.id, 'B2', w.reduced.id, '1.000'],
      [expect.any(String), 'Nova', w.general.id, '9.500'],
      [a!.id, 'A', w.general.id, '4.500'],
    ])
    expect(edited.version).toBe(inv.version + 1)
    await expectFail(updateInvoice(w.accountant, inv.id, { version: inv.version, notes: 'x' }), 409, 'stale')
    // A line id that is not one of this draft's lines is refused.
    await expectFail(updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: edited.version, lines: [{ id: inv.id, description: 'X', quantity: '1', unitPrice: '1' }] })), 400, 'invalid_line')
    // Clearing a line's tax explicitly leaves the draft incomplete.
    const cleared = await updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: edited.version, lines: [{ id: a!.id, description: 'A', quantity: '1', unitPrice: '100', taxRateId: null, taxExemptionId: null }] }))
    expect([cleared.lines.length, cleared.complete, cleared.total]).toEqual([1, false, null])
  })

  it('header fields: the due date follows the date unless sent; the bank account must be the company\'s; omitted lines stay', async () => {
    const w = await world()
    const inv = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-12-01', lines: [{ description: 'A', quantity: '1', unitPrice: '100' }] }))
    const moved = await updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: inv.version, issueDate: '2026-12-10', discount: { kind: 'amount', value: '10' }, secondLocale: 'en' }))
    expect([moved.dueDate, moved.lines.length, moved.netTotal, moved.secondLocale, moved.discount]).toEqual(['2026-12-25', 1, '90.00', 'en', { kind: 'amount', value: '10.00' }])
    const manual = await updateInvoice(w.accountant, inv.id, { version: moved.version, dueDate: '2027-01-31' })
    expect(manual.dueDate).toBe('2027-01-31')
    const es = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES', active: true })
    const esBank = await createBankAccount(w.admin, es.id, routes.createBankAccount.body.parse({ name: 'ES', iban: 'ES9121000418450200051332' }))
    await expectFail(updateInvoice(w.accountant, inv.id, { version: manual.version, bankAccountId: esBank.id }), 400, 'invalid_bank_account')
    expect((await updateInvoice(w.accountant, inv.id, { version: manual.version, bankAccountId: null })).bankAccountId).toBeNull()
  })

  // An issued invoice cannot be edited or deleted (409 invoice_locked): tests/invoice-issue.test.ts issues one for real.
})

describe('deleting a draft', () => {
  it('deletes it with its lines, audited; a stale version is refused', async () => {
    const w = await world()
    const inv = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, lines: [{ description: 'A', quantity: '1', unitPrice: '1' }] }))
    await expectFail(deleteInvoice(w.accountant, inv.id, inv.version + 1), 409, 'stale')
    await deleteInvoice(w.accountant, inv.id, inv.version)
    await expectFail(getInvoice(w.accountant, inv.id), 404, 'not_found')
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.delete'))).length).toBe(1)
  })
})

describe('permissions', () => {
  it('without the accounting flag every route answers 403, canViewFinance and admins without the flag included', async () => {
    const w = await world()
    const inv = await createInvoice(w.admin, parse({ clientId: w.andorran.id }))
    const noFlagAdmin = await flagged('admin', 'Ada', { canManageAccounting: false })
    for (const actor of [w.financeOnly, noFlagAdmin, await agent(w.admin, false)]) {
      await expectFail(listInvoices(actor), 403, 'accounting_forbidden')
      await expectFail(getInvoice(actor, inv.id), 403, 'accounting_forbidden')
      await expectFail(createInvoice(actor, parse({ clientId: w.andorran.id })), 403, 'accounting_forbidden')
      await expectFail(updateInvoice(actor, inv.id, { version: inv.version, notes: 'x' }), 403, 'accounting_forbidden')
      await expectFail(deleteInvoice(actor, inv.id), 403, 'accounting_forbidden')
      await expectFail(calculate(actor, { lines: [] }), 403, 'accounting_forbidden')
    }
  })

  it('an agent with the flag creates, edits and deletes drafts directly; deleting waits for confirmation in the assistant', async () => {
    const w = await world()
    const bot = await agent(w.admin)
    const inv = await createInvoice(bot, parse({ clientId: w.andorran.id, lines: [{ description: 'A', quantity: '1', unitPrice: '1' }] }))
    expect(inv.createdBy).toBe(bot.userId)
    const edited = await updateInvoice(bot, inv.id, { version: inv.version, notes: 'Revisat' })
    await deleteInvoice(bot, inv.id, edited.version)
    const ops = ['listInvoices', 'getInvoice', 'createInvoice', 'updateInvoice', 'deleteInvoice', 'calculateDocument'] as const
    expect(ops.map(o => [(routes[o] as { approval?: string }).approval, (routes[o] as { personOnly?: boolean }).personOnly])).toEqual(ops.map(() => [undefined, undefined]))
    expect(ops.filter(o => (routes[o] as { confirm?: string }).confirm === 'destructive')).toEqual(['deleteInvoice'])
  })
})

describe('the list', () => {
  it('filters by client, company, status, dates and text, newest first, with a cursor', async () => {
    const w = await world()
    const a = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, issueDate: '2026-10-05', notes: 'Projecte web' }))
    const b = await createInvoice(w.accountant, parse({ clientId: w.spanish.id, issueDate: '2026-11-05', lines: [{ description: 'Manteniment anual', quantity: '1', unitPrice: '1' }] }))
    const c = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, operationDate: '2026-12-05' }))
    const ids = async (f: Parameters<typeof listInvoices>[1]) => (await listInvoices(w.accountant, f)).items.map(i => i.id)
    expect(await ids({})).toEqual([c.id, b.id, a.id])
    expect(await ids({ clientId: w.andorran.id })).toEqual([c.id, a.id])
    expect(await ids({ legalEntityId: w.minerva.id, status: ['draft'] })).toEqual([c.id, b.id, a.id])
    expect(await ids({ status: ['issued'] })).toEqual([])
    expect(await ids({ from: '2026-11-01', to: '2026-11-30' })).toEqual([b.id])
    expect(await ids({ q: 'web' })).toEqual([a.id])
    expect(await ids({ q: 'manteniment' })).toEqual([b.id])
    expect(await ids({ q: 'tienda' })).toEqual([b.id])
    const first = await listInvoices(w.accountant, { limit: 2 })
    expect([first.items.map(i => i.id), typeof first.nextCursor]).toEqual([[c.id, b.id], 'string'])
    const second = await listInvoices(w.accountant, { limit: 2, cursor: first.nextCursor! })
    expect([second.items.map(i => i.id), second.nextCursor]).toEqual([[a.id], null])
    expect(second.items[0]).toMatchObject({ client: { id: w.andorran.id, name: 'Botiga' }, legalEntity: { id: w.minerva.id, name: 'Minerva' } })
    await expectFail(listInvoices(w.accountant, { cursor: 'nope' }), 400, 'invalid_cursor')
  })

  it('tells drafts of the same client and amount apart: first line\'s concept (collapsed and cut) and number of lines', async () => {
    const w = await world()
    const line = (description: string) => ({ description, quantity: '1', unitPrice: '100' })
    const a = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, lines: [line('  Disseny\n  web  '), line('Allotjament')] }))
    const b = await createInvoice(w.accountant, parse({ clientId: w.andorran.id, lines: [line(`Manteniment ${'molt '.repeat(30)}llarg`), line('Suport')] }))
    const c = await createInvoice(w.accountant, parse({ clientId: w.andorran.id }))
    const items = new Map((await listInvoices(w.accountant, {})).items.map(i => [i.id, i]))
    expect(items.get(a.id)).toMatchObject({ firstLine: 'Disseny web', lineCount: 2, quote: null, monthClose: null, rectifies: null })
    expect(items.get(a.id)!.total).toBe(items.get(b.id)!.total)
    const cut = items.get(b.id)!.firstLine!
    expect([cut.length, cut.startsWith('Manteniment molt'), cut.endsWith('…')]).toEqual([100, true, true])
    expect(items.get(c.id)).toMatchObject({ firstLine: null, lineCount: 0 })
    expect(items.get(c.id)!.createdAt).toBeInstanceOf(Date)
  })
})
