// Goal notices (v0.11.0, quick-list-goals 06). The quick list never notifies. A goal whose period is over and is still
// open is «to close»: its owner hears it once, from 08:00 the next morning. Closing a company goal tells the rest of
// the internal team once (people only; never the one who closed it). In the app and, per preferences, by email.
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { goals, user } from '../../database/schema'
import ca from '../../../i18n/locales/ca.json'
import { notify, recipient } from '../notifications'
import { localNow } from '../pipeline/next-steps'
import { periodEnd } from './goals'

const MORNING = 8 * 60
const OUTCOME = (ca as unknown as { goals: { outcomes: Record<string, string> } }).goals.outcomes

/** Run by the scheduler: «to close» to each owner, once per goal. */
export async function runGoalNotices(now = new Date()) {
  const db = getDb()
  const { date: today, minutes } = await localNow(now)
  if (minutes < MORNING) return 0
  const open = await db.select().from(goals).where(and(eq(goals.status, 'open'), isNull(goals.archivedAt)))
  let created = 0
  for (const g of open) {
    if (periodEnd(g.period, g.startsOn) >= today) continue
    if (!await recipient(g.ownerId)) continue
    if (await notify(db, { userId: g.ownerId, kind: 'goal_to_close', title: g.title, resourceType: 'goal', resourceId: g.id, path: `/goals/${g.id}`, dedupeKey: `to-close:${g.id}` })) created++
  }
  return created
}

/** A company goal was closed: everyone else in the internal team (people), once. */
export async function notifyGoalClosed(db: DbOrTx, closedBy: string, g: { id: string, title: string, outcome: string }) {
  const people = await db.select({ id: user.id }).from(user)
    .where(and(eq(user.kind, 'person'), inArray(user.role, ['admin', 'member']), ne(user.id, closedBy), or(isNull(user.banned), eq(user.banned, false))))
  for (const p of people) {
    await notify(db, { userId: p.id, kind: 'goal_closed', title: `${g.title} (${(OUTCOME[g.outcome] ?? g.outcome).toLowerCase()})`, resourceType: 'goal', resourceId: g.id, path: `/goals/${g.id}`, dedupeKey: `closed:${g.id}`, actorId: closedBy })
  }
}
