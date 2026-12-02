// v0.28.0 accounting-assets OR-1: asset categories (shared, six seeded by migration 0049 as editable data; anyone with
// the accounting flag, agents included), the depreciation settings of each company (proration and suggestion threshold;
// an admin person with the flag) and the asset inventory series of every company.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, numberSeries } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory, listAssetCategories, updateAssetCategory } from '../server/services/accounting/asset-categories'
import { getAssetSettings, setAssetSettings } from '../server/services/accounting/asset-settings'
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

/** The data statements of migration 0049 that match `pattern`, run as they ship (the suite truncates every table). */
async function runMigrationData(pattern: RegExp) {
  const migration = readFileSync(join(__dirname, '../server/database/migrations/0049_accounting_assets.sql'), 'utf8')
  const stmts = migration.split('--> statement-breakpoint').map(x => x.trim()).filter(x => pattern.test(x))
  expect(stmts.length).toBeGreaterThan(0)
  for (const stmt of stmts) await getDb().execute(sql.raw(stmt))
}

describe('migration 0049 (the SQL that ships)', () => {
  it('creates the six initial categories as editable data, without ranges', async () => {
    const w = await world()
    await runMigrationData(/INSERT INTO "asset_categories"/)
    const list = await listAssetCategories(w.accountant, {})
    expect(list.map(c => [c.name, c.kind, c.defaultLifeMonths, c.minYears, c.maxYears, c.active])).toEqual([
      ['Equips informàtics', 'tangible', 48, null, null, true], ['Programari', 'intangible', 60, null, null, true],
      ['Mobiliari', 'tangible', 72, null, null, true], ['Instal·lacions', 'tangible', 96, null, null, true],
      ['Vehicles', 'tangible', 72, null, null, true], ['Altres', 'tangible', 60, null, null, true],
    ])
    const it = list[0]!
    const edited = await updateAssetCategory(w.accountant, it.id, { minYears: 3, maxYears: 5, version: it.version })
    expect([edited.minYears, edited.maxYears]).toEqual([3, 5])
  })

  it('gives every existing company an asset series A-{N:4} that never restarts; a new company gets it too', async () => {
    const w = await world()
    const own = (await listNumberSeries(w.accountant, w.minerva.id)).find(s => s.kind === 'asset')
    expect([own?.pattern, own?.resetYearly, own?.nextNumber, own?.nextPreview]).toEqual(['A-{N:4}', false, 1, 'A-0001'])
    // As before the migration: no asset series. Then run its data part (twice: it never duplicates).
    await getDb().delete(numberSeries).where(and(eq(numberSeries.legalEntityId, w.minerva.id), eq(numberSeries.kind, 'asset')))
    await runMigrationData(/INSERT INTO "number_series"/)
    await runMigrationData(/INSERT INTO "number_series"/)
    const back = (await listNumberSeries(w.accountant, w.minerva.id)).filter(s => s.kind === 'asset')
    expect(back.map(s => [s.pattern, s.resetYearly, s.nextNumber])).toEqual([['A-{N:4}', false, 1]])
  })
})

describe('asset categories', () => {
  it('anyone with the flag, agents included, creates, edits and archives them; archived ones stay listed apart', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    const a = await createAssetCategory(bot, routes.createAssetCategory.body.parse({ name: 'Servidors', defaultLifeMonths: 60, minYears: 4, maxYears: 8 }))
    expect([a.kind, a.defaultLifeMonths, a.minYears, a.maxYears, a.active, a.version]).toEqual(['tangible', 60, 4, 8, true, 1])
    const b = await createAssetCategory(w.accountant, routes.createAssetCategory.body.parse({ name: 'Patents', kind: 'intangible', defaultLifeMonths: 120 }))
    expect(b.position).toBeGreaterThan(a.position)
    const edited = await updateAssetCategory(w.accountant, a.id, { defaultLifeMonths: 72, maxYears: null, version: a.version })
    expect([edited.defaultLifeMonths, edited.minYears, edited.maxYears, edited.version]).toEqual([72, 4, null, 2])
    await expectFail(updateAssetCategory(w.accountant, a.id, { name: 'X', version: a.version }), 409, 'stale')
    await updateAssetCategory(bot, b.id, { active: false, version: b.version })
    expect((await listAssetCategories(w.accountant, { active: true })).map(c => c.name)).toEqual(['Servidors'])
    expect((await listAssetCategories(w.accountant, { active: false })).map(c => c.name)).toEqual(['Patents'])
    expect((await listAssetCategories(w.accountant, {})).length).toBe(2)
    expect((await actions('asset_category.create')).length).toBe(2)
    expect((await actions('asset_category.update')).length).toBe(1)
    expect((await actions('asset_category.archive')).length).toBe(1)
    await updateAssetCategory(w.accountant, b.id, { active: true, version: b.version + 1 })
    expect((await actions('asset_category.restore')).length).toBe(1)
    expect([routes.updateAssetCategory.confirmIf!({ active: false }), routes.updateAssetCategory.confirmIf!({ name: 'x' }), routes.createAssetCategory.approval]).toEqual([true, false, undefined])
    expect(() => authorize(routes.createAssetCategory, bot)).not.toThrow()
    expect(() => authorize(routes.updateAssetCategory, bot)).not.toThrow()
  })

  it('validates the life (1–1200 months) and the range (1–100 years, min ≤ max, also against the stored values)', async () => {
    const w = await world()
    const body = routes.createAssetCategory.body
    for (const life of [0, 1201, 1.5]) expect(body.safeParse({ name: 'X', defaultLifeMonths: life }).success, String(life)).toBe(false)
    for (const years of [0, 101, 2.5]) expect(body.safeParse({ name: 'X', defaultLifeMonths: 12, minYears: years }).success, String(years)).toBe(false)
    expect(body.safeParse({ name: 'X' }).success).toBe(false)
    expect(body.safeParse({ name: 'X', defaultLifeMonths: 12, kind: 'land' }).success).toBe(false)
    await expectFail(createAssetCategory(w.accountant, { name: 'X', defaultLifeMonths: 12, minYears: 5, maxYears: 3 }), 400, 'invalid_year_range')
    const c = await createAssetCategory(w.accountant, { name: 'X', defaultLifeMonths: 12, minYears: 3, maxYears: 5 })
    // Only one end changes: still checked against the other one as it is stored.
    await expectFail(updateAssetCategory(w.accountant, c.id, { minYears: 6, version: c.version }), 400, 'invalid_year_range')
    await expectFail(updateAssetCategory(w.accountant, c.id, { maxYears: 2, version: c.version }), 400, 'invalid_year_range')
    const same = await updateAssetCategory(w.accountant, c.id, { minYears: 5, maxYears: 5, version: c.version })
    expect([same.minYears, same.maxYears]).toEqual([5, 5])
  })
})

