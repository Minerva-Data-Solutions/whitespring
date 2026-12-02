// Overdue expense notices (accounting-expenses OR-3, accounting 11): from 08:00 local time on the day after a recorded,
// active expense's due date, while it is unpaid, every active person with the accounting flag hears it once per
// expense (by push too unless they turned it off). The title is the supplier's name or the concept, never amounts.
import { and, asc, eq, isNull } from 'drizzle-orm'
import { getDb } from '../../database'
import { expenseCategories, expenses, suppliers } from '../../database/schema'
import { notify } from '../notifications'
import { overdueOn } from './expenses'
import { accountingPeople, morningOf } from './overdue-notices'

/** Run by the scheduler. Returns how many notices were created. */
export async function runExpenseOverdueNotices(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return 0
  const due = await db.select({ id: expenses.id, supplier: suppliers.name, description: expenses.description, category: expenseCategories.name })
    .from(expenses).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(eq(expenses.status, 'recorded'), isNull(expenses.archivedAt), overdueOn(day))).orderBy(asc(expenses.dueDate), asc(expenses.id))
  if (!due.length) return 0
  const people = await accountingPeople(db)
  let created = 0
  for (const e of due) {
    const title = e.supplier ?? e.description ?? e.category
    for (const p of people) {
      if (await notify(db, { userId: p.id, kind: 'expense_payable_overdue', title, resourceType: 'expense', resourceId: e.id, path: `/accounting/expenses/${e.id}`, dedupeKey: `expense-overdue:${e.id}` })) created++
    }
  }
  return created
}
