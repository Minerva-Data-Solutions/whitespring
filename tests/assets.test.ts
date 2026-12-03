// v0.28.0 accounting-assets OR-3: an asset is registered by hand (a new one and one already in use), listed with its
// derived status and today's values, edited (optimistic `version`; fiscal vs non-fiscal fields), archived and restored.
// Inventory numbers come from the company's asset series, consecutive under concurrency. The schedule rules themselves:
// tests/asset-schedule.test.ts.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { assets, auditEvents, internalMemberships, user } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAssetCategory, updateAssetCategory } from '../server/services/accounting/asset-categories'
import { setAssetSettings } from '../server/services/accounting/asset-settings'
import { archiveAsset, createAsset, getAsset, listAssets, restoreAsset, updateAsset } from '../server/services/accounting/assets'
import { createAgent, updateAgent } from '../server/services/agents'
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
  const anna = await makeUser('member', 'Anna')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48, minYears: 3, maxYears: 5 })
  const mobles = await createAssetCategory(admin, { name: 'Mobiliari', defaultLifeMonths: 120 })
  return { admin, accountant, finance, anna, minerva, equips, mobles }
}
type World = Awaited<ReturnType<typeof world>>
const body = (w: World, over: Record<string, unknown> = {}) =>
  routes.createAsset.body.parse({ legalEntityId: w.minerva.id, name: 'Portàtil', categoryId: w.equips.id, acquiredOn: '2026-01-15', cost: '1200', ...over })
const actions = async (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))
/** A disposal written directly (its routes are OR-5). */
const dispose = (assetId: string, by: string, disposedOn = '2026-03-10') =>
  getDb().update(assets).set({ disposedOn, disposalKind: 'scrap', disposedBy: by }).where(eq(assets.id, assetId))

