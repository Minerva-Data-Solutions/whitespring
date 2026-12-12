// Project templates (v0.23.0, project-templates 02 and 04): what a template holds, who sees and manages it. A template
// is private to its creator until shared with the internal team; its creator or an admin edits, shares and archives it.
// Amounts (agreed amount, hourly price, hour-bank fee) are read and written only with the finance permission: without
// it they are neither shown nor saved, and editing keeps the stored ones. Templates are archived, never deleted.
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { projectTemplateAutomations, projectTemplateMilestones, projectTemplatePayments, projectTemplates, projectTemplateTasks, user } from '../../database/schema'
import { CONTRACT_TYPES, TASK_PRIORITIES } from '../../database/schema/work'
import { EVENTS } from '../automations/catalog'
import { Action, Condition, Trigger } from '../automations/schemas'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { PAYMENT_MOMENTS, PHASE_TONES } from '../../../shared/utils/offer'
import { Percent, Quantity } from '../accounting/documents'
import { Unit } from '../accounting/catalog'
import { scaled } from '../accounting/totals'
import { chainOrder } from './schedule'

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
const key = z.string().trim().min(1).max(40)
const days = z.number().int().min(-3650).max(3650)
const lag = z.number().int().min(0).max(365)

/** A quote line of a service (v0.37.0): what «Crea el pressupost» fills in; the tax is proposed when the quote is made. */
export const TemplateQuoteLine = z.object({
  catalogItemId: z.uuid().nullish().meta({ description: 'Catalogue item: omitted text, unit and price come from it' }),
  description: z.string().trim().min(1).max(2000).optional(),
  quantity: Quantity,
  unit: Unit.optional(),
  unitPrice: money.optional().meta({ description: 'Net price per unit (decimal string)' }),
  discountPercent: Percent.nullish(),
})

export const TemplatePayment = z.object({
  key,
  label: z.string().trim().min(1).max(200).meta({ description: 'What it bills, e.g. «Inici»' }),
  percent: Percent.refine(v => scaled(v, 3) > 0n, { message: 'more than 0' }).meta({ description: 'Share of the price; all shares add up to exactly 100' }),
  moment: z.enum(PAYMENT_MOMENTS).meta({ description: 'on_win (when the offer is won) · phase_end (with milestoneKey) · project_end · date (with offsetDays from the start)' }),
  milestoneKey: key.nullish(),
  offsetDays: days.nullish(),
})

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

/** A task of a service template (one level of subtasks; a chain of top-level tasks). */
export const TemplateTask = z.object({
  key, parentKey: key.nullish().meta({ description: 'A task of this template with no parent (one level)' }), milestoneKey: key.nullish(),
  title: z.string().trim().min(1).max(300), description: z.string().max(20000).nullish(), priority: z.enum(TASK_PRIORITIES).optional(),
  estimateMinutes: z.number().int().min(0).max(1_000_000).nullish(), dueOffsetDays: days.nullish(), role: z.string().trim().min(1).max(60).nullish(),
  afterKey: key.nullish().meta({ description: 'Due after this task (finish → start; top-level tasks only). `dueOffsetDays` is then ignored' }),
  lagMinDays: lag.nullish().meta({ description: 'Working days after the task it follows (0 = same day); null with `afterKey` = open lag (no date until someone sets it)' }),
  lagMaxDays: lag.nullish().meta({ description: 'Upper limit of a range (≥ lagMinDays): planned at the minimum, the maximum only warns' }),
  parallel: z.boolean().optional().meta({ description: 'Runs in parallel: its blocks never conflict in Today with another parallel task\'s' }),
  paymentKey: key.nullish().meta({ description: 'Waits for this share of `payments` (warns, never blocks)' }),
})
export const TemplatePhase = z.object({
  key, title: z.string().trim().min(1).max(300), offsetDays: days.nullish().meta({ description: 'Days from the start (0 = start); null = no date' }),
  tone: z.enum(PHASE_TONES).nullish().meta({ description: 'Phase colour; null = by position' }),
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
  milestones: z.array(TemplatePhase).max(50).default([]).meta({ description: 'Phases (milestones): each task may belong to one' }),
  tasks: z.array(TemplateTask).max(200).default([]),
  payments: z.array(TemplatePayment).max(20).default([]).meta({ description: 'Payment plan in percent (adding up to 100), each with its moment. Percentages are not amounts: everyone internal sees them' }),
  quoteLines: z.array(TemplateQuoteLine).max(100).nullish().meta({ description: 'Quote lines «Crea el pressupost» fills in; accounting flag only (omitted = keep, null = none)' }),
  automations: z.array(z.object({ name: z.string().trim().min(1).max(120), rule: TemplateRule })).max(20).default([])
    .meta({ description: 'Project rules, created paused. A person is written `role:<role>` (assigneeId, userIds, person conditions); no projectId or threadId' }),
})
export type TemplateInput = z.input<typeof TemplateBody>
type Parsed = z.output<typeof TemplateBody>