describe('asset settings of a company', () => {
  it('daily and no threshold by default; an admin person with the flag changes them (audited without amounts)', async () => {
    const w = await world()
    expect(await getAssetSettings(w.accountant, w.minerva.id)).toEqual({ legalEntityId: w.minerva.id, currency: 'EUR', proration: 'daily', suggestThreshold: null })
    const set = await setAssetSettings(w.admin, w.minerva.id, routes.setAssetSettings.body.parse({ proration: 'whole_month', suggestThreshold: '300' }))
    expect(set).toEqual({ legalEntityId: w.minerva.id, currency: 'EUR', proration: 'whole_month', suggestThreshold: '300.00' })
    expect(await getAssetSettings(w.accountant, w.minerva.id)).toEqual(set)
    const back = await setAssetSettings(w.admin, w.minerva.id, { proration: 'daily', suggestThreshold: null })
    expect([back.proration, back.suggestThreshold]).toEqual(['daily', null])
    const audits = await actions('asset_settings.update')
    expect(audits.length).toBe(2)
    expect(audits.map(a => a.changes)).toEqual([
      { proration: { from: 'daily', to: 'whole_month' }, fields: ['proration', 'suggestThreshold'] },
      { proration: { from: 'whole_month', to: 'daily' }, fields: ['proration', 'suggestThreshold'] },
    ])
    expect(JSON.stringify(audits)).not.toContain('300')
    // The company itself carries them too.
    const other = await saveLegalEntity(w.admin, { name: 'Minerva ES', currency: 'EUR', country: 'ES' })
    expect([other.assetProration, other.assetSuggestThreshold]).toEqual(['daily', null])
    await expectFail(getAssetSettings(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
    await expectFail(setAssetSettings(w.admin, '00000000-0000-4000-8000-000000000000', { proration: 'daily', suggestThreshold: null }), 404)
  })

  it('validates the body: a known proration and a positive threshold with up to 2 decimals or null', async () => {
    const body = routes.setAssetSettings.body
    for (const t of ['0', '0.00', '-5', '1.234', 'x']) expect(body.safeParse({ proration: 'daily', suggestThreshold: t }).success, t).toBe(false)
    expect(body.safeParse({ proration: 'monthly', suggestThreshold: null }).success).toBe(false)
    expect(body.safeParse({ proration: 'daily' }).success).toBe(false)
    expect(body.safeParse({ proration: 'daily', suggestThreshold: '0.01' }).success).toBe(true)
  })

  it('members with the flag and agents cannot change them (403); they read them; the contract says admin and person only', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, true)
    await expectFail(setAssetSettings(w.accountant, w.minerva.id, { proration: 'whole_month', suggestThreshold: null }), 403)
    await expectFail(setAssetSettings(bot, w.minerva.id, { proration: 'whole_month', suggestThreshold: null }), 403)
    expect((await getAssetSettings(bot, w.minerva.id)).proration).toBe('daily')
    expect(() => authorize(routes.setAssetSettings, bot)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'agent_not_allowed' }) }))
    expect([routes.setAssetSettings.adminOnly, routes.setAssetSettings.personOnly, routes.setAssetSettings.approval]).toEqual([true, true, undefined])
  })
})

describe('permissions (accounting 14)', () => {
  it('without the flag, everything answers 403 accounting_forbidden — also with canViewFinance, for an admin without it and for an agent without it', async () => {
    const w = await world()
    const cat = await createAssetCategory(w.accountant, { name: 'Equips', defaultLifeMonths: 48 })
    const bareBot = await agentWith(w.admin, false)
    const flaglessAdmin = await setFlags(w.admin.userId, { canManageAccounting: false })
    for (const who of [w.outsider, w.finance, bareBot, flaglessAdmin]) {
      await expectFail(listAssetCategories(who, {}), 403, 'accounting_forbidden')
      await expectFail(createAssetCategory(who, { name: 'X', defaultLifeMonths: 12 }), 403, 'accounting_forbidden')
      await expectFail(updateAssetCategory(who, cat.id, { name: 'X', version: cat.version }), 403, 'accounting_forbidden')
      await expectFail(getAssetSettings(who, w.minerva.id), 403, 'accounting_forbidden')
      await expectFail(setAssetSettings(who, w.minerva.id, { proration: 'daily', suggestThreshold: null }), 403, 'accounting_forbidden')
    }
  })
})
