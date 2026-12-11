// The eight health signals of a project (v0.30.0, project-health 02): what the database says (facts, loaded once per
// project) and one pure evaluator per signal. Unknown is never healthy: a signal that cannot be judged says why.
import { and, asc, desc, eq, isNotNull, lt, sql } from 'drizzle-orm'
import { inTurn, type DbOrTx } from '../../database'
import {
  budgetRevisions, clientRequests, comments, deliverables, milestones, projects, projectUpdates, tasks, timeEntries, user,
} from '../../database/schema'
import type { HealthSignal, SignalLevel } from '../../database/schema/health'
import { dayCount, toZoned } from '../../../shared/utils/tz'
import { workdays, type Workdays } from '../templates/workdays'
import type { HealthThresholds } from './thresholds'

export type SignalState = 'active' | 'ok' | 'not_evaluable' | 'acknowledged'
export type NotEvaluableReason = 'no_budget' | 'no_progress' | 'no_due_date' | 'not_active' | 'no_requests' | 'not_hour_bank'
export interface SignalItem { type: 'milestone' | 'request' | 'task', id: string, title: string, dueDate?: string, since?: string }
export interface SignalResult {
  code: HealthSignal
  state: Exclude<SignalState, 'acknowledged'>
  level: SignalLevel | null
  reason: NotEvaluableReason | null
  /** Civil date the signal refers to (the oldest element, the last activity, the due date); null when it has none. */
  since: string | null
  value: string | null
  threshold: string | null
  basis: 'minutes' | 'amount' | null
  items: SignalItem[]
}
export const itemKey = (i: SignalItem) => `${i.type}:${i.id}`

/**
 * What an acknowledgement records of its signal, to tell later whether it is still the same one (v0.30.0 review): every
 * element, the budget's basis (minutes and amount are different risks; the amount one is finance content) and the
 * sessions without a cost (counted, not shown). Never in a response.
 */
export function ackKeys(s: Pick<SignalResult, 'code' | 'items' | 'basis'>, finance: FinanceFacts | null) {
  const keys = s.items.map(itemKey)
  if (s.basis) keys.push(`basis:${s.basis}`)
  if (s.code === 'cost_incomplete' && finance) keys.push(...finance.unknownSessionIds.map(id => `session:${id}`))
  return keys.sort()
}

export interface Progress { doneMinutes: number, totalMinutes: number, unestimatedTasks: number }

/** Everything the evaluators need about one project, read once. No amounts: those come with `FinanceFacts`. */
export interface Facts {
  project: { id: string, name: string, status: string, ownerId: string, dueDate: string | null, contractType: string, createdAt: Date, portalEnabled: boolean }
  today: string
  timezone: string
  /** Estimated minutes of done tasks over those of every task not cancelled; null without any estimate (B1). */
  progress: Progress | null
  unestimatedTasks: number
  openTasks: number
  budgetMinutes: number | null
  closedSeconds: number
  /** Seconds of the sessions still running, up to the evaluation (visual-redesign 03: they count against the budget). */
  openSeconds: number
  overdueMilestones: SignalItem[]
  lastActivity: Date | null
  /** Whether the project talks to its client through requests at all (portal on or any request). */
  hasRequests: boolean
  /** Open requests whose last client word has no later reply from the team; `since` = that word's local date. */
  waitingRequests: SignalItem[]
  blockedTasks: SignalItem[]
  workdays: Workdays
}

/** What only a reader with the finance permission adds (the person reading, never the team one). */
export interface FinanceFacts { agreedAmount: string | null, operatingCost: string, unknownSessionIds: string[] }

const OPEN = sql`${tasks.status} not in ('done', 'cancelled')`