const AMOUNTS = ['agreedAmount', 'hourlyAmount'] as const
/** Whether the input sets any amount (the agent-proposal marker and the finance check use it). */
export const hasAmounts = (b: Partial<TemplateInput> | undefined) => !!b && (AMOUNTS.some(k => b[k] != null) || b.hourBank?.monthlyFee != null)

/** What `checkStructure` reads: also «Prepara el projecte» checks its edited structure with it (v0.37.0). */
export type Structure = Pick<Parsed, 'milestones' | 'tasks' | 'payments' | 'roles' | 'automations'>

/** Keys unique, parents one level deep, milestones and roles that exist: otherwise 400 with the paths. */
export function checkStructure(b: Structure) {
  const issues: { path: string, code: string }[] = []
  const mKeys = new Set(b.milestones.map(m => m.key))
  const tKeys = new Set(b.tasks.map(t => t.key))
  const pKeys = new Set(b.payments.map(p => p.key))
  if (mKeys.size !== b.milestones.length) issues.push({ path: 'milestones', code: 'duplicate_key' })
  if (pKeys.size !== b.payments.length) issues.push({ path: 'payments', code: 'duplicate_key' })
  if (tKeys.size !== b.tasks.length) issues.push({ path: 'tasks', code: 'duplicate_key' })
  const parents = new Map(b.tasks.map(t => [t.key, t.parentKey ?? null]))
  const roles = new Set(b.roles)
  b.tasks.forEach((t, i) => {
    if (t.parentKey && (!tKeys.has(t.parentKey) || parents.get(t.parentKey) || t.parentKey === t.key)) issues.push({ path: `tasks.${i}.parentKey`, code: 'invalid_parent' })
    if (t.milestoneKey && !mKeys.has(t.milestoneKey)) issues.push({ path: `tasks.${i}.milestoneKey`, code: 'not_found' })
    if (t.role && !roles.has(t.role)) issues.push({ path: `tasks.${i}.role`, code: 'role_unknown' })
    if (t.afterKey && (!tKeys.has(t.afterKey) || t.afterKey === t.key || t.parentKey || parents.get(t.afterKey))) issues.push({ path: `tasks.${i}.afterKey`, code: 'invalid_after' })
    if ((t.lagMinDays != null || t.lagMaxDays != null) && !t.afterKey) issues.push({ path: `tasks.${i}.lagMinDays`, code: 'after_required' })
    if (t.lagMaxDays != null && (t.lagMinDays == null || t.lagMaxDays < t.lagMinDays)) issues.push({ path: `tasks.${i}.lagMaxDays`, code: 'invalid_range' })
    if (t.paymentKey && !pKeys.has(t.paymentKey)) issues.push({ path: `tasks.${i}.paymentKey`, code: 'not_found' })
  })
  b.payments.forEach((p, i) => {
    if ((p.moment === 'phase_end') !== !!p.milestoneKey || (p.milestoneKey && !mKeys.has(p.milestoneKey))) issues.push({ path: `payments.${i}.milestoneKey`, code: 'invalid_payment' })
    if ((p.moment === 'date') !== (p.offsetDays != null)) issues.push({ path: `payments.${i}.offsetDays`, code: 'invalid_payment' })
  })
  if (b.payments.length && b.payments.reduce((a, p) => a + scaled(p.percent, 3), 0n) !== 100_000n) issues.push({ path: 'payments', code: 'payment_plan_mismatch' })
  if (!issues.length) chainOrder(b.tasks.map(t => ({ key: t.key, afterKey: t.afterKey ?? null }))) // 400 dependency_cycle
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

/** Mine or shared with the team (v0.37.0: also the names of the services on offers). */
export const canSeeTemplate = (actor: Actor) => or(eq(projectTemplates.createdBy, actor.userId), isNotNull(projectTemplates.sharedAt))!
const canSee = canSeeTemplate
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
  // Quote lines are accounting: without the flag they are neither accepted nor touched.
  if (raw.quoteLines != null && !actor.canManageAccounting) fail(403, 'accounting_forbidden')
  const finance = actor.canViewFinance
  return {
    name: b.name, description: b.description ?? null, currency: b.currency ?? null,
    ...(b.contractType ? { contractType: b.contractType } : {}), ...(b.billingIncrementMinutes ? { billingIncrementMinutes: b.billingIncrementMinutes } : {}),
    budgetMinutes: b.budgetMinutes ?? null, hourBankMinutes: b.hourBank?.includedMinutes ?? null, roles: b.roles,
    ...(finance && 'agreedAmount' in raw ? { agreedAmount: b.agreedAmount ?? null } : {}),
    ...(finance && 'hourlyAmount' in raw ? { hourlyAmount: b.hourlyAmount ?? null } : {}),
    ...(finance && raw.hourBank !== undefined ? { hourBankFee: b.hourBank?.monthlyFee ?? null } : {}),
    ...(actor.canManageAccounting && raw.quoteLines !== undefined ? { quoteLines: (b.quoteLines ?? null) as Record<string, unknown>[] | null } : {}),
  }
}

