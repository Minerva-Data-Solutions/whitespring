// A project's chain (v0.37.0, offer-to-project 02/04/05): where it comes from (offer, client, service, quotes),
// «Prepara el projecte» for a project won without preparing it, the chain of tasks with what is «per programar», and
// rescheduling what follows a task — always previewed, never by itself.
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../database'
import { clientAccounts, milestones, plannedProjects, projectPayments, projects, projectTemplates, quotes, tasks } from '../database/schema'
import { addDays } from '../../shared/utils/tz'
import type { UnscheduledReason } from '../../shared/utils/offer'
import { paymentsView } from './project-payments'
import { chainOrder, dateWarnings, rescheduleChain, type ChainTask } from './templates/schedule'
import { workdays, type Workdays } from './templates/workdays'
import { requireInternal, type Actor } from './access/actor'
import { audit } from './audit'
import { fail } from './errors'
import { onceByKey } from './idempotency'
import { getProject, requireVisibleProject } from './projects'
import { InstantiateBody, insertPlanTasks, names, plan, previewTask, type PlanPayment, type PlanTask, type Warning } from './templates/instantiate'
import { canSeeTemplate } from './templates/templates'
import { PlanEdits } from './templates/win-template'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const PrepareBody = z.object({
  startDate: date.nullish().meta({ description: 'Day 0 of the service; default the project\'s. With it, the project becomes active' }),
  roles: z.record(z.string().min(1).max(60), z.string().min(1).max(100).nullable()).default({}).meta({ description: 'Template role → user id; null or missing = nobody' }),
  preview: z.boolean().default(false).meta({ description: 'Only compute (dates, people, «per programar», warnings); nothing is written' }),
  ...PlanEdits.shape,
})
export type PrepareInput = z.input<typeof PrepareBody>

/**
 * The project's payments (created when the offer was won) for the plan's payments: the same label and moment, in order
 * — never by position alone, since the service may have changed since. A task waiting for a payment the project does
 * not have is created without the wait, and the warning says how many.
 */
function matchPayments(planned: PlanPayment[], pays: { id: string, label: string, moment: string }[], planTasks: PlanTask[]) {
  const used = new Set<string>()
  const ids = new Map<string, string>()
  for (const x of planned) {
    const hit = pays.find(p => !used.has(p.id) && p.label === x.label && p.moment === x.moment)
    if (hit) { used.add(hit.id); ids.set(x.key, hit.id) }
  }
  const omitted = planTasks.filter(t => t.paymentKey && !ids.has(t.paymentKey)).length
  const warnings: Warning[] = omitted ? [{ code: 'payment_wait_omitted', count: omitted }] : []
  return { ids, warnings }
}
const projectPays = (db: DbOrTx, projectId: string) => db.select({ id: projectPayments.id, label: projectPayments.label, moment: projectPayments.moment })
  .from(projectPayments).where(eq(projectPayments.projectId, projectId)).orderBy(asc(projectPayments.position))

/**
 * POST /projects/{id}/prepare: the tasks of the service (or the edited ones), dated from the start; the phases take the
 * edited titles, tones and dates (by position; extra ones are added); the project gets its start date and, with it,
 * becomes active. All or nothing; only while «Prepara el projecte» is pending (409 already_prepared).
 */
