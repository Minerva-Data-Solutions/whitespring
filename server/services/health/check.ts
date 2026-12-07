// Project health over time (v0.30.0, project-health OR-1/OR-4): the detail of one project, the team reading kept in
// `project_health`, its state changes, the notice to the owner and the `project.health_worsened` event. Several
// replicas may evaluate at once: one project's evaluations take turns (an advisory lock from reading the facts to writing
// the reading), so a change is recorded (and notified) once and never from stale facts.
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { projectHealth, projectHealthChanges, projects } from '../../database/schema'
import type { HealthLevel, StoredSignal } from '../../database/schema/health'
import { toZoned } from '../../../shared/utils/tz'
import type { Actor } from '../access/actor'
import { emitEvent } from '../automations/events'
import { projectFinanceWithUnknown } from '../finance'
import { notify, recipient } from '../notifications'
import { requireVisibleProject } from '../projects'
import { getSettings } from '../settings'
import { activeAcks, endAcks, HEALTH_STATUSES, reading, storedSignals, worsened, type Reading } from './evaluate'
import { loadFacts, type FinanceFacts } from './signals'
import { healthThresholds } from './thresholds'

/** The scheduler evaluates a project at most this often; reading it in the app evaluates it too. */
export const CHECK_EVERY_MS = 60 * 60_000
/** Projects per scheduler tick (the oldest evaluations first). */
const BATCH = 200

/** How the notice names a level (the notice's title is the project's name and this; never amounts). */
const LEVEL_TEXT: Record<'at_risk' | 'off_track', string> = { at_risk: 'en risc', off_track: 'fora de pla' }

async function context(db: DbOrTx, now: Date) {
  const s = await getSettings(db)
  return { timezone: s.timezone, today: toZoned(now, s.timezone).date, thresholds: healthThresholds(s.healthThresholds) }
}

/**
 * One project's evaluations run one at a time (v0.30.0 review): a transaction-scoped advisory lock taken before the
 * facts are read and held until the reading is written. Without it an evaluation could read the facts, pause while a
 * newer one (an acknowledgement's) stores its state, and then overwrite it with stale facts: a reverted acknowledgement,
 * a fake «worsened» change and notice, `since` moved back. Everything inside uses the transaction's own connection.
 */
const lockProject = (tx: DbOrTx, projectId: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.health:${projectId}`}))`)

/** The team reading of one project, kept if it changed. Returns null for a project without health (completed, archived). */
async function evaluateTeam(projectId: string, now: Date) {
  return getDb().transaction(async (tx) => {
    await lockProject(tx, projectId)
    const ctx = await context(tx, now)
    const facts = await loadFacts(tx, projectId, ctx.today, ctx.timezone)
    const acks = await activeAcks(tx, projectId)
    const team = reading(facts, ctx.thresholds, null, acks)
    await endAcks(tx, team.ended)
    const stored = team.reading.level ? await writeTeamReading(tx, projectId, facts.project, team.reading.level, storedSignals(team.full), now, ctx.today) : null
    return { ctx, facts, acks, team, stored }
  })
}

/**
 * Writes the team reading when it changed: a new level records a change (B6); a worse reading notifies the owner (once
 * a day per project) and emits `project.health_worsened` (B7). The first reading of a project is its starting point: it
 * is recorded, but nothing is notified. Returns the stored row. Takes the project's lock (see `lockProject`).
 */
export async function recordTeamReading(projectId: string, project: { name: string, ownerId: string }, level: HealthLevel, signals: StoredSignal[], now: Date, today: string) {
  return getDb().transaction(async (tx) => {
    await lockProject(tx, projectId)
    return writeTeamReading(tx, projectId, project, level, signals, now, today)
  })
}

