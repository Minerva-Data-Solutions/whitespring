// Month-close notices (v0.17.0, month-close 05). From 08:00 on the first working day (Monday–Friday) of a month, once
// per month: to each person with the finance permission, how many groups of the previous month are still to close; to
// each person with sessions to review in that month (projects of a client, company areas), how many. Never amounts.
// Proposals already tell whoever can approve them.
import { and, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { internalMemberships, projects, tasks, timeEntries, user, workAreas } from '../database/schema'
import { addDays, addMonths, toZoned } from '../../shared/utils/tz'
import { loadActor } from './access/actor'
import { computeMonth, monthBounds } from './month-close'
import { notify } from './notifications'
import { getSettings } from './settings'

const MORNING = 8 * 60

/** Monday–Friday: the first working day of the month of `date` (civil). */
export function firstWorkingDay(month: string) {
  let d = `${month}-01`
  while ([0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = addDays(d, 1)
  return d
}

/** Run by the scheduler. Returns how many notices were created. */
export async function runMonthCloseNotices(now = new Date()) {
  const db = getDb()
  const { timezone } = await getSettings(db)
  const local = toZoned(now, timezone)
  const month = local.date.slice(0, 7)
  if (local.date < firstWorkingDay(month) || (local.date === firstWorkingDay(month) && local.minutes < MORNING)) return 0
  const closing = addMonths(month, -1)
  const label = new Intl.DateTimeFormat('ca', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${closing}-01T00:00:00Z`))
  const active = or(isNull(user.banned), eq(user.banned, false))
  let created = 0

  // Groups still to close, as each finance person sees them (their visibility decides what they can close).
  const finance = await db.select({ id: user.id }).from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(and(eq(user.kind, 'person'), inArray(user.role, ['admin', 'member']), eq(internalMemberships.canViewFinance, true), active))
  for (const f of finance) {
    const actor = await loadActor(f.id)
    const open = (await computeMonth(db, actor, closing)).groups.filter(g => g.status === 'draft' && (g.canClose || g.blockers.length > 0)).length
    if (!open) continue
    if (await notify(db, { userId: f.id, kind: 'month_close_due', title: `${label} (${open})`, resourceType: 'month_close', resourceId: closing, path: `/finance?tab=close&month=${closing}`, dedupeKey: `month-close-due:${closing}` })) created++
  }

  // Sessions to review in that month, on projects that are invoiced (a client, a company area).
  const b = monthBounds(closing, timezone)
  const review = await db.select({ userId: timeEntries.userId, n: sql<number>`count(*)::int` }).from(timeEntries)
    .innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(projects, eq(projects.id, tasks.projectId)).innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .innerJoin(user, eq(user.id, timeEntries.userId))
    .where(and(eq(timeEntries.needsReview, true), isNotNull(timeEntries.endedAt), isNotNull(projects.clientId), eq(workAreas.kind, 'business'),
      gte(timeEntries.startedAt, b.from), lt(timeEntries.startedAt, b.to), eq(user.kind, 'person'), active))
    .groupBy(timeEntries.userId)
  for (const r of review) {
    if (await notify(db, { userId: r.userId, kind: 'month_close_review', title: `${label} (${r.n})`, resourceType: 'month_close', resourceId: closing, path: '/time', dedupeKey: `month-close-review:${closing}` })) created++
  }
  return created
}
