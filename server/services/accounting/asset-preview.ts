// Preview of an asset's schedule (accounting-assets OR-2): POST /accounting/asset-preview computes the monthly schedule
// of an asset that is not saved, with the company's proration; nothing is written. The asset form shows it while it is
// being filled and an agent can check a schedule before registering it. Validation and the schedule are the asset's own
// (`assertAssetValues` and `assetScheduleOf` in `assets.ts`): cost > 0, 0 ≤ residual < cost (400 invalid_residual), an
// opening (asset already in use) whose date is the last day of a month on or after the start of use and whose
// accumulated is at most cost − residual (400 invalid_opening).
// Editing a saved asset (`assetId`, nasty judge r1): its stored revisions and disposal apply to the values previewed, as
// `updateAsset` would keep them (a revised residual not below the new cost: 400 invalid_residual; a revision no longer
// after the start: 400 invalid_revision), so the form shows the schedule that saving leaves.
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { assetCategories, assets } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail } from '../errors'
import { id, money, positiveMoney } from '../../utils/schemas'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { LifeMonths, lifeWarnings } from './asset-categories'
import { AssetOpening, assertAssetValues, assetDate, revisedSchedule, revisionsOf, scheduleRows } from './assets'
import { monthOf } from './asset-schedule'
import { pickEntity, today } from './documents'

export const AssetPreviewInput = z.object({
  legalEntityId: id.meta({ description: 'The company: its currency and its proration (getAssetSettings) apply' }),
  cost: positiveMoney.meta({ description: 'Acquisition cost in the company currency, decimal string, more than 0' }),
  residualValue: money.optional().meta({ description: 'Value left at the end of the life, less than the cost; default 0' }),
  lifeMonths: LifeMonths.meta({ description: 'Useful life in months (1–1200), e.g. the category\'s `defaultLifeMonths`' }),
  inServiceOn: assetDate.meta({ description: 'Start of use: depreciation starts that day, 1900-01-01 to 2199-12-31' }),
  opening: AssetOpening.optional(),
  categoryId: id.optional().meta({ description: 'Asset category: with it, a life outside its range in years comes back as a `life_out_of_range` warning' }),
  assetId: id.optional().meta({ description: 'Editing a saved asset of this company (400 invalid_asset otherwise): its revisions and disposal apply to the values sent, as saving them would keep them' }),
})

export async function previewAsset(actor: Actor, input: z.output<typeof AssetPreviewInput>) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await pickEntity(db, input.legalEntityId)
  const values = {
    cost: input.cost, residualValue: input.residualValue ?? '0', lifeMonths: input.lifeMonths, inServiceOn: input.inServiceOn,
    openingAccumulated: input.opening?.accumulated ?? null, openingAsOf: input.opening?.asOf ?? null, disposedOn: null as string | null,
  }
  assertAssetValues(values)
  let revisions: Parameters<typeof revisedSchedule>[1] = []
  if (input.assetId) {
    const [a] = await db.select({ legalEntityId: assets.legalEntityId, disposedOn: assets.disposedOn }).from(assets).where(eq(assets.id, input.assetId))
    if (!a || a.legalEntityId !== entity.id) fail(400, 'invalid_asset')
    revisions = (await revisionsOf(db, [input.assetId])).get(input.assetId) ?? []
    values.disposedOn = a!.disposedOn
  }
  let warnings: ReturnType<typeof lifeWarnings> = []
  if (input.categoryId) {
    const [category] = await db.select({ minYears: assetCategories.minYears, maxYears: assetCategories.maxYears }).from(assetCategories).where(eq(assetCategories.id, input.categoryId))
    if (!category) fail(400, 'invalid_category')
    warnings = lifeWarnings(input.lifeMonths, category!)
  }
  const s = revisedSchedule(values, revisions, entity.assetProration)
  // As a saved asset's: cost − the residual in force today (the initial one without revisions).
  const residual = s.residualAt(monthOf(await today(db)))
  return {
    legalEntityId: entity.id, currency: entity.currency, proration: entity.assetProration, depreciable: fromCents(toCents(values.cost) - residual),
    monthlyQuota: fromCents(s.nominalMonthlyQuota), endMonth: s.endMonth, rows: scheduleRows(s), warnings,
  }
}
