// The automation worker (automatitzacions 05). Two passes, both on PostgreSQL with SKIP LOCKED so several replicas or
// overlapping ticks never double-run: (1) turn new events into one pending run per matching enabled rule (unique per
// rule and event); (2) run pending runs: re-check the creator, evaluate conditions, then the actions in order, stopping
// at the first failure. A run is claimed before it starts and never re-executed: one cut short is marked failed.
import { and, asc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { getDb } from '../../database'
import { automationEvents, automationMarks, automationRules, automationRuns } from '../../database/schema'
import type { AutomationStep } from '../../database/schema/automations'
import { requireVisibleProject } from '../projects'
import { runAction } from './actions'
import { envelopeOf, evaluateConditions, renderContext } from './evaluate'
import { creatorCheck, pauseRule } from './rules'
import type { ActionT } from './schemas'

const BATCH = 50

/** Trigger parameters that filter an event (project.health_worsened: `level` off_track only takes worsenings to off track). */
export function paramsMatch(type: string, params: Record<string, unknown> | undefined, data: unknown) {
  if (type === 'project.health_worsened' && params?.level === 'off_track') return (data as { to?: string } | null)?.to === 'off_track'
  return true
}

/** Pass 1: match events to rules. */
export async function matchEvents() {
  return getDb().transaction(async (tx) => {
    const events = await tx.select().from(automationEvents).where(isNull(automationEvents.processedAt))
      .orderBy(asc(automationEvents.occurredAt)).limit(BATCH).for('update', { skipLocked: true })
    for (const e of events) {
      const candidates = await tx.select({ id: automationRules.id, version: automationRules.version, trigger: automationRules.trigger }).from(automationRules).where(and(
        eq(automationRules.status, 'enabled'),
        sql`${automationRules.trigger}->>'type' = ${e.type}`,
        or(eq(automationRules.scope, 'installation'), e.projectId ? eq(automationRules.projectId, e.projectId) : sql`false`),
      ))
      const rules = candidates.filter(r => paramsMatch(e.type, r.trigger.params, e.data))
      if (rules.length) {
        await tx.insert(automationRuns).values(rules.map(r => ({ ruleId: r.id, eventId: e.id, eventType: e.type, ruleVersion: r.version }))).onConflictDoNothing()
      }
    }
    if (events.length) await tx.update(automationEvents).set({ processedAt: new Date() }).where(inArray(automationEvents.id, events.map(e => e.id)))
    return events.length
  })
}

/** Pass 2: claim pending runs (status → running), then execute each outside that transaction. */
export async function executeRuns() {
  const db = getDb()
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx.select({ id: automationRuns.id }).from(automationRuns).where(eq(automationRuns.status, 'pending'))
      .orderBy(asc(automationRuns.createdAt)).limit(BATCH).for('update', { skipLocked: true })
    if (rows.length) await tx.update(automationRuns).set({ status: 'running', startedAt: new Date() }).where(inArray(automationRuns.id, rows.map(r => r.id)))
    return rows.map(r => r.id)
  })
  for (const id of claimed) await executeRun(id)
  return claimed.length
}

/** Ten failed runs in a row pause the rule (05). */
export const MAX_CONSECUTIVE_FAILURES = 10
/** More than this many runs in an hour: the extra ones are `throttled` and the rule pauses (05). */
export const MAX_RUNS_PER_HOUR = 100

async function finish(runId: string, ruleId: string, status: 'succeeded' | 'failed', steps: AutomationStep[], failedStep: number | null, errorCode: string | null) {
  const db = getDb()
  await db.update(automationRuns).set({ status, steps, failedStep, errorCode, finishedAt: new Date() }).where(eq(automationRuns.id, runId))
  const [r] = await db.update(automationRules).set({
    consecutiveFailures: status === 'failed' ? sql`${automationRules.consecutiveFailures} + 1` : 0,
  }).where(eq(automationRules.id, ruleId)).returning({ failures: automationRules.consecutiveFailures })
  if ((r?.failures ?? 0) >= MAX_CONSECUTIVE_FAILURES) await pauseRule(db, ruleId, 'too_many_failures')
}

/**
 * Runs that finished in the last hour (conditions not met are not runs). Claimed runs still waiting in the same batch
 * are `running` too, so they are not counted: only what really executed.
 */
async function runsLastHour(ruleId: string) {
  const [c] = await getDb().select({ n: sql<number>`count(*)::int` }).from(automationRuns).where(and(
    eq(automationRuns.ruleId, ruleId), inArray(automationRuns.status, ['succeeded', 'failed']),
    sql`${automationRuns.startedAt} > now() - interval '1 hour'`,
  ))
  return c!.n
}

