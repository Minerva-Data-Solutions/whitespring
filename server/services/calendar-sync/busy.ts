// Busy time for planning (calendari-real 02): intervals only, never a title. Whoever can plan a person (any internal
// actor) sees their busy time, as they already see their planned load; clients never.
import { and, asc, eq, gt, lt } from 'drizzle-orm'
import { getDb } from '../../database'
import { calendarBusy, calendarConnections } from '../../database/schema'
import { requireInternalUser, type Actor } from '../access/actor'
import { fail } from '../errors'

const MAX_RANGE_MS = 42 * 86_400_000

export async function listBusy(actor: Actor, q: { userId?: string, from: Date, to: Date }) {
  if (actor.role === 'client') fail(403, 'forbidden')
  if (!(q.to > q.from) || q.to.getTime() - q.from.getTime() > MAX_RANGE_MS) fail(400, 'invalid_interval')
  const db = getDb()
  const userId = q.userId ?? actor.userId
  if (userId !== actor.userId) await requireInternalUser(db, userId, { personOnly: true })
  return db.select({ startsAt: calendarBusy.startsAt, endsAt: calendarBusy.endsAt, tentative: calendarBusy.tentative })
    .from(calendarBusy).innerJoin(calendarConnections, eq(calendarConnections.id, calendarBusy.connectionId))
    .where(and(eq(calendarConnections.userId, userId), lt(calendarBusy.startsAt, q.to), gt(calendarBusy.endsAt, q.from)))
    .orderBy(asc(calendarBusy.startsAt))
}

/** Whether [start, end) overlaps the person's busy time (used to warn when planning, and by the assistant tools). */
export async function overlapsBusy(userId: string, start: Date, end: Date) {
  const [hit] = await getDb().select({ id: calendarBusy.id }).from(calendarBusy)
    .innerJoin(calendarConnections, eq(calendarConnections.id, calendarBusy.connectionId))
    .where(and(eq(calendarConnections.userId, userId), lt(calendarBusy.startsAt, end), gt(calendarBusy.endsAt, start))).limit(1)
  return !!hit
}

export async function busyIntervals(userId: string, from: Date, to: Date) {
  return getDb().select({ startsAt: calendarBusy.startsAt, endsAt: calendarBusy.endsAt }).from(calendarBusy)
    .innerJoin(calendarConnections, eq(calendarConnections.id, calendarBusy.connectionId))
    .where(and(eq(calendarConnections.userId, userId), lt(calendarBusy.startsAt, to), gt(calendarBusy.endsAt, from)))
}
