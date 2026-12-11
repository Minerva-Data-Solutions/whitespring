// A project's chain (v0.37.0, offer-to-project 02/04/05): where it comes from (offer, client, service, quotes),
// «Prepara el projecte» for a project won without preparing it, the chain of tasks with what is «per programar», and
// rescheduling what follows a task — always previewed, never by itself.
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../database'
import { clientAccounts, milestones, plannedProjects, projectPayments, projects, projectTemplates, quotes, tasks, user } from '../database/schema'
import { addDays } from '../../shared/utils/tz'
import type { UnscheduledReason } from '../../shared/utils/offer'
import { paymentsView } from './project-payments'
import { rescheduleChain, type ChainTask, type SchedWarning } from './templates/schedule'
import { workdays, type Workdays } from './templates/workdays'
import { requireInternal, type Actor } from './access/actor'
import { audit } from './audit'
import { fail } from './errors'
import { onceByKey } from './idempotency'
import { getProject, requireVisibleProject } from './projects'
import { insertPlanTasks, names, plan, previewTask } from './templates/instantiate'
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
    return {
      project: null,
      preview: { milestones: pl.milestones, tasks: pl.tasks.map(x => previewTask(x, people)), payments: pl.payments },
      warnings: pl.warnings,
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
    // The payments were created when the offer was won, in the plan's order.
    const pays = await tx.select({ id: projectPayments.id }).from(projectPayments).where(eq(projectPayments.projectId, projectId)).orderBy(asc(projectPayments.position))
    const payIds = new Map(pl.payments.map((x, i) => [x.key, pays[i]?.id]).filter((e): e is [string, string] => !!e[1]))
    for (const [i, x] of pl.payments.entries()) {
      if (x.moment === 'date' && pays[i]) await tx.update(projectPayments).set({ dueDate: x.dueDate, updatedAt: new Date() }).where(eq(projectPayments.id, pays[i]!.id))
    }
    await insertPlanTasks(tx, actor, projectId, pl.tasks, mIds, payIds)
    await tx.update(projects).set({ needsPreparation: false, startDate, status: startDate ? 'active' : row!.status, version: row!.version + 1, updatedAt: new Date() }).where(eq(projects.id, projectId))
    await audit(tx, actor, 'project.prepare', 'project', projectId, { templateId: row!.templateId, tasks: pl.tasks.length, startDate })
    return { warnings: pl.warnings }
  })
  return { project: await getProject(actor, projectId), preview: null, warnings: out.warnings }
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
  const warnings: SchedWarning[] = []
  let unscheduled: UnscheduledReason | null = null
  if (open && !t.dueDate && t.afterTaskId) unscheduled = t.lagMinDays == null ? 'open_lag' : pred && !pred.dueDate ? 'after_unscheduled' : null
  if (open && t.dueDate) {
    if (pred?.dueDate && t.lagMinDays != null) {
      if (t.dueDate < cal.add(pred.dueDate, t.lagMinDays)) warnings.push('lag_too_short')
      else if (t.lagMaxDays != null && t.dueDate > cal.add(pred.dueDate, t.lagMaxDays)) warnings.push('lag_exceeded')
    }
    if (cal.known && cal.next(t.dueDate) !== t.dueDate) warnings.push('non_working_day')
  }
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
  const people = await nameMap(db, [...new Set(rows.map(r => r.assigneeId).filter((u): u is string => !!u))])
  const ordered = chainOrderOf(rows)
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

/** Tasks with each one after its predecessor (a stored chain has no cycles: the writes refuse them). */
function chainOrderOf(rows: TaskRow[]) {
  const byId = new Map(rows.map(r => [r.id, r]))
  const out: TaskRow[] = []
  const seen = new Set<string>()
  const visit = (r: TaskRow, depth = 0) => {
    if (seen.has(r.id) || depth > rows.length) return
    const pred = r.afterTaskId ? byId.get(r.afterTaskId) : undefined
    if (pred) visit(pred, depth + 1)
    if (!seen.has(r.id)) { seen.add(r.id); out.push(r) }
  }
  for (const r of rows) visit(r)
  return out
}

async function nameMap(db: DbOrTx, ids: string[]) {
  return new Map((ids.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, ids)) : []).map(u => [u.id, u.name]))
}

export const RescheduleBody = z.object({
  taskId: z.uuid().meta({ description: 'The task that moves (or whose followers are recomputed)' }),
  dueDate: date.nullish().meta({ description: 'Its new due date; omitted = keep it and bring what follows it back into line' }),
  preview: z.boolean().default(false).meta({ description: 'Only list the changes (before → after); nothing is written' }),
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
    for (const c of changes) {
      await tx.update(tasks).set({ dueDate: c.to, version: sql`${tasks.version} + 1`, updatedAt: new Date() }).where(eq(tasks.id, c.taskId))
    }
    if (changes.length) await audit(tx, actor, 'task.reschedule', 'project', projectId, { taskId: input.taskId, moved: changes.map(c => ({ taskId: c.taskId, from: c.from, to: c.to })) })
    return { applied: true, changes }
  })
}
