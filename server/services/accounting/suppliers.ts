// Suppliers (accounting-expenses OR-1): who expenses are paid to, shared by the installation, with fiscal data and the
// category and withholding proposed for their new expenses. Anyone with the accounting flag, agents included, reads and
// manages them directly (registering is not outward). A tax id that another active supplier already has is saved
// anyway and answered with a warning. Archived with `active = false`, never deleted.
import { and, asc, eq, ilike, ne, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { expenseCategories, suppliers } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { id, optText, text } from '../../utils/schemas'
import { requireAccounting } from './access'
import { assertActiveWithholdingType } from './withholdings'

export const SupplierInput = z.object({
  name: text(200).meta({ description: 'How the team calls it, e.g. «Restaurant Cal Pep»' }),
  legalName: optText(200), taxId: optText(50).meta({ description: 'Tax id as printed on its invoices' }),
  country: z.string().regex(/^[A-Z]{2}$/).nullish().meta({ description: 'ISO 3166-1 alpha-2, e.g. AD' }),
  addressLine1: optText(200), addressLine2: optText(200), postalCode: optText(20), city: optText(100), region: optText(100),
  email: z.email().nullish(), phone: optText(50),
  defaultCategoryId: id.nullish().meta({ description: 'Active expense category proposed for its new expenses' }),
  defaultWithholdingTypeId: id.nullish().meta({ description: 'Active withholding type proposed for its new expenses (it belongs to one company: it applies to that company\'s expenses)' }),
  notes: optText(5000).meta({ description: 'Internal notes' }),
})
export const SupplierPatch = SupplierInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: it is no longer offered, expenses keep it' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})

const columns = {
  id: suppliers.id, name: suppliers.name, legalName: suppliers.legalName, taxId: suppliers.taxId, country: suppliers.country,
  addressLine1: suppliers.addressLine1, addressLine2: suppliers.addressLine2, postalCode: suppliers.postalCode, city: suppliers.city,
  region: suppliers.region, email: suppliers.email, phone: suppliers.phone, defaultCategoryId: suppliers.defaultCategoryId,
  defaultWithholdingTypeId: suppliers.defaultWithholdingTypeId, notes: suppliers.notes, active: suppliers.active, version: suppliers.version,
  createdAt: suppliers.createdAt, updatedAt: suppliers.updatedAt,
}

/** A tax id as compared for repeats: letters and digits only, upper case (« b-12.345.678 » = «B12345678»). */
const taxKey = (taxId: string | null | undefined) => (taxId ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
const taxKeySql = sql`upper(regexp_replace(${suppliers.taxId}, '[^A-Za-z0-9]', '', 'g'))`

/** Other active suppliers with the same tax id: a warning each, never a block. */
async function taxIdWarnings(db: DbOrTx, taxId: string | null | undefined, selfId: string) {
  const key = taxKey(taxId)
  if (!key) return []
  const rows = await db.select({ id: suppliers.id }).from(suppliers)
    .where(and(eq(taxKeySql, key), eq(suppliers.active, true), ne(suppliers.id, selfId)))
    .orderBy(asc(suppliers.createdAt), asc(suppliers.id)).limit(10)
  return rows.map(r => ({ code: 'supplier_tax_id_exists' as const, supplierId: r.id }))
}

async function checkDefaults(db: DbOrTx, input: { defaultCategoryId?: string | null, defaultWithholdingTypeId?: string | null }) {
  if (input.defaultCategoryId) {
    const [c] = await db.select({ id: expenseCategories.id }).from(expenseCategories).where(and(eq(expenseCategories.id, input.defaultCategoryId), eq(expenseCategories.active, true)))
    if (!c) fail(400, 'invalid_category')
  }
  if (input.defaultWithholdingTypeId) await assertActiveWithholdingType(db, input.defaultWithholdingTypeId)
}

export async function listSuppliers(actor: Actor, f: { active?: boolean, q?: string, limit?: number } = {}) {
  requireAccounting(actor)
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  return getDb().select(columns).from(suppliers)
    .where(and(
      f.active === undefined ? undefined : eq(suppliers.active, f.active),
      q ? or(ilike(suppliers.name, `%${q}%`), ilike(suppliers.legalName, `%${q}%`), ilike(suppliers.taxId, `%${q}%`)) : undefined,
    ))
    .orderBy(asc(suppliers.name), asc(suppliers.id)).limit(f.limit ?? 200)
}

export async function getSupplier(actor: Actor, supplierId: string) {
  requireAccounting(actor)
  const [row] = await getDb().select(columns).from(suppliers).where(eq(suppliers.id, supplierId))
  return row ?? notFound()
}

export async function createSupplier(actor: Actor, input: z.output<typeof SupplierInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'suppliers.create', async (tx) => {
    await checkDefaults(tx, input)
    const [row] = await tx.insert(suppliers).values(input).returning(columns)
    const warnings = await taxIdWarnings(tx, row!.taxId, row!.id)
    // Which defaults it has and whether its tax id repeats, never the fiscal data itself.
    await audit(tx, actor, 'supplier.create', 'supplier', row!.id, { warnings: warnings.map(x => x.code) })
    return { ...row!, warnings }
  })
}

export async function updateSupplier(actor: Actor, supplierId: string, patch: z.output<typeof SupplierPatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(suppliers).where(eq(suppliers.id, supplierId)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    // Only a default that changes is checked: an archived category kept as is does not block editing the phone.
    await checkDefaults(tx, {
      defaultCategoryId: set.defaultCategoryId !== cur!.defaultCategoryId ? set.defaultCategoryId : undefined,
      defaultWithholdingTypeId: set.defaultWithholdingTypeId !== cur!.defaultWithholdingTypeId ? set.defaultWithholdingTypeId : undefined,
    })
    const [row] = await tx.update(suppliers).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(suppliers.id, supplierId)).returning(columns)
    const taxIdChanged = set.taxId !== undefined && taxKey(set.taxId) !== taxKey(cur!.taxId)
    const restored = set.active === true && !cur!.active
    const warnings = row!.active && (taxIdChanged || restored) ? await taxIdWarnings(tx, row!.taxId, supplierId) : []
    const action = set.active === false && cur!.active ? 'archive' : restored ? 'restore' : 'update'
    await audit(tx, actor, `supplier.${action}`, 'supplier', supplierId, { fields: Object.keys(set), ...(warnings.length ? { warnings: warnings.map(x => x.code) } : {}) })
    return { ...row!, warnings }
  })
}
