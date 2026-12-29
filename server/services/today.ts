import { and, asc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientNextSteps, projectHealth, projects, tasks } from '../database/schema'
import type { StoredSignal } from '../database/schema/health'
import type { Actor } from './access/actor'
import { requireAdmin } from './access/actor'
import { capacityDay } from './capacity/forecast'
import { projectVisible, visibleProjectIds } from './access/scope'
import { HEALTH_STATUSES } from './health/evaluate'
import { listBlocks } from './planning'
import { getSettings } from './settings'
import { listTasks, OPEN_STATUSES } from './tasks'
import { getTimer } from './time'
import { listSteps } from './pipeline/next-steps'
import { countNewRequests } from './client-requests'
import { countProposalsToApprove } from './proposals'
import { loadDay } from './today-day'
import { getTodayWellDone } from './well-done/today'
import { getWorkTree } from './work-tree'
import { addDays, fromZoned, toZoned } from '../../shared/utils/tz'

/** Each due group lists at most this many; its total comes apart, counted in the database. */
const GROUP_SHOWN = 20
const LIST_SHOWN = 50
/** «Necessita atenció» lists at most this many of my projects at risk; the rest go to the portfolio (project-health). */
export const AT_RISK_SHOWN = 5

/**
 * Today in the installation time zone: own blocks, own due tasks for the next 7 days (a sample of each horizon:
 * overdue, today, the coming days), my next steps with clients, relevant blocked tasks and the timer. The summary's
 * totals are counts over everything I may see, never the length of a list (ui-review v0.24.0).
 */
