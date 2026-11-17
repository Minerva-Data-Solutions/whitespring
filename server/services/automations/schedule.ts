// Time-based triggers (automatitzacions 07): scheduled rules, due dates and the hours threshold. They depend on each
// rule's parameters, so instead of a shared event the scheduler writes, per rule, an already-matched event and its run.
// `automation_marks` (rule, key) makes every firing happen once: `schedule:<local slot>`, `due:<task>:<date>`,
// `threshold:<revision>:<percent>`. Always in the installation's time zone.
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { getDb, type Tx } from '../../database'
import { automationEvents, automationMarks, automationRules, automationRuns, budgetRevisions, clientAccounts, clientNextSteps, projects, tasks, timeEntries } from '../../database/schema'
import { addDays, toZoned, zonedCandidates } from '../../../shared/utils/tz'
import { getSettings } from '../settings'
import { OPEN_STATUSES } from '../tasks'
import { taskEventData } from './events'

type Rule = typeof automationRules.$inferSelect
interface ScheduleParams { frequency: 'daily' | 'weekly' | 'monthly', time: string, weekdays?: number[], dayOfMonth?: number }

const DUE_CHECK_MINUTES = 8 * 60 // 08:00 local
const CATCH_UP_MS = 24 * 3600_000

/** Mark + event + run in one transaction; nothing if this rule already fired for `key`. */
async function fire(tx: Tx, rule: Rule, key: string, type: string, projectId: string | null, data: Record<string, unknown>, at: Date, forClient: string | null = null) {
  const [mark] = await tx.insert(automationMarks).values({ ruleId: rule.id, key }).onConflictDoNothing().returning({ key: automationMarks.key })
  if (!mark) return false
  let clientId: string | null = forClient
  if (projectId) clientId = (await tx.select({ c: projects.clientId }).from(projects).where(eq(projects.id, projectId)))[0]?.c ?? null
  const [ev] = await tx.insert(automationEvents).values({ type, actorId: null, actorKind: 'person', projectId, clientId, data, occurredAt: at, processedAt: at }).returning({ id: automationEvents.id })
  await tx.insert(automationRuns).values({ ruleId: rule.id, eventId: ev!.id, eventType: type, ruleVersion: rule.version })
  return true
}

const enabledRules = (type: string) => getDb().select().from(automationRules)
  .where(and(eq(automationRules.status, 'enabled'), sql`${automationRules.trigger}->>'type' = ${type}`))

/** The instant of a local wall-clock slot: the first one when it repeats (autumn), the next valid minute in a gap. */
export function slotInstant(date: string, minutes: number, tz: string): Date | null {
  for (let m = minutes; m < minutes + 180 && m < 24 * 60; m++) {
    const hits = zonedCandidates(date, m, tz)
    if (hits.length) return hits[0]!
  }
  return null
}

