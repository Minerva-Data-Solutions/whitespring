// Capacity forecast (v0.19.0, capacity 03–04): per person and week, available hours (schedule − holidays − absences)
// against committed ones (planned blocks + what is left of assigned tasks' estimates, spread until their due date by
// each day's availability). Hours only, for the whole internal team; work the reader cannot see counts without being
// named. Unknown is never zero: without a schedule the week is `unknown`. Not attendance: nothing reads worked hours
// against the schedule.
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { absences, holidays, plannedBlocks, projects, tasks, timeEntries, user, workSchedules } from '../../database/schema'
import { addDays, fromZoned, mondayOf, secondsByLocalDay, toZoned } from '../../../shared/utils/tz'
import type { Actor } from '../access/actor'
import { visibleTaskIds } from '../access/scope'
import { fail } from '../errors'
import { getSettings } from '../settings'
import { activePeople, requireInternal } from '../access/actor'

export type WeekState = 'unknown' | 'unavailable' | 'free' | 'full' | 'over'
export const FULL_AT = 0.85
const OPEN = ['pending', 'ready', 'in_progress', 'blocked', 'in_review'] as const
const MAX_SPREAD_DAYS = 366

// ---- pure ------------------------------------------------------------------------------------------------------

export interface ScheduleRow { userId: string | null, validFrom: string, minutes: number[] }
export interface AbsenceRow { userId: string, startsOn: string, endsOn: string, minutesPerDay: number | null }

const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7

/** A person's scheduled minutes on a day: their latest row on or before it, else the company's; null = unknown. */
export function scheduledMinutes(date: string, own: ScheduleRow[], company: ScheduleRow[]) {
  const pick = (rows: ScheduleRow[]) => rows.filter(r => r.validFrom <= date).sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]
  const row = pick(own) ?? pick(company)
  return row ? row.minutes[weekday(date)]! : null
}

/** Available minutes on a day: 0 on a holiday; minus the largest absence of that day (never below 0); null = unknown. */
export function availableMinutes(date: string, own: ScheduleRow[], company: ScheduleRow[], holidayDates: Set<string>, mine: AbsenceRow[]) {
  const scheduled = scheduledMinutes(date, own, company)
  if (scheduled == null) return null
  if (holidayDates.has(date)) return 0
  const off = mine.filter(a => a.startsOn <= date && a.endsOn >= date).map(a => a.minutesPerDay ?? 1440)
  return Math.max(0, scheduled - Math.max(0, ...off))
}

/**
 * Spreads `seconds` over `days` in proportion to each day's availability (unknown = 0). With nothing available, it
 * all goes to `fallback`. Whole seconds; the rounding remainder goes to the last day that gets any.
 */
export function spread(seconds: number, days: string[], available: (d: string) => number | null, fallback: string) {
  const out = new Map<string, number>()
  if (seconds <= 0) return out
  const weights = days.map(d => ({ d, w: Math.max(0, available(d) ?? 0) }))
  const total = weights.reduce((n, x) => n + x.w, 0)
  if (!total) {
    out.set(fallback, seconds)
    return out
  }
  let given = 0
  let last = ''
  for (const { d, w } of weights) {
    if (!w) continue
    const s = Math.floor(seconds * w / total)
    out.set(d, s)
    given += s
    last = d
  }
  out.set(last, out.get(last)! + seconds - given)
  return out
}

/** The days an open task's remaining estimate goes to (and the fallback): tomorrow → due; overdue, the rest of this week. */
export function spreadDays(today: string, due: string) {
  if (due < today) {
    const sunday = addDays(mondayOf(today), 6)
    const days: string[] = []
    for (let d = today; d <= sunday; d = addDays(d, 1)) days.push(d)
    return { days, fallback: today }
  }
  const days: string[] = []
  for (let d = addDays(today, 1); d <= due && days.length < MAX_SPREAD_DAYS; d = addDays(d, 1)) days.push(d)
  return { days, fallback: due }
}

export function weekState(availableSeconds: number | null, committedSeconds: number): { state: WeekState, overSeconds: number } {
  if (availableSeconds == null) return { state: 'unknown', overSeconds: 0 }
  if (availableSeconds === 0) return { state: committedSeconds > 0 ? 'over' : 'unavailable', overSeconds: committedSeconds }
  if (committedSeconds > availableSeconds) return { state: 'over', overSeconds: committedSeconds - availableSeconds }
  return { state: committedSeconds >= availableSeconds * FULL_AT ? 'full' : 'free', overSeconds: 0 }
}

// ---- reading ---------------------------------------------------------------------------------------------------

interface DayItem { taskId: string, seconds: number }