export async function prepareProject(actor: Actor, projectId: string, raw: PrepareInput, key?: string) {
  requireInternal(actor)
  const input = PrepareBody.parse(raw)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  // A repeat with the same Idempotency-Key replays the first answer; without one, it is refused below (409 already_prepared).
  if (!p.templateId || (!p.needsPreparation && (input.preview || !key))) fail(409, 'already_prepared')
  const startDate = input.startDate ?? p.startDate ?? null
  const planInput = { roles: input.roles, startDate, milestones: input.milestones, tasks: input.tasks }
  if (input.preview) {
    const pl = await plan(db, actor, p.templateId!, planInput, { trusted: true })
    const people = await names(db, [...new Set(pl.tasks.map(x => x.assigneeId).filter((u): u is string => !!u))])
    const { warnings } = matchPayments(pl.payments, await projectPays(db, projectId), pl.tasks)
    return {
      project: null,
      preview: { milestones: pl.milestones, tasks: pl.tasks.map(x => previewTask(x, people)), payments: pl.payments },
      warnings: [...pl.warnings, ...warnings],
    }
  }
  const out = await onceByKey(actor.userId, key, `projects.prepare:${projectId}`, async (tx) => {
    const [row] = await tx.select().from(projects).where(eq(projects.id, projectId)).for('update')
    if (!row!.needsPreparation) fail(409, 'already_prepared')
    const startDate = input.startDate ?? row!.startDate ?? null
    const planInput = { roles: input.roles, startDate, milestones: input.milestones, tasks: input.tasks }
    const pl = await plan(tx, actor, row!.templateId!, planInput, { trusted: true })
    const existing = await tx.select().from(milestones).where(eq(milestones.projectId, projectId)).orderBy(asc(milestones.position), asc(milestones.createdAt))
    const mIds = new Map<string, string>()
    for (const [i, m] of pl.milestones.entries()) {
      const at = existing[i]
      if (at) {
        await tx.update(milestones).set({ title: m.title, tone: m.tone, dueDate: m.dueDate, updatedAt: new Date() }).where(eq(milestones.id, at.id))
        mIds.set(m.key, at.id)
      }
      else {
        const [ins] = await tx.insert(milestones).values({ projectId, title: m.title, tone: m.tone, dueDate: m.dueDate, position: i }).returning({ id: milestones.id })
        mIds.set(m.key, ins!.id)
      }
    }
    // The payments were created when the offer was won: each plan payment finds its own by label and moment.
    const { ids: payIds, warnings } = matchPayments(pl.payments, await projectPays(tx, projectId), pl.tasks)
    for (const x of pl.payments) {
      const id = payIds.get(x.key)
      if (x.moment === 'date' && id) await tx.update(projectPayments).set({ dueDate: x.dueDate, updatedAt: new Date() }).where(eq(projectPayments.id, id))
    }
    await insertPlanTasks(tx, actor, projectId, pl.tasks, mIds, payIds)
    await tx.update(projects).set({ needsPreparation: false, startDate, status: startDate ? 'active' : row!.status, version: row!.version + 1, updatedAt: new Date() }).where(eq(projects.id, projectId))
    await audit(tx, actor, 'project.prepare', 'project', projectId, { templateId: row!.templateId, tasks: pl.tasks.length, startDate })
    return { warnings: [...pl.warnings, ...warnings] }
  })
  return { project: await getProject(actor, projectId), preview: null, warnings: out.warnings }
}

export const OfferPlanBody = PrepareBody.omit({ preview: true }).extend({
  areaId: z.uuid().meta({ description: 'The area the project will be created in (the same one sent to win it)' }),
})
export type OfferPlanInput = z.input<typeof OfferPlanBody>

/**
 * POST /planned-projects/{id}/plan: «Prepara el projecte» before winning — what winning this open offer with its service
 * (and these edits) would create. Nothing is written. Checked like winning it: the offer's own service, even one the
 * caller cannot see or that was archived after it was chosen (the same structure winning would create anyway).
 */
export async function previewOfferPlan(actor: Actor, offerId: string, raw: OfferPlanInput) {
  requireInternal(actor)
  const input = OfferPlanBody.parse(raw)
  const db = getDb()
  const [o] = await db.select().from(plannedProjects).where(eq(plannedProjects.id, offerId))
  if (!o) fail(404, 'not_found')
  if (o!.archivedAt || o!.status === 'won' || o!.status === 'lost') fail(409, 'planned_project_closed')
  if (!o!.templateId) fail(400, 'no_service')
  const pl = await plan(db, actor, o!.templateId!, InstantiateBody.parse({
    name: o!.name, areaId: input.areaId, clientId: o!.clientId, currency: o!.currency, startDate: input.startDate ?? null,
    roles: input.roles, milestones: input.milestones, tasks: input.tasks,
  }), { trusted: true })
  const people = await names(db, [...new Set(pl.tasks.map(x => x.assigneeId).filter((u): u is string => !!u))])
  return {
    project: null,
    preview: { milestones: pl.milestones, tasks: pl.tasks.map(x => previewTask(x, people)), payments: pl.payments },
    warnings: pl.warnings,
  }
}

/**
 * GET /projects/{id}/origin: the offer it was won from, its client, its service (named only for someone who can see the
 * template) and, only with the accounting flag, the quotes of the offer or the project.
 */
