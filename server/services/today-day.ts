// Avui, el dia d'un cop d'ull (today-cockpit, v0.31.0): everything the day view shows, decided here so every client
// (the page, an agent, the assistant) reads the same. Pure rules first (tested on their own), then the loader.
import { and, eq, gt, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm'
import { addDays, fromZoned, mondayOf, toZoned } from '../../shared/utils/tz'
import { getDb } from '../database'
import { goals, plannedBlocks, projects, tasks, timeEntries } from '../database/schema'
import type { HealthSignal } from '../database/schema/health'
import type { Actor } from './access/actor'
import { projectVisible, taskLabels, visibleProjectIds } from './access/scope'
import { listBusy } from './calendar-sync/busy'
import { capacityWeek } from './capacity/forecast'
import { listRequests } from './client-requests'
import { listProposals } from './proposals'
import { listTasks, OPEN_STATUSES } from './tasks'

/** The visible span of the day when nothing falls outside it (local minutes). Working-hour ranges are FUTUR. */
export const DAY_FROM = 8 * 60
export const DAY_TO = 19 * 60
const SHOWN = 50

type Inst = Date
/** `parallel` (v0.37.0): its task can be done at the same time as other parallel tasks. */
export interface DayBlock { id: string, taskId: string | null, startsAt: Inst, endsAt: Inst, taskStatus: string | null, parallel?: boolean }
export interface Busy { startsAt: Inst, endsAt: Inst }
export interface Open { taskId: string | null, startedAt: Inst }
const ms = (d: Inst) => d.getTime()
const live = (b: DayBlock) => b.taskStatus !== 'done' && b.taskStatus !== 'cancelled'

/**
 * «Ara», in order: the running timer; a block in progress of a task not done; busy time of the calendar now; a
 * suggestion (the first task of the day list without a pending block, else the first); nothing.
 */
export function decideNow(x: { now: Inst, timer: Open | null, blocks: DayBlock[], busy: Busy[], suggestions: { id: string, pendingBlock: boolean }[] }) {
  const t = ms(x.now)
  const block = x.blocks.find(b => live(b) && ms(b.startsAt) <= t && t < ms(b.endsAt)) ?? null
  const busy = x.busy.filter(b => ms(b.startsAt) <= t && t < ms(b.endsAt)).sort((a, b) => ms(b.endsAt) - ms(a.endsAt))[0] ?? null
  const busyUntil = busy ? busy.endsAt : null
  if (x.timer) return { kind: 'running' as const, taskId: x.timer.taskId, since: x.timer.startedAt, blockId: block?.id ?? null, busyUntil }
  if (block) return { kind: 'block' as const, taskId: block.taskId, since: null, blockId: block.id, busyUntil }
  const pick = x.suggestions.find(s => !s.pendingBlock) ?? x.suggestions[0] ?? null
  if (busy) return { kind: 'busy' as const, taskId: pick?.id ?? null, since: null, blockId: null, busyUntil }
  if (pick) return { kind: 'suggest' as const, taskId: pick.id, since: null, blockId: null, busyUntil: null }
  return { kind: 'empty' as const, taskId: null, since: null, blockId: null, busyUntil: null }
}

/** The next commitment: the first start after now among pending blocks and busy time. */
export function nextCommitment(now: Inst, blocks: DayBlock[], busy: Busy[]) {
  const t = ms(now)
  const items = [
    ...blocks.filter(b => live(b) && ms(b.startsAt) > t).map(b => ({ kind: 'block' as const, startsAt: b.startsAt, endsAt: b.endsAt, blockId: b.id as string | null })),
    ...busy.filter(b => ms(b.startsAt) > t).map(b => ({ kind: 'busy' as const, startsAt: b.startsAt, endsAt: b.endsAt, blockId: null as string | null })),
  ].sort((a, b) => ms(a.startsAt) - ms(b.startsAt) || (a.kind === 'busy' ? -1 : 1))
  return items[0] ?? null
}

/** Clock time covered by pending blocks from now on, each overlap once (not the sum of durations). */
export function pendingSpanMinutes(now: Inst, blocks: DayBlock[]) {
  const t = ms(now)
  const iv = blocks.filter(b => live(b) && ms(b.endsAt) > t).map(b => [Math.max(ms(b.startsAt), t), ms(b.endsAt)] as const).sort((a, b) => a[0] - b[0])
  let total = 0
  let reach = -Infinity
  for (const [s, e] of iv) {
    total += Math.max(0, e - Math.max(s, reach))
    reach = Math.max(reach, e)
  }
  return Math.round(total / 60_000)
}

/** Conflicts of blocks not yet over (tasks not done): with busy time, and between two blocks. */
export function dayConflicts(now: Inst, blocks: DayBlock[], busy: Busy[]) {
  const act = blocks.filter(b => live(b) && ms(b.endsAt) > ms(now)).sort((a, b) => ms(a.startsAt) - ms(b.startsAt))
  const out: { kind: 'busy' | 'block', startsAt: Inst, endsAt: Inst, blockIds: string[] }[] = []
  const cut = (a: { startsAt: Inst, endsAt: Inst }, b: { startsAt: Inst, endsAt: Inst }) => {
    const s = Math.max(ms(a.startsAt), ms(b.startsAt)), e = Math.min(ms(a.endsAt), ms(b.endsAt))
    return s < e ? { startsAt: new Date(s), endsAt: new Date(e) } : null
  }
  act.forEach((a, i) => {
    for (const c of busy) { const x = cut(a, c); if (x) out.push({ kind: 'busy', ...x, blockIds: [a.id] }) }
    // Two blocks of parallel tasks may overlap (offer-to-project 05); one parallel and one not still conflict.
    for (const b of act.slice(i + 1)) { if (a.parallel && b.parallel) continue; const x = cut(a, b); if (x) out.push({ kind: 'block', ...x, blockIds: [a.id, b.id] }) }
  })
  return out.sort((a, b) => ms(a.startsAt) - ms(b.startsAt))
}

const SEVERITY_RANK = { high: 0, mid: 1, low: 2 } as const
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

/** The day's tasks by urgency: overdue → due today → by block time → no block; then priority. */
export function orderTasks<T extends { due: string | null, priority: string, blockStartsAt: Inst | null, title: string }>(list: T[]) {
  const rank = (t: T) => (t.due === 'overdue' ? 0 : t.due === 'today' ? 1 : 2)
  return [...list].sort((a, b) => rank(a) - rank(b)
    || (a.blockStartsAt ? ms(a.blockStartsAt) : Infinity) - (b.blockStartsAt ? ms(b.blockStartsAt) : Infinity)
    || (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2)
    || a.title.localeCompare(b.title))
}

/** The timeline's span: 8:00–19:00 local, widened to the hour around anything outside it. */
export function timelineSpan(date: string, tz: string, items: { startsAt: Inst, endsAt: Inst }[]) {
  const start = fromZoned(date, 0, tz)
  const end = fromZoned(addDays(date, 1), 0, tz)
  let from = DAY_FROM
  let to = DAY_TO
  for (const i of items) {
    const s = ms(i.startsAt) <= ms(start) ? 0 : toZoned(i.startsAt, tz).minutes
    const e = ms(i.endsAt) >= ms(end) ? 24 * 60 : toZoned(i.endsAt, tz).minutes || 24 * 60
    from = Math.min(from, Math.floor(s / 60) * 60)
    to = Math.max(to, Math.ceil(e / 60) * 60)
  }
  return { from: fromZoned(date, from, tz), to: to >= 24 * 60 ? end : fromZoned(date, to, tz) }
}

// ---- loader ---------------------------------------------------------------------------------------------------

/** The day view for the actor at `now` (installation zone). `base` is what the classic Today already loaded. */
export async function loadDay(actor: Actor, x: { timezone: string, now: Date, blocks: { id: string, taskId: string | null, taskTitle: string | null, projectId: string | null, projectName: string | null, startsAt: Date, endsAt: Date, version: number }[], timer: { current: { taskId: string | null, startedAt: Date } | null }, blocked: { id: string, title: string, projectName: string }[], blockedTotal: number, proposalsToApprove: number, newRequests: number, atRisk?: { items: { projectId: string, name: string, level: 'at_risk' | 'off_track', since: Date, signal: HealthSignal | null }[], total: number } }) {
  const db = getDb()
  const tz = x.timezone
  const now = x.now
  const today = toZoned(now, tz).date
  const start = fromZoned(today, 0, tz)
  const end = fromZoned(addDays(today, 1), 0, tz)
  const internal = actor.role !== 'client'
  const monday = mondayOf(today)
  const lastMonday = addDays(monday, -7)

  const blockTaskIds = [...new Set(x.blocks.map(b => b.taskId).filter((v): v is string => !!v))]
  const [statuses, sessionsRaw, busyRaw, week, dueTasks, blockTasks, proposalRows, requestRows, blockedSince, lastWeek, prepareRows] = await Promise.all([
    blockTaskIds.length ? db.select({ id: tasks.id, status: tasks.status, parallel: tasks.parallel }).from(tasks).where(inArray(tasks.id, blockTaskIds)) : [],
    db.select({ ...taskLabels(actor, timeEntries.taskId), startedAt: timeEntries.startedAt, endedAt: timeEntries.endedAt }).from(timeEntries)
      .innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).innerJoin(projects, eq(projects.id, tasks.projectId))
      .where(and(eq(timeEntries.userId, actor.userId), lt(timeEntries.startedAt, end), sql`coalesce(${timeEntries.endedAt}, now()) > ${start.toISOString()}::timestamptz`))
      .orderBy(timeEntries.startedAt),
    internal ? listBusy(actor, { from: start, to: end }) : [],
    internal ? capacityWeek(actor, actor.userId, today, now).catch(() => null) : null,
    listTasks(actor, { assigneeId: actor.userId, status: OPEN_STATUSES, dueBefore: today, limit: SHOWN }),
    blockTaskIds.length ? listTasks(actor, { ids: blockTaskIds, status: OPEN_STATUSES, limit: SHOWN }) : [],
    internal && x.proposalsToApprove ? listProposals(actor, { mine: 'to_approve', limit: 20 }) : [],
    internal && x.newRequests ? listRequests(actor, { status: ['new'], limit: 20 }) : [],
    x.blocked.length ? db.select({ id: tasks.id, at: tasks.updatedAt }).from(tasks).where(inArray(tasks.id, x.blocked.map(b => b.id))) : [],
    internal ? lastWeekNumbers(actor, fromZoned(lastMonday, 0, tz), fromZoned(monday, 0, tz)) : null,
    internal ? toPrepare(actor, today) : [],
  ])

  const status = new Map(statuses.map(s => [s.id, s.status]))
  const parallel = new Set(statuses.filter(s => s.parallel).map(s => s.id))
  const blocks: DayBlock[] = x.blocks.map(b => ({ id: b.id, taskId: b.taskId, startsAt: b.startsAt, endsAt: b.endsAt, taskStatus: b.taskId ? status.get(b.taskId) ?? null : null, parallel: !!b.taskId && parallel.has(b.taskId) }))
  const busy = busyRaw.map(b => ({ startsAt: b.startsAt, endsAt: b.endsAt, tentative: b.tentative }))
  const t = ms(now)

  // Tasks: mine, open and not blocked (blocked ones are in «Necessita atenció»), due up to today or with a block today.
  const futureRows = blockTaskIds.length || dueTasks.length
    ? await db.select({ taskId: plannedBlocks.taskId }).from(plannedBlocks)
      .where(and(eq(plannedBlocks.userId, actor.userId), gte(plannedBlocks.startsAt, end), isNotNull(plannedBlocks.taskId),
        inArray(plannedBlocks.taskId, [...new Set([...blockTaskIds, ...dueTasks.map(d => d.id)])])))
    : []
  const later = new Set(futureRows.map(r => r.taskId))
  const byId = new Map([...dueTasks, ...blockTasks].filter(tk => tk.status !== 'blocked' && tk.assigneeId === actor.userId).map(tk => [tk.id, tk]))
  const dayTasks = orderTasks([...byId.values()].map((tk) => {
    const mine = blocks.filter(b => b.taskId === tk.id).sort((a, b) => ms(a.startsAt) - ms(b.startsAt))
    const pending = mine.find(b => ms(b.endsAt) > t) ?? null
    const block = pending ?? mine[mine.length - 1] ?? null
    return {
      id: tk.id, title: tk.title, projectId: tk.projectId, projectName: tk.projectName, status: tk.status, priority: tk.priority,
      dueDate: tk.dueDate, due: !tk.dueDate ? null : tk.dueDate < today ? 'overdue' : tk.dueDate === today ? 'today' : 'later',
      blockId: block?.id ?? null, blockStartsAt: block?.startsAt ?? null, blockPast: !!block && !pending, version: tk.version,
      plannedLater: later.has(tk.id),
    }
  }))
  // «Per programar»: no pending block today and none on a later day.
  const toSchedule = dayTasks.filter(tk => !tk.plannedLater && !blocks.some(b => b.taskId === tk.id && ms(b.endsAt) > t)).map(tk => tk.id)

  const timer = x.timer.current ? { taskId: x.timer.current.taskId, startedAt: x.timer.current.startedAt } : null
  const pendingBlockOf = (id: string) => blocks.some(b => b.taskId === id && ms(b.endsAt) > t)
  const decided = decideNow({ now, timer, blocks, busy, suggestions: dayTasks.map(tk => ({ id: tk.id, pendingBlock: pendingBlockOf(tk.id) })) })
  const nx = nextCommitment(now, blocks, busy)

  const sessions = sessionsRaw.map(s => ({ taskId: s.taskId, taskTitle: s.taskTitle, startsAt: s.startedAt, endsAt: s.endedAt }))
  const registered = sessionsRaw.reduce((n, s) => n + Math.max(0, Math.min(ms(s.endedAt ?? now), ms(end)) - Math.max(ms(s.startedAt), ms(start))), 0)
  const todayDay = week?.days.find(d => d.date === today)
  const span = timelineSpan(today, tz, [...blocks, ...busy, ...sessions.map(s => ({ startsAt: s.startsAt, endsAt: s.endsAt ?? now }))])

  const since = new Map(blockedSince.map(b => [b.id, b.at]))
  const atRisk = x.atRisk ?? { items: [], total: 0 }
  type Sev = 'high' | 'mid' | 'low'
  const attention = [
    // My projects off track (high) or at risk (mid), project-health OR-5: the title is the project, `signal` the reason.
    ...atRisk.items.map(p => ({ kind: 'project_health' as const, id: p.projectId, title: p.name, projectName: null, since: p.since, severity: (p.level === 'off_track' ? 'high' : 'mid') as Sev, signal: p.signal })),
    ...proposalRows.map(p => ({ kind: 'proposal' as const, id: p.id, title: p.title, projectName: p.projectName, since: p.createdAt, severity: 'mid' as Sev, signal: null })),
    ...requestRows.map(r => ({ kind: 'request' as const, id: r.id, title: r.title, projectName: r.projectName, since: r.createdAt, severity: 'mid' as Sev, signal: null })),
    // v0.37.0: a project of mine won without preparing it, starting within 14 days (high once it has started).
    ...prepareRows.map(p => ({ kind: 'prepare_project' as const, id: p.id, title: p.name, projectName: null, since: p.createdAt, severity: (p.startDate && p.startDate <= today ? 'high' : 'mid') as Sev, signal: null })),
    ...x.blocked.map(b => ({ kind: 'blocked' as const, id: b.id, title: b.title, projectName: b.projectName, since: since.get(b.id) ?? null, severity: 'low' as Sev, signal: null })),
  ].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || (a.since ? ms(a.since) : Infinity) - (b.since ? ms(b.since) : Infinity))

  return {
    serverNow: now,
    now: decided,
    next: nx,
    hours: {
      workdayMinutes: todayDay?.availableSeconds == null ? null : Math.round(todayDay.availableSeconds / 60),
      plannedMinutes: Math.round(blocks.reduce((n, b) => n + Math.max(0, Math.min(ms(b.endsAt), ms(end)) - Math.max(ms(b.startsAt), ms(start))), 0) / 60_000),
      pendingSpanMinutes: pendingSpanMinutes(now, blocks),
      registeredMinutes: Math.round(registered / 60_000),
    },
    attention,
    attentionTotal: x.proposalsToApprove + x.newRequests + x.blockedTotal + atRisk.total + prepareRows.length,
    timeline: {
      from: span.from, to: span.to,
      blocks: x.blocks.map((b, i) => ({
        ...b, taskStatus: blocks[i]!.taskStatus,
        movable: live(blocks[i]!) && ms(b.startsAt) >= t, resizable: live(blocks[i]!) && ms(b.endsAt) > t,
      })),
      sessions, busy,
    },
    conflicts: dayConflicts(now, blocks, busy),
    tasks: dayTasks.map(({ plannedLater: _p, ...tk }) => tk),
    toSchedule,
    week: {
      days: (week?.days ?? []).slice(0, 5).map(d => ({
        date: d.date, workdayMinutes: d.availableSeconds == null ? null : Math.round(d.availableSeconds / 60),
        plannedMinutes: Math.round(d.blocks.reduce((n, i) => n + i.seconds, 0) / 60), holiday: d.holiday, absent: d.absent,
      })),
      lastWeek,
    },
  }
}

