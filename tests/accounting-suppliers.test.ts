// v0.27.0 accounting-expenses OR-1: expense categories (shared, 16 seeded by the migration as editable data), suppliers
// (anyone with the accounting flag, agents included; a repeated tax id warns, never blocks) and withholding types per
// issuing company (admin person with the flag). Nothing is deleted: everything is archived with `active = false`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, expenseCategories, internalMemberships, numberSeries } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createExpenseCategory, listExpenseCategories, updateExpenseCategory } from '../server/services/accounting/expense-categories'
import { createSupplier, getSupplier, listSuppliers, updateSupplier } from '../server/services/accounting/suppliers'
import { createWithholdingType, listWithholdingTypes, updateWithholdingType } from '../server/services/accounting/withholdings'
import { listNumberSeries } from '../server/services/accounting/series'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
  const outsider = await makeUser('member', 'Pere')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  return { admin, accountant, finance, outsider, minerva }
}

async function agentWith(admin: Actor, canManageAccounting: boolean) {
  const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
  if (canManageAccounting) await updateAgent(admin, created.agent.id, { canManageAccounting: true })
  return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
}

const actions = async (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

/** The data statements of migration 0048 that match `pattern`, run as they ship (the suite truncates every table). */
async function runMigrationData(pattern: RegExp) {
  const migration = readFileSync(join(__dirname, '../server/database/migrations/0048_accounting_expenses.sql'), 'utf8')
  const stmts = migration.split('--> statement-breakpoint').map(x => x.trim()).filter(x => pattern.test(x))
  expect(stmts.length).toBeGreaterThan(0)
  for (const stmt of stmts) await getDb().execute(sql.raw(stmt))
}

describe('migration 0048 (the SQL that ships)', () => {
  it('creates the 16 initial categories as editable data: «Atencions a clients» is entertainment at 0 %', async () => {
    const w = await world()
    await runMigrationData(/INSERT INTO "expense_categories"/)
    const list = await listExpenseCategories(w.accountant, {})
    expect(list.map(c => c.name)).toEqual([
      'Lloguer', 'Subministraments', 'Telecomunicacions', 'Programari i subscripcions', 'Material d\'oficina', 'Equips informàtics',
      'Serveis professionals', 'Assegurances', 'Comissions bancàries', 'Impostos i taxes', 'Publicitat', 'Formació',
      'Desplaçaments i vehicle', 'Dietes de viatge', 'Atencions a clients', 'Altres',
    ])
    const entertainment = list.filter(c => c.kind === 'entertainment')
    expect(entertainment.map(c => [c.name, c.taxDeductiblePercent])).toEqual([['Atencions a clients', '0.00']])
    expect(list.filter(c => c.kind === 'general').every(c => c.taxDeductiblePercent === '100.00' && c.active)).toBe(true)
    // Editable data, not code: an accountant renames one.
    const rent = list[0]!
    const renamed = await updateExpenseCategory(w.accountant, rent.id, { name: 'Lloguer de l\'oficina', version: rent.version })
    expect(renamed.name).toBe('Lloguer de l\'oficina')
  })

  it('gives every existing company an expense series D-{YYYY}-{N:4} that restarts yearly; a new company gets it too', async () => {
    const w = await world()
    const own = (await listNumberSeries(w.accountant, w.minerva.id)).find(s => s.kind === 'expense')
    expect([own?.pattern, own?.resetYearly, own?.nextNumber]).toEqual(['D-{YYYY}-{N:4}', true, 1])
    // As before the migration: no expense series. Then run its data part.
    await getDb().delete(numberSeries).where(and(eq(numberSeries.legalEntityId, w.minerva.id), eq(numberSeries.kind, 'expense')))
    await runMigrationData(/INSERT INTO "number_series"/)
    const back = (await listNumberSeries(w.accountant, w.minerva.id)).filter(s => s.kind === 'expense')
    expect(back.map(s => [s.pattern, s.resetYearly, s.nextNumber])).toEqual([['D-{YYYY}-{N:4}', true, 1]])
  })
})

describe('expense categories', () => {
  it('anyone with the flag, agents included, creates, edits and archives them; archived ones stay listed apart', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    const a = await createExpenseCategory(bot, routes.createExpenseCategory.body.parse({ name: 'Hosting' }))
    expect([a.taxDeductiblePercent, a.kind, a.active, a.version]).toEqual(['100.00', 'general', true, 1])
    const b = await createExpenseCategory(w.accountant, routes.createExpenseCategory.body.parse({ name: 'Regals', kind: 'entertainment', taxDeductiblePercent: '0' }))
    expect(b.position).toBeGreaterThan(a.position)
    const edited = await updateExpenseCategory(w.accountant, a.id, { taxDeductiblePercent: '50.5', version: a.version })
    expect(edited.taxDeductiblePercent).toBe('50.50')
    await expectFail(updateExpenseCategory(w.accountant, a.id, { name: 'X', version: a.version }), 409, 'stale')
    await updateExpenseCategory(bot, b.id, { active: false, version: b.version })
    expect((await listExpenseCategories(w.accountant, { active: true })).map(c => c.name)).toEqual(['Hosting'])
    expect((await listExpenseCategories(w.accountant, { active: false })).map(c => c.name)).toEqual(['Regals'])
    expect((await actions('expense_category.create')).length).toBe(2)
    expect((await actions('expense_category.update')).length).toBe(1)
    expect((await actions('expense_category.archive')).length).toBe(1)
    for (const p of ['100.5', '-1', '4.555', 'abc']) expect(routes.createExpenseCategory.body.safeParse({ name: 'X', taxDeductiblePercent: p }).success, p).toBe(false)
    expect([routes.updateExpenseCategory.confirmIf!({ active: false }), routes.updateExpenseCategory.confirmIf!({ name: 'x' }), routes.createExpenseCategory.approval]).toEqual([true, false, undefined])
  })
})

