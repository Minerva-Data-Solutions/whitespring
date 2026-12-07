// Automation rules (automatitzacions 04): who may create and see them, validation against the catalogue, status
// changes and the dry run. A rule never does more than its creator could do by hand.
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { automationEvents, automationRules, automationRuns, projects, user, webhookDestinations } from '../../database/schema'
import type { AutomationAction } from '../../database/schema/automations'
import { loadActor, requireInternalUser, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { getThread } from '../agent-threads'
import { onceByKey } from '../idempotency'
import { notify, recipient } from '../notifications'
import { requireVisibleProject } from '../projects'
import { EVENTS, VALUE_OPTIONS, rolesFor } from './catalog'
import { envelopeOf, escapeMarkdown, evaluateConditions, placeholdersIn, render, renderContext, type Envelope } from './evaluate'
import type { ActionT, RuleInputT, RulePatchT } from './schemas'

type Rule = typeof automationRules.$inferSelect
const invalid = (path: string, reason: string): never => fail(400, 'automation_invalid', { path, reason })

/** Admin: any rule; a project owner: rules of their own projects (map: CONFIRMAT). People only. */
async function assertCanManage(actor: Actor, scope: 'project' | 'installation', projectId: string | null, db: DbOrTx = getDb()) {
  if (actor.kind !== 'person' || actor.role === 'client') fail(403, 'agent_not_allowed')
  if (scope === 'installation') {
    if (actor.role !== 'admin') fail(403, 'automation_scope_forbidden')
    return null
  }
  const p = await requireVisibleProject(actor, projectId!, db)
  if (actor.role !== 'admin' && p.ownerId !== actor.userId) fail(403, 'automation_scope_forbidden')
  return p
}

/**
 * Rules the actor may read: installation rules for admins; project rules on visible projects for admins, the project
 * owner and the rule's creator. Nobody sees a rule about a project they cannot see.
 */
function visibleRules(actor: Actor) {
  if (actor.role === 'client') return sql`false`
  const onVisibleProject = sql`${automationRules.projectId} in (select ${projects.id} from ${projects} where ${projectVisible(actor)})`
  const owns = sql`exists (select 1 from ${projects} where ${projects.id} = ${automationRules.projectId} and ${projects.ownerId} = ${actor.userId})`
  // Agents (OR-6) read the rules of the projects they work on, to understand and propose them; never installation ones.
  if (actor.kind === 'agent') return onVisibleProject
  if (actor.role === 'admin') return sql`(${automationRules.scope} = 'installation' or ${onVisibleProject})`
  return sql`(${onVisibleProject} and (${owns} or ${automationRules.createdBy} = ${actor.userId}))`
}

/** Checks a rule against the catalogue (also used to create a template's rules in a new project). */
export async function validateRule(db: DbOrTx, input: { trigger: RuleInputT['trigger'], conditions: RuleInputT['conditions'], actions: RuleInputT['actions'] }, scope: 'project' | 'installation', projectId: string | null, creator: Actor | null) {
  const ev = EVENTS[input.trigger.type]
  if (!ev) return invalid('trigger.type', 'unknown_event')
  if (ev.installationOnly && scope === 'project') invalid('trigger.type', 'installation_only')
  const roles = new Set(rolesFor(ev))
  const allowed = new Set(ev.placeholders)
  // Trigger parameters (07): exactly the ones the event needs.
  const params = (input.trigger.params ?? {}) as Record<string, unknown>
  const has = (k: string) => params[k] !== undefined
  if (ev.params === 'schedule') {
    if (!has('frequency') || !has('time')) invalid('trigger.params', 'schedule_required')
    if (params.frequency === 'weekly' && !has('weekdays')) invalid('trigger.params.weekdays', 'required')
    if (params.frequency === 'monthly' && !has('dayOfMonth')) invalid('trigger.params.dayOfMonth', 'required')
    if (params.frequency !== 'weekly' && has('weekdays')) invalid('trigger.params.weekdays', 'not_allowed')
    if (params.frequency !== 'monthly' && has('dayOfMonth')) invalid('trigger.params.dayOfMonth', 'not_allowed')
  }
  else if (ev.params === 'days') { if (!has('days')) invalid('trigger.params.days', 'required') }
  else if (ev.params === 'percent') { if (!has('percent')) invalid('trigger.params.percent', 'required') }
  else if (ev.params === 'level') { if (Object.keys(params).some(k => k !== 'level')) invalid('trigger.params', 'not_allowed') }
  else if (Object.keys(params).length) invalid('trigger.params', 'not_allowed')
  for (const [i, c] of input.conditions.entries()) {
    const f = ev.fields.find(x => x.field === c.field)
    if (!f) invalid(`conditions.${i}.field`, 'unknown_field')
    for (const [j, v] of c.values.entries()) {
      if (v === null) continue
      if (f!.kind === 'user') await requireInternalUser(db, v, { allowInactive: true }).catch(() => invalid(`conditions.${i}.values.${j}`, 'unknown_user'))
      else if (!VALUE_OPTIONS[f!.kind].includes(v)) invalid(`conditions.${i}.values.${j}`, 'invalid_value')
    }
  }
  for (const [i, a] of input.actions.entries()) {
    const texts: [string, string | null | undefined][] = a.kind === 'notify' ? [['text', a.text]]
      : a.kind === 'task.create' ? [['title', a.title], ['description', a.description]]
        : a.kind === 'agent.message' ? [['title', a.title], ['text', a.text]] : []
    for (const [k, txt] of texts) {
      for (const ph of placeholdersIn(txt ?? '')) if (!allowed.has(ph)) invalid(`actions.${i}.${k}`, `unknown_placeholder:${ph}`)
    }
    if (a.kind === 'task.update' && !ev.hasTask) invalid(`actions.${i}`, 'needs_task_event')
    for (const r of [...(a.kind === 'notify' ? a.roles : []), ...('assigneeRole' in a && a.assigneeRole ? [a.assigneeRole] : [])]) {
      if (!roles.has(r)) invalid(`actions.${i}`, r === 'task_assignee' ? 'needs_task_event' : `role_not_for_event:${r}`)
    }
    if (a.kind === 'task.update' && !a.status && !a.priority && a.assigneeId === undefined && !a.assigneeRole) invalid(`actions.${i}`, 'nothing_to_change')
    if ((a.kind === 'task.create' || a.kind === 'task.update') && a.assigneeId) await requireInternalUser(db, a.assigneeId).catch(() => invalid(`actions.${i}.assigneeId`, 'unknown_user'))
    if (a.kind === 'notify') {
      if (!a.userIds.length && !a.roles.length) invalid(`actions.${i}.userIds`, 'no_recipients')
      for (const [j, u] of a.userIds.entries()) await requireInternalUser(db, u).catch(() => invalid(`actions.${i}.userIds.${j}`, 'unknown_user'))
    }
    if (a.kind === 'webhook') {
      const [d] = await db.select({ status: webhookDestinations.status }).from(webhookDestinations).where(eq(webhookDestinations.id, a.destinationId))
      if (!d || d.status === 'archived') invalid(`actions.${i}.destinationId`, 'unknown_destination')
    }
    if (a.kind === 'agent.message') {
      if (!a.threadId === !a.agentId) invalid(`actions.${i}`, 'thread_or_agent')
      if (a.agentId) {
        const [u] = await db.select({ kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, a.agentId))
        if (!u || u.kind !== 'agent' || u.role !== 'member' || u.banned) invalid(`actions.${i}.agentId`, 'unknown_agent')
      }
      // The creator must take part in the conversation (getThread is 404 otherwise), and it must still be open.
      if (a.threadId && creator) {
        const th = await getThread(creator, a.threadId).catch(() => invalid(`actions.${i}.threadId`, 'unknown_thread'))
        if (th.archivedAt) invalid(`actions.${i}.threadId`, 'thread_archived')
      }
    }
    // An installation-wide schedule has no project: a new task needs one named.
    if (a.kind === 'task.create' && !a.projectId && scope === 'installation' && (ev.params === 'schedule' || ev.installationOnly)) invalid(`actions.${i}.projectId`, 'required')
    if (a.kind === 'task.create' && a.projectId) {
      if (scope === 'project' && a.projectId !== projectId) invalid(`actions.${i}.projectId`, 'outside_rule_project')
      const [p] = await db.select({ id: projects.id }).from(projects).where(eq(projects.id, a.projectId))
      if (!p) invalid(`actions.${i}.projectId`, 'unknown_project')
    }
  }
}

const ruleColumns = {
  id: automationRules.id, name: automationRules.name, description: automationRules.description, scope: automationRules.scope,
  projectId: automationRules.projectId, projectName: projects.name, createdBy: automationRules.createdBy, createdByName: user.name,
  status: automationRules.status, pausedReason: automationRules.pausedReason, trigger: automationRules.trigger,
  conditions: automationRules.conditions, actions: automationRules.actions, version: automationRules.version,
  createdAt: automationRules.createdAt, updatedAt: automationRules.updatedAt,
  lastRunAt: sql<Date | null>`(select max(${automationRuns.createdAt}) from ${automationRuns} where ${automationRuns.ruleId} = ${automationRules.id})`.mapWith(v => (v ? new Date(v) : null)),
}

const baseQuery = (db: DbOrTx) => db.select(ruleColumns).from(automationRules)
  .leftJoin(projects, eq(projects.id, automationRules.projectId))
  .innerJoin(user, eq(user.id, automationRules.createdBy))

export async function listRules(actor: Actor, f: { projectId?: string, status?: Rule['status'][] } = {}) {
  return baseQuery(getDb()).where(and(
    visibleRules(actor),
    f.projectId ? eq(automationRules.projectId, f.projectId) : undefined,
    f.status?.length ? inArray(automationRules.status, f.status) : sql`${automationRules.status} <> 'archived'`,
  )).orderBy(desc(automationRules.createdAt)).limit(500)
}

export async function getRule(actor: Actor, id: string, db: DbOrTx = getDb()) {
  const [r] = await baseQuery(db).where(and(eq(automationRules.id, id), visibleRules(actor)))
  return r ?? notFound()
}

export async function createRule(actor: Actor, input: RuleInputT, key?: string) {
  const db = getDb()
  const projectId = input.scope === 'project' ? input.projectId ?? invalid('projectId', 'required') : null
  if (input.scope === 'installation' && input.projectId) invalid('projectId', 'not_allowed')
  await assertCanManage(actor, input.scope, projectId)
  await validateRule(db, input, input.scope, projectId, actor)
  const id = await onceByKey(actor.userId, key, 'automations.create', async (tx) => {
    const [r] = await tx.insert(automationRules).values({
      name: input.name, description: input.description ?? null, scope: input.scope, projectId, createdBy: actor.userId,
      trigger: input.trigger, conditions: input.conditions, actions: input.actions as AutomationAction[],
    }).returning({ id: automationRules.id })
    await audit(tx, actor, 'automation.create', 'automation_rule', r!.id, { name: input.name, scope: input.scope, projectId, trigger: input.trigger.type })
    return r!.id
  })
  return getRule(actor, id)
}

async function requireManageable(actor: Actor, id: string) {
  const r = await getRule(actor, id)
  await assertCanManage(actor, r.scope, r.projectId)
  if (r.status === 'archived') fail(409, 'automation_archived')
  return r
}

export async function updateRule(actor: Actor, id: string, patch: RulePatchT) {
  const db = getDb()
  const r = await requireManageable(actor, id)
  const next = { trigger: patch.trigger ?? r.trigger, conditions: patch.conditions ?? r.conditions, actions: (patch.actions ?? r.actions) as RuleInputT['actions'] }
  await validateRule(db, next as RuleInputT, r.scope, r.projectId, await loadActor(r.createdBy).catch(() => null))
  await db.transaction(async (tx) => {
    const [u] = await tx.update(automationRules).set({
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.description !== undefined ? { description: patch.description ?? null } : {}),
      trigger: next.trigger, conditions: next.conditions, actions: next.actions as AutomationAction[],
      version: sql`${automationRules.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(automationRules.id, id), eq(automationRules.version, patch.version))).returning({ id: automationRules.id })
    if (!u) fail(409, 'stale', { current: r })
    await audit(tx, actor, 'automation.update', 'automation_rule', id, { fields: Object.keys(patch).filter(k => k !== 'version') })
  })
  return getRule(actor, id)
}

/**
 * The creator must still be allowed to own this rule: active internal person, admin (installation rules) or owner of
 * the project (project rules), and able to see that project. Returns the creator as an actor, or the reason to pause.
 */
export async function creatorCheck(rule: Pick<Rule, 'createdBy' | 'scope' | 'projectId' | 'id'>, db: DbOrTx = getDb()): Promise<{ actor: Actor } | { reason: string }> {
  let creator: Actor
  try { creator = await loadActor(rule.createdBy, db) }
  catch { return { reason: 'creator_inactive' } }
  if (creator.kind !== 'person' || creator.role === 'client') return { reason: 'creator_inactive' }
  if (rule.scope === 'installation') return creator.role === 'admin' ? { actor: { ...creator, automation: { ruleId: rule.id } } } : { reason: 'creator_not_owner' }
  const [p] = await db.select({ ownerId: projects.ownerId }).from(projects).where(and(eq(projects.id, rule.projectId!), projectVisible(creator)))
  if (!p) return { reason: 'project_not_visible' }
  if (creator.role !== 'admin' && p.ownerId !== creator.userId) return { reason: 'creator_not_owner' }
  return { actor: { ...creator, automation: { ruleId: rule.id } } }
}

export async function setRuleStatus(actor: Actor, id: string, version: number, to: 'enabled' | 'disabled' | 'archived') {
  const db = getDb()
  const r = await requireManageable(actor, id)
  if (to === 'enabled') {
    const check = await creatorCheck(r)
    if ('reason' in check) fail(409, 'automation_creator_not_allowed', { reason: check.reason })
  }
  await db.transaction(async (tx) => {
    const [u] = await tx.update(automationRules).set({
      status: to, pausedReason: null, consecutiveFailures: to === 'enabled' ? 0 : sql`${automationRules.consecutiveFailures}`,
      version: sql`${automationRules.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(automationRules.id, id), eq(automationRules.version, version))).returning({ id: automationRules.id })
    if (!u) fail(409, 'stale', { current: r })
    await audit(tx, actor, `automation.${to === 'enabled' ? 'enable' : to === 'disabled' ? 'disable' : 'archive'}`, 'automation_rule', id, { from: r.status })
  })
  return getRule(actor, id)
}

/** Pause by the system (05): the reason is shown on the rule. */
export async function pauseRule(db: DbOrTx, ruleId: string, reason: string) {
  const [r] = await db.update(automationRules).set({ status: 'paused', pausedReason: reason, updatedAt: new Date() })
    .where(and(eq(automationRules.id, ruleId), eq(automationRules.status, 'enabled'))).returning()
  if (!r) return false // already paused, disabled or archived: one notice per pause
  await audit(db, null, 'automation.pause', 'automation_rule', ruleId, { reason })
  // The creator (if still active) and the admins who can see the rule learn it stopped, and why (05).
  const admins = await db.select({ id: user.id }).from(user).where(and(eq(user.role, 'admin'), eq(user.kind, 'person'), sql`coalesce(${user.banned}, false) = false`))
  const path = r.projectId ? `/projects/${r.projectId}` : '/settings?tab=automations'
  for (const id of new Set([r.createdBy, ...admins.map(a => a.id)])) {
    const to = await recipient(id)
    if (!to || to.kind !== 'person' || !(await getRule(to, ruleId, db).then(() => true, () => false))) continue
    await notify(db, { userId: id, kind: 'automation_paused', title: r.name, resourceType: 'automation_rule', resourceId: ruleId, path, dedupeKey: `paused:${ruleId}:${r.updatedAt.toISOString()}` })
  }
  return true
}

export async function listRuns(actor: Actor, id: string, f: { limit?: number, before?: Date | string } = {}) {
  await getRule(actor, id)
  return getDb().select({
    id: automationRuns.id, eventId: automationRuns.eventId, eventType: automationRuns.eventType, ruleVersion: automationRuns.ruleVersion,
    status: automationRuns.status, failedStep: automationRuns.failedStep, errorCode: automationRuns.errorCode, steps: automationRuns.steps,
    createdAt: automationRuns.createdAt, finishedAt: automationRuns.finishedAt,
    taskId: sql<string | null>`(${automationEvents.data}->>'taskId')`, taskTitle: sql<string | null>`(${automationEvents.data}->>'title')`,
  }).from(automationRuns)
    .leftJoin(automationEvents, eq(automationEvents.id, automationRuns.eventId))
    .where(and(eq(automationRuns.ruleId, id), f.before ? sql`${automationRuns.createdAt} < ${new Date(f.before)}` : undefined))
    .orderBy(desc(automationRuns.createdAt)).limit(Math.min(f.limit ?? 50, 200))
}

// ---- dry run (04): what the rule would do, with texts filled in, and no effect at all

function sampleEnvelope(rule: Pick<Rule, 'trigger' | 'projectId'>, actor: Actor): Envelope {
  return {
    id: null, type: rule.trigger.type, occurredAt: new Date().toISOString(), actor: { id: actor.userId, kind: 'person' },
    origin: 'user', projectId: rule.projectId, clientId: null, data: { ...EVENTS[rule.trigger.type]!.sample },
  }
}

export async function testRule(actor: Actor, id: string, input: { eventId?: string | null } = {}) {
  const db = getDb()
  const r = await getRule(actor, id)
  // Only events of this rule's type, on projects the caller sees, in the rule's project when it has one.
  const where = and(
    eq(automationEvents.type, r.trigger.type),
    sql`${automationEvents.projectId} in (select ${projects.id} from ${projects} where ${projectVisible(actor)})`,
    r.projectId ? eq(automationEvents.projectId, r.projectId) : undefined,
    input.eventId ? eq(automationEvents.id, input.eventId) : undefined,
  )
  const [ev] = await db.select().from(automationEvents).where(where).orderBy(desc(automationEvents.occurredAt)).limit(1)
  if (input.eventId && !ev) notFound()
  const env = ev ? envelopeOf(ev) : sampleEnvelope(r, actor)
  const conditions = evaluateConditions(r.conditions, env)
  const ctx = await renderContext(db, env)
  const actions = (r.actions as ActionT[]).map((a) => {
    if (a.kind === 'notify') return { kind: a.kind, text: render(a.text, ctx), recipients: a.userIds.length + a.roles.length }
    if (a.kind === 'task.create') return { kind: a.kind, text: render(a.title, ctx), recipients: null }
    if (a.kind === 'agent.message') return { kind: a.kind, text: render(a.text, ctx, escapeMarkdown), recipients: null }
    if (a.kind === 'webhook') return { kind: a.kind, text: null, recipients: null }
    return { kind: a.kind, text: [a.status, a.priority].filter(Boolean).join(', ') || null, recipients: null }
  })
  const creator = await creatorCheck(r)
  return { source: ev ? 'event' as const : 'sample' as const, event: env, conditions: conditions.results, passed: conditions.passed, actions, creatorProblem: 'reason' in creator ? creator.reason : null }
}
