// Create a project from a template (v0.23.0, project-templates OR-3): the whole project in one transaction — milestones
// and tasks with dates from the start day (a non-working day moves to the next working one), a person for each role,
// the contract and (finance permission only) its amounts, and the template's rules, paused, created by whoever creates
// the project. `preview` returns what would be created without writing anything. The project never follows the template.
import { and, asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { automationRules, hourBankTerms, internalMemberships, milestones, projectPayments, projects, projectTemplateAutomations, projectTemplatePayments, projectTemplates, projectTemplateMilestones, projectTemplateTasks, tasks, user } from '../../database/schema'
import type { AutomationAction } from '../../database/schema/automations'
import { addDays } from '../../../shared/utils/tz'
import { requireInternal, requireInternalUser, type Actor } from '../access/actor'
import { audit } from '../audit'
import { emitEvent, taskEventData } from '../automations/events'
import { EVENTS } from '../automations/catalog'
import { validateRule } from '../automations/rules'
import type { ActionT, ConditionT, RuleInputT } from '../automations/schemas'
import { fail } from '../errors'
import { onceByKey } from '../idempotency'
import { civilDate, getProject, insertProject, type ProjectInput } from '../projects'
import { getSettings } from '../settings'
import { checkStructure, ROLE_REF, visibleTemplate } from './templates'
import { PlanEdits } from './win-template'
import { workdays } from './workdays'
import { scheduleTasks, type SchedWarning } from './schedule'
import { notify, recipient } from '../notifications'
import { projectVisible } from '../access/scope'
import { toneAt, type PaymentMoment, type PhaseTone, type UnscheduledReason } from '../../../shared/utils/offer'

const money = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const InstantiateBody = z.object({
  name: z.string().trim().min(1).max(200),
  areaId: z.uuid(),
  clientId: z.uuid().nullish(),
  ownerId: z.string().min(1).max(100).nullish().meta({ description: 'A person; default: who creates it' }),
  currency: z.string().regex(/^[A-Z]{3}$/).nullish().meta({ description: 'Default: the template\'s, else the installation\'s. A different currency than the template\'s drops its amounts' }),
  startDate: date.nullish().meta({ description: 'Day 0 of the template; without it the project has no dates' }),
  roles: z.record(z.string().min(1).max(60), z.string().min(1).max(100).nullable()).default({}).meta({ description: 'Template role → user id; null or missing = nobody (tasks unassigned)' }),
  amounts: z.object({ agreedAmount: money.nullish(), hourlyAmount: money.nullish(), hourBankFee: money.nullish() }).optional()
    .meta({ description: 'Override the template\'s amounts (finance permission only); null = none' }),
  preview: z.boolean().default(false).meta({ description: 'Only compute what would be created (dates, people, warnings); nothing is written' }),
  ...PlanEdits.shape,
})
export type InstantiateInput = z.input<typeof InstantiateBody>

/** Whether creating from this template could set amounts (the agent-proposal marker). */
export async function templateHasAmounts(id: string | undefined) {
  if (!id || !z.uuid().safeParse(id).success) return false
  const [t] = await getDb().select({ a: projectTemplates.agreedAmount, h: projectTemplates.hourlyAmount, f: projectTemplates.hourBankFee }).from(projectTemplates).where(eq(projectTemplates.id, id))
  return !!t && (t.a != null || t.h != null || t.f != null)
}

export type Warning =
  | { code: 'no_schedule' } | { code: 'no_start_date' } | { code: 'moved_to_workday', count: number }
  | { code: 'amounts_not_copied', reason: 'finance_permission' | 'currency' } | { code: 'hour_bank_without_fee' }
  | { code: 'role_unassigned', role: string } | { code: 'automations_need_person' }
  | { code: 'automation_omitted', automation: string } | { code: 'automation_action_omitted', automation: string }
  | { code: 'payment_wait_omitted', count: number }

type TemplateRow = typeof projectTemplates.$inferSelect
type ChainWarning = { code: SchedWarning, key: string }
type StoredRule = { trigger: RuleInputT['trigger'], conditions: ConditionT[], actions: ActionT[], description?: string | null }

/** A template rule with each `role:<role>` replaced by its person; null when a condition needs someone nobody is. */
function resolveRule(rule: StoredRule, personOf: (role: string) => string | null, name: string, warnings: Warning[]): StoredRule | null {
  const person = (v: string) => (v.startsWith(ROLE_REF) ? personOf(v.slice(ROLE_REF.length)) : v)
  const userFields = new Set((EVENTS[rule.trigger.type]?.fields ?? []).filter(f => f.kind === 'user').map(f => f.field))
  const conditions: ConditionT[] = []
  for (const c of rule.conditions) {
    if (!userFields.has(c.field)) { conditions.push(c); continue }
    const values = c.values.map(v => (v == null ? null : person(v)))
    // A condition on a role nobody holds would read as «unassigned»: the rule is left out instead.
    if (values.some((v, i) => v == null && c.values[i] != null)) { warnings.push({ code: 'automation_omitted', automation: name }); return null }
    conditions.push({ ...c, values })
  }
  const actions: ActionT[] = []
  for (const a of rule.actions) {
    if ((a.kind === 'task.create' || a.kind === 'task.update') && a.assigneeId) {
      const u = person(a.assigneeId)
      if (!u && a.kind === 'task.update' && !a.status && !a.priority && !a.assigneeRole) { warnings.push({ code: 'automation_action_omitted', automation: name }); continue }
      actions.push({ ...a, assigneeId: u } as ActionT)
      continue
    }
    if (a.kind === 'notify' && a.userIds.length) {
      const userIds = a.userIds.map(person).filter((u): u is string => !!u)
      if (userIds.length < a.userIds.length) warnings.push({ code: 'automation_action_omitted', automation: name })
      if (userIds.length || a.roles.length) actions.push({ ...a, userIds })
      continue
    }
    actions.push(a)
  }
  if (!actions.length) { warnings.push({ code: 'automation_omitted', automation: name }); return null }
  return { ...rule, conditions, actions }
}

export interface PlanTask {
  key: string, parentKey: string | null, milestoneKey: string | null, title: string, description: string | null, priority: typeof projectTemplateTasks.$inferSelect['priority']
  estimateMinutes: number | null, dueDate: string | null, role: string | null, assigneeId: string | null, dueOffsetDays: number | null
  afterKey: string | null, lagMinDays: number | null, lagMaxDays: number | null, parallel: boolean, paymentKey: string | null
  /** v0.37.0: set by hand, why it has no date, what its date warns about. */
  pinned: boolean, unscheduled: UnscheduledReason | null, chainWarnings: SchedWarning[]
}
export interface PlanPayment { key: string, label: string, percent: string, moment: PaymentMoment, milestoneKey: string | null, dueDate: string | null }
export interface Plan {
  t: TemplateRow
  currency: string
  amounts: { agreedAmount: string | null, hourlyAmount: string | null, hourBankFee: string | null }
  /** The caller chose «no price» explicitly (`amounts.hourlyAmount: null`): nothing is inherited either. */
  noPrice?: boolean
  milestones: { key: string, title: string, dueDate: string | null, tone: PhaseTone, offsetDays: number | null }[]
  tasks: PlanTask[]
  payments: PlanPayment[]
  rules: { name: string, rule: StoredRule }[]
  warnings: Warning[]
}

/** Years of holidays a chain's dates may need (lags add working days from the start onwards). */
const CHAIN_SPAN_DAYS = 3 * 366

export type PlanInput = Pick<z.output<typeof InstantiateBody>, 'roles' | 'startDate' | 'currency' | 'amounts' | 'milestones' | 'tasks'>

/**
 * `trusted` (v0.37.0): preparing a project that was won with this service — the template is the project's own record,
 * read even if it was archived since or is private to whoever made the offer.
 */
export async function plan(db: DbOrTx, actor: Actor, templateId: string, input: PlanInput, opts: { trusted?: boolean } = {}): Promise<Plan> {
  const t = opts.trusted ? (await db.select().from(projectTemplates).where(eq(projectTemplates.id, templateId)))[0] ?? fail(404, 'not_found') : await visibleTemplate(actor, templateId, db)
  if (t.archivedAt && !opts.trusted) fail(409, 'template_archived')
  const [tms, tts, autos, pays, settings] = await Promise.all([
    db.select().from(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, t.id)).orderBy(asc(projectTemplateMilestones.position)),
    db.select().from(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, t.id)).orderBy(asc(projectTemplateTasks.position)),
    db.select().from(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, t.id)).orderBy(asc(projectTemplateAutomations.position)),
    db.select().from(projectTemplatePayments).where(eq(projectTemplatePayments.templateId, t.id)).orderBy(asc(projectTemplatePayments.position)),
    getSettings(),
  ])
  const warnings: Warning[] = []
  // The structure: the template's, or the one edited in «Prepara el projecte» (checked like a template's).
  const ms = input.milestones ? input.milestones.map(m => ({ key: m.key, title: m.title, offsetDays: m.offsetDays ?? null, tone: m.tone ?? null })) : tms
  const described = new Map(tts.map(x => [x.key, x.description]))
  const ts = input.tasks
    ? input.tasks.map(x => ({
        key: x.key, parentKey: x.parentKey ?? null, milestoneKey: x.milestoneKey ?? null, title: x.title, description: x.description !== undefined ? x.description ?? null : described.get(x.key) ?? null,
        priority: x.priority ?? 'normal' as const, estimateMinutes: x.estimateMinutes ?? null, dueOffsetDays: x.dueOffsetDays ?? null, role: x.role ?? null,
        afterKey: x.afterKey ?? null, lagMinDays: x.afterKey ? x.lagMinDays ?? null : null, lagMaxDays: x.afterKey ? x.lagMaxDays ?? null : null, parallel: x.parallel ?? false, paymentKey: x.paymentKey ?? null,
        dueDate: x.dueDate ?? null, assigneeId: x.assigneeId,
      }))
    : tts.map(x => ({ ...x, dueDate: null as string | null, assigneeId: undefined as string | null | undefined }))
  if (input.milestones || input.tasks) {
    checkStructure({
      roles: t.roles, automations: [],
      milestones: ms.map(m => ({ key: m.key, title: m.title, offsetDays: m.offsetDays, tone: m.tone })),
      tasks: ts.map(x => ({ ...x, dueDate: undefined })) as never,
      payments: pays.map(p => ({ key: p.key, label: p.label, percent: p.percent, moment: p.moment, milestoneKey: p.milestoneKey, offsetDays: p.offsetDays })),
    })
  }

  // Roles → people: only the template's roles; each person must be an active internal user.
  for (const role of Object.keys(input.roles)) if (!t.roles.includes(role)) fail(400, 'role_unknown', { role })
  for (const u of new Set([...Object.values(input.roles), ...ts.map(x => x.assigneeId)].filter((u): u is string => !!u))) await requireInternalUser(db, u)
  const personOf = (role: string) => input.roles[role] ?? null
  for (const role of t.roles) if (!personOf(role)) warnings.push({ code: 'role_unassigned', role })

  // Dates: the offset from the start day moved past non-working days, and the chain (v0.37.0) in working days.
  const offsets = [...ms.map(m => m.offsetDays), ...ts.map(x => x.dueOffsetDays), ...pays.map(p => p.offsetDays)].filter((d): d is number => d != null)
  const pinned = ts.map(x => x.dueDate).filter((d): d is string => !!d).sort()
  const chained = ts.some(x => x.afterKey)
  let at: (offset: number | null) => string | null = () => null
  let moved = 0
  const anchor = input.startDate ?? pinned[0] ?? null
  const cal = anchor && (offsets.length || chained || pinned.length)
    ? await workdays(db, [addDays(anchor, Math.min(0, ...offsets)), pinned[0] ?? anchor].sort()[0]!, [addDays(anchor, Math.max(0, ...offsets) + (chained ? CHAIN_SPAN_DAYS : 0)), pinned[pinned.length - 1] ?? anchor].sort().pop()!)
    : null
  if (!input.startDate) { if (offsets.length || chained) warnings.push({ code: 'no_start_date' }) }
  else if (cal && (offsets.length || chained)) {
    const start = input.startDate
    if (!cal.known) warnings.push({ code: 'no_schedule' })
    at = (offset) => {
      if (offset == null) return null
      const raw = addDays(start, offset)
      const d = cal.next(raw)
      if (d !== raw) moved++
      return d
    }
  }
  const scheduled = cal
    ? scheduleTasks(ts.map(x => ({ key: x.key, afterKey: x.afterKey, lagMinDays: x.lagMinDays, lagMaxDays: x.lagMaxDays, dueOffsetDays: x.dueOffsetDays, dueDate: x.dueDate })), { startDate: input.startDate ?? null, cal })
    : null
  if (scheduled) for (const s of scheduled.values()) if (s.moved) moved++

  // Amounts: the template's (finance permission only, same currency) unless the body gives them.
  const currency = input.currency ?? t.currency ?? settings.currency
  const fromTemplate = actor.canViewFinance && (!t.currency || t.currency === currency)
  if (!actor.canViewFinance && (t.agreedAmount != null || t.hourlyAmount != null || t.hourBankFee != null)) warnings.push({ code: 'amounts_not_copied', reason: 'finance_permission' })
  else if (!fromTemplate && (t.agreedAmount != null || t.hourlyAmount != null || t.hourBankFee != null)) warnings.push({ code: 'amounts_not_copied', reason: 'currency' })
  if (input.amounts && !actor.canViewFinance && Object.values(input.amounts).some(v => v != null)) fail(403, 'finance_forbidden')
  const pick = (k: 'agreedAmount' | 'hourlyAmount' | 'hourBankFee') => (input.amounts && k in input.amounts ? input.amounts[k] ?? null : fromTemplate ? t[k] : null)
  const amounts = { agreedAmount: pick('agreedAmount'), hourlyAmount: pick('hourlyAmount'), hourBankFee: pick('hourBankFee') }
  if (t.contractType === 'hour_bank' && t.hourBankMinutes != null && amounts.hourBankFee == null) warnings.push({ code: 'hour_bank_without_fee' })

  // Rules run as their creator: a person. An agent creates the project without them.
  const rules: Plan['rules'] = []
  if (autos.length && actor.kind !== 'person') warnings.push({ code: 'automations_need_person' })
  else {
    for (const a of autos) {
      const r = resolveRule(a.rule as unknown as StoredRule, personOf, a.name, warnings)
      if (r) rules.push({ name: a.name, rule: r })
    }
  }

  const planTasks: PlanTask[] = ts.map((x) => {
    const s = scheduled?.get(x.key)
    return {
      key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes,
      dueDate: s ? s.dueDate : x.dueDate, role: x.role, assigneeId: x.assigneeId !== undefined ? x.assigneeId : x.role ? personOf(x.role) : null, dueOffsetDays: x.dueOffsetDays,
      afterKey: x.afterKey, lagMinDays: x.lagMinDays, lagMaxDays: x.lagMaxDays, parallel: x.parallel, paymentKey: x.paymentKey,
      pinned: !!x.dueDate, unscheduled: s ? s.unscheduled : x.afterKey && !x.dueDate ? (x.lagMinDays == null ? 'open_lag' : 'after_unscheduled') : null, chainWarnings: s?.warnings ?? [],
    }
  })
  // A phase is due on its own day (as in v0.23.0); without one, with its latest dated task.
  const phaseDue = (key: string, offset: number | null) => at(offset) ?? planTasks.filter(x => x.milestoneKey === key && x.dueDate).map(x => x.dueDate!).sort().pop() ?? null
  const dated = {
    milestones: ms.map((m, i) => ({ key: m.key, title: m.title, dueDate: phaseDue(m.key, m.offsetDays), tone: toneAt(m.tone, i), offsetDays: m.offsetDays })),
    tasks: planTasks,
    payments: pays.map(p => ({ key: p.key, label: p.label, percent: p.percent, moment: p.moment, milestoneKey: p.milestoneKey, dueDate: p.moment === 'date' ? at(p.offsetDays) : null })),
  }
  if (moved) warnings.push({ code: 'moved_to_workday', count: moved })
  return { t, currency, amounts, noPrice: !!input.amounts && 'hourlyAmount' in input.amounts && input.amounts.hourlyAmount == null, warnings, rules, ...dated }
}

