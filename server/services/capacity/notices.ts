// Capacity notices (v0.19.0, capacity 04): when one of a person's weeks in the next six becomes «over» (committed >
// available), that person hears it once per week. Run by the scheduler; hours only.
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { getDb } from '../../database'
import { user } from '../../database/schema'
import { loadActor } from '../access/actor'
import { notify } from '../notifications'
import { capacity } from './forecast'
import { formatDuration } from '../../../shared/utils/tz'

/** Returns how many notices were created. */
export async function runCapacityNotices(now = new Date()) {
  const db = getDb()
  // Read as an admin of the installation would: the counts are hours only, and each person only hears of their own.
  const [reader] = await db.select({ id: user.id }).from(user)
    .where(and(eq(user.role, 'admin'), eq(user.kind, 'person'), or(isNull(user.banned), eq(user.banned, false)))).limit(1)
  if (!reader) return 0
  const c = await capacity(await loadActor(reader.id), { weeks: 6 }, now)
  const people = new Set((await db.select({ id: user.id }).from(user).where(inArray(user.id, c.people.map(p => p.userId)))).map(u => u.id))
  let created = 0
  for (const p of c.people.filter(x => people.has(x.userId))) {
    for (const w of p.weeks.filter(x => x.state === 'over')) {
      const label = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${w.weekStart}T00:00:00Z`))
      if (await notify(db, { userId: p.userId, kind: 'capacity_overload', title: `setmana del ${label}: +${formatDuration(w.overSeconds)}`, resourceType: 'week', resourceId: w.weekStart, path: '/planning?view=capacity', dedupeKey: `capacity:${w.weekStart}` })) created++
    }
  }
  return created
}
