// Project templates (v0.20.0, project-templates 02 and 04): what a template holds, who sees and manages it. A template
// is private to its creator until shared with the internal team; its creator or an admin edits, shares and archives it.
// Amounts (agreed amount, hourly price, hour-bank fee) are read and written only with the finance permission: without
// it they are neither shown nor saved, and editing keeps the stored ones. Templates are archived, never deleted.
import { and, asc, desc, eq, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { projectTemplateAutomations, projectTemplateMilestones, projectTemplates, projectTemplateTasks, user } from '../../database/schema'
import { CONTRACT_TYPES, TASK_PRIORITIES } from '../../database/schema/work'
import { EVENTS } from '../automations/catalog'
import { Action, Condition, Trigger } from '../automations/schemas'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
const key = z.string().trim().min(1).max(40)
const days = z.number().int().min(-3650).max(3650)

/**
 * In a template a person is a role: rule actions and conditions write `role:<role>` where a rule of a project names a
 * person (`assigneeId`, `userIds`, conditions on a person field); creating a project puts the person chosen for it.
 */
export const ROLE_REF = 'role:'
export const roleRef = (role: string) => `${ROLE_REF}${role}`

export const TemplateRule = z.object({
  description: z.string().trim().max(2000).nullish(),
  trigger: Trigger,
  conditions: z.array(Condition).max(10).default([]),
  actions: z.array(Action).min(1).max(5),
})

export const TemplateBody = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(20000).nullish().meta({ description: 'Markdown' }),
  currency: z.string().regex(/^[A-Z]{3}$/).nullish().meta({ description: 'Default the installation\'s when a project is created' }),
  contractType: z.enum(CONTRACT_TYPES).optional(),
  billingIncrementMinutes: z.union([z.literal(1), z.literal(6), z.literal(15), z.literal(30)]).optional(),
  budgetMinutes: z.number().int().min(0).max(10_000_000).nullish().meta({ description: 'Hours budget, in minutes' }),
  agreedAmount: money.nullish().meta({ description: 'Finance permission only; omitted = keep, null = none' }),
  hourlyAmount: money.nullish().meta({ description: 'Hourly price (hourly and hour-bank contracts); finance permission only' }),
  hourBank: z.object({ includedMinutes: z.number().int().min(0).max(1_000_000), monthlyFee: money.nullish() }).nullish().meta({ description: 'Hour-bank terms; the fee needs the finance permission' }),
  roles: z.array(z.string().trim().min(1).max(60)).max(20).default([]).meta({ description: 'Named roles, e.g. «Disseny»; a person is chosen for each when a project is created' }),
  milestones: z.array(z.object({ key, title: z.string().trim().min(1).max(300), offsetDays: days.nullish().meta({ description: 'Days from the start (0 = start); null = no date' }) })).max(50).default([]),
  tasks: z.array(z.object({
    key, parentKey: key.nullish().meta({ description: 'A task of this template with no parent (one level)' }), milestoneKey: key.nullish(),
    title: z.string().trim().min(1).max(300), description: z.string().max(20000).nullish(), priority: z.enum(TASK_PRIORITIES).optional(),
    estimateMinutes: z.number().int().min(0).max(1_000_000).nullish(), dueOffsetDays: days.nullish(), role: z.string().trim().min(1).max(60).nullish(),
  })).max(200).default([]),
  automations: z.array(z.object({ name: z.string().trim().min(1).max(120), rule: TemplateRule })).max(20).default([])
    .meta({ description: 'Project rules, created paused. A person is written `role:<role>` (assigneeId, userIds, person conditions); no projectId or threadId' }),
})
export type TemplateInput = z.input<typeof TemplateBody>
type Parsed = z.output<typeof TemplateBody>

const AMOUNTS = ['agreedAmount', 'hourlyAmount'] as const
/** Whether the input sets any amount (the agent-proposal marker and the finance check use it). */
export const hasAmounts = (b: Partial<TemplateInput> | undefined) => !!b && (AMOUNTS.some(k => b[k] != null) || b.hourBank?.monthlyFee != null)