describe('registering an asset', () => {
  it('a new laptop: the category\'s life, starts on the acquisition, the next inventory number, its schedule and today\'s values', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w, { assignedUserId: w.anna.userId, serialNumber: 'C02XYZ', location: 'Oficina' }))
    expect(a).toMatchObject({
      inventoryNumber: 'A-0001', name: 'Portàtil', status: 'active', currency: 'EUR', proration: 'daily', legalEntity: { id: w.minerva.id, name: 'Minerva' },
      category: { id: w.equips.id, name: 'Equips informàtics', kind: 'tangible' }, acquiredOn: '2026-01-15', inServiceOn: '2026-01-15', cost: '1200.00',
      residualValue: '0.00', lifeMonths: 48, currentLifeMonths: 48, currentResidualValue: '0.00', depreciable: '1200.00', monthlyQuota: '25.00',
      endMonth: '2030-01', opening: null, assignedUser: { id: w.anna.userId, name: 'Anna' }, serialNumber: 'C02XYZ', location: 'Oficina',
      expense: null, disposal: null, revisions: [], investmentGood: false, regularizationUntil: null, warnings: [], version: 1, createdBy: w.accountant.userId,
    })
    expect(a.schedule.length).toBe(49)
    expect(a.schedule[0]).toEqual({ month: '2026-01', quota: '13.71', accumulated: '13.71', netBookValue: '1186.29' })
    // Today's values are the schedule's at today's month.
    const now = new Date().toISOString().slice(0, 7)
    const row = a.schedule.find(r => r.month === now)!
    expect([a.accumulated, a.netBookValue, a.currentMonthDepreciation]).toEqual([row.accumulated, row.netBookValue, row.quota])
    expect(await getAsset(w.accountant, a.id)).toEqual((({ warnings: _, ...rest }) => rest)(a))
    // Audited without amounts nor names.
    const [ev] = await actions('asset.create')
    expect(ev!.changes).toEqual({ inventoryNumber: 'A-0001', legalEntityId: w.minerva.id, origin: 'manual' })
  })

  it('an asset already in use: the opening, a start of use, a residual and its own life; the schedule starts the month after', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w, {
      name: 'Taula', categoryId: w.mobles.id, acquiredOn: '2023-12-20', inServiceOn: '2024-01-01', cost: '1300', residualValue: '100', lifeMonths: 48,
      opening: { accumulated: '900', asOf: '2026-12-31' }, investmentGood: true, regularizationUntil: '2032-12-31',
    }))
    expect(a).toMatchObject({ opening: { accumulated: '900.00', asOf: '2026-12-31' }, endMonth: '2027-12', investmentGood: true, regularizationUntil: '2032-12-31' })
    expect(a.schedule[0]).toEqual({ month: '2027-01', quota: '25.00', accumulated: '925.00', netBookValue: '375.00' })
    expect(a.schedule.at(-1)).toEqual({ month: '2027-12', quota: '25.00', accumulated: '1200.00', netBookValue: '100.00' })
    // Without being an investment good, the regularisation date is not kept.
    const b = await createAsset(w.accountant, body(w, { regularizationUntil: '2030-12-31' }))
    expect(b.regularizationUntil).toBeNull()
  })

  it('two registrations at once take consecutive numbers; each company has its own series; an idempotent retry takes none', async () => {
    const w = await world()
    const made = await Promise.all(Array.from({ length: 6 }, (_, i) => createAsset(w.accountant, body(w, { name: `Portàtil ${i}` }))))
    expect(made.map(a => a.inventoryNumber).sort()).toEqual(['A-0001', 'A-0002', 'A-0003', 'A-0004', 'A-0005', 'A-0006'])
    const other = await saveLegalEntity(w.admin, { name: 'Minerva SL', currency: 'EUR', country: 'ES' })
    expect((await createAsset(w.accountant, body(w, { legalEntityId: other.id }))).inventoryNumber).toBe('A-0001')
    const once = await createAsset(w.accountant, body(w), 'key-1')
    const again = await createAsset(w.accountant, body(w), 'key-1')
    expect([once.id, once.inventoryNumber]).toEqual([again.id, 'A-0007'])
    expect((await createAsset(w.accountant, body(w))).inventoryNumber).toBe('A-0008')
  })

  it('refuses a person who is not an active internal person, a wrong opening or residual and an archived category', async () => {
    const w = await world()
    const bot = await agentWith(w.admin, false)
    const gone = await makeUser('member', 'Marxada')
    await getDb().update(user).set({ banned: true }).where(eq(user.id, gone.userId))
    for (const assignedUserId of [bot.userId, gone.userId, 'nobody']) await expectFail(createAsset(w.accountant, body(w, { assignedUserId })), 400, 'invalid_user')
    for (const opening of [{ accumulated: '100', asOf: '2026-12-30' }, { accumulated: '100', asOf: '2025-12-31' }, { accumulated: '1200.01', asOf: '2026-12-31' }]) {
      await expectFail(createAsset(w.accountant, body(w, { opening })), 400, 'invalid_opening')
    }
    await expectFail(createAsset(w.accountant, body(w, { residualValue: '1200' })), 400, 'invalid_residual')
    await updateAssetCategory(w.admin, w.mobles.id, { active: false, version: w.mobles.version })
    await expectFail(createAsset(w.accountant, body(w, { categoryId: w.mobles.id })), 400, 'invalid_category')
    for (const bad of [{ cost: '0' }, { lifeMonths: 0 }, { lifeMonths: 1201 }, { name: ' ' }, { acquiredOn: '2026-02-30' }]) {
      expect(routes.createAsset.body.safeParse({ ...body(w), ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
    // Nothing was numbered.
    expect((await createAsset(w.accountant, body(w))).inventoryNumber).toBe('A-0001')
  })

  it('every date of an asset at the API edge is between 1900-01-01 and 2199-12-31 (nasty judge r3: 400 validation_error)', () => {
    const id = '00000000-0000-4000-8000-000000000001'
    const create = { legalEntityId: id, name: 'Portàtil', categoryId: id, acquiredOn: '2026-01-15', cost: '1200' }
    const cases: [{ safeParse: (v: unknown) => { success: boolean } }, (d: string) => unknown][] = [
      [routes.createAsset.body, d => ({ ...create, acquiredOn: d })],
      [routes.createAsset.body, d => ({ ...create, inServiceOn: d })],
      [routes.createAsset.body, d => ({ ...create, opening: { accumulated: '0', asOf: d } })],
      [routes.updateAsset.body, d => ({ version: 1, acquiredOn: d })],
      [routes.updateAsset.body, d => ({ version: 1, inServiceOn: d })],
      [routes.updateAsset.body, d => ({ version: 1, opening: { accumulated: '0', asOf: d } })],
      [routes.previewAsset.body, d => ({ legalEntityId: id, cost: '1', lifeMonths: 12, inServiceOn: d })],
      [routes.previewAsset.body, d => ({ legalEntityId: id, cost: '1', lifeMonths: 12, inServiceOn: '1900-01-01', opening: { accumulated: '0', asOf: d } })],
      [routes.convertExpenseToAssets.body, d => ({ assets: [{ name: 'x', categoryId: id, inServiceOn: d }] })],
      [routes.disposeAsset.body, d => ({ version: 1, kind: 'scrap', disposedOn: d })],
      [routes.reviseAsset.body, d => ({ version: 1, lifeMonths: 12, preview: true, effectiveMonth: d.slice(0, 7) })],
    ]
    for (const [schema, make] of cases) {
      for (const ok of ['1900-01-01', '2199-12-31']) expect(schema.safeParse(make(ok)).success, JSON.stringify(make(ok))).toBe(true)
      for (const bad of ['1899-12-31', '2200-01-01', '9999-12-31']) expect(schema.safeParse(make(bad)).success, JSON.stringify(make(bad))).toBe(false)
    }
  })

  it('a life outside the category\'s range is saved with a warning (also when edited)', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w, { lifeMonths: 24 }))
    expect([a.lifeMonths, a.warnings]).toEqual([24, [{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }]])
    const ok = await updateAsset(w.accountant, a.id, { lifeMonths: 36, version: a.version })
    expect(ok.warnings).toEqual([])
    const long = await updateAsset(w.accountant, a.id, { lifeMonths: 72, version: ok.version })
    expect(long.warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])
    expect((await updateAsset(w.accountant, a.id, { categoryId: w.mobles.id, version: long.version })).warnings).toEqual([])
  })
})