export async function getToday(actor: Actor, at?: Date) {
  const db = getDb()
  const { timezone } = await getSettings()
  // The database clock (the one that stamps sessions), unless a test passes its own instant.
  const now = at ?? new Date((await db.execute<{ now: Date }>(sql`select now() as now`)).rows[0]!.now)
  const today = toZoned(now, timezone).date
  const yesterday = addDays(today, -1)
  const tomorrow = addDays(today, 1)
  const week = addDays(today, 7)
  /** «Avui» in two columns (visual-redesign 02): my tasks and steps of the next 14 days, by day. */
  const fortnight = addDays(today, 14)
  const start = fromZoned(today, 0, timezone)
  const end = fromZoned(tomorrow, 0, timezone)
  const mine = { assigneeId: actor.userId, status: OPEN_STATUSES, limit: GROUP_SHOWN }
  const blockedWhere = and(eq(tasks.status, 'blocked'), sql`${tasks.projectId} in (${visibleProjectIds(actor)})`,
    or(eq(tasks.assigneeId, actor.userId), eq(projects.ownerId, actor.userId)))
  const internal = actor.role !== 'client'
  const [blocks, overdue, dueToday, upcoming, counts, blocked, blockedTotal, timer, nextSteps, stepCounts, proposalsToApprove, newRequests, atRisk, coming, stepsLate, stepsNow, stepsAhead, aheadCounts] = await Promise.all([
    listBlocks(actor, { from: new Date(start), to: new Date(end) }),
    listTasks(actor, { ...mine, dueBefore: yesterday }),
    listTasks(actor, { ...mine, dueFrom: today, dueBefore: today }),
    listTasks(actor, { ...mine, dueFrom: tomorrow, dueBefore: week }),
    db.select({
      overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today})::int`,
      dueToday: sql<number>`count(*) filter (where ${tasks.dueDate} = ${today})::int`,
      upcoming: sql<number>`count(*) filter (where ${tasks.dueDate} > ${today})::int`,
    }).from(tasks).where(and(sql`${tasks.projectId} in (${visibleProjectIds(actor)})`, eq(tasks.assigneeId, actor.userId),
      inArray(tasks.status, OPEN_STATUSES), lte(tasks.dueDate, week))),
    db.select({ id: tasks.id, title: tasks.title, projectId: tasks.projectId, projectName: projects.name, assigneeId: tasks.assigneeId })
      .from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(blockedWhere).orderBy(asc(tasks.title)).limit(LIST_SHOWN),
    db.select({ n: sql<number>`count(*)::int` }).from(tasks).innerJoin(projects, eq(projects.id, tasks.projectId)).where(blockedWhere),
    getTimer(actor),
    internal ? listSteps(actor, { assigneeId: actor.userId, to: week, limit: LIST_SHOWN }) : [],
    internal
      ? db.select({ total: sql<number>`count(*)::int`, overdue: sql<number>`count(*) filter (where ${clientNextSteps.dueDate} < ${today})::int` })
        .from(clientNextSteps).where(and(eq(clientNextSteps.status, 'open'), eq(clientNextSteps.assigneeId, actor.userId), lte(clientNextSteps.dueDate, week)))
      : [{ total: 0, overdue: 0 }],
    countProposalsToApprove(actor),
    countNewRequests(actor),
    projectsAtRisk(actor),
    listTasks(actor, { assigneeId: actor.userId, status: OPEN_STATUSES, dueFrom: tomorrow, dueBefore: fortnight, limit: LIST_SHOWN }),
    // Late, today's and the coming days apart, so a pile of late ones never pushes today's (or the next) out of the sample.
    internal ? listSteps(actor, { assigneeId: actor.userId, to: yesterday, limit: LIST_SHOWN }) : [],
    internal ? listSteps(actor, { assigneeId: actor.userId, from: today, to: today, limit: LIST_SHOWN }) : [],
    internal ? listSteps(actor, { assigneeId: actor.userId, from: tomorrow, to: fortnight, limit: LIST_SHOWN }) : [],
    // What the two Avui columns cover in all (the lists above are samples of at most 50).
    Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(tasks).where(and(sql`${tasks.projectId} in (${visibleProjectIds(actor)})`, eq(tasks.assigneeId, actor.userId),
        inArray(tasks.status, OPEN_STATUSES), gte(tasks.dueDate, tomorrow), lte(tasks.dueDate, fortnight))),
      internal
        ? db.select({ total: sql<number>`count(*)::int`, ahead: sql<number>`count(*) filter (where ${clientNextSteps.dueDate} > ${today})::int` })
          .from(clientNextSteps).where(and(eq(clientNextSteps.status, 'open'), eq(clientNextSteps.assigneeId, actor.userId), lte(clientNextSteps.dueDate, fortnight)))
        : [{ total: 0, ahead: 0 }],
    ]),
  ])
  const stepDays = [...stepsLate, ...stepsNow, ...stepsAhead]
  const due = [...overdue, ...dueToday, ...upcoming].filter(t => t.dueDate)
  const c = counts[0] ?? { overdue: 0, dueToday: 0, upcoming: 0 }
  const timing = summarize(today, [], blocks, [])
  const day = await loadDay(actor, { timezone, now, blocks, timer, blocked, blockedTotal: blockedTotal[0]?.n ?? 0, proposalsToApprove, newRequests, atRisk })
  // L'arbre de la feina (v0.42.0) and «Coses ben fetes» (v0.49.0) are a person's own: agents get none.
  const isTeamPerson = actor.kind === 'person' && actor.role !== 'client'
  const [tree, wellDone] = isTeamPerson ? await Promise.all([getWorkTree(actor, now), getTodayWellDone(actor, { now, timezone })]) : [null, null]
  return {
    ...day, tree, wellDone,
    today, timezone, blocks, due, blocked, timer, nextSteps,
    upcoming: coming, stepDays,
    summary: {
      ...timing, overdue: c.overdue, dueToday: c.dueToday, upcoming: c.upcoming, dueTotal: c.overdue + c.dueToday + c.upcoming,
      stepsOverdue: stepCounts[0]?.overdue ?? 0, stepsTotal: stepCounts[0]?.total ?? 0, blockedTotal: blockedTotal[0]?.n ?? 0,
      upcomingTotal: aheadCounts[0][0]?.n ?? 0, stepDaysTotal: aheadCounts[1][0]?.total ?? 0, stepDaysAheadTotal: aheadCounts[1][0]?.ahead ?? 0,
      proposalsToApprove, newRequests, projectsAtRisk: atRisk.total,
      // The dates each horizon covers, so a link can open exactly that set (/tasks?dueFrom=…&dueBefore=…).
      horizon: { yesterday, today, tomorrow, week },
    },
  }
}

/**
 * My projects at risk (project-health OR-5): the ones I own, see and that have a health, whose stored team reading is
 * `at_risk` or `off_track` — the worst and the oldest first, at most `AT_RISK_SHOWN`, and how many there are. The team
 * reading never holds economics signals, so nothing here tells amounts or cost to anyone. Each carries the most serious
 * counting signal, as a code (the client says it in words).
 */
export async function projectsAtRisk(actor: Actor, limit = AT_RISK_SHOWN) {
  if (actor.role === 'client') return { items: [], total: 0 }
  const db = getDb()
  const where = and(eq(projects.ownerId, actor.userId), inArray(projects.status, [...HEALTH_STATUSES]),
    inArray(projectHealth.level, ['at_risk', 'off_track']), projectVisible(actor))
  const [rows, [count]] = await Promise.all([
    db.select({ id: projects.id, name: projects.name, level: projectHealth.level, since: projectHealth.since, signals: projectHealth.signals })
      .from(projectHealth).innerJoin(projects, eq(projects.id, projectHealth.projectId)).where(where)
      .orderBy(sql`case when ${projectHealth.level} = 'off_track' then 0 else 1 end`, asc(projectHealth.since), asc(projects.name), asc(projects.id)).limit(limit),
    db.select({ n: sql<number>`count(*)::int` }).from(projectHealth).innerJoin(projects, eq(projects.id, projectHealth.projectId)).where(where),
  ])
  const first = (s: StoredSignal[]) => (s.find(x => x.level === 'off_track') ?? s[0])?.code ?? null
  return {
    items: rows.map(r => ({ projectId: r.id, name: r.name, level: r.level as 'at_risk' | 'off_track', since: r.since, signal: first(r.signals) })),
    total: count?.n ?? 0,
  }
}

type Span = { id: string, startsAt: Date | string, endsAt: Date | string }

/**
 * What the day holds, counted here so every client reads the same numbers (ui-review v0.24.0): due tasks by horizon,
 * planned time as the sum of blocks and as clock time covered, and each pair of my blocks that overlap.
 */
export function summarize(today: string, due: { dueDate: string | null }[], blocks: Span[], steps: { state: string | null }[]) {
  const ms = (d: Date | string) => new Date(d).getTime()
  const sorted = [...blocks].sort((a, b) => ms(a.startsAt) - ms(b.startsAt))
  let plannedMinutes = 0, coveredMinutes = 0, reach = -Infinity
  const overlaps: { firstId: string, secondId: string, minutes: number }[] = []
  for (const [i, b] of sorted.entries()) {
    const s = ms(b.startsAt), e = ms(b.endsAt)
    plannedMinutes += (e - s) / 60_000
    coveredMinutes += Math.max(0, e - Math.max(s, reach)) / 60_000
    reach = Math.max(reach, e)
    for (const a of sorted.slice(0, i)) {
      const minutes = (Math.min(ms(a.endsAt), e) - Math.max(ms(a.startsAt), s)) / 60_000
      if (minutes > 0) overlaps.push({ firstId: a.id, secondId: b.id, minutes: Math.round(minutes) })
    }
  }
  return {
    overdue: due.filter(t => t.dueDate! < today).length,
    dueToday: due.filter(t => t.dueDate === today).length,
    upcoming: due.filter(t => t.dueDate! > today).length,
    stepsOverdue: steps.filter(x => x.state === 'overdue').length,
    plannedMinutes: Math.round(plannedMinutes), coveredMinutes: Math.round(coveredMinutes), overlaps,
  }
}


/**
 * «L'equip avui» (v0.31.0, admin): for each active person, the minutes planned today against what they have available
 * (unknown without a schedule, never 0), and a state that is also said in words: `off` (holiday, no hours left today
 * —a whole-day absence leaves none; a partial one only takes its minutes—, or absent with no schedule), `unknown` (no schedule), `over` (more planned than available), `free` (an hour or more unplanned), `ok`.
 */
export async function getTodayTeam(actor: Actor, at?: Date) {
  requireAdmin(actor)
  const now = at ?? (await getDb().execute<{ now: Date }>(sql`select now() as now`)).rows[0]!.now
  const day = await capacityDay(actor, new Date(now))
  const people = day.people.map((p) => {
    const plannedMinutes = Math.round(p.plannedSeconds / 60)
    const workdayMinutes = p.availableSeconds == null ? null : Math.round(p.availableSeconds / 60)
    const state = p.holiday || workdayMinutes === 0 || (p.absent && workdayMinutes == null) ? 'off' as const
      : workdayMinutes == null ? 'unknown' as const
        : plannedMinutes > workdayMinutes ? 'over' as const
          : workdayMinutes - plannedMinutes >= 60 ? 'free' as const : 'ok' as const
    return { userId: p.userId, name: p.name, plannedMinutes, workdayMinutes, absent: p.absent, holiday: p.holiday, state }
  })
  return { date: day.date, people, overloaded: people.filter(p => p.state === 'over').length }
}
