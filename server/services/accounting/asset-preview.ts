// Preview of an asset's schedule (accounting-assets OR-2): POST /accounting/asset-preview computes the monthly schedule
// of an asset that is not saved, with the company's proration; nothing is written. The asset form shows it while it is
// being filled and an agent can check a schedule before registering it. Validation and the schedule are the asset's own
// (`assertAssetValues` and `assetScheduleOf` in `assets.ts`): cost > 0, 0 ≤ residual < cost (400 invalid_residual), an
// opening (asset already in use) whose date is the last day of a month on or after the start of use and whose
// accumulated is at most cost − residual (400 invalid_opening).
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { assetCategories } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail } from '../errors'
import { dateOnly, id, money, positiveMoney } from '../../utils/schemas'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { LifeMonths, lifeWarnings } from './asset-categories'
import { AssetOpening, assertAssetValues, assetScheduleOf, scheduleRows } from './assets'
import { pickEntity } from './documents'

export const AssetPreviewInput = z.object({
  legalEntityId: id.meta({ description: 'The company: its currency and its proration (getAssetSettings) apply' }),
  cost: positiveMoney.meta({ description: 'Acquisition cost in the company currency, decimal string, more than 0' }),
  residualValue: money.optional().meta({ description: 'Value left at the end of the life, less than the cost; default 0' }),
  lifeMonths: LifeMonths.meta({ description: 'Useful life in months (1–1200), e.g. the category\'s `defaultLifeMonths`' }),
  inServiceOn: dateOnly.meta({ description: 'Start of use: depreciation starts that day' }),
  opening: AssetOpening.optional(),
  categoryId: id.optional().meta({ description: 'Asset category: with it, a life outside its range in years comes back as a `life_out_of_range` warning' }),
})

export async function previewAsset(actor: Actor, input: z.output<typeof AssetPreviewInput>) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await pickEntity(db, input.legalEntityId)
  const values = {
    cost: input.cost, residualValue: input.residualValue ?? '0', lifeMonths: input.lifeMonths, inServiceOn: input.inServiceOn,
    openingAccumulated: input.opening?.accumulated ?? null, openingAsOf: input.opening?.asOf ?? null, disposedOn: null,
  }
  assertAssetValues(values)
  let warnings: ReturnType<typeof lifeWarnings> = []
  if (input.categoryId) {
    const [category] = await db.select({ minYears: assetCategories.minYears, maxYears: assetCategories.maxYears }).from(assetCategories).where(eq(assetCategories.id, input.categoryId))
    if (!category) fail(400, 'invalid_category')
    warnings = lifeWarnings(input.lifeMonths, category!)
  }
  const s = assetScheduleOf(values, [], entity.assetProration)
  return {
    legalEntityId: entity.id, currency: entity.currency, proration: entity.assetProration, depreciable: fromCents(toCents(values.cost) - toCents(values.residualValue)),
    monthlyQuota: fromCents(s.nominalMonthlyQuota), endMonth: s.endMonth, rows: scheduleRows(s), warnings,
  }
}