describe('statuses, list and summary', () => {
  it('active, fully depreciated, disposed and archived; filters, search, the summary of what is still owned and the cursor', async () => {
    const w = await world()
    const active = await createAsset(w.accountant, body(w, { name: 'Servidor', categoryId: w.mobles.id, acquiredOn: '2020-01-01', cost: '1200', lifeMonths: 1200, serialNumber: 'SRV-9', assignedUserId: w.anna.userId }))
    const done = await createAsset(w.accountant, body(w, { name: 'Pantalla', acquiredOn: '2015-01-01', cost: '300', residualValue: '30', lifeMonths: 12 }))
    const gone = await createAsset(w.accountant, body(w, { name: 'Mòbil', acquiredOn: '2020-01-01', cost: '600' }))
    await dispose(gone.id, w.accountant.userId, '2021-06-30')
    const mistake = await createAsset(w.accountant, body(w, { name: 'Error' }))
    await archiveAsset(w.accountant, mistake.id, { reason: 'Entrat dues vegades', version: mistake.version })
    // Already in use, but its opening date is still ahead: no known value today.
    const ahead = await createAsset(w.accountant, body(w, { name: 'Furgoneta', acquiredOn: '2090-01-01', cost: '9000', opening: { accumulated: '100', asOf: '2099-12-31' } }))

    expect((await getAsset(w.accountant, active.id)).status).toBe('active')
    expect((await getAsset(w.accountant, done.id))).toMatchObject({ status: 'fully_depreciated', accumulated: '270.00', netBookValue: '30.00', currentMonthDepreciation: '0.00' })
    expect((await getAsset(w.accountant, gone.id))).toMatchObject({ status: 'disposed', netBookValue: '0.00', disposal: { disposedOn: '2021-06-30', kind: 'scrap', netBookValue: expect.any(String), result: expect.any(String) } })
    expect((await getAsset(w.accountant, mistake.id))).toMatchObject({ status: 'archived', archiveReason: 'Entrat dues vegades', archivedBy: w.accountant.userId })
    expect((await getAsset(w.accountant, ahead.id))).toMatchObject({ status: 'active', accumulated: null, netBookValue: null })

    const all = await listAssets(w.accountant, {})
    expect(all.items.map(i => i.name)).toEqual(['Furgoneta', 'Mòbil', 'Pantalla', 'Servidor'])
    // Owned today: the server (1.200, a 1/1200 a month) and the screen (fully depreciated).
    const server = await getAsset(w.accountant, active.id)
    expect(all.summary).toEqual({
      totals: [{
        currency: 'EUR', count: 2, cost: '1500.00',
        accumulated: (Number(server.accumulated) + 270).toFixed(2), netBookValue: (Number(server.netBookValue) + 30).toFixed(2), currentMonthDepreciation: server.currentMonthDepreciation,
      }],
      unknownCount: 1,
    })
    const names = async (f: Parameters<typeof listAssets>[1]) => (await listAssets(w.accountant, f)).items.map(i => i.name)
    expect(await names({ status: ['fully_depreciated'] })).toEqual(['Pantalla'])
    expect(await names({ status: ['disposed', 'archived'] })).toEqual(['Error', 'Mòbil'])
    expect(await names({ includeArchived: true })).toEqual(['Furgoneta', 'Error', 'Mòbil', 'Pantalla', 'Servidor'])
    expect(await names({ q: 'srv' })).toEqual(['Servidor'])
    expect(await names({ q: 'A-0002' })).toEqual(['Pantalla'])
    expect(await names({ categoryId: w.mobles.id })).toEqual(['Servidor'])
    expect(await names({ assignedUserId: w.anna.userId })).toEqual(['Servidor'])
    expect((await listAssets(w.accountant, { status: ['archived'] })).summary).toEqual({ totals: [], unknownCount: 0 })
    const first = await listAssets(w.accountant, { limit: 3 })
    expect(first.items.map(i => i.name)).toEqual(['Furgoneta', 'Mòbil', 'Pantalla'])
    const next = await listAssets(w.accountant, { limit: 3, cursor: first.nextCursor! })
    expect([next.items.map(i => i.name), next.nextCursor]).toEqual([['Servidor'], null])
    expect(next.summary).toEqual(first.summary)
    await expectFail(listAssets(w.accountant, { cursor: 'nope' }), 400, 'invalid_cursor')
  })

  it('a new proration recalculates the schedule (nothing is stored)', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w))
    await setAssetSettings(w.admin, w.minerva.id, { proration: 'whole_month', suggestThreshold: null })
    const b = await getAsset(w.accountant, a.id)
    expect([b.proration, b.schedule.length, b.schedule[0]!.quota, b.endMonth]).toEqual(['whole_month', 48, '25.00', '2029-12'])
  })
})