export async function loadFacts(db: DbOrTx, projectId: string, today: string, timezone: string): Promise<Facts> {
  const [p] = await db.select({
    id: projects.id, name: projects.name, status: projects.status, ownerId: projects.ownerId, dueDate: projects.dueDate,
    contractType: projects.contractType, createdAt: projects.createdAt, portalEnabled: projects.portalEnabled,
  }).from(projects).where(eq(projects.id, projectId))
  const team = sql`${user.role} in ('admin', 'member')`
  const [[est], [rev], [hours], overdue, [comm], [upd], requests, blocked] = await inTurn([
    db.select({
      done: sql<number>`coalesce(sum(${tasks.estimateMinutes}) filter (where ${tasks.status} = 'done'), 0)::int`,
      total: sql<number>`coalesce(sum(${tasks.estimateMinutes}) filter (where ${tasks.status} <> 'cancelled'), 0)::int`,
      unestimated: sql<number>`count(*) filter (where ${tasks.status} <> 'cancelled' and ${tasks.estimateMinutes} is null)::int`,
      open: sql<number>`count(*) filter (where ${OPEN})::int`,
      lastTask: sql<Date | null>`max(${tasks.updatedAt})`,
    }).from(tasks).where(eq(tasks.projectId, projectId)),
    db.select({ budgetMinutes: budgetRevisions.budgetMinutes }).from(budgetRevisions).where(eq(budgetRevisions.projectId, projectId))
      .orderBy(desc(budgetRevisions.revision)).limit(1),
    db.select({
      closed: sql<number>`coalesce(sum(${timeEntries.durationSeconds}) filter (where ${timeEntries.endedAt} is not null), 0)::int`,
      open: sql<number>`coalesce(sum(extract(epoch from (now() - ${timeEntries.startedAt}))) filter (where ${timeEntries.endedAt} is null), 0)::int`,
      last: sql<Date | null>`max(greatest(${timeEntries.startedAt}, coalesce(${timeEntries.endedAt}, ${timeEntries.startedAt})))`,
    }).from(timeEntries).innerJoin(tasks, eq(tasks.id, timeEntries.taskId)).where(eq(tasks.projectId, projectId)),
    db.select({ id: milestones.id, title: milestones.title, dueDate: milestones.dueDate }).from(milestones)
      .where(and(eq(milestones.projectId, projectId), eq(milestones.status, 'open'), isNotNull(milestones.dueDate), lt(milestones.dueDate, today),
        sql`exists (select 1 from ${tasks} where ${tasks.milestoneId} = ${milestones.id} and ${OPEN})`))
      .orderBy(asc(milestones.dueDate), asc(milestones.title)),
    // Activity of the team: comments on deliverables and requests written by internal people, and project updates.
    db.select({ last: sql<Date | null>`max(${comments.createdAt})` }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
      .where(and(team, sql`(
        (${comments.resourceType} = 'deliverable' and ${comments.resourceId} in (select ${deliverables.id} from ${deliverables} where ${deliverables.projectId} = ${projectId}))
        or (${comments.resourceType} = 'client_request' and ${comments.resourceId} in (select ${clientRequests.id} from ${clientRequests} where ${clientRequests.projectId} = ${projectId})))`)),
    db.select({ last: sql<Date | null>`max(greatest(${projectUpdates.updatedAt}, coalesce(${projectUpdates.publishedAt}, ${projectUpdates.updatedAt})))` })
      .from(projectUpdates).where(eq(projectUpdates.projectId, projectId)),
    db.select({
      id: clientRequests.id, title: clientRequests.title, status: clientRequests.status, createdAt: clientRequests.createdAt,
      // The client's last word: the request itself or a comment on its client thread by a client user.
      lastClient: sql<Date>`greatest(${clientRequests.createdAt}, (select max(c.created_at) from ${comments} c join ${user} u on u.id = c.author_id
        where c.resource_type = 'client_request' and c.resource_id = "client_requests"."id" and c.audience = 'client' and u.role = 'client'))`,
      lastTeam: sql<Date | null>`(select max(c.created_at) from ${comments} c join ${user} u on u.id = c.author_id
        where c.resource_type = 'client_request' and c.resource_id = "client_requests"."id" and c.audience = 'client' and u.role in ('admin', 'member'))`,
    }).from(clientRequests).where(eq(clientRequests.projectId, projectId)).orderBy(asc(clientRequests.createdAt)),
    db.select({ id: tasks.id, title: tasks.title, since: tasks.statusChangedAt }).from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.status, 'blocked'))).orderBy(asc(tasks.statusChangedAt), asc(tasks.title)),
  ])
  const date = (d: Date | string) => toZoned(d, timezone).date
  const waiting = requests
    .filter(r => (r.status === 'new' || r.status === 'in_progress') && (!r.lastTeam || new Date(r.lastTeam) < new Date(r.lastClient)))
    .map(r => ({ type: 'request' as const, id: r.id, title: r.title, since: date(r.lastClient) }))
  const blockedItems = blocked.map(b => ({ type: 'task' as const, id: b.id, title: b.title, since: date(b.since) }))
  const oldest = [...waiting, ...blockedItems].map(i => i.since!).sort()[0] ?? today
  const lastActivity = [est?.lastTask, hours?.last, comm?.last, upd?.last].filter((d): d is Date => !!d).map(d => new Date(d))
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null
  return {
    project: p!, today, timezone,
    progress: est && est.total > 0 ? { doneMinutes: est.done, totalMinutes: est.total, unestimatedTasks: est.unestimated } : null,
    unestimatedTasks: est?.unestimated ?? 0,
    openTasks: est?.open ?? 0,
    budgetMinutes: rev?.budgetMinutes ?? null,
    closedSeconds: hours?.closed ?? 0,
    openSeconds: Math.max(0, hours?.open ?? 0),
    overdueMilestones: overdue.map(m => ({ type: 'milestone' as const, id: m.id, title: m.title, dueDate: m.dueDate! })),
    lastActivity,
    hasRequests: p!.portalEnabled || requests.length > 0,
    waitingRequests: waiting,
    blockedTasks: blockedItems,
    workdays: await workdays(db, oldest, today),
  }
}

