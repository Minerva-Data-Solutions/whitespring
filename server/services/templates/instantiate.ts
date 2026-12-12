// Create a project from a template (v0.23.0, project-templates OR-3): the whole project in one transaction — milestones
// and tasks with dates from the start day (a non-working day moves to the next working one), a person for each role,
// the contract and (finance permission only) its amounts, and the template's rules, paused, created by whoever creates
// the project. `preview` returns what would be created without writing anything. The project never follows the template.
import { asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { automationRules, hourBankTerms, milestones, projects, projectTemplateAutomations, projectTemplates, projectTemplateMilestones, projectTemplateTasks, tasks, user } from '../../database/schema'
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
import { ROLE_REF, visibleTemplate } from './templates'
import { workdays } from './workdays'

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
})
export type InstantiateInput = z.input<typeof InstantiateBody>

/** Whether creating from this template could set amounts (the agent-proposal marker). */
export async function templateHasAmounts(id: string | undefined) {
  if (!id || !z.uuid().safeParse(id).success) return false
  const [t] = await getDb().select({ a: projectTemplates.agreedAmount, h: projectTemplates.hourlyAmount, f: projectTemplates.hourBankFee }).from(projectTemplates).where(eq(projectTemplates.id, id))
  return !!t && (t.a != null || t.h != null || t.f != null)
}

type Warning =
  | { code: 'no_schedule' } | { code: 'no_start_date' } | { code: 'moved_to_workday', count: number }
  | { code: 'amounts_not_copied', reason: 'finance_permission' | 'currency' } | { code: 'hour_bank_without_fee' }
  | { code: 'role_unassigned', role: string } | { code: 'automations_need_person' }
  | { code: 'automation_omitted', automation: string } | { code: 'automation_action_omitted', automation: string }

type TemplateRow = typeof projectTemplates.$inferSelect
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

export interface Plan {
  t: TemplateRow
  currency: string
  amounts: { agreedAmount: string | null, hourlyAmount: string | null, hourBankFee: string | null }
  /** The caller chose «no price» explicitly (`amounts.hourlyAmount: null`): nothing is inherited either. */
  noPrice?: boolean
  milestones: { key: string, title: string, dueDate: string | null }[]
  tasks: { key: string, parentKey: string | null, milestoneKey: string | null, title: string, description: string | null, priority: typeof projectTemplateTasks.$inferSelect['priority'], estimateMinutes: number | null, dueDate: string | null, role: string | null, assigneeId: string | null }[]
  rules: { name: string, rule: StoredRule }[]
  warnings: Warning[]
}

export async function plan(db: DbOrTx, actor: Actor, templateId: string, input: z.output<typeof InstantiateBody>): Promise<Plan> {
  const t = await visibleTemplate(actor, templateId, db)
  if (t.archivedAt) fail(409, 'template_archived')
  const [ms, ts, autos, settings] = await Promise.all([
    db.select().from(projectTemplateMilestones).where(eq(projectTemplateMilestones.templateId, t.id)).orderBy(asc(projectTemplateMilestones.position)),
    db.select().from(projectTemplateTasks).where(eq(projectTemplateTasks.templateId, t.id)).orderBy(asc(projectTemplateTasks.position)),
    db.select().from(projectTemplateAutomations).where(eq(projectTemplateAutomations.templateId, t.id)).orderBy(asc(projectTemplateAutomations.position)),
    getSettings(),
  ])
  const warnings: Warning[] = []

  // Roles → people: only the template's roles; each person must be an active internal user.
  for (const role of Object.keys(input.roles)) if (!t.roles.includes(role)) fail(400, 'role_unknown', { role })
  for (const u of new Set(Object.values(input.roles).filter((u): u is string => !!u))) await requireInternalUser(db, u)
  const personOf = (role: string) => input.roles[role] ?? null
  for (const role of t.roles) if (!personOf(role)) warnings.push({ code: 'role_unassigned', role })

  // Dates: the offset from the start day, moved forward past non-working days.
  const offsets = [...ms.map(m => m.offsetDays), ...ts.map(x => x.dueOffsetDays)].filter((d): d is number => d != null)
  let at: (offset: number | null) => string | null = () => null
  let moved = 0
  if (!input.startDate) { if (offsets.length) warnings.push({ code: 'no_start_date' }) }
  else if (offsets.length) {
    const start = input.startDate
    const cal = await workdays(db, addDays(start, Math.min(0, ...offsets)), addDays(start, Math.max(0, ...offsets)))
    if (!cal.known) warnings.push({ code: 'no_schedule' })
    at = (offset) => {
      if (offset == null) return null
      const raw = addDays(start, offset)
      const d = cal.next(raw)
      if (d !== raw) moved++
      return d
    }
  }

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

  const dated = {
    milestones: ms.map(m => ({ key: m.key, title: m.title, dueDate: at(m.offsetDays) })),
    tasks: ts.map(x => ({ key: x.key, parentKey: x.parentKey, milestoneKey: x.milestoneKey, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes, dueDate: at(x.dueOffsetDays), role: x.role, assigneeId: x.role ? personOf(x.role) : null })),
  }
  if (moved) warnings.push({ code: 'moved_to_workday', count: moved })
  return { t, currency, amounts, noPrice: !!input.amounts && 'hourlyAmount' in input.amounts && input.amounts.hourlyAmount == null, warnings, rules, ...dated }
}