describe('editing, archiving and restoring', () => {
  it('fiscal fields recompute the schedule; the rest always change; stale, archived and disposed are refused', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w))
    const b = await updateAsset(w.accountant, a.id, { cost: '1440', residualValue: '240', inServiceOn: '2026-02-01', notes: 'Amb funda', version: a.version })
    expect(b).toMatchObject({ cost: '1440.00', residualValue: '240.00', inServiceOn: '2026-02-01', depreciable: '1200.00', monthlyQuota: '25.00', endMonth: '2030-01', notes: 'Amb funda', version: 2 })
    expect(b.schedule[0]).toEqual({ month: '2026-02', quota: '25.00', accumulated: '25.00', netBookValue: '1415.00' })
    await expectFail(updateAsset(w.accountant, a.id, { name: 'X', version: a.version }), 409, 'stale')
    await expectFail(updateAsset(w.accountant, a.id, { residualValue: '1440', version: b.version }), 400, 'invalid_residual')
    await expectFail(updateAsset(w.accountant, a.id, { opening: { accumulated: '100', asOf: '2026-01-31' }, version: b.version }), 400, 'invalid_opening')
    const withOpening = await updateAsset(w.accountant, a.id, { opening: { accumulated: '100', asOf: '2026-12-31' }, version: b.version })
    expect(withOpening.opening).toEqual({ accumulated: '100.00', asOf: '2026-12-31' })
    const without = await updateAsset(w.accountant, a.id, { opening: null, assignedUserId: w.anna.userId, version: withOpening.version })
    expect([without.opening, without.assignedUser]).toEqual([null, { id: w.anna.userId, name: 'Anna' }])
    await expectFail(updateAsset(w.accountant, a.id, { assignedUserId: 'nobody', version: without.version }), 400, 'invalid_user')
    const [ev] = (await actions('asset.update')).slice(-1)
    expect(ev!.changes).toEqual({ inventoryNumber: 'A-0001', fields: ['assignedUserId', 'opening'] })

    // Disposed: the fiscal fields are fixed (the same values are not a change), the rest still changes.
    await dispose(a.id, w.accountant.userId)
    await expectFail(updateAsset(w.accountant, a.id, { lifeMonths: 60, version: without.version }), 409, 'asset_disposed')
    const named = await updateAsset(w.accountant, a.id, { name: 'Portàtil vell', cost: '1440', location: 'Magatzem', version: without.version })
    expect([named.name, named.location, named.status]).toEqual(['Portàtil vell', 'Magatzem', 'disposed'])

    // Archived: nothing changes until it is restored.
    const archived = await archiveAsset(w.accountant, a.id, { reason: 'Error', version: named.version })
    await expectFail(updateAsset(w.accountant, a.id, { name: 'Y', version: archived.version }), 409, 'asset_archived')
    await expectFail(archiveAsset(w.accountant, a.id, { reason: 'Error', version: archived.version }), 409, 'asset_archived')
    await expectFail(restoreAsset(w.accountant, a.id, { version: named.version }), 409, 'stale')
    const back = await restoreAsset(w.accountant, a.id, { version: archived.version })
    expect([back.status, back.archivedAt, back.inventoryNumber]).toEqual(['disposed', null, 'A-0001'])
    await expectFail(restoreAsset(w.accountant, a.id, { version: back.version }), 409, 'not_archived')
    expect((await actions('asset.archive')).map(e => e.changes)).toEqual([{ inventoryNumber: 'A-0001' }])
    expect((await actions('asset.restore')).map(e => e.changes)).toEqual([{ inventoryNumber: 'A-0001' }])
    // Its number is never given again.
    expect((await createAsset(w.accountant, body(w))).inventoryNumber).toBe('A-0002')
  })

  it('keeps an archived category and a deactivated person it already had', async () => {
    const w = await world()
    const a = await createAsset(w.accountant, body(w, { categoryId: w.mobles.id, assignedUserId: w.anna.userId }))
    await updateAssetCategory(w.admin, w.mobles.id, { active: false, version: w.mobles.version })
    await getDb().update(user).set({ banned: true }).where(eq(user.id, w.anna.userId))
    const b = await updateAsset(w.accountant, a.id, { categoryId: w.mobles.id, assignedUserId: w.anna.userId, notes: 'x', version: a.version })
    expect([b.category.id, b.assignedUser?.id]).toEqual([w.mobles.id, w.anna.userId])
  })
})

