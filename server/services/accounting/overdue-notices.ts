// Overdue invoice notices (accounting-invoicing OR-6, accounting 09). From 08:00 local time on the day after an issued
// invoice's due date, while something is still pending: every active person with the accounting flag hears it, once
// per invoice. Only the invoice number in the title, never amounts or the client.
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { internalMemberships, user } from '../../database/schema'
import { toZoned } from '../../../shared/utils/tz'
import { notify } from '../notifications'
import { getSettings } from '../settings'
import { overdueInvoices } from './payments'

const MORNING = 8 * 60

/** The day (installation time zone) once it is 08:00 or later there; null before. */
export async function morningOf(db: DbOrTx, now: Date) {
  const { timezone } = await getSettings(db)
  const local = toZoned(now, timezone)
  return local.minutes < MORNING ? null : local.date
}

/** Who hears accounting notices: active people (not agents) with the accounting flag. */
export function accountingPeople(db: DbOrTx) {
  return db.select({ id: user.id }).from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(and(eq(user.kind, 'person'), inArray(user.role, ['admin', 'member']), eq(internalMemberships.canManageAccounting, true), or(isNull(user.banned), eq(user.banned, false))))
}

/** Run by the scheduler. Returns how many notices were created. */
export async function runInvoiceOverdueNotices(now = new Date()) {
  const db = getDb()
  const day = await morningOf(db, now)
  if (!day) return 0
  const due = await overdueInvoices(db, day)
  if (!due.length) return 0
  const people = await accountingPeople(db)
  let created = 0
  for (const inv of due) {
    for (const p of people) {
      if (await notify(db, { userId: p.id, kind: 'invoice_overdue', title: inv.number!, resourceType: 'invoice', resourceId: inv.id, path: `/accounting/invoices/${inv.id}`, dedupeKey: `invoice-overdue:${inv.id}` })) created++
    }
  }
  return created
}