async function executeRun(runId: string) {
  const db = getDb()
  const [run] = await db.select().from(automationRuns).where(eq(automationRuns.id, runId))
  const [rule] = await db.select().from(automationRules).where(eq(automationRules.id, run!.ruleId))
  const [event] = await db.select().from(automationEvents).where(eq(automationEvents.id, run!.eventId))
  // Disabled, paused or archived since the event was matched: nothing to do, nothing to log.
  if (!rule || rule.status !== 'enabled' || !event) {
    await db.delete(automationRuns).where(eq(automationRuns.id, runId))
    return
  }
  const check = await creatorCheck(rule)
  if ('reason' in check) {
    await pauseRule(db, rule.id, check.reason)
    await db.delete(automationRuns).where(eq(automationRuns.id, runId))
    return
  }
  const env = envelopeOf(event)
  // An installation rule only sees events of projects its creator sees right now (03).
  if (env.projectId && !(await requireVisibleProject(check.actor, env.projectId).then(() => true, () => false))) {
    await db.delete(automationRuns).where(eq(automationRuns.id, runId))
    return
  }
  if (!evaluateConditions(rule.conditions, env).passed) {
    // Not a run: conditions not met are not logged (the dry run shows them).
    await db.delete(automationRuns).where(eq(automationRuns.id, runId))
    return
  }
  // The 101st run in an hour does nothing and the rule pauses.
  if (await runsLastHour(rule.id) >= MAX_RUNS_PER_HOUR) {
    await db.update(automationRuns).set({ status: 'throttled', errorCode: 'rate_limited', finishedAt: new Date() }).where(eq(automationRuns.id, runId))
    await pauseRule(db, rule.id, 'rate_limited')
    return
  }
  const ctx = await renderContext(db, env)
  const steps: AutomationStep[] = []
  const actions = rule.actions as ActionT[]
  for (const [i, action] of actions.entries()) {
    try {
      const result = await runAction(check.actor, action, ctx)
      steps.push({ kind: action.kind, status: 'done', result })
    }
    catch (err) {
      const code = (err as { data?: { code?: string } }).data?.code ?? 'internal_error'
      if (code === 'internal_error') console.error('[automations] action failed', rule.id, i, (err as Error).name)
      steps.push({ kind: action.kind, status: 'failed', code })
      for (const rest of actions.slice(i + 1)) steps.push({ kind: rest.kind, status: 'skipped' })
      await finish(runId, rule.id, 'failed', steps, i, code)
      return
    }
  }
  await finish(runId, rule.id, 'succeeded', steps, null, null)
}

/** Runs cut short (process stopped mid-run) are never re-executed: they are closed as failed. */
export async function closeInterruptedRuns(olderThanMs = 10 * 60_000) {
  await getDb().update(automationRuns).set({ status: 'failed', errorCode: 'interrupted', finishedAt: new Date() })
    .where(and(eq(automationRuns.status, 'running'), lt(automationRuns.startedAt, new Date(Date.now() - olderThanMs))))
}

/**
 * Daily clean-up (05): run logs older than 90 days, processed events older than 7 days, and schedule / due-date marks
 * older than 90 days (they can never fire again). Threshold marks stay: they stop a revision from firing twice.
 */
export async function purgeAutomations(now = new Date()) {
  const db = getDb()
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000)
  const runs = await db.delete(automationRuns).where(and(lt(automationRuns.createdAt, days(90)), inArray(automationRuns.status, ['succeeded', 'failed', 'throttled']))).returning({ id: automationRuns.id })
  const events = await db.delete(automationEvents).where(and(isNotNull(automationEvents.processedAt), lt(automationEvents.processedAt, days(7)),
    sql`not exists (select 1 from ${automationRuns} where ${automationRuns.eventId} = ${automationEvents.id} and ${automationRuns.status} in ('pending', 'running'))`)).returning({ id: automationEvents.id })
  const marks = await db.delete(automationMarks).where(and(lt(automationMarks.createdAt, days(90)), sql`${automationMarks.key} not like 'threshold:%'`)).returning({ key: automationMarks.key })
  return { runs: runs.length, events: events.length, marks: marks.length }
}

/** One worker tick: match and run until the queue is empty (bounded). Tests call it directly. */
export async function runAutomations(maxRounds = 20) {
  for (let i = 0; i < maxRounds; i++) {
    const matched = await matchEvents()
    const ran = await executeRuns()
    if (!matched && !ran) return
  }
}
