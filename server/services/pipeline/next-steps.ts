// Next steps with a client (v0.10.0, clients-pipeline 04): what comes next, for whom and when. The whole internal team
// creates and closes them; the assignee is always a person of the team. Notices on the day (08:00 or at the time) and
// the next morning if still open, once per step and date. Done with a note → an activity on the timeline; or a task.
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientAccounts, clientActivities, clientNextSteps, projects, tasks, user } from '../../database/schema'
import { addDays, dayCount, mondayOf, toZoned } from '../../../shared/utils/tz'
import { requireInternalUser, type Actor } from '../access/actor'
import { audit } from '../audit'
import { emitEvent, taskEventData } from '../automations/events'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { notify, notifyTaskAssigned, recipient } from '../notifications'
import { requireVisibleProject } from '../projects'
import { getSettings } from '../settings'

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }
const MORNING = 8 * 60

export interface StepInput { title: string, assigneeId?: string | null, dueDate: string, dueTime?: string | null }

/** Today in the installation time zone, and minutes since local midnight. */
export async function localNow(now = new Date()) {
  const { timezone } = await getSettings()
  return toZoned(now, timezone)
}

/** The step's state for the card and lists: overdue, today or upcoming. */
export const stepState = (dueDate: string, today: string) => dueDate < today ? 'overdue' as const : dueDate === today ? 'today' as const : 'upcoming' as const

/**
 * Where a step goes in the team list (visual-redesign OR-11): overdue · today · the rest of this week (to Sunday) · next
 * week (Monday to Sunday) · later. Weeks run Monday to Sunday.
 */
export function stepGroup(dueDate: string, today: string) {
  if (dueDate < today) return 'overdue' as const
  if (dueDate === today) return 'today' as const
  const nextMonday = addDays(mondayOf(today), 7)
  if (dueDate < nextMonday) return 'this_week' as const
  return dueDate < addDays(nextMonday, 7) ? 'next_week' as const : 'later' as const
}
/** Same day: steps with a time first, by time, then those without (one order everywhere: list, record and board). */
const dayOrder = sql`${clientNextSteps.dueTime} asc nulls last`

/**
 * Insert a step inside the caller's transaction (from the record, a meeting's «what now?», closing another step or
 * pausing a client). The assignee defaults to the client's sales owner, else the actor if a person.
 */
export async function insertStep(tx: DbOrTx, actor: Actor, clientId: string, input: StepInput) {
  let assigneeId = input.assigneeId ?? null
  if (!assigneeId) {
    const [c] = await tx.select({ owner: clientAccounts.salesOwnerId }).from(clientAccounts).where(eq(clientAccounts.id, clientId))
    assigneeId = c?.owner ?? (actor.kind === 'person' ? actor.userId : null)
  }
  if (!assigneeId) fail(400, 'validation_error', { issues: [{ path: 'assigneeId', code: 'required' }] })
  await requireInternalUser(tx, assigneeId!, { personOnly: true })
  const [row] = await tx.insert(clientNextSteps).values({
    clientId, title: input.title.trim(), assigneeId: assigneeId!, dueDate: input.dueDate, dueTime: input.dueTime || null, createdBy: actor.userId,
  }).returning({ id: clientNextSteps.id })
  await audit(tx, actor, 'next_step.create', 'client_next_step', row!.id, { clientId, assigneeId, dueDate: input.dueDate })
  return row!.id
}

const select = (db: DbOrTx) => db.select({
  id: clientNextSteps.id, clientId: clientNextSteps.clientId, clientName: clientAccounts.name, clientStage: clientAccounts.stage, title: clientNextSteps.title,
  assigneeId: clientNextSteps.assigneeId, assigneeName: user.name, dueDate: clientNextSteps.dueDate, dueTime: clientNextSteps.dueTime,
  status: clientNextSteps.status, doneAt: clientNextSteps.doneAt, activityId: clientNextSteps.activityId, taskId: clientNextSteps.taskId,
  cancelReason: clientNextSteps.cancelReason, version: clientNextSteps.version, createdAt: clientNextSteps.createdAt, updatedAt: clientNextSteps.updatedAt,
}).from(clientNextSteps).innerJoin(clientAccounts, eq(clientAccounts.id, clientNextSteps.clientId)).innerJoin(user, eq(user.id, clientNextSteps.assigneeId))

