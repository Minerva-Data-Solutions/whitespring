// Today (v0.31.0): the shapes `GET /api/v1/today` returns and the drawing rules the page shares (lanes, the span rule,
// quarter hours). Nothing here decides anything with consequences: the server checks every move again.

export type TaskStatus = 'pending' | 'ready' | 'in_progress' | 'blocked' | 'in_review' | 'done' | 'cancelled'
export type TaskPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface TodayBlock {
  id: string, userId: string, taskId: string | null, taskTitle: string | null, projectId: string | null, projectName: string | null
  startsAt: string, endsAt: string, version: number, note: string | null, taskStatus: TaskStatus | null, movable: boolean, resizable: boolean
}
export interface TodayTask {
  id: string, title: string, projectId: string, projectName: string, status: TaskStatus, priority: TaskPriority
  dueDate: string | null, due: 'overdue' | 'today' | 'later' | null, version: number
  blockId: string | null, blockStartsAt: string | null, blockPast: boolean
}
/** `prepare_project` (v0.37.0): a project I own won without preparing it; `id` is the project. `project_health` (v0.30.0): a project I own off track (high) or at risk (mid); `id` is the project, `signal` the reason. */
export interface TodayAttention {
  kind: 'project_health' | 'prepare_project' | 'proposal' | 'request' | 'blocked', id: string, title: string, projectName: string | null, since: string | null
  severity: 'high' | 'mid' | 'low', signal: string | null
}
export interface TodaySession { taskId: string | null, taskTitle: string | null, startsAt: string, endsAt: string | null }
export interface TodayBusy { startsAt: string, endsAt: string, tentative?: boolean }
export interface TodayConflict { kind: 'busy' | 'block', startsAt: string, endsAt: string, blockIds: string[] }
export interface TodayWeekDay { date: string, plannedMinutes: number, workdayMinutes: number | null, holiday: string | null, absent: boolean }
export interface TodayUpcoming { id: string, title: string, status: string, priority: string, dueDate: string | null, projectId: string, projectName: string, version: number }
export interface TodayDay {
  serverNow: string, today: string, timezone: string
  now: { kind: 'running' | 'block' | 'busy' | 'suggest' | 'empty', taskId: string | null, since: string | null, blockId: string | null, busyUntil: string | null }
  next: { kind: 'block' | 'busy', startsAt: string, endsAt: string, blockId: string | null } | null
  hours: { workdayMinutes: number | null, plannedMinutes: number, pendingSpanMinutes: number, registeredMinutes: number }
  /** L'arbre de la feina (v0.42.0); null for agents. */
  tree?: import('#shared/utils/work-tree').WorkTree | null
  /** «Coses ben fetes» (v0.49.0): null for agents and for whoever hid it; `week` only on Fridays, until it is closed. */
  wellDone?: { daily: import('./well-done').DailyKeepsake | null, week: { cards: import('./well-done').WellDoneCard[] } | null } | null
  attention: TodayAttention[], attentionTotal: number
  timeline: { from: string, to: string, blocks: TodayBlock[], sessions: TodaySession[], busy: TodayBusy[] }
  conflicts: TodayConflict[], tasks: TodayTask[], toSchedule: string[]
  week: { days: TodayWeekDay[], lastWeek: { tasksDone: number, registeredMinutes: number, goalsClosed: number } | null }
  timer: { current: { taskId: string, taskTitle: string | null, projectId: string | null, projectName: string | null, startedAt: string } | null }
  nextSteps: { id: string, version: number }[]
  /** visual-redesign 02: my open tasks of the coming 14 days and my next steps up to 14 days ahead. */
  upcoming: TodayUpcoming[]
  stepDays: { id: string, version: number, dueDate: string }[]
  summary: { stepsTotal: number, stepsOverdue: number, projectsAtRisk: number, upcomingTotal: number, stepDaysTotal: number, stepDaysAheadTotal: number }
}

export const QUARTER = 15 * 60_000
export const ms = (iso: string | Date) => new Date(iso).getTime()
/** The quarter hour at or after `t` (ms). */
export const ceilQuarter = (t: number) => Math.ceil(t / QUARTER) * QUARTER

/**
 * The one span rule (spec «Franja»): a block today starts from the current quarter hour and ends by the end of the visible
 * span; at least 15 minutes. Returns the reason it does not fit, or null.
 */
export function spanProblem(startsAt: number, endsAt: number, span: { from: number, to: number }, now: number): 'past' | 'late' | 'short' | null {
  if (endsAt - startsAt < QUARTER) return 'short'
  if (startsAt < Math.max(span.from, ceilQuarter(now))) return 'past'
  if (endsAt > span.to) return 'late'
  return null
}

/** Each interval in the first lane where it fits (sorted by start); as many lanes as needed. */
export function assignLanes<T extends { startsAt: string, endsAt: string }>(items: T[]): { item: T, lane: number }[] {
  const ends: number[] = []
  return [...items].sort((a, b) => ms(a.startsAt) - ms(b.startsAt) || ms(a.endsAt) - ms(b.endsAt)).map((item) => {
    let lane = ends.findIndex(e => e <= ms(item.startsAt))
    if (lane < 0) { lane = ends.length; ends.push(0) }
    ends[lane] = ms(item.endsAt)
    return { item, lane }
  })
}

/** Short duration: «45 min», «1 h», «1 h 30». */
export function shortDuration(minutes: number) {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60)
  return h && m ? `${h} h ${String(m).padStart(2, '0')}` : h ? `${h} h` : `${m} min`
}

/** Hours with a comma as decimal separator («6,5»), at most two decimals. */
export const hoursLabel = (minutes: number) => String(+(minutes / 60).toFixed(2)).replace('.', ',')

/**
 * Where a block of `dur` ms goes on a day (spec «Destinació un altre dia»): at `want` if it is free; else the first free
 * start after `want` (15-minute steps, inside the span); else the first free one from the span's start; else `want`
 * itself, with the conflict said by the caller. `busy` are the day's other blocks and busy time.
 */
export function firstFree(busy: { startsAt: number, endsAt: number }[], dur: number, want: number, span: { from: number, to: number }): { at: number, free: boolean } {
  const clash = (s: number) => busy.some(x => Math.max(s, x.startsAt) < Math.min(s + dur, x.endsAt))
  for (let s = want; s + dur <= span.to; s += QUARTER) if (!clash(s)) return { at: s, free: true }
  for (let s = span.from; s < want && s + dur <= span.to; s += QUARTER) if (!clash(s)) return { at: s, free: true }
  return { at: want, free: false }
}