/** Keys unique, parents one level deep, milestones and roles that exist: otherwise 400 with the paths. */
function checkStructure(b: Parsed) {
  const issues: { path: string, code: string }[] = []
  const mKeys = new Set(b.milestones.map(m => m.key))
  const tKeys = new Set(b.tasks.map(t => t.key))
  if (mKeys.size !== b.milestones.length) issues.push({ path: 'milestones', code: 'duplicate_key' })
  if (tKeys.size !== b.tasks.length) issues.push({ path: 'tasks', code: 'duplicate_key' })
  const parents = new Map(b.tasks.map(t => [t.key, t.parentKey ?? null]))
  const roles = new Set(b.roles)
  b.tasks.forEach((t, i) => {
    if (t.parentKey && (!tKeys.has(t.parentKey) || parents.get(t.parentKey) || t.parentKey === t.key)) issues.push({ path: `tasks.${i}.parentKey`, code: 'invalid_parent' })
    if (t.milestoneKey && !mKeys.has(t.milestoneKey)) issues.push({ path: `tasks.${i}.milestoneKey`, code: 'not_found' })
    if (t.role && !roles.has(t.role)) issues.push({ path: `tasks.${i}.role`, code: 'role_unknown' })
  })
  // People in rules are roles of this template, never someone in particular.
  const person = (v: string | null | undefined, path: string) => {
    if (v != null && !(v.startsWith(ROLE_REF) && roles.has(v.slice(ROLE_REF.length)))) issues.push({ path, code: 'role_unknown' })
  }
  b.automations.forEach(({ rule }, i) => {
    const userFields = new Set((EVENTS[rule.trigger.type]?.fields ?? []).filter(f => f.kind === 'user').map(f => f.field))
    rule.conditions.forEach((c, j) => { if (userFields.has(c.field)) c.values.forEach((v, k) => person(v, `automations.${i}.rule.conditions.${j}.values.${k}`)) })
    rule.actions.forEach((a, j) => {
      const at = `automations.${i}.rule.actions.${j}`
      if (a.kind === 'task.create' || a.kind === 'task.update') person(a.assigneeId, `${at}.assigneeId`)
      if (a.kind === 'notify') a.userIds.forEach((u, k) => person(u, `${at}.userIds.${k}`))
      if (a.kind === 'task.create' && a.projectId) issues.push({ path: `${at}.projectId`, code: 'not_allowed' })
      if (a.kind === 'agent.message' && a.threadId) issues.push({ path: `${at}.threadId`, code: 'not_allowed' })
    })
  })
  if (issues.length) fail(400, 'validation_error', { issues })
}

const canSee = (actor: Actor) => or(eq(projectTemplates.createdBy, actor.userId), isNotNull(projectTemplates.sharedAt))!
const canManage = (actor: Actor, t: { createdBy: string }) => t.createdBy === actor.userId || actor.role === 'admin'

/** A template `actor` can see; 404 otherwise (a private template of someone else does not exist for them). */
export async function visibleTemplate(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireInternal(actor)
  const [t] = await db.select().from(projectTemplates).where(and(eq(projectTemplates.id, id), canSee(actor)))
  return t ?? notFound()
}

async function manageable(actor: Actor, id: string, db: DbOrTx) {
  const t = await visibleTemplate(actor, id, db)
  if (!canManage(actor, t)) fail(403, 'forbidden')
  return t
}

/** The columns an input writes; amounts only with the finance permission (omitted = keep). */
function columns(actor: Actor, b: Parsed, raw: Partial<TemplateInput>) {
  if (hasAmounts(raw) && !actor.canViewFinance) fail(403, 'finance_forbidden')
  const finance = actor.canViewFinance
  return {
    name: b.name, description: b.description ?? null, currency: b.currency ?? null,
    ...(b.contractType ? { contractType: b.contractType } : {}), ...(b.billingIncrementMinutes ? { billingIncrementMinutes: b.billingIncrementMinutes } : {}),
    budgetMinutes: b.budgetMinutes ?? null, hourBankMinutes: b.hourBank?.includedMinutes ?? null, roles: b.roles,
    ...(finance && 'agreedAmount' in raw ? { agreedAmount: b.agreedAmount ?? null } : {}),
    ...(finance && 'hourlyAmount' in raw ? { hourlyAmount: b.hourlyAmount ?? null } : {}),
    ...(finance && raw.hourBank !== undefined ? { hourBankFee: b.hourBank?.monthlyFee ?? null } : {}),
  }
}