async function names(db: DbOrTx, ids: string[]) {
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
        milestones: p.milestones.map(m => ({ title: m.title, dueDate: m.dueDate })),
        tasks: p.tasks.map(x => ({ key: x.key, parentKey: x.parentKey, title: x.title, dueDate: x.dueDate, role: x.role, assigneeId: x.assigneeId, assigneeName: x.assigneeId ? people.get(x.assigneeId) ?? null : null })),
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
export async function buildFromTemplate(tx: DbOrTx, actor: Actor, p: Plan, fields: Pick<ProjectInput, 'areaId' | 'clientId' | 'ownerId' | 'name' | 'description' | 'descriptionFormat' | 'status' | 'startDate'> & { agreedAmount?: string | null, budgetMinutes?: number | null }) {
  const settings = await getSettings()
  const project = await insertProject(tx, actor, {
    ...fields, currency: p.currency, contractType: p.t.contractType, billingIncrementMinutes: p.t.billingIncrementMinutes,
    agreedAmount: fields.agreedAmount !== undefined ? fields.agreedAmount : p.amounts.agreedAmount,
    budgetMinutes: fields.budgetMinutes !== undefined ? fields.budgetMinutes : p.t.budgetMinutes,
    // The template's price wins; without one, the client's or the company's (visual-redesign OR-1), unless the caller
    // asked explicitly for none.
    ...(p.amounts.hourlyAmount != null ? { hourlyAmount: p.amounts.hourlyAmount } : p.noPrice ? { hourlyAmount: null } : {}),
  })
  await tx.update(projects).set({ templateId: p.t.id }).where(eq(projects.id, project.id))
  const from = fields.startDate ?? civilDate(settings.timezone)
  if (p.t.contractType === 'hour_bank' && p.t.hourBankMinutes != null && p.amounts.hourBankFee != null) {
    await tx.insert(hourBankTerms).values({ projectId: project.id, validFrom: from.slice(0, 7), includedMinutes: p.t.hourBankMinutes, monthlyFee: p.amounts.hourBankFee, reason: 'template', createdBy: actor.userId })
  }

  const mIds = new Map<string, string>()
  for (const [i, m] of p.milestones.entries()) {
    const [row] = await tx.insert(milestones).values({ projectId: project.id, title: m.title, dueDate: m.dueDate, position: i }).returning({ id: milestones.id })
    mIds.set(m.key, row!.id)
  }
  const tIds = new Map<string, string>()
  // Parents before their subtasks (one level).
  for (const x of [...p.tasks.filter(x => !x.parentKey), ...p.tasks.filter(x => x.parentKey)]) {
    const [row] = await tx.insert(tasks).values({
      projectId: project.id, title: x.title, description: x.description, priority: x.priority, estimateMinutes: x.estimateMinutes, dueDate: x.dueDate,
      assigneeId: x.assigneeId, milestoneId: x.milestoneKey ? mIds.get(x.milestoneKey) ?? null : null, parentId: x.parentKey ? tIds.get(x.parentKey) ?? null : null,
    }).returning()
    tIds.set(x.key, row!.id)
    await emitEvent(tx, actor, 'task.created', project.id, taskEventData(row!))
  }

  // The template's rules, paused, as the creator's (checked against the catalogue like any rule).
  for (const r of p.rules) {
    await validateRule(tx, r.rule, 'project', project.id, actor)
    const [rule] = await tx.insert(automationRules).values({
      name: r.name, description: r.rule.description ?? null, scope: 'project', projectId: project.id, createdBy: actor.userId, status: 'disabled',
      trigger: r.rule.trigger, conditions: r.rule.conditions, actions: r.rule.actions as AutomationAction[],
    }).returning({ id: automationRules.id })
    await audit(tx, actor, 'automation.create', 'automation_rule', rule!.id, { name: r.name, scope: 'project', projectId: project.id, trigger: r.rule.trigger.type, fromTemplate: p.t.id })
  }
  await audit(tx, actor, 'template.use', 'project_template', p.t.id, { projectId: project.id, tasks: p.tasks.length, milestones: p.milestones.length, automations: p.rules.length })
  return project.id
}
