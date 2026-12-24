// Accounting notices (accounting-invoicing OR-6, accounting 09; accounting-expenses OR-3 and OR-6, accounting 11): every
// active person with the accounting flag hears each one once (its dedupe key), by push too unless they turned it off.
// The overdue runners start at 08:00 local time on the day after the due date, while something is still pending:
//   invoices  issued and not fully paid; the title is the invoice number only, never amounts or the client.
//   expenses  recorded, active and unpaid; the title is the supplier's name or the concept, never amounts.
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { expenseCategories, expenses, internalMemberships, suppliers, user } from '../../database/schema'
import { toZoned } from '../../../shared/utils/tz'
import { notify, type NotifyInput } from '../notifications'
import { getSettings } from '../settings'
import { overdueOn } from './expenses'
import { overdueInvoices } from './payments'

const MORNING = 8 * 60

/** The day (installation time zone) once it is 08:00 or later there; null before. */
export async function morningOf(db: DbOrTx, now: Date) {
  const { timezone } = await getSettings(db)
  const local = toZoned(now, timezone)
  return local.minutes < MORNING ? null : local.date
}

/** Existing notices target people. Recurring sales also reach agents with the same permission. */
function accountingRecipients(db: DbOrTx, includeAgents: boolean) {
  return db.select({ id: user.id }).from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(and(includeAgents ? undefined : eq(user.kind, 'person'), inArray(user.role, ['admin', 'member']), eq(internalMemberships.canManageAccounting, true), or(isNull(user.banned), eq(user.banned, false))))
}

/** A team notice: accounting never writes to clients through here. */
export type AccountingNotice = Omit<Extract<NotifyInput, { projectId?: never }>, 'userId'>

/** Tell every accounting person each notice, in order. Returns how many notices were created (repeats are not). */
export async function notifyAccounting(db: DbOrTx, notices: AccountingNotice[], { includeAgents = false } = {}) {
  if (!notices.length) return 0
  const people = await accountingRecipients(db, includeAgents)
  let created = 0
  for (const n of notices) {
    for (const p of people) {
      if (await notify(db, { ...n, userId: p.id })) created++
    }
  }
  return created
}

/** Run by the scheduler. Returns how many notices were created. */
export async function runInvoiceOverdueNotices(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return 0
  const due = await overdueInvoices(db, day)
  return notifyAccounting(db, due.map((inv): AccountingNotice => ({
    kind: 'invoice_overdue', title: inv.number!, resourceType: 'invoice', resourceId: inv.id, path: `/accounting/invoices/${inv.id}`, dedupeKey: `invoice-overdue:${inv.id}`,
  })))
}

/** Run by the scheduler. Returns how many notices were created. */
export async function runExpenseOverdueNotices(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return 0
  const due = await db.select({ id: expenses.id, supplier: suppliers.name, description: expenses.description, category: expenseCategories.name })
    .from(expenses).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(eq(expenses.status, 'recorded'), isNull(expenses.archivedAt), overdueOn(day))).orderBy(asc(expenses.dueDate), asc(expenses.id))
  return notifyAccounting(db, due.map((e): AccountingNotice => ({
    kind: 'expense_payable_overdue', title: e.supplier ?? e.description ?? e.category, resourceType: 'expense', resourceId: e.id,
    path: `/accounting/expenses/${e.id}`, dedupeKey: `expense-overdue:${e.id}`,
  })))
}