async function writeStructure(tx: Tx, templateId: string, b: Parsed) {
  await tx.delete(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, templateId))
  await tx.delete(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, templateId))
  await tx.delete(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, templateId))
  await tx.delete(projectTemplatePayments).where(eq(projectTemplatePayments.templateId, templateId))
  if (b.milestones.length) await tx.insert(projectTemplateMilestones).values(b.milestones.map((m, i) => ({ templateId, key: m.key, title: m.title, offsetDays: m.offsetDays ?? null, tone: m.tone ?? null, position: i })))
  if (b.payments.length) {
    await tx.insert(projectTemplatePayments).values(b.payments.map((p, i) => ({
      templateId, key: p.key, label: p.label, percent: p.percent, moment: p.moment, milestoneKey: p.milestoneKey ?? null, offsetDays: p.offsetDays ?? null, position: i,
    })))
  }
  if (b.tasks.length) {
    await tx.insert(projectTemplateTasks).values(b.tasks.map((t, i) => ({
      templateId, key: t.key, parentKey: t.parentKey ?? null, milestoneKey: t.milestoneKey ?? null, title: t.title, description: t.description ?? null,
      priority: t.priority ?? 'normal', estimateMinutes: t.estimateMinutes ?? null, dueOffsetDays: t.dueOffsetDays ?? null, role: t.role ?? null, position: i,
      afterKey: t.afterKey ?? null, lagMinDays: t.afterKey ? t.lagMinDays ?? null : null, lagMaxDays: t.afterKey ? t.lagMaxDays ?? null : null,
      parallel: t.parallel ?? false, paymentKey: t.paymentKey ?? null,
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
    await audit(tx, actor, 'template.create', 'project_template', t!.id, { tasks: b.tasks.length, milestones: b.milestones.length, automations: b.automations.length, payments: b.payments.length, ...opts.auditExtra })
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
const paymentView = (p: typeof projectTemplatePayments.$inferSelect) => ({ key: p.key, label: p.label, percent: p.percent, moment: p.moment, milestoneKey: p.milestoneKey, offsetDays: p.offsetDays })

export async function getTemplate(actor: Actor, id: string) {
  const db = getDb()
  const t = await visibleTemplate(actor, id, db)
  const [milestones, tasks, automations, [creator], payments] = await Promise.all([
    db.select().from(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, id)).orderBy(asc(projectTemplateMilestones.position)),
    db.select().from(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, id)).orderBy(asc(projectTemplateTasks.position)),
    db.select().from(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, id)).orderBy(asc(projectTemplateAutomations.position)),
    db.select({ name: user.name }).from(user).where(eq(user.id, t.createdBy)),
    db.select().from(projectTemplatePayments).where(eq(projectTemplatePayments.templateId, id)).orderBy(asc(projectTemplatePayments.position)),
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
    milestones: milestones.map(m => ({ key: m.key, title: m.title, offsetDays: m.offsetDays, tone: m.tone })),
    tasks: tasks.map(x => ({
      key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes, dueOffsetDays: x.dueOffsetDays, role: x.role,
      afterKey: x.afterKey, lagMinDays: x.lagMinDays, lagMaxDays: x.lagMaxDays, parallel: x.parallel, paymentKey: x.paymentKey,
    })),
    payments: payments.map(paymentView),
    // Quote lines only with the accounting flag: absent otherwise.
    ...(actor.canManageAccounting ? { quoteLines: (t.quoteLines ?? null) as z.output<typeof TemplateQuoteLine>[] | null } : {}),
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
  // What the service cards show (v0.37.0): its phases and its payment plan, in order.
  const ids = rows.map(r => r.id)
  const [phases, plans] = ids.length
    ? await Promise.all([
        db.select({ templateId: projectTemplateMilestones.templateId, key: projectTemplateMilestones.key, title: projectTemplateMilestones.title, tone: projectTemplateMilestones.tone })
          .from(projectTemplateMilestones).where(inArray(projectTemplateMilestones.templateId, ids)).orderBy(asc(projectTemplateMilestones.position)),
        db.select().from(projectTemplatePayments).where(inArray(projectTemplatePayments.templateId, ids)).orderBy(asc(projectTemplatePayments.position)),
      ])
    : [[], []]
  return rows.map(r => ({
    id: r.id, name: r.name, description: r.description, createdByName: r.createdByName, mine: r.createdBy === actor.userId, canManage: canManage(actor, r),
    shared: !!r.sharedAt, archived: !!r.archivedAt, roles: r.roles, tasks: r.tasks, milestones: r.milestones, version: r.version, updatedAt: r.updatedAt.toISOString(),
    phases: phases.filter(p => p.templateId === r.id).map(p => ({ key: p.key, title: p.title, tone: p.tone })),
    payments: plans.filter(p => p.templateId === r.id).map(paymentView),
  }))
}