// ---- evaluators (pure) -------------------------------------------------------------------------------------------

const pct = (x: number) => x.toFixed(1)
const base = (code: HealthSignal): SignalResult => ({ code, state: 'ok', level: null, reason: null, since: null, value: null, threshold: null, basis: null, items: [] })
const notEvaluable = (code: HealthSignal, reason: NotEvaluableReason): SignalResult => ({ ...base(code), state: 'not_evaluable', reason })
const active = (r: SignalResult, level: SignalLevel): SignalResult => ({ ...r, state: 'active', level })
/** Days from `from` to `to` (negative when `to` is earlier). */
const daysBetween = (from: string, to: string) => dayCount(from, to) - 1

/** The hours budget's warning and limit (visual-redesign 03, INICIAL): «Avís» from 80 %, «En risc» from 100 %. */
export const HOURS_WARN_PERCENT = 80
export const HOURS_LIMIT_PERCENT = 100

/**
 * Hours against the budget (visual-redesign 03): closed and running sessions over the current revision's hours. Only
 * with an hours budget; never compared with an estimated progress. Minutes only: nothing here is an amount.
 */
export function hoursBudget(f: Facts): SignalResult {
  if (f.budgetMinutes == null || f.budgetMinutes <= 0) return notEvaluable('hours_budget', 'no_budget')
  const used = (f.closedSeconds + f.openSeconds) / 60
  const percent = (used / f.budgetMinutes) * 100
  const r: SignalResult = { ...base('hours_budget'), value: pct(Math.floor(percent * 10) / 10), threshold: pct(HOURS_WARN_PERCENT), basis: 'minutes' }
  if (percent >= HOURS_LIMIT_PERCENT) return active(r, 'off_track')
  return percent >= HOURS_WARN_PERCENT ? active(r, 'at_risk') : r
}

/** Open milestones past their due date that still have open tasks. */
export function milestoneOverdue(f: Facts): SignalResult {
  const items = f.overdueMilestones
  const r: SignalResult = { ...base('milestone_overdue'), value: String(items.length), threshold: '1', items, since: items[0]?.dueDate ?? null }
  return items.length ? active(r, 'at_risk') : r
}

/** The project's due date: past with open work is serious (visual-redesign 03: no «close to it» forecast any more). */
export function projectDue(f: Facts, t: HealthThresholds): SignalResult {
  const due = f.project.dueDate
  if (!due) return notEvaluable('project_due', 'no_due_date')
  const left = daysBetween(f.today, due)
  const r: SignalResult = { ...base('project_due'), value: String(left), threshold: String(t.dueSoonDays), since: due }
  return f.openTasks > 0 && left < 0 ? active(r, 'off_track') : r
}

/** No team activity (sessions, tasks, team comments, updates) for N days. Active projects only. */
export function inactive(f: Facts, t: HealthThresholds): SignalResult {
  if (f.project.status !== 'active') return notEvaluable('inactive', 'not_active')
  const last = toZoned(f.lastActivity ?? f.project.createdAt, f.timezone).date
  const days = daysBetween(last, f.today)
  const r: SignalResult = { ...base('inactive'), value: String(days), threshold: String(t.inactiveDays), since: last }
  return days >= t.inactiveDays ? active(r, 'at_risk') : r
}

/** Client requests waiting for the team more than N working days (B9). */
export function requestsUnanswered(f: Facts, t: HealthThresholds): SignalResult {
  if (!f.hasRequests) return notEvaluable('requests_unanswered', 'no_requests')
  const items = f.waitingRequests.filter(i => f.workdays.after(i.since!, f.today) > t.requestWorkdays)
  const r: SignalResult = { ...base('requests_unanswered'), value: String(items.length), threshold: String(t.requestWorkdays), items, since: items.map(i => i.since!).sort()[0] ?? null }
  return items.length ? active(r, 'at_risk') : r
}

/** Tasks blocked for more than N working days. */
export function tasksBlocked(f: Facts, t: HealthThresholds): SignalResult {
  const items = f.blockedTasks.filter(i => f.workdays.after(i.since!, f.today) > t.blockedWorkdays)
  const r: SignalResult = { ...base('tasks_blocked'), value: String(items.length), threshold: String(t.blockedWorkdays), items, since: items.map(i => i.since!).sort()[0] ?? null }
  return items.length ? active(r, 'at_risk') : r
}

/**
 * Every signal of one reading (visual-redesign 03): hours against the budget, deadlines, blocks and the client, and
 * inactivity. «Budget ahead of progress», «cost incomplete» and «hour bank used up» no longer count (their codes stay in
 * the enum for the history). Nothing depends on the reader's finance permission any more: every reading is the team's.
 */
export function evaluateSignals(f: Facts, t: HealthThresholds, _finance: FinanceFacts | null = null): SignalResult[] {
  return [hoursBudget(f), milestoneOverdue(f), projectDue(f, t), inactive(f, t), requestsUnanswered(f, t), tasksBlocked(f, t)]
}