export async function getOrigin(actor: Actor, projectId: string) {
  requireInternal(actor)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [[offer], [client], [service]] = await Promise.all([
    db.select({ id: plannedProjects.id, name: plannedProjects.name, status: plannedProjects.status, clientId: plannedProjects.clientId, sentOn: plannedProjects.sentOn, updatedAt: plannedProjects.updatedAt })
      .from(plannedProjects).where(eq(plannedProjects.projectId, p.id)).limit(1),
    p.clientId ? db.select({ id: clientAccounts.id, name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, p.clientId)) : [],
    p.templateId ? db.select({ id: projectTemplates.id, name: projectTemplates.name }).from(projectTemplates).where(and(eq(projectTemplates.id, p.templateId), canSeeTemplate(actor))) : [],
  ])
  const quoteRows = actor.canManageAccounting
    ? await db.select({ id: quotes.id, number: quotes.number, revision: quotes.revision, status: quotes.status, netTotal: quotes.netTotal, total: quotes.total, currency: quotes.currency })
      .from(quotes).where(or(eq(quotes.projectId, p.id), offer ? eq(quotes.plannedProjectId, offer.id) : undefined)).orderBy(asc(quotes.createdAt))
    : null
  return {
    projectId: p.id,
    offer: offer ? { id: offer.id, name: offer.name, status: offer.status, sentOn: offer.sentOn, wonAt: offer.updatedAt } : null,
    client: client ?? null,
    service: p.templateId ? { id: p.templateId, name: service?.name ?? null } : null,
    needsPreparation: p.needsPreparation,
    ...(quoteRows ? { quotes: quoteRows } : {}),
  }
}

const CLOSED = new Set(['done', 'cancelled'])
const SPAN_DAYS = 3 * 366
type TaskRow = Pick<typeof tasks.$inferSelect, 'id' | 'title' | 'status' | 'priority' | 'dueDate' | 'milestoneId' | 'assigneeId' | 'afterTaskId' | 'lagMinDays' | 'lagMaxDays' | 'parallel' | 'paymentId' | 'version'>

async function chainRows(db: DbOrTx, projectId: string, lock = false) {
  const q = db.select({
    id: tasks.id, title: tasks.title, status: tasks.status, priority: tasks.priority, dueDate: tasks.dueDate, milestoneId: tasks.milestoneId, assigneeId: tasks.assigneeId,
    afterTaskId: tasks.afterTaskId, lagMinDays: tasks.lagMinDays, lagMaxDays: tasks.lagMaxDays, parallel: tasks.parallel, paymentId: tasks.paymentId, version: tasks.version,
  }).from(tasks).where(and(eq(tasks.projectId, projectId), isNull(tasks.parentId))).orderBy(asc(tasks.dueDate), asc(tasks.createdAt))
  return (lock ? await q.for('update') : await q) as TaskRow[]
}

/** The calendar for a project's chain: from its earliest date (or today) to three years after its latest. */
async function calendarFor(db: DbOrTx, rows: { dueDate: string | null }[], extra: (string | null | undefined)[] = []) {
  const today = new Date().toISOString().slice(0, 10)
  const dates = [...rows.map(r => r.dueDate), ...extra, today].filter((d): d is string => !!d).sort()
  return workdays(db, addDays(dates[0]!, -7), addDays(dates[dates.length - 1]!, SPAN_DAYS))
}

const asChain = (rows: TaskRow[]): ChainTask[] => rows.map(r => ({ key: r.id, afterKey: r.afterTaskId, lagMinDays: r.lagMinDays, lagMaxDays: r.lagMaxDays, dueDate: r.dueDate, closed: CLOSED.has(r.status) }))

/** Why an open task has no date, what is off about the date it has, and whether it can start (offer-to-project 05). */
function reading(t: TaskRow, pred: TaskRow | undefined, cal: Workdays) {
  const open = !CLOSED.has(t.status)
  const unscheduled: UnscheduledReason | null = open && !t.dueDate && t.afterTaskId
    ? t.lagMinDays == null ? 'open_lag' : pred && !pred.dueDate ? 'after_unscheduled' : null
    : null
  const warnings = open && t.dueDate ? dateWarnings(t.dueDate, pred?.dueDate ?? null, t, cal) : []
  return { unscheduled, warnings, ready: open && (!pred || CLOSED.has(pred.status)) }
}

/**
 * GET /projects/{id}/chain: the phases (with their open and done tasks), the top-level tasks in their chain with why
 * each open one has no date, the warnings of the dates set by hand, whether it can start («Ara toca» = open and its
 * predecessor closed or none), how many followers a reschedule from it would move, and the payment plan as I may see it.
 */