// Tasks have no completion date: done and last changed in the week, as the weekly summary counts them (INICIAL,
// agents-actius 04). A completion date would be a migration of its own.
async function lastWeekNumbers(actor: Actor, from: Date, to: Date) {
  const db = getDb()
  const [[done], [reg], [closed]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(eq(tasks.assigneeId, actor.userId), eq(tasks.status, 'done'),
      gte(tasks.updatedAt, from), lt(tasks.updatedAt, to), sql`${tasks.projectId} in (${visibleProjectIds(actor)})`)),
    db.select({ s: sql<number>`coalesce(sum(extract(epoch from (least(coalesce(${timeEntries.endedAt}, now()), ${to.toISOString()}::timestamptz) - greatest(${timeEntries.startedAt}, ${from.toISOString()}::timestamptz)))), 0)::float` })
      .from(timeEntries).where(and(eq(timeEntries.userId, actor.userId), lt(timeEntries.startedAt, to), gt(sql`coalesce(${timeEntries.endedAt}, now())`, from))),
    db.select({ n: sql<number>`count(*)::int` }).from(goals).where(and(eq(goals.ownerId, actor.userId), eq(goals.status, 'closed'), gte(goals.closedAt, from), lt(goals.closedAt, to))),
  ])
  return { tasksDone: done?.n ?? 0, registeredMinutes: Math.round((reg?.s ?? 0) / 60), goalsClosed: closed?.n ?? 0 }
}

/** Projects I own with «Prepara el projecte» pending whose start is within 14 days (or unknown), offer-to-project OR-4. */
const PREPARE_AHEAD_DAYS = 14
async function toPrepare(actor: Actor, today: string) {
  return getDb().select({ id: projects.id, name: projects.name, startDate: projects.startDate, createdAt: projects.createdAt }).from(projects)
    .where(and(eq(projects.ownerId, actor.userId), eq(projects.needsPreparation, true), sql`${projects.status} not in ('archived', 'completed')`,
      sql`(${projects.startDate} is null or ${projects.startDate} <= ${addDays(today, PREPARE_AHEAD_DAYS)}::date)`, projectVisible(actor)))
    .orderBy(projects.startDate).limit(20)
}