type Row = Awaited<ReturnType<ReturnType<typeof select>['where']>>[number]
const view = (r: Row, today: string) => ({
  ...r, state: r.status === 'open' ? stepState(r.dueDate, today) : null, group: r.status === 'open' ? stepGroup(r.dueDate, today) : null,
  daysLate: r.status === 'open' && r.dueDate < today ? dayCount(r.dueDate, today) - 1 : 0,
})

export interface StepFilter { assigneeId?: string, clientId?: string, from?: string, to?: string, status?: ('open' | 'done' | 'cancelled')[], limit?: number }

/** The team list (and a client's): open by default, oldest due first so overdue ones lead. */
export async function listSteps(actor: Actor, f: StepFilter = {}) {
  requireInternal(actor)
  const { date: today } = await localNow()
  const rows = await select(getDb()).where(and(
    inArray(clientNextSteps.status, f.status?.length ? f.status : ['open']),
    f.assigneeId ? eq(clientNextSteps.assigneeId, f.assigneeId) : undefined,
    f.clientId ? eq(clientNextSteps.clientId, f.clientId) : undefined,
    f.from ? gte(clientNextSteps.dueDate, f.from) : undefined,
    f.to ? lte(clientNextSteps.dueDate, f.to) : undefined,
  )).orderBy(asc(clientNextSteps.dueDate), dayOrder, asc(clientNextSteps.createdAt)).limit(Math.min(f.limit ?? 200, 500))
  return rows.map(r => view(r, today))
}

export async function getStep(actor: Actor, id: string) {
  requireInternal(actor)
  const { date: today } = await localNow()
  const [r] = await select(getDb()).where(eq(clientNextSteps.id, id))
  if (!r) notFound()
  return view(r!, today)
}

/** The nearest open step of each client, for the board's cards. */
export async function nearestSteps(clientIds: string[]) {
  if (!clientIds.length) return new Map<string, { id: string, title: string, dueDate: string, dueTime: string | null, assigneeId: string, version: number, state: ReturnType<typeof stepState> }>()
  const { date: today } = await localNow()
  const rows = await getDb().selectDistinctOn([clientNextSteps.clientId], {
    clientId: clientNextSteps.clientId, id: clientNextSteps.id, title: clientNextSteps.title, dueDate: clientNextSteps.dueDate, dueTime: clientNextSteps.dueTime,
    assigneeId: clientNextSteps.assigneeId, version: clientNextSteps.version,
  }).from(clientNextSteps).where(and(inArray(clientNextSteps.clientId, clientIds), eq(clientNextSteps.status, 'open')))
    .orderBy(clientNextSteps.clientId, asc(clientNextSteps.dueDate), dayOrder, asc(clientNextSteps.createdAt))
  return new Map(rows.map(r => [r.clientId, { id: r.id, title: r.title, dueDate: r.dueDate, dueTime: r.dueTime, assigneeId: r.assigneeId, version: r.version, state: stepState(r.dueDate, today) }]))
}

async function requireClient(db: DbOrTx, id: string) {
  const [c] = await db.select({ id: clientAccounts.id }).from(clientAccounts).where(eq(clientAccounts.id, id))
  if (!c) notFound()
}

export async function createStep(actor: Actor, clientId: string, input: StepInput, key?: string) {
  requireInternal(actor)
  const db = getDb()
  await requireClient(db, clientId)
  const id = await onceByKey(actor.userId, key, `next-steps.create:${clientId}`, tx => insertStep(tx, actor, clientId, input))
  return getStep(actor, id)
}