describe('suppliers', () => {
  it('a supplier with a default category and withholding; a repeated tax id among active suppliers warns but saves', async () => {
    const w = await world()
    const cat = await createExpenseCategory(w.accountant, { name: 'Serveis professionals' })
    const irpf = await createWithholdingType(w.admin, w.minerva.id, routes.createWithholdingType.body.parse({ name: 'IRPF professionals', kind: 'professional', percent: '15' }))
    const body = routes.createSupplier.body.parse({ name: 'Gestoria Pi', legalName: 'Pi Assessors SL', taxId: 'B12345678', country: 'ES', city: 'Lleida', email: 'hola@pi.test', defaultCategoryId: cat.id, defaultWithholdingTypeId: irpf.id })
    const first = await createSupplier(w.accountant, body)
    expect(first).toMatchObject({ name: 'Gestoria Pi', taxId: 'B12345678', defaultCategoryId: cat.id, defaultWithholdingTypeId: irpf.id, active: true, warnings: [] })
    // Same tax id, written differently: saved anyway, with a warning that names the other supplier.
    const second = await createSupplier(w.accountant, { name: 'Pi (duplicat)', taxId: ' b-12345678 ' })
    expect(second.warnings).toEqual([{ code: 'supplier_tax_id_exists', supplierId: first.id }])
    expect((await listSuppliers(w.accountant, {})).length).toBe(2)
    // An archived supplier no longer counts.
    await updateSupplier(w.accountant, first.id, { active: false, version: first.version })
    const third = await createSupplier(w.accountant, { name: 'Pi tercer', taxId: 'B12345678' })
    expect(third.warnings).toEqual([{ code: 'supplier_tax_id_exists', supplierId: second.id }])
    expect((await actions('supplier.create')).length).toBe(3)
    expect((await actions('supplier.archive')).length).toBe(1)
  })

  it('search by name, legal name and tax id; archived ones apart; edit needs the current version', async () => {
    const w = await world()
    const pi = await createSupplier(w.accountant, { name: 'Gestoria Pi', legalName: 'Pi Assessors SL', taxId: 'B12345678' })
    await createSupplier(w.accountant, { name: 'Telefonia Nord', legalName: 'Nord Telecom SA', taxId: 'A87654321' })
    const names = async (q: string) => (await listSuppliers(w.accountant, { q })).map(s => s.name)
    expect(await names('gestoria')).toEqual(['Gestoria Pi'])
    expect(await names('telecom')).toEqual(['Telefonia Nord'])
    expect(await names('8765')).toEqual(['Telefonia Nord'])
    expect(await names('%')).toEqual([])
    const edited = await updateSupplier(w.accountant, pi.id, { phone: '+376 800 000', notes: 'Trimestral', version: pi.version })
    expect([edited.phone, edited.notes, edited.version, edited.warnings]).toEqual(['+376 800 000', 'Trimestral', 2, []])
    await expectFail(updateSupplier(w.accountant, pi.id, { name: 'X', version: pi.version }), 409, 'stale')
    const archived = await updateSupplier(w.accountant, pi.id, { active: false, version: edited.version })
    expect((await listSuppliers(w.accountant, { active: true })).map(s => s.name)).toEqual(['Telefonia Nord'])
    expect((await getSupplier(w.accountant, pi.id)).active).toBe(false)
    await updateSupplier(w.accountant, pi.id, { active: true, version: archived.version })
    expect((await actions('supplier.restore')).length).toBe(1)
    await expectFail(getSupplier(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
    expect([routes.updateSupplier.confirmIf!({ active: false }), routes.updateSupplier.confirmIf!({ name: 'x' }), routes.createSupplier.approval]).toEqual([true, false, undefined])
  })

  it('the default category and withholding must exist and be active', async () => {
    const w = await world()
    const cat = await createExpenseCategory(w.accountant, { name: 'Vella' })
    await updateExpenseCategory(w.accountant, cat.id, { active: false, version: cat.version })
    await expectFail(createSupplier(w.accountant, { name: 'X', defaultCategoryId: cat.id }), 400, 'invalid_category')
    await expectFail(createSupplier(w.accountant, { name: 'X', defaultWithholdingTypeId: '00000000-0000-4000-8000-000000000000' }), 400, 'invalid_withholding_type')
    const s = await createSupplier(w.accountant, { name: 'Y' })
    await expectFail(updateSupplier(w.accountant, s.id, { defaultCategoryId: cat.id, version: s.version }), 400, 'invalid_category')
  })

  it('an agent with the flag manages suppliers directly (no proposal); with idempotency a retry returns the same one', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    const a = await createSupplier(bot, { name: 'Restaurant Cal Pep', taxId: 'L-700000-X' }, 'key-1')
    const again = await createSupplier(bot, { name: 'Restaurant Cal Pep', taxId: 'L-700000-X' }, 'key-1')
    expect(again.id).toBe(a.id)
    expect((await listSuppliers(bot, {})).length).toBe(1)
    const up = await updateSupplier(bot, a.id, { city: 'Escaldes', version: a.version })
    expect(up.city).toBe('Escaldes')
    expect(() => authorize(routes.createSupplier, bot)).not.toThrow()
    expect(() => authorize(routes.createExpenseCategory, bot)).not.toThrow()
  })
})

describe('withholding types', () => {
  it('per company, nothing seeded; an admin person with the flag creates, edits and archives them; the accountant reads', async () => {
    const w = await world()
    expect(await listWithholdingTypes(w.accountant, w.minerva.id)).toEqual([])
    const t = await createWithholdingType(w.admin, w.minerva.id, routes.createWithholdingType.body.parse({ name: 'Lloguer', kind: 'rent', percent: '19' }))
    expect([t.percent, t.kind, t.legalEntityId, t.active]).toEqual(['19.000', 'rent', w.minerva.id, true])
    const edited = await updateWithholdingType(w.admin, t.id, { percent: '7.5', version: t.version })
    expect(edited.percent).toBe('7.500')
    await expectFail(updateWithholdingType(w.admin, t.id, { percent: '1', version: t.version }), 409, 'stale')
    await updateWithholdingType(w.admin, t.id, { active: false, version: edited.version })
    expect(await listWithholdingTypes(w.accountant, w.minerva.id, { active: true })).toEqual([])
    expect((await listWithholdingTypes(w.accountant, w.minerva.id)).length).toBe(1)
    const other = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES' })
    expect(await listWithholdingTypes(w.accountant, other.id)).toEqual([])
    expect((await actions('withholding_type.create')).length).toBe(1)
    expect((await actions('withholding_type.archive')).length).toBe(1)
    for (const percent of ['100.5', '4.5555', '-1', 'x']) expect(routes.createWithholdingType.body.safeParse({ name: 'X', kind: 'other', percent }).success, percent).toBe(false)
    expect(routes.createWithholdingType.body.safeParse({ name: 'X', kind: 'salary', percent: '1' }).success).toBe(false)
  })

  it('members with the flag and agents cannot manage them (403); the contract says admin and person only', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    await expectFail(createWithholdingType(w.accountant, w.minerva.id, { name: 'X', kind: 'other', percent: '1' }), 403)
    await expectFail(createWithholdingType(bot, w.minerva.id, { name: 'X', kind: 'other', percent: '1' }), 403)
    const t = await createWithholdingType(w.admin, w.minerva.id, { name: 'X', kind: 'other', percent: '1' })
    await expectFail(updateWithholdingType(w.accountant, t.id, { name: 'Y', version: t.version }), 403)
    expect((await listWithholdingTypes(bot, w.minerva.id)).length).toBe(1)
    expect(() => authorize(routes.createWithholdingType, bot)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'agent_not_allowed' }) }))
    expect([routes.createWithholdingType.adminOnly, routes.createWithholdingType.personOnly, routes.updateWithholdingType.adminOnly, routes.updateWithholdingType.personOnly]).toEqual([true, true, true, true])
  })
})