/** `recordTeamReading` inside a transaction that already holds the project's lock. Only `tx`: no other connection. */
async function writeTeamReading(tx: DbOrTx, projectId: string, project: { name: string, ownerId: string }, level: HealthLevel, signals: StoredSignal[], now: Date, today: string) {
  const [cur] = await tx.select().from(projectHealth).where(eq(projectHealth.projectId, projectId))
  if (!cur) {
    const [row] = await tx.insert(projectHealth).values({ projectId, level, signals, since: now, evaluatedAt: now }).onConflictDoNothing().returning()
    if (!row) return (await tx.select().from(projectHealth).where(eq(projectHealth.projectId, projectId)))[0]!
    await tx.insert(projectHealthChanges).values({ projectId, from: null, to: level, signals, at: now })
    return row
  }
  const levelChanged = cur.level !== level
  if (!levelChanged && JSON.stringify(cur.signals) === JSON.stringify(signals)) {
    await tx.update(projectHealth).set({ evaluatedAt: now }).where(and(eq(projectHealth.projectId, projectId), lt(projectHealth.evaluatedAt, now)))
    return { ...cur, evaluatedAt: now }
  }
  // The lock serialises this installation's evaluations; `version` still guards any other writer.
  const [row] = await tx.update(projectHealth).set({ level, signals, since: levelChanged ? now : cur.since, evaluatedAt: now, version: sql`${projectHealth.version} + 1` })
    .where(and(eq(projectHealth.projectId, projectId), eq(projectHealth.version, cur.version))).returning()
  if (!row) return (await tx.select().from(projectHealth).where(eq(projectHealth.projectId, projectId)))[0]!
  if (levelChanged) await tx.insert(projectHealthChanges).values({ projectId, from: cur.level, to: level, signals, at: now })
  if ((level === 'at_risk' || level === 'off_track') && worsened({ level: cur.level, signals: cur.signals }, { level, signals })) {
    await emitEvent(tx, null, 'project.health_worsened', projectId, { from: cur.level, to: level, signals: signals.map(s => s.code) })
    const owner = await recipient(project.ownerId, tx)
    const sees = owner && await requireVisibleProject(owner, projectId, tx).then(() => true, () => false)
    if (sees) {
      await notify(tx, {
        userId: project.ownerId, kind: 'project_health', title: `${project.name}: ${LEVEL_TEXT[level]}`, resourceType: 'project', resourceId: projectId,
        path: `/projects/${projectId}?tab=summary`, dedupeKey: `health:${projectId}:${today}`,
      })
    }
  }
  return row
}

/** The scheduler's pass: every project with a health not evaluated in the last hour. Returns how many were evaluated. */
export async function runHealthCheck(now = new Date()) {
  const db = getDb()
  const due = await db.select({ id: projects.id }).from(projects)
    .leftJoin(projectHealth, eq(projectHealth.projectId, projects.id))
    .where(and(inArray(projects.status, [...HEALTH_STATUSES]),
      or(sql`${projectHealth.projectId} is null`, lt(projectHealth.evaluatedAt, new Date(now.getTime() - CHECK_EVERY_MS)))))
    .orderBy(sql`${projectHealth.evaluatedAt} asc nulls first`).limit(BATCH)
  let n = 0
  for (const p of due) {
    try {
      await evaluateTeam(p.id, now)
      n++
    }
    catch (err) { console.error('[health] evaluation failed', (err as { code?: string }).code ?? (err as Error).name) }
  }
  return n
}

export interface ProjectHealthView extends Reading {
  projectId: string
  name: string
  ownerId: string
  /** When the level last changed; null when the reader's level is not the team's (their reading adds economics). */
  since: Date | null
}

/**
 * The reader's reading of a project they see (the caller checked it), evaluated now: the view the API returns and
 * every signal with all its elements (an acknowledgement keeps them all, not the 20 shown).
 */
export async function personReading(actor: Actor, p: { id: string, name: string, ownerId: string }, now = new Date()) {
  const { ctx, facts, acks, team, stored } = await evaluateTeam(p.id, now)
  let mine = team.reading
  let full = team.full
  let finance: FinanceFacts | null = null
  // Completed and archived projects have no health: no level and no signals.
  if (!mine.level) { mine = { ...mine, notEvaluable: 0, signals: [] }; full = [] }
  else if (actor.canViewFinance) {
    const { finance: f, unknownSessionIds } = await projectFinanceWithUnknown(actor, p.id)
    finance = { agreedAmount: f.agreedAmount, operatingCost: f.operatingCost, unknownSessionIds }
    // The acknowledgements ended by the team reading are no longer active for this one either.
    const ended = new Set(team.ended.map(e => e.id))
    const own = reading(facts, ctx.thresholds, finance, acks.filter(a => !ended.has(a.id)))
    await endAcks(getDb(), own.ended)
    mine = own.reading
    full = own.full
  }
  const view: ProjectHealthView = {
    projectId: p.id, name: p.name, ownerId: p.ownerId, ...mine,
    since: stored && mine.level === stored.level ? stored.since : null,
  }
  return { view, full, finance, today: ctx.today }
}

/** GET /projects/{id}/health: the reader's health of a project they see (404 otherwise), evaluated now. */
export async function getProjectHealth(actor: Actor, projectId: string, now = new Date()): Promise<ProjectHealthView> {
  const p = await requireVisibleProject(actor, projectId)
  return (await personReading(actor, p, now)).view
}

/** GET /projects/{id}/health/changes: the team reading's state changes, newest first. */
export async function listHealthChanges(actor: Actor, projectId: string, f: { limit?: number } = {}) {
  await requireVisibleProject(actor, projectId)
  const rows = await getDb().select().from(projectHealthChanges).where(eq(projectHealthChanges.projectId, projectId))
    .orderBy(desc(projectHealthChanges.at), desc(projectHealthChanges.id)).limit(Math.min(f.limit ?? 50, 200))
  return rows.map(r => ({ id: r.id, from: r.from, to: r.to, at: r.at, signals: r.signals.map(s => ({ code: s.code, level: s.level })) }))
}
