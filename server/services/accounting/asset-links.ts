// What links an expense and the assets made from it (accounting-assets OR-4, spec «Des d'una despesa»): the part of
// the expense's cost that became assets (the «capitalized» cost: its assets that are not archived) and the one rule
// both sides keep: that part never passes the expense's cost, and an expense with assets has no project. Every write
// that could break it (converting, editing an asset's cost, restoring one; editing or archiving the expense) holds the
// expense row `FOR UPDATE` first, so two of them at once are taken one after the other.
// No imports of `expenses.ts` or `assets.ts` here: both use it.
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm'
import type { DbOrTx, Tx } from '../../database'
import { assets, expenses } from '../../database/schema'
import { fromCents, toCents } from '../../../shared/utils/money'
import { fail } from '../errors'

/** The capitalized cost of each `expenses` row, as SQL (a correlated sum of its assets not archived; 0 without). */
export const capitalizedSql = sql<string>`(select coalesce(sum(${assets.cost}), 0) from ${assets} where ${assets.expenseId} = ${expenses.id} and ${assets.archivedAt} is null)`

/** Its capitalized cost in cents; `except`: leave that asset out (it is the one being changed). */
export async function capitalizedCents(db: DbOrTx, expenseId: string, except?: string) {
  const [r] = await db.select({ sum: sql<string>`coalesce(sum(${assets.cost}), 0)::text` }).from(assets)
    .where(and(eq(assets.expenseId, expenseId), isNull(assets.archivedAt), except ? ne(assets.id, except) : undefined))
  return toCents(r!.sum)
}

/** The assets made from an expense that are not archived, by inventory number (id, number and name only). */
export function assetsOfExpense(db: DbOrTx, expenseId: string) {
  return db.select({ id: assets.id, inventoryNumber: assets.inventoryNumber, name: assets.name }).from(assets)
    .where(and(eq(assets.expenseId, expenseId), isNull(assets.archivedAt))).orderBy(asc(assets.inventoryNumber), asc(assets.id))
}

/**
 * An asset of `expenseId` costing `cost` (decimal string) is about to count again or for more (an edit of its cost, a
 * restore): the expense row is held `FOR UPDATE` and must still allow it — not archived (409 expense_archived), without
 * a project (409 expense_has_project), complete, and its other assets plus this one within its cost (409
 * asset_cost_exceeds_expense with what is `available`).
 */
export async function assertAssetFitsExpense(tx: Tx, expenseId: string, assetId: string, cost: string) {
  const [e] = await tx.select({ cost: expenses.cost, archivedAt: expenses.archivedAt, projectId: expenses.projectId }).from(expenses).where(eq(expenses.id, expenseId)).for('update')
  if (!e) return
  if (e.archivedAt) fail(409, 'expense_archived')
  if (e.projectId) fail(409, 'expense_has_project')
  const available = e.cost === null ? 0n : toCents(e.cost) - await capitalizedCents(tx, expenseId, assetId)
  if (toCents(cost) > available) fail(409, 'asset_cost_exceeds_expense', { available: fromCents(available > 0n ? available : 0n) })
}