/** Everything the forecast needs for [from, to) and the dates its estimates may reach. */
async function loadForecast(actor: Actor, from: string, to: string, now: Date, onlyUser?: string) {
  requireInternal(actor)
  const db = getDb()
  const { timezone } = await getSettings(db)
  const today = toZoned(now, timezone).date
  const people = await db.select({ id: user.id, name: user.name }).from(user)
    .where(and(activePeople(), onlyUser ? eq(user.id, onlyUser) : undefined))
    .orderBy(asc(user.name))
  const ids = people.map(p => p.id)
  if (!ids.length) return { timezone, today, people, schedules: [], holidaySet: new Set<string>(), absenceRows: [], blocks: [], open: [], logged: new Map<string, number>(), futureBlocks: new Map<string, number>(), visible: new Set<string>() }
  const [schedules, holidayRows, absenceRows, blocks, open, visibleRows] = await Promise.all([
    db.select({ userId: workSchedules.userId, validFrom: workSchedules.validFrom, minutes: workSchedules.minutes }).from(workSchedules)
      .where(or(isNull(workSchedules.userId), inArray(workSchedules.userId, ids))),
    db.select({ date: holidays.date }).from(holidays),
    db.select({ userId: absences.userId, startsOn: absences.startsOn, endsOn: absences.endsOn, minutesPerDay: absences.minutesPerDay }).from(absences)
      .where(inArray(absences.userId, ids)),
    db.select({ id: plannedBlocks.id, userId: plannedBlocks.userId, taskId: plannedBlocks.taskId, startsAt: plannedBlocks.startsAt, endsAt: plannedBlocks.endsAt }).from(plannedBlocks)
      .where(and(inArray(plannedBlocks.userId, ids), lt(plannedBlocks.startsAt, fromZoned(to, 0, timezone)), gt(plannedBlocks.endsAt, fromZoned(from, 0, timezone)))),
    // Open tasks assigned to these people, in projects that are still going.
    db.select({ id: tasks.id, assigneeId: tasks.assigneeId, estimateMinutes: tasks.estimateMinutes, dueDate: tasks.dueDate }).from(tasks)
      .innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(inArray(tasks.assigneeId, ids), inArray(tasks.status, [...OPEN]), notInArray(projects.status, ['completed', 'archived']))),
    db.execute<{ id: string }>(sql`${visibleTaskIds(actor)}`),
  ])
  const openIds = open.map(t => t.id)
  const [loggedRows, futureRows] = openIds.length
    ? await Promise.all([
      db.select({ taskId: timeEntries.taskId, s: sql<number>`coalesce(sum(extract(epoch from (coalesce(${timeEntries.endedAt}, now()) - ${timeEntries.startedAt}))), 0)::float` })
        .from(timeEntries).where(inArray(timeEntries.taskId, openIds)).groupBy(timeEntries.taskId),
      db.select({ taskId: plannedBlocks.taskId, s: sql<number>`coalesce(sum(extract(epoch from (${plannedBlocks.endsAt} - greatest(${plannedBlocks.startsAt}, ${now.toISOString()}::timestamptz)))), 0)::float` })
        .from(plannedBlocks).where(and(inArray(plannedBlocks.taskId, openIds), isNotNull(plannedBlocks.taskId), gt(plannedBlocks.endsAt, now))).groupBy(plannedBlocks.taskId),
    ])
    : [[], []]
  return {
    timezone, today, people, schedules, holidaySet: new Set(holidayRows.map(h => h.date)), absenceRows, blocks, open,
    logged: new Map(loggedRows.map(r => [r.taskId, r.s])), futureBlocks: new Map(futureRows.map(r => [r.taskId!, r.s])),
    visible: new Set(visibleRows.rows.map(r => r.id)),
  }
}
type Loaded = Awaited<ReturnType<typeof loadForecast>>

/** Per person, per day in [from, to): available minutes, block items and estimate items. */
function compute(d: Loaded, from: string, to: string) {
  const company = d.schedules.filter(s => s.userId == null)
  return d.people.map((p) => {
    const own = d.schedules.filter(s => s.userId === p.id)
    const mine = d.absenceRows.filter(a => a.userId === p.id)
    const available = (date: string) => availableMinutes(date, own, company, d.holidaySet, mine)
    const days = new Map<string, { blocks: DayItem[], estimates: DayItem[] }>()
    const day = (date: string) => days.get(date) ?? days.set(date, { blocks: [], estimates: [] }).get(date)!
    for (const b of d.blocks.filter(x => x.userId === p.id)) {
      for (const [date, s] of secondsByLocalDay([{ startedAt: b.startsAt, endedAt: b.endsAt }], from, to, d.timezone)) day(date).blocks.push({ taskId: b.taskId ?? '', seconds: Math.round(s) })
    }
    let noDue = 0
    let noEstimate = 0
    for (const t of d.open.filter(x => x.assigneeId === p.id)) {
      // Counted only when the reader sees the task: a count would tell that hidden (e.g. personal) work exists.
      if (!t.dueDate) { if (d.visible.has(t.id)) noDue++; continue }
      if (t.estimateMinutes == null) { if (d.visible.has(t.id)) noEstimate++; continue }
      // What is left: the estimate minus what was worked and what is already planned ahead (never counted twice).
      const left = Math.max(0, Math.round(t.estimateMinutes * 60 - (d.logged.get(t.id) ?? 0) - (d.futureBlocks.get(t.id) ?? 0)))
      const { days: over, fallback } = spreadDays(d.today, t.dueDate)
      for (const [date, s] of spread(left, over, available, fallback)) {
        if (date >= from && date < to && s > 0) day(date).estimates.push({ taskId: t.id, seconds: s })
      }
    }
    return { userId: p.id, name: p.name, available, days, noDue, noEstimate }
  })
}

