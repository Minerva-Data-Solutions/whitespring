// Asset categories (accounting-assets OR-1): shared by the installation, with the useful life proposed for new assets
// and an optional range in years outside which an asset's life warns (never blocks). The migration creates six generic
// ones as editable data. Anyone with the accounting flag, agents included, reads and manages them directly (as expense
// categories). Archived with `active = false`, never deleted.
import { asc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { ASSET_CATEGORY_KINDS, assetCategories } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { text } from '../../utils/schemas'
import { requireAccounting } from './access'

/** A useful life in months (an asset's, a category's default). */
export const LifeMonths = z.number().int().min(1).max(1200)
const Years = z.number().int().min(1).max(100)
export const AssetCategoryInput = z.object({
  name: text(100).meta({ description: 'e.g. «Equips informàtics» or «Programari»' }),
  kind: z.enum(ASSET_CATEGORY_KINDS).optional().meta({ description: 'tangible (default) · intangible (software, rights)' }),
  defaultLifeMonths: LifeMonths.meta({ description: 'Useful life proposed for new assets of this category, in months (1–1200)' }),
  minYears: Years.nullish().meta({ description: 'Shortest accepted life in years (1–100); a life outside the range warns, never blocks. null = no lower bound' }),
  maxYears: Years.nullish().meta({ description: 'Longest accepted life in years (1–100, ≥ minYears; 400 invalid_year_range otherwise). null = no upper bound' }),
  position: z.number().int().min(0).max(10_000).optional().meta({ description: 'Order in lists; omitted = after the others' }),
})
export const AssetCategoryPatch = AssetCategoryInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: it is no longer offered, assets keep it' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})

const columns = {
  id: assetCategories.id, name: assetCategories.name, kind: assetCategories.kind, defaultLifeMonths: assetCategories.defaultLifeMonths,
  minYears: assetCategories.minYears, maxYears: assetCategories.maxYears, position: assetCategories.position, active: assetCategories.active,
  version: assetCategories.version, createdAt: assetCategories.createdAt, updatedAt: assetCategories.updatedAt,
}

/** 400 invalid_year_range when both ends are set and the shortest is longer than the longest. */
function assertRange(minYears: number | null | undefined, maxYears: number | null | undefined) {
  if (minYears != null && maxYears != null && minYears > maxYears) fail(400, 'invalid_year_range')
}

export async function listAssetCategories(actor: Actor, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  return getDb().select(columns).from(assetCategories)
    .where(f.active === undefined ? undefined : eq(assetCategories.active, f.active))
    .orderBy(asc(assetCategories.position), asc(assetCategories.name), asc(assetCategories.id))
}

export async function createAssetCategory(actor: Actor, input: z.output<typeof AssetCategoryInput>, key?: string) {
  requireAccounting(actor)
  assertRange(input.minYears, input.maxYears)
  return onceByKey(actor.userId, key, 'asset_categories.create', async (tx) => {
    // After the others (two creations at once may share a position: the name breaks the tie).
    const position = input.position ?? (await tx.select({ max: sql<number>`coalesce(max(${assetCategories.position}), 0)::int` }).from(assetCategories))[0]!.max + 1
    const [row] = await tx.insert(assetCategories).values({ ...input, position }).returning(columns)
    await audit(tx, actor, 'asset_category.create', 'asset_category', row!.id, { kind: row!.kind })
    return row!
  })
}

export async function updateAssetCategory(actor: Actor, id: string, patch: z.output<typeof AssetCategoryPatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(assetCategories).where(eq(assetCategories.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    assertRange(set.minYears !== undefined ? set.minYears : cur!.minYears, set.maxYears !== undefined ? set.maxYears : cur!.maxYears)
    const [row] = await tx.update(assetCategories).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(assetCategories.id, id)).returning(columns)
    const action = set.active === false && cur!.active ? 'archive' : set.active === true && !cur!.active ? 'restore' : 'update'
    await audit(tx, actor, `asset_category.${action}`, 'asset_category', id, { fields: Object.keys(set) })
    return row!
  })
}

/**
 * Range warning (preg. 8): a life (in years, `lifeMonths ÷ 12`) outside the category's `minYears`–`maxYears` saves
 * anyway and answers this warning. Nothing to say when the category has no range.
 */
export function lifeWarnings(lifeMonths: number, category: { minYears: number | null, maxYears: number | null }) {
  const { minYears, maxYears } = category
  const out = (minYears != null && lifeMonths < minYears * 12) || (maxYears != null && lifeMonths > maxYears * 12)
  return out ? [{ code: 'life_out_of_range' as const, minYears, maxYears }] : []
}
