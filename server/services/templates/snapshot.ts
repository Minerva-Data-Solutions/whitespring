// Save a project as a template (v0.23.0, project-templates OR-2): its structure as the person sees it — milestones,
// tasks and subtasks with days from the project's start, a role instead of each assignee —, and, if chosen, the
// descriptions, the budget and contract (amounts only with the finance permission) and its project rules with people
// turned into roles. Never members, client, time, blocks, comments, files, portal, follow-up, direct costs, CRM or goals.
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../../database'
import { budgetRevisions, hourBankTerms, milestones, projectHourlyRates, projectPayments, projects, tasks, user } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { projectVisible } from '../access/scope'
import { EVENTS } from '../automations/catalog'
import { listRules } from '../automations/rules'
import type { ActionT, ConditionT, RuleInputT } from '../automations/schemas'
import { requireVisibleProject } from '../projects'
import { createTemplate, roleRef, type TemplateInput } from './templates'

export const SaveAsTemplateBody = z.object({
  name: z.string().trim().min(1).max(200),
  include: z.object({
    descriptions: z.boolean().default(true),
    budget: z.boolean().default(true).meta({ description: 'Hours budget and contract; amounts only with the finance permission' }),
    automations: z.boolean().default(true),
  }).default({ descriptions: true, budget: true, automations: true }),
  roles: z.record(z.string().min(1).max(100), z.string().trim().min(1).max(60).nullable()).default({})
    .meta({ description: 'Assignee user id → role name; null = no role. An assignee not listed gets their name as role' }),
})
export type SaveAsTemplateInput = z.input<typeof SaveAsTemplateBody>

/** Days from `from` to `to` (both YYYY-MM-DD); null when either is missing. */
const daysBetween = (from: string | null, to: string | null) =>
  from && to ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) : null

const MAX_TASKS = 200
const MAX_MILESTONES = 50

/** Whether saving this project could copy amounts (the agent-proposal marker). A hidden one reads as missing. */
export async function projectHasAmounts(actor: Actor, projectId: string | undefined) {
  if (!projectId || !z.uuid().safeParse(projectId).success) return false
  const db = getDb()
  const [seen] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), projectVisible(actor)))
  if (!seen) return false
  const [[b], [r], [h]] = await Promise.all([
    db.select({ a: budgetRevisions.agreedAmount }).from(budgetRevisions).where(eq(budgetRevisions.projectId, projectId)).orderBy(desc(budgetRevisions.revision)).limit(1),
    db.select({ id: projectHourlyRates.id }).from(projectHourlyRates).where(eq(projectHourlyRates.projectId, projectId)).limit(1),
    db.select({ id: hourBankTerms.id }).from(hourBankTerms).where(eq(hourBankTerms.projectId, projectId)).limit(1),
  ])
  return b?.a != null || !!r || !!h
}

type Omitted = { automation: string, reason: 'person_without_role' | 'other_project' | 'conversation' }

/**
 * A project rule as a template rule: people with a role become `role:<role>`; an action aimed at someone without a
 * role, or at a conversation of this project, is left out (the rule too if no action is left); a condition on someone
 * without a role leaves the whole rule out (dropping it would widen what the rule does).
 */
/** A stored project rule, as the API reads it. */
type StoredRule = { name: string, description: string | null, trigger: RuleInputT['trigger'], conditions: ConditionT[], actions: ActionT[] }