async function writeStructure(tx: Tx, templateId: string, b: Parsed) {
  await tx.delete(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, templateId))
  await tx.delete(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, templateId))
  await tx.delete(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, templateId))
  if (b.milestones.length) await tx.insert(projectTemplateMilestones).values(b.milestones.map((m, i) => ({ templateId, key: m.key, title: m.title, offsetDays: m.offsetDays ?? null, position: i })))
  if (b.tasks.length) {
    await tx.insert(projectTemplateTasks).values(b.tasks.map((t, i) => ({
      templateId, key: t.key, parentKey: t.parentKey ?? null, milestoneKey: t.milestoneKey ?? null, title: t.title, description: t.description ?? null,
      priority: t.priority ?? 'normal', estimateMinutes: t.estimateMinutes ?? null, dueOffsetDays: t.dueOffsetDays ?? null, role: t.role ?? null, position: i,
    })))
  }
  if (b.automations.length) await tx.insert(projectTemplateAutomations).values(b.automations.map((a, i) => ({ templateId, name: a.name, rule: a.rule as Record<string, unknown>, position: i })))
}

function parse(raw: unknown) {
  const r = TemplateBody.safeParse(raw)
  if (!r.success) fail(400, 'validation_error', { issues: r.error.issues.map(i => ({ path: i.path.join('.'), code: i.code })) })
  checkStructure(r.data!)
  return r.data!
}

/** Create a template from scratch (private). Called by save-as-template too, with what it took from a project. */
export async function createTemplate(actor: Actor, raw: TemplateInput, key?: string, opts: { auditExtra?: Record<string, unknown> } = {}) {
  requireInternal(actor)
  const b = parse(raw)
  const cols = columns(actor, b, raw)
  const created = await onceByKey(actor.userId, key, 'project_templates.create', async (tx) => {
    const [t] = await tx.insert(projectTemplates).values({ ...cols, createdBy: actor.userId }).returning({ id: projectTemplates.id })
    await writeStructure(tx, t!.id, b)
    await audit(tx, actor, 'template.create', 'project_template', t!.id, { tasks: b.tasks.length, milestones: b.milestones.length, automations: b.automations.length, ...opts.auditExtra })
    return { id: t!.id }
  })
  return getTemplate(actor, created.id)
}

/** Replace a template's content (optimistic `version`). Amounts omitted are kept; without the permission they are kept too. */
export async function updateTemplate(actor: Actor, id: string, raw: TemplateInput & { version: number }) {
  const b = parse(raw)
  await getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    if (t.archivedAt) fail(409, 'template_archived')
    const done = await tx.update(projectTemplates).set({ ...columns(actor, b, raw), version: sql`${projectTemplates.version} + 1`, updatedAt: new Date() })
      .where(and(eq(projectTemplates.id, id), eq(projectTemplates.version, raw.version))).returning({ id: projectTemplates.id })
    if (!done.length) fail(409, 'stale')
    await writeStructure(tx, id, b)
    await audit(tx, actor, 'template.update', 'project_template', id, { tasks: b.tasks.length, milestones: b.milestones.length })
  })
  return getTemplate(actor, id)
}

/** Share with the whole internal team, or make it private again (its creator or an admin; audited). */
export async function setTemplateShared(actor: Actor, id: string, shared: boolean) {
  await getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    if (!!t.sharedAt === shared) return
    await tx.update(projectTemplates).set({ sharedAt: shared ? new Date() : null, sharedBy: shared ? actor.userId : null, version: sql`${projectTemplates.version} + 1`, updatedAt: new Date() }).where(eq(projectTemplates.id, id))
    await audit(tx, actor, shared ? 'template.share' : 'template.unshare', 'project_template', id)
  })
  return getTemplate(actor, id)
}