const daysInMonth = (date: string) => {
  const [y, m] = date.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
const isoWeekday = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1

/** Does a schedule run on this local date? Monthly 29–31 mean the last day in shorter months. */
export function runsOn(p: ScheduleParams, date: string) {
  if (p.frequency === 'daily') return true
  if (p.frequency === 'weekly') return (p.weekdays ?? []).includes(isoWeekday(date))
  const day = Number(date.slice(8, 10))
  return day === Math.min(p.dayOfMonth ?? 1, daysInMonth(date))
}

/**
 * Scheduled rules: the most recent slot at or before `now` fires once, if it is less than 24 h old (catch-up after a
 * stop is at most one run, never a burst) and later than the rule's last change (enabling it never fires the past).
 */
export async function runScheduledRules(now = new Date()) {
  const { timezone } = await getSettings()
  const today = toZoned(now, timezone).date
  let fired = 0
  for (const rule of await enabledRules('schedule.fired')) {
    const p = rule.trigger.params as unknown as ScheduleParams
    const minutes = Number(p.time.slice(0, 2)) * 60 + Number(p.time.slice(3, 5))
    for (const date of [today, addDays(today, -1)]) {
      if (!runsOn(p, date)) continue
      const at = slotInstant(date, minutes, timezone)
      if (!at || at > now) continue
      if (now.getTime() - at.getTime() >= CATCH_UP_MS || at <= rule.updatedAt) break
      const slot = `${date} ${p.time}`
      if (await getDb().transaction(tx => fire(tx, rule, `schedule:${slot}`, 'schedule.fired', rule.projectId, { scheduledFor: slot }, at))) fired++
      break // only the latest slot
    }
  }
  return fired
}

/**
 * Due dates, once a day from 08:00 local. `task.due_soon`: open tasks due today + N days. `task.overdue`: open tasks
 * whose due date was yesterday (the first morning they are late), so enabling a rule never floods old overdue tasks.
 * Once per rule, task and due date: moving the date lets it fire again.
 */
export async function runDueRules(now = new Date()) {
  const { timezone } = await getSettings()
  const z = toZoned(now, timezone)
  if (z.minutes < DUE_CHECK_MINUTES) return 0
  let fired = 0
  for (const type of ['task.due_soon', 'task.overdue'] as const) {
    for (const rule of await enabledRules(type)) {
      const date = type === 'task.overdue' ? addDays(z.date, -1) : addDays(z.date, Number((rule.trigger.params as { days?: number }).days ?? 0))
      const rows = await getDb().select().from(tasks).where(and(
        eq(tasks.dueDate, date), inArray(tasks.status, OPEN_STATUSES),
        rule.projectId ? eq(tasks.projectId, rule.projectId) : undefined,
      )).limit(500)
      for (const t of rows) {
        if (await getDb().transaction(tx => fire(tx, rule, `due:${t.id}:${date}`, type, t.projectId, taskEventData(t), now))) fired++
      }
    }
  }
  // Next steps with clients (clients-pipeline 06): the same rhythm, installation rules only.
  for (const type of ['client.next_step_due', 'client.next_step_overdue'] as const) {
    for (const rule of await enabledRules(type)) {
      const date = type === 'client.next_step_overdue' ? addDays(z.date, -1) : addDays(z.date, Number((rule.trigger.params as { days?: number }).days ?? 0))
      const rows = await getDb().select({ id: clientNextSteps.id, title: clientNextSteps.title, clientId: clientNextSteps.clientId, clientName: clientAccounts.name, assigneeId: clientNextSteps.assigneeId, dueDate: clientNextSteps.dueDate })
        .from(clientNextSteps).innerJoin(clientAccounts, eq(clientAccounts.id, clientNextSteps.clientId))
        .where(and(eq(clientNextSteps.dueDate, date), eq(clientNextSteps.status, 'open'))).limit(500)
      for (const s of rows) {
        const data = { stepId: s.id, title: s.title, clientId: s.clientId, clientName: s.clientName, assigneeId: s.assigneeId, dueDate: s.dueDate }
        if (await getDb().transaction(tx => fire(tx, rule, `nstep:${s.id}:${date}`, type, null, data, now, s.clientId))) fired++
      }
    }
  }
  return fired
}

const hoursText = (minutes: number) => (Math.round(minutes / 6) / 10).toString().replace('.', ',')

/**
 * Hours threshold: closed sessions of the project over the hours budget of its current revision. Fires when the
 * project is at or over `percent`, once per rule, revision and percent. No hours budget = no percentage = never.
 */
export async function runThresholdRules(now = new Date()) {
  const rules = await enabledRules('project.hours_threshold_crossed')
  if (!rules.length) return 0
  const db = getDb()
  // Projects in scope: the rule's project, or every project with an hours budget for installation rules.
  const ids = rules.some(r => !r.projectId)
    ? (await db.selectDistinct({ id: budgetRevisions.projectId }).from(budgetRevisions).where(isNotNull(budgetRevisions.budgetMinutes))).map(r => r.id)
    : [...new Set(rules.map(r => r.projectId!))]
  let fired = 0
  for (const projectId of ids) {
    const [rev] = await db.select({ revision: budgetRevisions.revision, budgetMinutes: budgetRevisions.budgetMinutes }).from(budgetRevisions)
      .where(eq(budgetRevisions.projectId, projectId)).orderBy(desc(budgetRevisions.revision)).limit(1)
    if (!rev?.budgetMinutes) continue
    const [c] = await db.select({ s: sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)::int` }).from(timeEntries)
      .innerJoin(tasks, eq(tasks.id, timeEntries.taskId))
      .where(and(eq(tasks.projectId, projectId), isNotNull(timeEntries.endedAt)))
    const closedMinutes = Math.floor(c!.s / 60)
    for (const rule of rules) {
      if (rule.projectId && rule.projectId !== projectId) continue
      const percent = Number((rule.trigger.params as { percent?: number }).percent)
      if (closedMinutes * 100 < rev.budgetMinutes * percent) continue
      const data = { percent, budgetMinutes: rev.budgetMinutes, closedMinutes, budgetHours: hoursText(rev.budgetMinutes), closedHours: hoursText(closedMinutes) }
      if (await db.transaction(tx => fire(tx, rule, `threshold:${rev.revision}:${percent}`, 'project.hours_threshold_crossed', projectId, data, now))) fired++
    }
  }
  return fired
}

export async function runTimeRules(now = new Date()) {
  return (await runScheduledRules(now)) + (await runDueRules(now)) + (await runThresholdRules(now))
}