export const sum = (items: DayItem[]) => items.reduce((n, x) => n + x.seconds, 0)

/** GET /capacity: `weeks` weeks (4–8) from the Monday of `from` (default this week). */
export async function capacity(actor: Actor, f: { weeks?: number, from?: string } = {}, now = new Date()) {
  const weeks = Math.min(8, Math.max(4, f.weeks ?? 6))
  const { timezone } = await getSettings()
  const start = mondayOf(f.from ?? toZoned(now, timezone).date)
  const end = addDays(start, weeks * 7)
  const d = await loadForecast(actor, start, end, now)
  const starts = Array.from({ length: weeks }, (_, i) => addDays(start, i * 7))
  return {
    weeks: starts,
    people: compute(d, start, end).map(p => ({
      userId: p.userId, name: p.name, noDue: p.noDue, noEstimate: p.noEstimate,
      weeks: starts.map((w) => {
        let available: number | null = 0
        let blocks = 0
        let estimates = 0
        for (let i = 0; i < 7; i++) {
          const date = addDays(w, i)
          const a = p.available(date)
          available = a == null || available == null ? null : available + a * 60
          const x = p.days.get(date)
          blocks += x ? sum(x.blocks) : 0
          estimates += x ? sum(x.estimates) : 0
        }
        const committed = blocks + estimates
        return { weekStart: w, availableSeconds: available, committedSeconds: committed, blockSeconds: blocks, estimateSeconds: estimates, ...weekState(available, committed) }
      }),
    })),
  }
}

/** GET /capacity/{userId}?week=: the days of one person's week, naming only the tasks the reader can see. */
export async function capacityWeek(actor: Actor, userId: string, week: string, now = new Date()) {
  const start = mondayOf(week)
  const end = addDays(start, 7)
  const d = await loadForecast(actor, start, end, now, userId)
  const p = compute(d, start, end)[0]
  if (!p) fail(404, 'not_found')
  const names = new Map<string, { taskTitle: string, projectName: string }>()
  const shown = [...new Set([...p!.days.values()].flatMap(x => [...x.blocks, ...x.estimates].map(i => i.taskId)).filter(id => id && d.visible.has(id)))]
  if (shown.length) {
    for (const r of await getDb().select({ id: tasks.id, title: tasks.title, project: projects.name }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(inArray(tasks.id, shown))) {
      names.set(r.id, { taskTitle: r.title, projectName: r.project })
    }
  }
  const items = (list: DayItem[]) => {
    const grouped = new Map<string, number>()
    for (const i of list) {
      const k = names.has(i.taskId) ? i.taskId : ''
      grouped.set(k, (grouped.get(k) ?? 0) + i.seconds)
    }
    return [...grouped].map(([k, seconds]) => (k ? { taskId: k, ...names.get(k)!, seconds } : { seconds }))
  }
  const company = d.schedules.filter(s => s.userId == null)
  const own = d.schedules.filter(s => s.userId === userId)
  const holidayNames = new Map((await getDb().select({ date: holidays.date, name: holidays.name }).from(holidays)).map(h => [h.date, h.name]))
  return {
    userId, name: p!.name, weekStart: start,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i)
      const x = p!.days.get(date) ?? { blocks: [], estimates: [] }
      const scheduled = scheduledMinutes(date, own, company)
      const available = p!.available(date)
      return {
        date, scheduledSeconds: scheduled == null ? null : scheduled * 60, availableSeconds: available == null ? null : available * 60,
        holiday: holidayNames.get(date) ?? null,
        absent: d.absenceRows.some(a => a.userId === userId && a.startsOn <= date && a.endsOn >= date),
        blocks: items(x.blocks), estimates: items(x.estimates),
      }
    }),
  }
}

/**
 * Everyone's day (Today › «L'equip avui», v0.31.0): planned seconds of blocks that day and what each person has
 * available (schedule − holidays − absences; null = no schedule: unknown, never 0). Counted the same way as the
 * capacity view; no task is named.
 */
export async function capacityDay(actor: Actor, now = new Date()) {
  const db = getDb()
  const { timezone } = await getSettings(db)
  const date = toZoned(now, timezone).date
  const d = await loadForecast(actor, date, addDays(date, 1), now)
  return {
    date,
    people: compute(d, date, addDays(date, 1)).map((p) => {
      const x = p.days.get(date)
      return {
        userId: p.userId, name: p.name,
        plannedSeconds: x ? sum(x.blocks) : 0,
        availableSeconds: (a => (a == null ? null : a * 60))(p.available(date)),
        absent: d.absenceRows.some(a => a.userId === p.userId && a.startsOn <= date && a.endsOn >= date),
        holiday: d.holidaySet.has(date),
      }
    }),
  }
}