/** Archive (out of the lists and the picker) or bring back. Projects created from it never change. */
export async function archiveTemplate(actor: Actor, id: string, archived: boolean) {
  await getDb().transaction(async (tx) => {
    const t = await manageable(actor, id, tx)
    if (!!t.archivedAt === archived) return
    await tx.update(projectTemplates).set({ archivedAt: archived ? new Date() : null, version: sql`${projectTemplates.version} + 1`, updatedAt: new Date() }).where(eq(projectTemplates.id, id))
    await audit(tx, actor, archived ? 'template.archive' : 'template.unarchive', 'project_template', id)
  })
  return getTemplate(actor, id)
}

const iso = (d: Date | null) => d?.toISOString() ?? null

export async function getTemplate(actor: Actor, id: string) {
  const db = getDb()
  const t = await visibleTemplate(actor, id, db)
  const [milestones, tasks, automations, [creator]] = await Promise.all([
    db.select().from(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, id)).orderBy(asc(projectTemplateMilestones.position)),
    db.select().from(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, id)).orderBy(asc(projectTemplateTasks.position)),
    db.select().from(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, id)).orderBy(asc(projectTemplateAutomations.position)),
    db.select({ name: user.name }).from(user).where(eq(user.id, t.createdBy)),
  ])
  const finance = actor.canViewFinance
  return {
    id: t.id, name: t.name, description: t.description, createdBy: t.createdBy, createdByName: creator?.name ?? '',
    mine: t.createdBy === actor.userId, canManage: canManage(actor, t), shared: !!t.sharedAt, sharedAt: iso(t.sharedAt), archived: !!t.archivedAt,
    currency: t.currency, contractType: t.contractType, billingIncrementMinutes: t.billingIncrementMinutes, budgetMinutes: t.budgetMinutes,
    // Amounts only with the finance permission: absent otherwise (not null, which would read as «none»).
    ...(finance ? { agreedAmount: t.agreedAmount, hourlyAmount: t.hourlyAmount } : {}),
    hourBank: t.hourBankMinutes === null && t.hourBankFee === null ? null : { includedMinutes: t.hourBankMinutes ?? 0, ...(finance ? { monthlyFee: t.hourBankFee } : {}) },
    roles: t.roles,
    milestones: milestones.map(m => ({ key: m.key, title: m.title, offsetDays: m.offsetDays })),
    tasks: tasks.map(x => ({ key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes, dueOffsetDays: x.dueOffsetDays, role: x.role })),
    automations: automations.map(a => ({ id: a.id, name: a.name, rule: a.rule })),
    version: t.version, createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(),
  }
}

/** Mine and the shared ones, active (or archived), by name. */
export async function listTemplates(actor: Actor, f: { archived?: boolean, q?: string } = {}) {
  requireInternal(actor)
  const db = getDb()
  const rows = await db.select({
    id: projectTemplates.id, name: projectTemplates.name, description: projectTemplates.description, createdBy: projectTemplates.createdBy, createdByName: user.name,
    sharedAt: projectTemplates.sharedAt, archivedAt: projectTemplates.archivedAt, roles: projectTemplates.roles, version: projectTemplates.version, updatedAt: projectTemplates.updatedAt,
    tasks: sql<number>`(select count(*)::int from ${projectTemplateTasks} where ${projectTemplateTasks.templateId} = ${projectTemplates.id})`,
    milestones: sql<number>`(select count(*)::int from ${projectTemplateMilestones} where ${projectTemplateMilestones.templateId} = ${projectTemplates.id})`,
  }).from(projectTemplates).innerJoin(user, eq(user.id, projectTemplates.createdBy)).where(and(
    canSee(actor),
    f.archived ? isNotNull(projectTemplates.archivedAt) : isNull(projectTemplates.archivedAt),
    f.q?.trim() ? ilike(projectTemplates.name, `%${f.q.trim().replace(/[\\%_]/g, m => `\\${m}`)}%`) : undefined,
  )).orderBy(asc(projectTemplates.name), desc(projectTemplates.updatedAt))
  return rows.map(r => ({
    id: r.id, name: r.name, description: r.description, createdByName: r.createdByName, mine: r.createdBy === actor.userId, canManage: canManage(actor, r),
    shared: !!r.sharedAt, archived: !!r.archivedAt, roles: r.roles, tasks: r.tasks, milestones: r.milestones, version: r.version, updatedAt: r.updatedAt.toISOString(),
  }))
}
