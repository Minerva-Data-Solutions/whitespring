// Period summaries (v0.11.0, quick-list-goals 08): how a week or a month went. Two separate summaries that never mix —
// the company one (company goals and their outcome, for the whole internal team) and the personal one (my goals and my
// quick list: done, missed repetitions, still waiting for a decision). Computed when read; nothing is stored, and
// nothing of what was deleted is counted (deleting is for real). On Today, the Monday after a week and the 1st after a
// month, until closed (remembered per person and period).
import { and, eq, isNull, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { goals, quickItems, summaryDismissals, GOAL_PERIODS } from '../../database/schema'
import { addDays } from '../../../shared/utils/tz'
import { type Actor } from '../access/actor'
import { fail } from '../errors'
import { localNow } from '../pipeline/next-steps'
import { DECIDE_AFTER_DAYS } from '../quick-list/items'
import { goalVisible, periodEnd, periodStartOf, views } from './goals'

type Period = typeof GOAL_PERIODS[number]
type Scope = 'company' | 'personal'

function counts(list: { state: string, outcome: string | null }[]) {
  const c = { achieved: 0, partial: 0, missed: 0, dropped: 0, toClose: 0, open: 0 }
  for (const g of list) {
    if (g.state === 'closed') c[g.outcome as 'achieved' | 'partial' | 'missed' | 'dropped']++
    else if (g.state === 'to_close') c.toClose++
    else c.open++
  }
  return c
}

/** One summary: the goals of that period in that scope (mine only, for personal) and, for personal, my quick list. */
export async function getSummary(actor: Actor, q: { period: Period, start: string, scope: Scope }, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  if (q.scope === 'personal' && actor.kind !== 'person') fail(403, 'agent_not_allowed')
  const { date: today } = await localNow(now)
  const startsOn = periodStartOf(q.period, q.start)
  const endsOn = periodEnd(q.period, startsOn)
  const db = getDb()
  const rows = await db.select().from(goals).where(and(
    goalVisible(actor), eq(goals.scope, q.scope), eq(goals.period, q.period), eq(goals.startsOn, startsOn), isNull(goals.archivedAt),
    q.scope === 'personal' ? eq(goals.ownerId, actor.userId) : undefined,
  )).orderBy(goals.createdAt)
  const list = await views(db, actor, rows, today)
  let items: { done: number, missed: number, waiting: number } | null = null
  if (q.scope === 'personal') {
    const on = sql<string>`coalesce(${quickItems.occurrenceOn}, ${quickItems.day})`
    const [r] = await db.select({
      done: sql<number>`count(*) filter (where ${quickItems.status} = 'done' and ${quickItems.doneOn} between ${startsOn} and ${endsOn})::int`,
      missed: sql<number>`count(*) filter (where ${quickItems.status} = 'missed' and ${on} between ${startsOn} and ${endsOn})::int`,
      waiting: sql<number>`count(*) filter (where ${quickItems.status} = 'open' and ${quickItems.seriesId} is null and ${quickItems.day} <= ${addDays(today, -DECIDE_AFTER_DAYS)})::int`,
    }).from(quickItems).where(eq(quickItems.ownerId, actor.userId))
    items = r!
  }
  const [d] = await db.select({ x: summaryDismissals.userId }).from(summaryDismissals)
    .where(and(eq(summaryDismissals.userId, actor.userId), eq(summaryDismissals.period, q.period), eq(summaryDismissals.startsOn, startsOn)))
  return { period: q.period, startsOn, endsOn, scope: q.scope, goals: list, counts: counts(list), items, dismissed: !!d }
}

/**
 * The summaries Today shows: on a Monday, last week's; on the 1st, last month's — company and (for a person) personal —
 * unless closed already. Empty summaries (no goals and, for personal, nothing done or missed) are left out.
 */
export async function dueSummaries(actor: Actor, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const { date: today } = await localNow(now)
  const due: { period: Period, start: string }[] = []
  if (periodStartOf('week', today) === today) due.push({ period: 'week', start: addDays(today, -7) })
  if (periodStartOf('month', today) === today) due.push({ period: 'month', start: periodStartOf('month', addDays(today, -1)) })
  const out = []
  for (const d of due) {
    const company = await getSummary(actor, { ...d, scope: 'company' }, now)
    if (company.dismissed) continue
    const personal = actor.kind === 'person' ? await getSummary(actor, { ...d, scope: 'personal' }, now) : null
    const empty = !company.goals.length && (!personal || (!personal.goals.length && !personal.items!.done && !personal.items!.missed))
    if (!empty) out.push({ period: d.period, startsOn: company.startsOn, endsOn: company.endsOn, company: { counts: company.counts, goals: company.goals.length }, personal: personal ? { counts: personal.counts, goals: personal.goals.length, items: personal.items! } : null })
  }
  return out
}

/** Close a summary card on Today for me (that period). */
export async function dismissSummary(actor: Actor, q: { period: Period, start: string }) {
  if (actor.role === 'client') fail(403, 'forbidden')
  await getDb().insert(summaryDismissals).values({ userId: actor.userId, period: q.period, startsOn: periodStartOf(q.period, q.start) }).onConflictDoNothing()
  return { ok: true as const }
}