describe('access', () => {
  it('needs the accounting flag (not canViewFinance, not an agent without it); an agent with it works directly', async () => {
    const w = await world()
    const a = await createAsset(w.admin, body(w))
    for (const actor of [w.finance, w.anna, await agentWith(w.admin, false)]) {
      await expectFail(listAssets(actor, {}), 403, 'accounting_forbidden')
      await expectFail(getAsset(actor, a.id), 403, 'accounting_forbidden')
      await expectFail(createAsset(actor, body(w)), 403, 'accounting_forbidden')
      await expectFail(updateAsset(actor, a.id, { name: 'X', version: a.version }), 403, 'accounting_forbidden')
      await expectFail(archiveAsset(actor, a.id, { reason: 'X', version: a.version }), 403, 'accounting_forbidden')
      await expectFail(restoreAsset(actor, a.id, { version: a.version }), 403, 'accounting_forbidden')
    }
    const bot = await agentWith(w.admin, true)
    for (const r of ['listAssets', 'getAsset', 'createAsset', 'updateAsset', 'archiveAsset', 'restoreAsset'] as const) {
      expect(() => authorize(routes[r], bot)).not.toThrow()
      expect(routes[r].approval, r).toBeUndefined()
    }
    expect(routes.archiveAsset.confirm).toBe('destructive')
    const made = await createAsset(bot, body(w, { assignedUserId: w.anna.userId }))
    expect([made.inventoryNumber, made.createdBy]).toEqual(['A-0002', bot.userId])
    const edited = await updateAsset(bot, made.id, { location: 'Casa', version: made.version })
    expect((await archiveAsset(bot, made.id, { reason: 'Prova', version: edited.version })).status).toBe('archived')
  })
})
