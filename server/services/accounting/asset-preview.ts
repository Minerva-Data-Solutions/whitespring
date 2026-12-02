// Preview of an asset's schedule (accounting-assets OR-2): POST /accounting/asset-preview computes the monthly schedule
// of an asset that is not saved, with the company's proration; nothing is written. The asset form shows it while it is
// being filled and an agent can check a schedule before registering it. Validation is the one the asset itself will
// have: cost > 0, 0 ≤ residual < cost (400 invalid_residual), an opening (asset already in use) whose date is the last
// day of a month on or after the start of use and whose accumulated is at most cost − residual (400 invalid_opening).
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { assetCategories } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail } from '../errors'
import { dateOnly, id, money } from '../../utils/schemas'
import { fromCents, toCents } from '../../../shared/utils/money'
import { requireAccounting } from './access'
import { lifeWarnings } from './asset-categories'
import { assetSchedule, isMonthEnd, type AssetSchedule } from './asset-schedule'
import { pickEntity } from './documents'

const positive = money.refine(v => /[1-9]/.test(v), { message: 'more than 0' })
export const AssetOpening = z.object({
  accumulated: money.meta({ description: 'Depreciation accumulated before Whitespring, decimal string, at most cost − residual' }),
  asOf: dateOnly.meta({ description: 'The day it was accumulated to: the last day of a month, on or after `inServiceOn` (e.g. the end of the last year closed elsewhere). The schedule starts the month after' }),
}).meta({ description: 'An asset already in use: what was depreciated before. Omit for a new asset' })
export const AssetPreviewInput = z.object({
  legalEntityId: id.meta({ description: 'The company: its currency and its proration (getAssetSettings) apply' }),
  cost: positive.meta({ description: 'Acquisition cost in the company currency, decimal string, more than 0' }),
  residualValue: money.optional().meta({ description: 'Value left at the end of the life, less than the cost; default 0' }),
  lifeMonths: z.number().int().min(1).max(1200).meta({ description: 'Useful life in months (1–1200), e.g. the category\'s `defaultLifeMonths`' }),
  inServiceOn: dateOnly.meta({ description: 'Start of use: depreciation starts that day' }),
  opening: AssetOpening.optional(),
  categoryId: id.optional().meta({ description: 'Asset category: with it, a life outside its range in years comes back as a `life_out_of_range` warning' }),
})

/** Opening data of an asset already in use: checked against cost, residual and start (400 invalid_opening). */
export function assertOpening(o: { accumulated: bigint, asOf: string }, s: { cost: bigint, residual: bigint, inServiceOn: string }) {
  if (!isMonthEnd(o.asOf) || o.asOf < s.inServiceOn || o.accumulated < 0n || o.accumulated > s.cost - s.residual) fail(400, 'invalid_opening')
}

/** The rows of a schedule as the API returns them (decimal strings). */
export const scheduleRows = (s: AssetSchedule) => s.rows.map(r => ({ month: r.month, quota: fromCents(r.quota), accumulated: fromCents(r.accumulated), netBookValue: fromCents(r.netBookValue) }))

export async function previewAsset(actor: Actor, input: z.output<typeof AssetPreviewInput>) {
  requireAccounting(actor)
  const db = getDb()
  const entity = await pickEntity(db, input.legalEntityId)
  const cost = toCents(input.cost)
  const residual = input.residualValue ? toCents(input.residualValue) : 0n
  if (residual >= cost) fail(400, 'invalid_residual')
  const opening = input.opening ? { accumulated: toCents(input.opening.accumulated), asOf: input.opening.asOf } : null
  if (opening) assertOpening(opening, { cost, residual, inServiceOn: input.inServiceOn })
  let warnings: ReturnType<typeof lifeWarnings> = []
  if (input.categoryId) {
    const [category] = await db.select({ minYears: assetCategories.minYears, maxYears: assetCategories.maxYears }).from(assetCategories).where(eq(assetCategories.id, input.categoryId))
    if (!category) fail(400, 'invalid_category')
    warnings = lifeWarnings(input.lifeMonths, category!)
  }
  const s = assetSchedule({
    cost, residualValue: residual, lifeMonths: input.lifeMonths, inServiceOn: input.inServiceOn, proration: entity.assetProration,
    openingAccumulated: opening?.accumulated, openingAsOf: opening?.asOf,
  })
  return {
    legalEntityId: entity.id, currency: entity.currency, proration: entity.assetProration, depreciable: fromCents(cost - residual),
    monthlyQuota: fromCents(s.nominalMonthlyQuota), endMonth: s.endMonth, rows: scheduleRows(s), warnings,
  }
}