describe('permissions (accounting 14)', () => {
  it('without the flag, everything answers 403 accounting_forbidden — also with canViewFinance and for an agent without it', async () => {
    const w = await world()
    const cat = await createExpenseCategory(w.accountant, { name: 'Lloguer' })
    const sup = await createSupplier(w.accountant, { name: 'Pi' })
    const wt = await createWithholdingType(w.admin, w.minerva.id, { name: 'X', kind: 'other', percent: '1' })
    const bareBot = await agentWith(w.admin, false)
    for (const who of [w.outsider, w.finance, bareBot]) {
      await expectFail(listExpenseCategories(who, {}), 403, 'accounting_forbidden')
      await expectFail(createExpenseCategory(who, { name: 'X' }), 403, 'accounting_forbidden')
      await expectFail(updateExpenseCategory(who, cat.id, { name: 'X', version: cat.version }), 403, 'accounting_forbidden')
      await expectFail(listSuppliers(who, {}), 403, 'accounting_forbidden')
      await expectFail(getSupplier(who, sup.id), 403, 'accounting_forbidden')
      await expectFail(createSupplier(who, { name: 'X' }), 403, 'accounting_forbidden')
      await expectFail(updateSupplier(who, sup.id, { name: 'X', version: sup.version }), 403, 'accounting_forbidden')
      await expectFail(listWithholdingTypes(who, w.minerva.id), 403, 'accounting_forbidden')
      await expectFail(updateWithholdingType(who, wt.id, { name: 'X', version: wt.version }), 403, 'accounting_forbidden')
    }
    // An admin whose flag was taken away is out too.
    const plainAdmin = await setFlags(w.admin.userId, { canManageAccounting: false })
    await expectFail(createWithholdingType(plainAdmin, w.minerva.id, { name: 'X', kind: 'other', percent: '1' }), 403, 'accounting_forbidden')
    expect((await getDb().select().from(expenseCategories)).length).toBe(1)
  })
})
