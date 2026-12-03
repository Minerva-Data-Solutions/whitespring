// v0.28.0 accounting-assets OR-2: POST /accounting/asset-preview — the schedule of an unsaved asset with the company's
// proration, its validation and the category range warning. The schedule rules themselves: tests/asset-schedule.test.ts.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { internalMemberships } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { previewAsset } from '../server/services/accounting/asset-preview'
import { createAsset, disposeAsset, reviseAsset } from '../server/services/accounting/assets'
import { setAssetSettings } from '../server/services/accounting/asset-settings'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const outsider = await makeUser('member', 'Pere')
  await getDb().update(internalMemberships).set({ canViewFinance: true }).where(eq(internalMemberships.userId, outsider.userId))
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  return { admin, outsider: await loadActor(outsider.userId), minerva }
}
const body = (over: Record<string, unknown>) => routes.previewAsset.body.parse({ cost: '1200', lifeMonths: 48, inServiceOn: '2026-01-15', ...over })

describe('asset preview', () => {
  it('three laptops of 1.200 €: 25 € a month, the first month by days with the default proration; whole months after a change', async () => {
    const w = await world()
    const p = await previewAsset(w.admin, body({ legalEntityId: w.minerva.id }))
    expect([p.currency, p.proration, p.depreciable, p.monthlyQuota, p.endMonth, p.rows.length, p.warnings]).toEqual(['EUR', 'daily', '1200.00', '25.00', '2030-01', 49, []])
    expect(p.rows.slice(0, 2)).toEqual([
      { month: '2026-01', quota: '13.71', accumulated: '13.71', netBookValue: '1186.29' },
      { month: '2026-02', quota: '25.00', accumulated: '38.71', netBookValue: '1161.29' },
    ])
    expect(p.rows.at(-1)).toEqual({ month: '2030-01', quota: '11.29', accumulated: '1200.00', netBookValue: '0.00' })
    await setAssetSettings(w.admin, w.minerva.id, { proration: 'whole_month', suggestThreshold: null })
    const whole = await previewAsset(w.admin, body({ legalEntityId: w.minerva.id, residualValue: '120' }))
    expect([whole.proration, whole.depreciable, whole.monthlyQuota, whole.endMonth, whole.rows.length, whole.rows[0]!.quota]).toEqual(['whole_month', '1080.00', '22.50', '2029-12', 48, '22.50'])
  })

  it('an asset already in use starts the month after its opening date', async () => {
    const w = await world()
    const p = await previewAsset(w.admin, body({ legalEntityId: w.minerva.id, inServiceOn: '2024-01-01', opening: { accumulated: '800', asOf: '2026-12-31' } }))
    expect([p.rows[0]!.month, p.rows.length, p.rows[0]!.quota, p.rows[0]!.accumulated, p.endMonth]).toEqual(['2027-01', 12, '33.33', '833.33', '2027-12'])
  })

  it('refuses a residual of the cost or more, a wrong opening and an unknown company or category', async () => {
    const w = await world()
    const id = w.minerva.id
    await expectFail(previewAsset(w.admin, body({ legalEntityId: id, residualValue: '1200' })), 400, 'invalid_residual')
    for (const opening of [{ accumulated: '100', asOf: '2026-12-30' }, { accumulated: '100', asOf: '2025-12-31' }, { accumulated: '1100.01', asOf: '2026-12-31' }]) {
      await expectFail(previewAsset(w.admin, body({ legalEntityId: id, inServiceOn: '2026-01-15', residualValue: '100', opening })), 400, 'invalid_opening')
    }
    const ok = await previewAsset(w.admin, body({ legalEntityId: id, residualValue: '100', opening: { accumulated: '1100', asOf: '2026-01-31' } }))
    // Already fully depreciated: one month with no quota, the residual left as its value.
    expect(ok.rows).toEqual([{ month: '2026-02', quota: '0.00', accumulated: '1100.00', netBookValue: '100.00' }])
    await expectFail(previewAsset(w.admin, body({ legalEntityId: '00000000-0000-4000-8000-000000000000' })), 400, 'invalid_legal_entity')
    await expectFail(previewAsset(w.admin, body({ legalEntityId: id, categoryId: '00000000-0000-4000-8000-000000000000' })), 400, 'invalid_category')
    for (const bad of [{ cost: '0' }, { cost: '-5' }, { lifeMonths: 0 }, { lifeMonths: 1201 }, { inServiceOn: '2026-02-30' }, { residualValue: '1.234' }]) {
      expect(routes.previewAsset.body.safeParse({ legalEntityId: id, cost: '1200', lifeMonths: 48, inServiceOn: '2026-01-15', ...bad }).success, JSON.stringify(bad)).toBe(false)
    }
  })

  it('warns when the life is outside the category range, without blocking', async () => {
    const w = await world()
    const cat = await createAssetCategory(w.admin, { name: 'Equips', defaultLifeMonths: 48, minYears: 3, maxYears: 5 })
    const open = await createAssetCategory(w.admin, { name: 'Altres', defaultLifeMonths: 60 })
    const id = w.minerva.id
    expect((await previewAsset(w.admin, body({ legalEntityId: id, categoryId: cat.id, lifeMonths: 24 }))).warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])
    expect((await previewAsset(w.admin, body({ legalEntityId: id, categoryId: cat.id, lifeMonths: 61 }))).warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])
    expect((await previewAsset(w.admin, body({ legalEntityId: id, categoryId: cat.id, lifeMonths: 36 }))).warnings).toEqual([])
    expect((await previewAsset(w.admin, body({ legalEntityId: id, categoryId: cat.id, lifeMonths: 60 }))).warnings).toEqual([])
    expect((await previewAsset(w.admin, body({ legalEntityId: id, categoryId: open.id, lifeMonths: 1200 }))).warnings).toEqual([])
  })

  it('editing a saved asset (`assetId`): its revisions and disposal apply to the values previewed (nasty judge r1)', async () => {
    const w = await world()
    const cat = await createAssetCategory(w.admin, { name: 'Equips', defaultLifeMonths: 48 })
    const created = await createAsset(w.admin, routes.createAsset.body.parse({ legalEntityId: w.minerva.id, name: 'Portàtil', categoryId: cat.id, acquiredOn: '2026-01-01', cost: '1200' }))
    const revised = await reviseAsset(w.admin, created.id, routes.reviseAsset.body.parse({ effectiveMonth: '2027-01', lifeMonths: 36, reason: 'Es renovarà abans', version: created.version }))
    const same = { legalEntityId: w.minerva.id, assetId: created.id, cost: '1200', lifeMonths: 48, inServiceOn: '2026-01-01' }
    // The same values give the saved schedule, revision included.
    const p = await previewAsset(w.admin, body(same))
    expect([p.rows, p.endMonth]).toEqual([revised.schedule, revised.endMonth])
    // A new cost keeps the revision (36 months: ends 2028-12), unlike without the asset (48: 2029-12).
    expect((await previewAsset(w.admin, body({ ...same, cost: '1500' }))).endMonth).toBe('2028-12')
    expect((await previewAsset(w.admin, body({ ...same, cost: '1500', assetId: undefined }))).endMonth).toBe('2029-12')
    // A start that leaves the revision before it, or a cost below a revised residual, is refused as the edit would be.
    await expectFail(previewAsset(w.admin, body({ ...same, inServiceOn: '2027-02-01' })), 400, 'invalid_revision')
    const residual = await reviseAsset(w.admin, created.id, routes.reviseAsset.body.parse({ effectiveMonth: '2027-06', residualValue: '300', reason: 'Valor de revenda', version: revised.version }))
    await expectFail(previewAsset(w.admin, body({ ...same, cost: '300' })), 400, 'invalid_residual')
    // A disposed asset: the schedule stops on its date.
    const gone = await disposeAsset(w.admin, created.id, routes.disposeAsset.body.parse({ disposedOn: '2027-09-30', kind: 'scrap', version: residual.version }))
    expect((await previewAsset(w.admin, body(same))).rows).toEqual(gone.schedule)
    // Another company's asset, or none: 400 invalid_asset.
    const other = await saveLegalEntity(w.admin, { name: 'Altra', currency: 'EUR', country: 'AD' })
    await expectFail(previewAsset(w.admin, body({ ...same, legalEntityId: other.id })), 400, 'invalid_asset')
    await expectFail(previewAsset(w.admin, body({ ...same, assetId: '00000000-0000-4000-8000-000000000000' })), 400, 'invalid_asset')
  })

  it('needs the accounting flag (not canViewFinance); an agent with it previews directly', async () => {
    const w = await world()
    await expectFail(previewAsset(w.outsider, body({ legalEntityId: w.minerva.id })), 403, 'accounting_forbidden')
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    expect(() => authorize(routes.previewAsset, bot)).not.toThrow()
    expect(routes.previewAsset.approval).toBeUndefined()
    expect((await previewAsset(bot, body({ legalEntityId: w.minerva.id }))).rows.length).toBe(49)
  })
})