function templateRule(rule: StoredRule, roleOf: (userId: string) => string | null, omitted: Omitted[]) {
  const ref = (u: string) => { const r = roleOf(u); return r ? roleRef(r) : null }
  const userFields = new Set((EVENTS[rule.trigger.type]?.fields ?? []).filter(f => f.kind === 'user').map(f => f.field))
  const conditions: ConditionT[] = []
  for (const c of rule.conditions) {
    if (!userFields.has(c.field)) { conditions.push(c); continue }
    const values = c.values.map(v => (v == null ? null : ref(v)))
    if (values.some((v, i) => v == null && c.values[i] != null)) { omitted.push({ automation: rule.name, reason: 'person_without_role' }); return null }
    conditions.push({ ...c, values })
  }
  const actions: ActionT[] = []
  for (const a of rule.actions) {
    if (a.kind === 'agent.message' && a.threadId) { omitted.push({ automation: rule.name, reason: 'conversation' }); continue }
    if ((a.kind === 'task.create' || a.kind === 'task.update') && a.assigneeId) {
      const r = ref(a.assigneeId)
      if (!r) { omitted.push({ automation: rule.name, reason: 'person_without_role' }); continue }
      actions.push({ ...a, assigneeId: r, ...(a.kind === 'task.create' ? { projectId: null } : {}) } as ActionT)
      continue
    }
    if (a.kind === 'task.create') { actions.push({ ...a, projectId: null }); continue }
    if (a.kind === 'notify' && a.userIds.length) {
      const userIds = a.userIds.map(ref)
      if (userIds.some(u => !u)) {
        omitted.push({ automation: rule.name, reason: 'person_without_role' })
        const kept = userIds.filter((u): u is string => !!u)
        if (kept.length || a.roles.length) actions.push({ ...a, userIds: kept })
        continue
      }
      actions.push({ ...a, userIds: userIds as string[] })
      continue
    }
    actions.push(a)
  }
  if (!actions.length) return null
  return { name: rule.name, rule: { description: rule.description, trigger: rule.trigger, conditions, actions } }
}