async function requireOpen(db: DbOrTx, id: string) {
  const [s] = await db.select().from(clientNextSteps).where(eq(clientNextSteps.id, id))
  if (!s) notFound()
  if (s!.status !== 'open') fail(409, 'next_step_closed')
  return s!
}

/** Change what, who or when (optimistic `version`); a new assignee or date is audited and notices can fire again. */
export async function updateStep(actor: Actor, id: string, input: Partial<StepInput> & { version: number }) {
  requireInternal(actor)
  const db = getDb()
  const s = await requireOpen(db, id)
  if (input.assigneeId) await requireInternalUser(db, input.assigneeId, { personOnly: true })
  const { date: today } = await localNow()
  return db.transaction(async (tx) => {
    const [u] = await tx.update(clientNextSteps).set({
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.assigneeId ? { assigneeId: input.assigneeId } : {}),
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      ...(input.dueTime !== undefined ? { dueTime: input.dueTime || null } : {}),
      version: sql`${clientNextSteps.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(clientNextSteps.id, id), eq(clientNextSteps.version, input.version))).returning({ id: clientNextSteps.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'next_step.update', 'client_next_step', id, {
      fields: Object.keys(input).filter(k => k !== 'version'),
      ...(input.assigneeId && input.assigneeId !== s.assigneeId ? { assignee: { from: s.assigneeId, to: input.assigneeId } } : {}),
      ...(input.dueDate && input.dueDate !== s.dueDate ? { dueDate: { from: s.dueDate, to: input.dueDate } } : {}),
    })
    // Read inside the transaction (the row is still locked by this write): the version returned is the one written,
    // so the UI's «Desfés» of this edit can never overwrite a later one (409 stale).
    const [r] = await select(tx).where(eq(clientNextSteps.id, id))
    return view(r!, today)
  })
}

/**
 * Done: the optional note («how did it go») becomes a `note` activity of the client in the same transaction, and the
 * next step can be created at once. Returns the closed step and, when asked, the new one.
 */
export async function completeStep(actor: Actor, id: string, input: { version: number, note?: string | null, next?: StepInput | null }) {
  requireInternal(actor)
  const db = getDb()
  const s = await requireOpen(db, id)
  const nextId = await db.transaction(async (tx) => {
    let activityId: string | null = null
    if (input.note?.trim()) {
      const [a] = await tx.insert(clientActivities).values({ clientId: s.clientId, kind: 'note', subject: s.title, body: input.note.trim(), authorId: actor.userId })
        .returning({ id: clientActivities.id })
      activityId = a!.id
      await audit(tx, actor, 'activity.create', 'client_activity', activityId, { clientId: s.clientId, kind: 'note', fromStep: id })
      await (await import('./activities')).emitActivityLogged(tx, actor, activityId!, 'note', s.clientId)
    }
    const [u] = await tx.update(clientNextSteps).set({ status: 'done', doneAt: new Date(), doneBy: actor.userId, activityId, version: sql`${clientNextSteps.version} + 1`, updatedAt: new Date() })
      .where(and(eq(clientNextSteps.id, id), eq(clientNextSteps.version, input.version), eq(clientNextSteps.status, 'open'))).returning({ id: clientNextSteps.id })
    if (!u) fail(409, 'stale')
    const next = input.next ? await insertStep(tx, actor, s.clientId, input.next) : null
    // `next`: the step created with it, so «Desfés» (feed.ts) takes both back (v0.38.0).
    await audit(tx, actor, 'next_step.done', 'client_next_step', id, { withNote: !!activityId, ...(next ? { next } : {}) })
    return next
  })
  return { step: await getStep(actor, id), next: nextId ? await getStep(actor, nextId) : null }
}

/** Cancel with an optional reason (kept on the step and in the audit). */
export async function cancelStep(actor: Actor, id: string, input: { version: number, reason?: string | null }) {
  requireInternal(actor)
  const db = getDb()
  await requireOpen(db, id)
  await db.transaction(async (tx) => {
    const [u] = await tx.update(clientNextSteps).set({ status: 'cancelled', doneAt: new Date(), doneBy: actor.userId, cancelReason: input.reason?.trim() || null, version: sql`${clientNextSteps.version} + 1`, updatedAt: new Date() })
      .where(and(eq(clientNextSteps.id, id), eq(clientNextSteps.version, input.version), eq(clientNextSteps.status, 'open'))).returning({ id: clientNextSteps.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'next_step.cancel', 'client_next_step', id, { withReason: !!input.reason?.trim() })
  })
  return getStep(actor, id)
}

/** Becomes a task in a project the actor can see (same title, assignee and due date); the step is done with the link. */
export async function convertStep(actor: Actor, id: string, input: { version: number, projectId: string }) {
  requireInternal(actor)
  const db = getDb()
  const s = await requireOpen(db, id)
  await requireVisibleProject(actor, input.projectId)
  const [p] = await db.select({ status: projects.status }).from(projects).where(eq(projects.id, input.projectId))
  if (p?.status === 'completed' || p?.status === 'archived') fail(409, 'project_closed')
  const task = await db.transaction(async (tx) => {
    const [t] = await tx.insert(tasks).values({ projectId: input.projectId, title: s.title, assigneeId: s.assigneeId, dueDate: s.dueDate }).returning()
    await emitEvent(tx, actor, 'task.created', input.projectId, taskEventData(t!))
    const [u] = await tx.update(clientNextSteps).set({ status: 'done', doneAt: new Date(), doneBy: actor.userId, taskId: t!.id, version: sql`${clientNextSteps.version} + 1`, updatedAt: new Date() })
      .where(and(eq(clientNextSteps.id, id), eq(clientNextSteps.version, input.version), eq(clientNextSteps.status, 'open'))).returning({ id: clientNextSteps.id })
    if (!u) fail(409, 'stale')
    await audit(tx, actor, 'next_step.convert', 'client_next_step', id, { taskId: t!.id, projectId: input.projectId })
    return t!
  })
  await notifyTaskAssigned(actor, task)
  return getStep(actor, id)
}

/**
 * Notices (run by the scheduler every few minutes): on the day at 08:00 local time, or at the step's time; the morning
 * after, «overdue» if still open. Once per step and date (a new date notifies again); never to an inactive person.
 */
export async function runNextStepNotices(now = new Date()) {
  const db = getDb()
  const { date: today, minutes } = await localNow(now)
  const rows = await db.select({ id: clientNextSteps.id, title: clientNextSteps.title, clientId: clientNextSteps.clientId, clientName: clientAccounts.name, assigneeId: clientNextSteps.assigneeId, dueDate: clientNextSteps.dueDate, dueTime: clientNextSteps.dueTime })
    .from(clientNextSteps).innerJoin(clientAccounts, eq(clientAccounts.id, clientNextSteps.clientId))
    .where(and(eq(clientNextSteps.status, 'open'), lte(clientNextSteps.dueDate, today)))
  let created = 0
  for (const s of rows) {
    const overdue = s.dueDate < today
    const at = overdue ? MORNING : s.dueTime ? Number(s.dueTime.slice(0, 2)) * 60 + Number(s.dueTime.slice(3)) : MORNING
    if (minutes < at) continue
    if (!await recipient(s.assigneeId)) continue
    if (await notify(db, {
      userId: s.assigneeId, kind: overdue ? 'next_step_overdue' : 'next_step', title: `${s.title} · ${s.clientName}`,
      resourceType: 'client', resourceId: s.clientId, path: `/clients/${s.clientId}`, dedupeKey: `${overdue ? 'late' : 'due'}:${s.id}:${s.dueDate}`,
    })) created++
  }
  return created
}
