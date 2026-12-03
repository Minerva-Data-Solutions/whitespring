// Depreciation settings of an issuing company (accounting-assets OR-1, spec «Configuració de la societat»): how the first
// and the disposal month of its assets count (`daily`: by days; `whole_month`: whole) and the expense cost from which
// converting an expense into an asset is suggested (null = never). Everyone with the accounting flag reads them; only an
// admin person with the flag changes them (audited `asset_settings.update`: the proration from and to and which fields,
// never the amount). Schedules are never stored, so a new proration recalculates them all: with the company's closed
// period set (OR-6), it answers 409 period_closed while any of its assets (not archived) depreciates in Whitespring on or
// before the closed date, since that would change a closed month's quota.
import { and, eq, isNotNull, isNull, lt, lte, or } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { assets, legalEntities } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { money } from '../../utils/schemas'
import { toCents } from '../../../shared/utils/money'
import { requireAccounting, requireAccountingAdmin } from './access'

export const ASSET_PRORATIONS = ['daily', 'whole_month'] as const
export type AssetProration = typeof ASSET_PRORATIONS[number]

export const AssetSettingsInput = z.object({
  proration: z.enum(ASSET_PRORATIONS).meta({ description: 'daily: the first month counts the days from the start of use and the disposal month the days up to the disposal; whole_month: both count whole. Changing it recalculates every schedule (none is stored)' }),
  suggestThreshold: money.refine(v => /[1-9]/.test(v), { message: 'more than 0' }).nullable()
    .meta({ description: 'Expense cost (company currency, decimal string) from which converting a recorded expense into an asset is suggested; null = never suggest' }),
})

async function settingsOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ currency: legalEntities.currency, proration: legalEntities.assetProration, suggestThreshold: legalEntities.assetSuggestThreshold })
    .from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  if (!e) notFound()
  return { legalEntityId, currency: e!.currency, proration: e!.proration, suggestThreshold: e!.suggestThreshold }
}

export async function getAssetSettings(actor: Actor, legalEntityId: string) {
  requireAccounting(actor)
  return settingsOf(getDb(), legalEntityId)
}

/** PUT /legal-entities/{id}/asset-settings. */
export async function setAssetSettings(actor: Actor, legalEntityId: string, input: z.output<typeof AssetSettingsInput>) {
  requireAccountingAdmin(actor)
  return getDb().transaction(async (tx) => {
    // The row `FOR UPDATE`, as moving the closed period does: asset writes will hold it `FOR SHARE`.
    const [cur] = await tx.select({ proration: legalEntities.assetProration, suggestThreshold: legalEntities.assetSuggestThreshold, closedUntil: legalEntities.expensesClosedUntil })
      .from(legalEntities).where(eq(legalEntities.id, legalEntityId)).for('update')
    if (!cur) notFound()
    const thresholdChanged = (cur!.suggestThreshold === null ? null : toCents(cur!.suggestThreshold)) !== (input.suggestThreshold === null ? null : toCents(input.suggestThreshold))
    const prorationChanged = cur!.proration !== input.proration
    if (!thresholdChanged && !prorationChanged) return settingsOf(tx, legalEntityId)
    const closedUntil = cur!.closedUntil
    if (prorationChanged && closedUntil) {
      // Depreciation in Whitespring starts on the start of use, or the day after the opening date (`depreciationStart`).
      const [hit] = await tx.select({ id: assets.id }).from(assets).where(and(
        eq(assets.legalEntityId, legalEntityId), isNull(assets.archivedAt),
        or(and(isNull(assets.openingAsOf), lte(assets.inServiceOn, closedUntil)), and(isNotNull(assets.openingAsOf), lt(assets.openingAsOf, closedUntil))),
      )).limit(1)
      if (hit) fail(409, 'period_closed', { closedUntil })
    }
    await tx.update(legalEntities).set({ assetProration: input.proration, assetSuggestThreshold: input.suggestThreshold, updatedAt: new Date() }).where(eq(legalEntities.id, legalEntityId))
    await audit(tx, actor, 'asset_settings.update', 'legal_entity', legalEntityId, {
      ...(prorationChanged ? { proration: { from: cur!.proration, to: input.proration } } : {}),
      fields: [...(prorationChanged ? ['proration'] : []), ...(thresholdChanged ? ['suggestThreshold'] : [])],
    })
    return settingsOf(tx, legalEntityId)
  })
}