/** POST /projects/{id}/save-as-template: a private template from what the actor sees of the project. */
export async function saveAsTemplate(actor: Actor, projectId: string, raw: SaveAsTemplateInput, key?: string) {
  requireInternal(actor)
  const input = SaveAsTemplateBody.parse(raw)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [ms, ts, pays] = await Promise.all([
    db.select().from(milestones).where(eq(milestones.projectId, p.id)).orderBy(asc(milestones.position), asc(milestones.dueDate), asc(milestones.createdAt)),
    db.select().from(tasks).where(and(eq(tasks.projectId, p.id), inArray(tasks.status, ['pending', 'ready', 'in_progress', 'blocked', 'in_review', 'done'])))
      .orderBy(asc(tasks.createdAt), asc(tasks.id)),
    db.select().from(projectPayments).where(eq(projectPayments.projectId, p.id)).orderBy(asc(projectPayments.position)),
  ])
  // Days count from the start date, or from the first date of the project if it has none.
  const dates = [...ms.map(m => m.dueDate), ...ts.map(t => t.dueDate)].filter((d): d is string => !!d).sort()
  const origin = p.startDate ?? dates[0] ?? null

  const rules = (input.include.automations ? await listRules(actor, { projectId: p.id, status: ['disabled', 'enabled', 'paused'] }) : []) as unknown as StoredRule[]

  // Roles: the one chosen for each person, or their name. Only the roles something uses end up on the template.
  const people = new Set(ts.map(t => t.assigneeId).filter((u): u is string => !!u))
  for (const r of rules) {
    for (const a of r.actions) {
      if ((a.kind === 'task.create' || a.kind === 'task.update') && a.assigneeId) people.add(a.assigneeId)
      if (a.kind === 'notify') a.userIds.forEach(u => people.add(u))
    }
    for (const c of r.conditions) c.values.forEach(v => v && people.add(v))
  }
  const names = new Map((people.size ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, [...people])) : []).map(u => [u.id, u.name]))
  const roles = new Set<string>()
  const roleOf = (userId: string) => {
    const r = userId in input.roles ? input.roles[userId] ?? null : names.get(userId)?.trim().slice(0, 60) || null
    if (r) roles.add(r)
    return r
  }

  // Parents first so a subtask can name its parent; cancelled tasks and subtasks of left-out parents stay out.
  const keys = new Map<string, string>()
  const parents = ts.filter(t => !t.parentId)
  const children = ts.filter(t => t.parentId && parents.some(x => x.id === t.parentId))
  const ordered = [...parents.flatMap(t => [t, ...children.filter(c => c.parentId === t.id)])].slice(0, MAX_TASKS)
  ordered.forEach((t, i) => keys.set(t.id, `t${i + 1}`))
  const mKeys = new Map(ms.slice(0, MAX_MILESTONES).map((m, i) => [m.id, `m${i + 1}`]))
  // v0.37.0: the chain (a top-level task after another top-level task that is copied too), parallel and payment waits.
  const payKeys = new Map(pays.slice(0, 20).map((x, i) => [x.id, `p${i + 1}`]))
  const templateTasks: NonNullable<TemplateInput['tasks']> = ordered.map((t) => {
    const role = t.assigneeId ? roleOf(t.assigneeId) : null
    if (role) roles.add(role)
    const after = !t.parentId && t.afterTaskId && parents.some(x => x.id === t.afterTaskId) ? keys.get(t.afterTaskId) ?? null : null
    return {
      afterKey: after, lagMinDays: after ? t.lagMinDays : null, lagMaxDays: after ? t.lagMaxDays : null, parallel: t.parallel,
      paymentKey: t.paymentId ? payKeys.get(t.paymentId) ?? null : null,
      key: keys.get(t.id)!, parentKey: t.parentId ? keys.get(t.parentId) ?? null : null, milestoneKey: t.milestoneId ? mKeys.get(t.milestoneId) ?? null : null,
      title: t.title, description: input.include.descriptions ? t.description : null, priority: t.priority, estimateMinutes: t.estimateMinutes,
      dueOffsetDays: daysBetween(origin, t.dueDate), role,
    }
  })
  const omitted: Omitted[] = []
  const automations = rules.slice(0, 20).map(r => templateRule(r, roleOf, omitted)).filter(x => !!x)

  const out: TemplateInput = {
    name: input.name, description: input.include.descriptions ? p.description : null,
    roles: [...roles], tasks: templateTasks, automations,
    milestones: ms.slice(0, MAX_MILESTONES).map(m => ({ key: mKeys.get(m.id)!, title: m.title, offsetDays: daysBetween(origin, m.dueDate), tone: m.tone })),
    // The payment plan (percentages are not amounts). A phase left out turns its share into «at the end of the project».
    payments: pays.slice(0, 20).map(x => {
      const phase = x.milestoneId ? mKeys.get(x.milestoneId) ?? null : null
      const moment = x.moment === 'phase_end' && !phase ? 'project_end' as const : x.moment
      return { key: payKeys.get(x.id)!, label: x.label, percent: x.percent, moment, milestoneKey: moment === 'phase_end' ? phase : null, offsetDays: moment === 'date' ? daysBetween(origin, x.dueDate) ?? 0 : null }
    }),
  }

  if (input.include.budget) {
    const [[budget], prices, terms] = await Promise.all([
      db.select().from(budgetRevisions).where(eq(budgetRevisions.projectId, p.id)).orderBy(desc(budgetRevisions.revision)).limit(1),
      db.select().from(projectHourlyRates).where(eq(projectHourlyRates.projectId, p.id)).orderBy(desc(projectHourlyRates.validFrom)).limit(1),
      db.select().from(hourBankTerms).where(eq(hourBankTerms.projectId, p.id)).orderBy(desc(hourBankTerms.validFrom)).limit(1),
    ])
    Object.assign(out, {
      currency: p.currency, contractType: p.contractType, billingIncrementMinutes: p.billingIncrementMinutes, budgetMinutes: budget?.budgetMinutes ?? null,
      hourBank: terms[0] ? { includedMinutes: terms[0].includedMinutes, ...(actor.canViewFinance ? { monthlyFee: terms[0].monthlyFee } : {}) } : null,
      // Amounts only with the finance permission: without it the keys are absent (never 0, never null for «unknown»).
      ...(actor.canViewFinance ? { agreedAmount: budget?.agreedAmount ?? null, hourlyAmount: prices[0]?.hourlyAmount ?? null } : {}),
    })
  }

  const template = await createTemplate(actor, out, key, { auditExtra: { fromProject: p.id } })
  return { ...template, omitted }
}
