// Catalogue (accounting-invoicing OR-2): reusable items for quote and invoice lines, shared by the installation. Anyone
// with the accounting flag, agents included, reads and manages it directly (no approval: it is not outward). A price is
// optional: unknown is null, never 0. Archived with `active = false`, never deleted.
import { and, asc, eq, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { catalogItems, DOCUMENT_UNITS } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { getSettings } from '../settings'
import { money, optText, text } from '../../utils/schemas'
import { requireAccounting } from './access'

export const Unit = z.enum(DOCUMENT_UNITS).meta({ description: 'hour · day · month · unit' })
export const CatalogItemInput = z.object({
  name: text(200).meta({ description: 'Item name, e.g. «Pàgina web» or «Hora de consultoria»' }),
  description: optText(2000).meta({ description: 'Text proposed for the line' }),
  unit: Unit,
  unitPrice: money.nullish().meta({ description: 'Net price per unit (decimal string); null = no known price' }),
  currency: z.string().regex(/^[A-Z]{3}$/).optional().meta({ description: 'Omitted = the installation currency' }),
})
export const CatalogItemPatch = CatalogItemInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it (it stops being offered; documents keep their lines)' }),
  version: z.number().int().positive().meta({ description: 'The current `version` (from the last read); 409 stale if it changed since' }),
})

const columns = {
  id: catalogItems.id, name: catalogItems.name, description: catalogItems.description, unit: catalogItems.unit, unitPrice: catalogItems.unitPrice,
  currency: catalogItems.currency, active: catalogItems.active, version: catalogItems.version, createdAt: catalogItems.createdAt, updatedAt: catalogItems.updatedAt,
}

export async function listCatalogItems(actor: Actor, f: { active?: boolean, q?: string, limit?: number } = {}) {
  requireAccounting(actor)
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  return getDb().select(columns).from(catalogItems)
    .where(and(
      f.active === undefined ? undefined : eq(catalogItems.active, f.active),
      q ? or(ilike(catalogItems.name, `%${q}%`), ilike(catalogItems.description, `%${q}%`)) : undefined,
    ))
    .orderBy(asc(catalogItems.name), asc(catalogItems.id)).limit(f.limit ?? 500)
}

export async function createCatalogItem(actor: Actor, input: z.output<typeof CatalogItemInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'catalog_items.create', async (tx) => {
    const currency = input.currency ?? (await getSettings(tx)).currency
    const [row] = await tx.insert(catalogItems).values({ ...input, currency }).returning(columns)
    await audit(tx, actor, 'catalog_item.create', 'catalog_item', row!.id)
    return row!
  })
}

export async function updateCatalogItem(actor: Actor, id: string, patch: z.output<typeof CatalogItemPatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(catalogItems).where(eq(catalogItems.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const [row] = await tx.update(catalogItems).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(catalogItems.id, id)).returning(columns)
    await audit(tx, actor, set.active === false && cur!.active ? 'catalog_item.archive' : 'catalog_item.update', 'catalog_item', id, { fields: Object.keys(set) })
    return row!
  })
}
