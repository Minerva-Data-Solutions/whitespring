// Plan the week (agents-actius 04): suggested blocks for a person's open tasks, computed deterministically — earliest
// due date first, then priority; around existing blocks; Monday to Friday 9:00–17:00 in the installation time zone;
// at most 8 h planned per day; never in the past; never on the busy time of the person's connected calendar. It writes nothing: the agent (or person) creates the blocks it
// keeps with POST /planned-blocks. Busy time of others' blocks is used, never named.
import { and, eq, gt, inArray, isNotNull, lt, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { plannedBlocks, projects, tasks, timeEntries } from '../../database/schema'
import { addDays, fromZoned } from '../../../shared/utils/tz'
import type { Actor } from '../access/actor'
import { visibleProjectIds } from '../access/scope'
import { fail } from '../errors'
import { busyIntervals } from '../calendar-sync/busy'
import { PRIORITY_RANK, targetPerson, weekRange } from './common'

const DAY_START = 9 * 60
const DAY_END = 17 * 60
const DAY_CAP = 8 * 60
const STEP = 30 // minutes: slot grid and smallest block
const CHUNK = 120 // longest suggested block
const DEFAULT_MINUTES = 60 // tasks without an estimate

interface Interval { start: number, end: number } // epoch ms

export async function planWeek(actor: Actor, q: { userId?: string, week?: string }, now = new Date()) {
  if (actor.role === 'client') fail(403, 'forbidden')
  const db = getDb()
  const userId = await targetPerson(actor, q.userId)
  const w = await weekRange(q.week)
  const open = await db.select({
    id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate, estimateMinutes: tasks.estimateMinutes,
    projectId: tasks.projectId, projectName: projects.name,
  }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId))
    .where(and(sql`${tasks.projectId} in (${visibleProjectIds(actor)})`, eq(tasks.assigneeId, userId), inArray(tasks.status, ['pending', 'ready', 'in_progress', 'in_review'])))
  const existing = await db.select({ taskId: plannedBlocks.taskId, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt }).from(plannedBlocks)
    .where(and(eq(plannedBlocks.userId, userId), lt(plannedBlocks.startsAt, w.to), gt(plannedBlocks.endsAt, w.from)))
  const ids = open.map(t => t.id)
  const logged = ids.length
    ? await db.select({ taskId: timeEntries.taskId, s: sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)::int` }).from(timeEntries)
      .where(and(inArray(timeEntries.taskId, ids), isNotNull(timeEntries.endedAt))).groupBy(timeEntries.taskId)
    : []
  const loggedMin = new Map(logged.map(l => [l.taskId, Math.floor(l.s / 60)]))
  const plannedMin = new Map<string, number>()
  for (const b of existing) if (b.endsAt > now) plannedMin.set(b.taskId, (plannedMin.get(b.taskId) ?? 0) + Math.round((b.endsAt.getTime() - Math.max(b.startsAt.getTime(), now.getTime())) / 60_000))

  const order = [...open].sort((a, b) => (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')
    || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.status === 'in_progress' ? -1 : 0) - (b.status === 'in_progress' ? -1 : 0)
    || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))

  // Working days of the week with their free intervals and remaining capacity.
  // Busy time of the person's connected calendar (meetings) is taken too, without counting toward the 8 h of planned work.
  const meetings: Interval[] = (await busyIntervals(userId, w.from, w.to)).map(b => ({ start: b.startsAt.getTime(), end: b.endsAt.getTime() }))
  const busy: Interval[] = [...existing.map(b => ({ start: b.startsAt.getTime(), end: b.endsAt.getTime() })), ...meetings]
  const days = [0, 1, 2, 3, 4].map((i) => {
    const date = addDays(w.monday, i)
    const start = fromZoned(date, DAY_START, w.timezone).getTime()
    const end = fromZoned(date, DAY_END, w.timezone).getTime()
    const dayFrom = fromZoned(date, 0, w.timezone).getTime()
    const dayTo = fromZoned(addDays(date, 1), 0, w.timezone).getTime()
    const planned = busy.filter(b => !meetings.includes(b)).reduce((a, b) => a + Math.max(0, Math.min(b.end, dayTo) - Math.max(b.start, dayFrom)), 0) / 60_000
    return { date, start, end, cap: Math.max(0, DAY_CAP - planned) }
  })
  const nowMs = Math.ceil(now.getTime() / (STEP * 60_000)) * STEP * 60_000

  /** Earliest free slot where `want` minutes fit whole; otherwise the largest free slot ≥ STEP of that day. */
  function slot(day: typeof days[number], want: number): Interval | null {
    const from = Math.max(day.start, nowMs)
    const taken = busy.filter(b => b.end > from && b.start < day.end).sort((a, b) => a.start - b.start)
    let cursor = from
    let best: Interval | null = null
    for (const b of [...taken, { start: day.end, end: day.end }]) {
      const gapEnd = Math.min(b.start, day.end)
      const gap = Math.floor((gapEnd - cursor) / 60_000 / STEP) * STEP
      const len = Math.min(gap, want, Math.floor(day.cap / STEP) * STEP)
      if (len >= want) return { start: cursor, end: cursor + len * 60_000 }
      if (len >= STEP && (!best || len > (best.end - best.start) / 60_000)) best = { start: cursor, end: cursor + len * 60_000 }
      cursor = Math.max(cursor, b.end)
    }
    return best
  }

  const suggestions: { taskId: string, title: string, projectId: string, projectName: string, startsAt: Date, endsAt: Date, minutes: number, afterDue: boolean }[] = []
  const unplaced: { taskId: string, title: string, minutes: number, reason: 'no_capacity' }[] = []
  const skipped: { taskId: string, title: string, reason: 'already_planned' | 'estimate_used' }[] = []
  for (const t of order) {
    const remainingEstimate = t.estimateMinutes == null ? DEFAULT_MINUTES : t.estimateMinutes - (loggedMin.get(t.id) ?? 0)
    if (remainingEstimate <= 0) { skipped.push({ taskId: t.id, title: t.title, reason: 'estimate_used' }); continue }
    let need = Math.ceil((remainingEstimate - (plannedMin.get(t.id) ?? 0)) / STEP) * STEP
    if (need <= 0) { skipped.push({ taskId: t.id, title: t.title, reason: 'already_planned' }); continue }
    for (const day of days) {
      while (need > 0 && day.cap >= STEP) {
        const s = slot(day, Math.min(need, CHUNK))
        if (!s) break
        const minutes = (s.end - s.start) / 60_000
        busy.push(s)
        day.cap -= minutes
        need -= minutes
        suggestions.push({ taskId: t.id, title: t.title, projectId: t.projectId, projectName: t.projectName, startsAt: new Date(s.start), endsAt: new Date(s.end), minutes, afterDue: !!t.dueDate && day.date > t.dueDate })
      }
      if (need <= 0) break
    }
    if (need > 0) unplaced.push({ taskId: t.id, title: t.title, minutes: need, reason: 'no_capacity' })
  }
  suggestions.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.taskId.localeCompare(b.taskId))
  return {
    userId, week: w.week, from: w.from, to: w.to, timezone: w.timezone,
    rules: { workday: '09:00-17:00', weekdays: 'Mon-Fri', maxMinutesPerDay: DAY_CAP, blockMinutes: { min: STEP, max: CHUNK }, noEstimateMinutes: DEFAULT_MINUTES },
    suggestions, unplaced, skipped,
    next: 'Create the blocks you keep with createBlock (taskId, startsAt, endsAt, userId).',
  }
}