/** A task of the plan as the preview shows it (also «Prepara el projecte» and winning with a preview). */
export const previewTask = (x: PlanTask, people: Map<string, string>) => ({
  key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, dueDate: x.dueDate, role: x.role, assigneeId: x.assigneeId,
  priority: x.priority, estimateMinutes: x.estimateMinutes, dueOffsetDays: x.dueOffsetDays,
  assigneeName: x.assigneeId ? people.get(x.assigneeId) ?? null : null, afterKey: x.afterKey, lagMinDays: x.lagMinDays, lagMaxDays: x.lagMaxDays,
  parallel: x.parallel, paymentKey: x.paymentKey, pinned: x.pinned, unscheduled: x.unscheduled, warnings: x.chainWarnings,
})

export async function names(db: DbOrTx, ids: string[]) {
  return new Map((ids.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, ids)) : []).map(u => [u.id, u.name]))
}

/** POST /project-templates/{id}/instantiate. */
export async function instantiateTemplate(actor: Actor, templateId: string, raw: InstantiateInput, key?: string) {
  requireInternal(actor)
  const input = InstantiateBody.parse(raw)
  const db = getDb()

  if (input.preview) {
    const p = await plan(db, actor, templateId, input)
    const people = await names(db, [...new Set(p.tasks.map(x => x.assigneeId).filter((u): u is string => !!u))])
    return {
      project: null,
      preview: {
        currency: p.currency, contractType: p.t.contractType, budgetMinutes: p.t.budgetMinutes,
        ...(actor.canViewFinance ? { amounts: p.amounts } : {}),
        milestones: p.milestones.map(m => ({ key: m.key, title: m.title, dueDate: m.dueDate, tone: m.tone, offsetDays: m.offsetDays })),
        tasks: p.tasks.map(x => previewTask(x, people)),
        payments: p.payments,
        automations: p.rules.map(r => ({ name: r.name })),
      },
      warnings: p.warnings,
    }
  }

  const created = await onceByKey(actor.userId, key, 'project_templates.instantiate', async (tx) => {
    const p = await plan(tx, actor, templateId, input)
    const projectId = await buildFromTemplate(tx, actor, p, {
      areaId: input.areaId, clientId: input.clientId ?? null, ownerId: input.ownerId ?? undefined, name: input.name,
      description: p.t.description, startDate: input.startDate ?? null,
    })
    return { projectId, warnings: p.warnings }
  })
  return { project: await getProject(actor, created.projectId), preview: null, warnings: created.warnings }
}

