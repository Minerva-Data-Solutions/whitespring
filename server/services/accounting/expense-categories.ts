// Expense categories (accounting-expenses OR-1): shared by the installation, with the share of the tax that is
// deductible by default. The migration creates a generic initial set as editable data. Anyone with the accounting flag,
// agents included, reads and manages them directly. Archived with `active = false`, never deleted.
import { asc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { EXPENSE_CATEGORY_KINDS, expenseCategories } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { text } from '../../utils/schemas'
import { requireAccounting } from './access'

const DeductiblePercent = z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/).refine(v => Number(v) <= 100, { message: 'at most 100' })
  .meta({ description: 'Share of the tax paid that is deductible by default, 0–100 with up to 2 decimals (e.g. "100", "50.5")' })
export const ExpenseCategoryInput = z.object({
  name: text(100).meta({ description: 'e.g. «Lloguer» or «Atencions a clients»' }),
  taxDeductiblePercent: DeductiblePercent.optional().meta({ description: 'Default 100' }),
  kind: z.enum(EXPENSE_CATEGORY_KINDS).optional().meta({ description: 'general (default) · entertainment (client attentions: yearly total apart)' }),
  position: z.number().int().min(0).max(10_000).optional().meta({ description: 'Order in lists; omitted = after the others' }),
})
export const ExpenseCategoryPatch = ExpenseCategoryInput.partial().extend({
  active: z.boolean().optional().meta({ description: 'false archives it: it is no longer offered, expenses keep it' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})

const columns = {
  id: expenseCategories.id, name: expenseCategories.name, taxDeductiblePercent: expenseCategories.taxDeductiblePercent, kind: expenseCategories.kind,
  position: expenseCategories.position, active: expenseCategories.active, version: expenseCategories.version,
  createdAt: expenseCategories.createdAt, updatedAt: expenseCategories.updatedAt,
}

export async function listExpenseCategories(actor: Actor, f: { active?: boolean } = {}) {
  requireAccounting(actor)
  return getDb().select(columns).from(expenseCategories)
    .where(f.active === undefined ? undefined : eq(expenseCategories.active, f.active))
    .orderBy(asc(expenseCategories.position), asc(expenseCategories.name), asc(expenseCategories.id))
}

export async function createExpenseCategory(actor: Actor, input: z.output<typeof ExpenseCategoryInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'expense_categories.create', async (tx) => {
    // After the others (two creations at once may share a position: the name breaks the tie).
    const position = input.position ?? (await tx.select({ max: sql<number>`coalesce(max(${expenseCategories.position}), 0)::int` }).from(expenseCategories))[0]!.max + 1
    const [row] = await tx.insert(expenseCategories).values({ ...input, position }).returning(columns)
    await audit(tx, actor, 'expense_category.create', 'expense_category', row!.id, { kind: row!.kind })
    return row!
  })
}

export async function updateExpenseCategory(actor: Actor, id: string, patch: z.output<typeof ExpenseCategoryPatch>) {
  requireAccounting(actor)
  const { version, ...set } = patch
  return getDb().transaction(async (tx) => {
    const [cur] = await tx.select().from(expenseCategories).where(eq(expenseCategories.id, id)).for('update')
    if (!cur) notFound()
    if (cur!.version !== version) fail(409, 'stale')
    const [row] = await tx.update(expenseCategories).set({ ...set, version: version + 1, updatedAt: new Date() }).where(eq(expenseCategories.id, id)).returning(columns)
    const action = set.active === false && cur!.active ? 'archive' : set.active === true && !cur!.active ? 'restore' : 'update'
    await audit(tx, actor, `expense_category.${action}`, 'expense_category', id, {
      fields: Object.keys(set),
      ...(set.taxDeductiblePercent !== undefined && row!.taxDeductiblePercent !== cur!.taxDeductiblePercent ? { taxDeductiblePercent: { from: cur!.taxDeductiblePercent, to: row!.taxDeductiblePercent } } : {}),
    })
    return row!
  })
}