export async function getChain(actor: Actor, projectId: string) {
  requireInternal(actor)
  const db = getDb()
  const p = await requireVisibleProject(actor, projectId)
  const [rows, ms, payments] = await Promise.all([
    chainRows(db, projectId),
    db.select({ id: milestones.id, title: milestones.title, tone: milestones.tone, dueDate: milestones.dueDate, position: milestones.position }).from(milestones)
      .where(eq(milestones.projectId, projectId)).orderBy(asc(milestones.position), asc(milestones.createdAt)),
    paymentsView(actor, projectId, db),
  ])
  const cal = await calendarFor(db, rows, [p.startDate])
  const byId = new Map(rows.map(r => [r.id, r]))
  const chain = asChain(rows)
  const people = await names(db, [...new Set(rows.map(r => r.assigneeId).filter((u): u is string => !!u))])
  // A stored chain has no cycles: the writes refuse them.
  const ordered = chainOrder(rows.map(r => ({ key: r.id, afterKey: r.afterTaskId }))).map(x => byId.get(x.key)!)
  return {
    projectId: p.id, startDate: p.startDate, needsPreparation: p.needsPreparation, calendarKnown: cal.known,
    phases: ms.map(m => ({
      ...m,
      openTasks: rows.filter(r => r.milestoneId === m.id && !CLOSED.has(r.status)).length,
      doneTasks: rows.filter(r => r.milestoneId === m.id && r.status === 'done').length,
    })),
    tasks: ordered.map((t) => {
      const pred = t.afterTaskId ? byId.get(t.afterTaskId) : undefined
      return {
        ...t, assigneeName: t.assigneeId ? people.get(t.assigneeId) ?? null : null,
        ...reading(t, pred, cal),
        followersToMove: rescheduleChain(chain, t.id, null, cal).length,
      }
    }),
    payments,
  }
}

export const RescheduleBody = z.object({
  taskId: z.uuid().meta({ description: 'The task that moves (or whose followers are recomputed)' }),
  dueDate: date.nullish().meta({ description: 'Its new due date; omitted = keep it and bring what follows it back into line' }),
  preview: z.boolean().default(false).meta({ description: 'Only list the changes (before → after); nothing is written' }),
  expectedChanges: z.array(z.object({ taskId: z.uuid(), from: date.nullable(), to: date.nullable() })).max(1000).optional()
    .meta({ description: 'The `changes` of the preview being confirmed: if the same calculation now gives anything else (someone changed the chain meanwhile), nothing is written and the answer is 409 stale with the new `changes`' }),
})
export type RescheduleInput = z.input<typeof RescheduleBody>

/**
 * POST /projects/{id}/reschedule: moves a task and what follows it along the chain — a fixed lag exactly, a range keeping
 * its distance when it still fits, never a closed task nor an open lag. Preview first; applying writes exactly what the
 * same calculation gives at that moment, all or nothing, with one trail line.
 */
export async function reschedule(actor: Actor, projectId: string, raw: RescheduleInput, key?: string) {
  requireInternal(actor)
  const input = RescheduleBody.parse(raw)
  const db = getDb()
  await requireVisibleProject(actor, projectId)
  const compute = async (tx: DbOrTx, lock: boolean) => {
    const rows = await chainRows(tx, projectId, lock)
    const root = rows.find(r => r.id === input.taskId)
    if (!root) fail(400, 'invalid_relation')
    if (input.dueDate && CLOSED.has(root!.status)) fail(409, 'task_closed')
    const cal = await calendarFor(tx, rows, [input.dueDate])
    const changes = rescheduleChain(asChain(rows), input.taskId, input.dueDate ?? null, cal)
    const byId = new Map(rows.map(r => [r.id, r]))
    return changes.map(c => ({ taskId: c.key, title: byId.get(c.key)!.title, from: c.from, to: c.to }))
  }
  if (input.preview) return { applied: false, changes: await compute(db, false) }
  return onceByKey(actor.userId, key, `projects.reschedule:${projectId}`, async (tx) => {
    const changes = await compute(tx, true)
    if (input.expectedChanges) {
      const sig = (list: { taskId: string, from: string | null, to: string | null }[]) => list.map(c => `${c.taskId}|${c.from}|${c.to}`).sort().join(',')
      if (sig(changes) !== sig(input.expectedChanges)) fail(409, 'stale', { changes })
    }
    for (const c of changes) {
      await tx.update(tasks).set({ dueDate: c.to, version: sql`${tasks.version} + 1`, updatedAt: new Date() }).where(eq(tasks.id, c.taskId))
    }
    if (changes.length) await audit(tx, actor, 'task.reschedule', 'project', projectId, { taskId: input.taskId, moved: changes.map(c => ({ taskId: c.taskId, from: c.from, to: c.to })) })
    return { applied: true, changes }
  })
}