/**
 * Inside the caller's transaction: the project (its fields from `fields`, the rest from the plan), its hourly rate and
 * hour-bank terms, milestones, tasks and the template's rules (paused). Also used when winning a planned project (OR-4).
 */
export async function buildFromTemplate(tx: DbOrTx, actor: Actor, p: Plan, fields: Pick<ProjectInput, 'areaId' | 'clientId' | 'ownerId' | 'name' | 'description' | 'descriptionFormat' | 'status' | 'startDate'> & { agreedAmount?: string | null, budgetMinutes?: number | null }, opts: { withoutTasks?: boolean } = {}) {
  const settings = await getSettings()
  const project = await insertProject(tx, actor, {
    ...fields, currency: p.currency, contractType: p.t.contractType, billingIncrementMinutes: p.t.billingIncrementMinutes,
    agreedAmount: fields.agreedAmount !== undefined ? fields.agreedAmount : p.amounts.agreedAmount,
    budgetMinutes: fields.budgetMinutes !== undefined ? fields.budgetMinutes : p.t.budgetMinutes,
    // The template's price wins; without one, the client's or the company's (visual-redesign OR-1), unless the caller
    // asked explicitly for none.
    ...(p.amounts.hourlyAmount != null ? { hourlyAmount: p.amounts.hourlyAmount } : p.noPrice ? { hourlyAmount: null } : {}),
  })
  await tx.update(projects).set({ templateId: p.t.id, needsPreparation: !!opts.withoutTasks }).where(eq(projects.id, project.id))
  const from = fields.startDate ?? civilDate(settings.timezone)
  if (p.t.contractType === 'hour_bank' && p.t.hourBankMinutes != null && p.amounts.hourBankFee != null) {
    await tx.insert(hourBankTerms).values({ projectId: project.id, validFrom: from.slice(0, 7), includedMinutes: p.t.hourBankMinutes, monthlyFee: p.amounts.hourBankFee, reason: 'template', createdBy: actor.userId })
  }

  const mIds = new Map<string, string>()
  for (const [i, m] of p.milestones.entries()) {
    const [row] = await tx.insert(milestones).values({ projectId: project.id, title: m.title, dueDate: m.dueDate, tone: m.tone, position: i }).returning({ id: milestones.id })
    mIds.set(m.key, row!.id)
  }
  const payIds = await insertPayments(tx, actor, project.id, fields.name, p.payments, mIds)
  if (!opts.withoutTasks) await insertPlanTasks(tx, actor, project.id, p.tasks, mIds, payIds)

  // The template's rules, paused, as the creator's (checked against the catalogue like any rule).
  for (const r of p.rules) {
    await validateRule(tx, r.rule, 'project', project.id, actor)
    const [rule] = await tx.insert(automationRules).values({
      name: r.name, description: r.rule.description ?? null, scope: 'project', projectId: project.id, createdBy: actor.userId, status: 'disabled',
      trigger: r.rule.trigger, conditions: r.rule.conditions, actions: r.rule.actions as AutomationAction[],
    }).returning({ id: automationRules.id })
    await audit(tx, actor, 'automation.create', 'automation_rule', rule!.id, { name: r.name, scope: 'project', projectId: project.id, trigger: r.rule.trigger.type, fromTemplate: p.t.id })
  }
  await audit(tx, actor, 'template.use', 'project_template', p.t.id, { projectId: project.id, tasks: opts.withoutTasks ? 0 : p.tasks.length, milestones: p.milestones.length, automations: p.rules.length, payments: p.payments.length })
  return project.id
}

/**
 * The plan's tasks in a project (creating it, or «Prepara el projecte» later): parents before their subtasks, then the
 * chain (`after_task_id`) once every task has its id, with each task's payment wait.
 */
export async function insertPlanTasks(tx: DbOrTx, actor: Actor, projectId: string, list: PlanTask[], mIds: Map<string, string>, payIds: Map<string, string>) {
  const tIds = new Map<string, string>()
  for (const x of [...list.filter(x => !x.parentKey), ...list.filter(x => x.parentKey)]) {
    const [row] = await tx.insert(tasks).values({
      projectId, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes, dueDate: x.dueDate,
      assigneeId: x.assigneeId, milestoneId: x.milestoneKey ? mIds.get(x.milestoneKey) ?? null : null, parentId: x.parentKey ? tIds.get(x.parentKey) ?? null : null,
      lagMinDays: x.afterKey ? x.lagMinDays : null, lagMaxDays: x.afterKey ? x.lagMaxDays : null, parallel: x.parallel, paymentId: x.paymentKey ? payIds.get(x.paymentKey) ?? null : null,
    }).returning()
    tIds.set(x.key, row!.id)
    await emitEvent(tx, actor, 'task.created', projectId, taskEventData(row!))
  }
  for (const x of list) {
    if (x.afterKey && tIds.has(x.afterKey)) await tx.update(tasks).set({ afterTaskId: tIds.get(x.afterKey)! }).where(eq(tasks.id, tIds.get(x.key)!))
  }
  return tIds
}

/**
 * The payment plan of a new project (v0.37.0): one row per share, with its phase and expected date. «On winning» is
 * ready at once and tells accounting. Returns template payment key → payment id.
 */
export async function insertPayments(tx: DbOrTx, actor: Actor, projectId: string, projectName: string, list: PlanPayment[], mIds: Map<string, string>) {
  const ids = new Map<string, string>()
  for (const [i, x] of list.entries()) {
    const ready = x.moment === 'on_win'
    const [row] = await tx.insert(projectPayments).values({
      projectId, position: i, label: x.label, percent: x.percent, moment: x.moment, milestoneId: x.milestoneKey ? mIds.get(x.milestoneKey) ?? null : null,
      dueDate: x.dueDate, status: ready ? 'ready' : 'pending', readyAt: ready ? new Date() : null,
    }).returning({ id: projectPayments.id })
    ids.set(x.key, row!.id)
    if (ready) await notifyPaymentReady(tx, projectId, projectName, row!.id, x.label)
  }
  if (list.length) await audit(tx, actor, 'project.payment_plan', 'project', projectId, { payments: list.length })
  return ids
}

/**
 * «A punt per facturar»: a notice to every active internal person with the accounting flag who sees the project (never
 * an amount; a private or personal area's project names nothing to anyone outside it).
 */
export async function notifyPaymentReady(tx: DbOrTx, projectId: string, projectName: string, paymentId: string, label: string) {
  const people = await tx.select({ userId: internalMemberships.userId }).from(internalMemberships).innerJoin(user, eq(user.id, internalMemberships.userId))
    .where(and(eq(internalMemberships.canManageAccounting, true), eq(user.kind, 'person')))
  for (const p of people) {
    const to = await recipient(p.userId, tx)
    if (!to?.canManageAccounting) continue // deactivated, or the flag is gone
    const [seen] = await tx.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), projectVisible(to)))
    if (!seen) continue
    await notify(tx, { userId: p.userId, kind: 'payment_ready', title: `${projectName} · ${label}`, resourceType: 'project', resourceId: projectId, path: `/projects/${projectId}?tab=chain#payments`, dedupeKey: `payment-ready:${paymentId}` })
  }
}
