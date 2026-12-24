// Client requests, internal side (v0.6.0, portal-client 02). The team sees every request of the projects it can see,
// talks in two separate threads (internal / client) and moves the state. Anything the client will read (a reply, a
// state change, a discard reason) needs the publish permission, like writing to a deliverable's client thread.
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { getDb, type DbOrTx } from '../database'
import { clientRequestTasks, clientRequests, comments, projects, REQUEST_STATUSES, tasks, user } from '../database/schema'
import { requirePublisher, type Actor } from './access/actor'
import { projectVisible } from './access/scope'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { requireVisibleProject } from './projects'
import { createTask } from './tasks'
import { notifyRequestReplyToClient } from './notifications'
import { emitEvent } from './automations/events'
import { outwardTitle } from './portal/conversations'
import { recordDelivery } from './portal/deliveries'

export type RequestKind = 'question' | 'change' | 'issue'
export type RequestStatus = typeof REQUEST_STATUSES[number]
const CLOSED: RequestStatus[] = ['resolved', 'discarded']

function requireInternal(actor: Actor) {
  if (actor.role === 'client') fail(403, 'forbidden')
}

const listColumns = {
  id: clientRequests.id, projectId: clientRequests.projectId, projectName: projects.name, kind: clientRequests.kind, title: clientRequests.title,
  status: clientRequests.status, createdByName: user.name, createdByTeam: clientRequests.createdByTeam, createdAt: clientRequests.createdAt,
  updatedAt: clientRequests.updatedAt, version: clientRequests.version,
}

/** Inbox: requests of visible projects, open ones first, newest activity first. */
export async function listRequests(actor: Actor, f: { status?: RequestStatus[], kind?: RequestKind, projectId?: string, limit?: number } = {}) {
  requireInternal(actor)
  if (f.projectId) await requireVisibleProject(actor, f.projectId)
  return getDb().select(listColumns).from(clientRequests)
    .innerJoin(projects, eq(projects.id, clientRequests.projectId)).innerJoin(user, eq(user.id, clientRequests.createdBy))
    .where(and(projectVisible(actor), f.projectId ? eq(clientRequests.projectId, f.projectId) : undefined,
      f.status?.length ? inArray(clientRequests.status, f.status) : undefined, f.kind ? eq(clientRequests.kind, f.kind) : undefined))
    .orderBy(sql`${clientRequests.status} in ('resolved', 'discarded')`, desc(clientRequests.updatedAt))
    .limit(Math.min(f.limit ?? 100, 500))
}

/** How many new client requests I can see, whatever a list shows (Today's summary). */
export async function countNewRequests(actor: Actor) {
  if (actor.role === 'client') return 0
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId))
    .where(and(projectVisible(actor), eq(clientRequests.status, 'new')))
  return r?.n ?? 0
}

async function requireRequest(actor: Actor, id: string) {
  requireInternal(actor)
  const [r] = await getDb().select().from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId))
    .where(and(eq(clientRequests.id, id), projectVisible(actor)))
  return r?.client_requests ?? notFound()
}

/** One request with both threads and its linked tasks. */
export async function getRequest(actor: Actor, id: string) {
  await requireRequest(actor, id)
  const db = getDb()
  const earlier = alias(clientRequests, 'earlier')
  const [r] = await db.select({ ...listColumns, body: clientRequests.body, closedReason: clientRequests.closedReason, closedAt: clientRequests.closedAt, follows: { id: earlier.id, title: earlier.title } })
    .from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId)).innerJoin(user, eq(user.id, clientRequests.createdBy))
    .leftJoin(earlier, eq(earlier.id, clientRequests.followsId))
    .where(eq(clientRequests.id, id))
  const thread = await db.select({
    id: comments.id, audience: comments.audience, body: comments.body, createdAt: comments.createdAt, authorName: user.name, fromClient: sql<boolean>`${user.role} = 'client'`,
  }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'client_request'), eq(comments.resourceId, id))).orderBy(asc(comments.createdAt), asc(comments.id))
  const linked = await db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(clientRequestTasks)
    .innerJoin(tasks, eq(tasks.id, clientRequestTasks.taskId)).where(eq(clientRequestTasks.requestId, id)).orderBy(asc(clientRequestTasks.createdAt))
  return { ...r!, comments: thread, tasks: linked }
}

/** The team registers a request on the client's behalf (e.g. received by phone). Visible to the client. */
export async function createRequestForClient(actor: Actor, projectId: string, input: { kind: RequestKind, title: string, body: string }) {
  requireInternal(actor)
  requirePublisher(actor)
  const p = await requireVisibleProject(actor, projectId)
  if (!p.clientId) fail(400, 'project_without_client')
  return getDb().transaction(async (tx) => {
    const [r] = await tx.insert(clientRequests).values({ projectId, ...input, createdBy: actor.userId, createdByTeam: true }).returning({ id: clientRequests.id })
    await audit(tx, actor, 'client_request.create', 'client_request', r!.id, { projectId, kind: input.kind, byTeam: true })
    await emitEvent(tx, actor, 'client_request.created', projectId, { requestId: r!.id, kind: input.kind, title: outwardTitle(input), status: 'new', createdByTeam: true })
    return getRequestRow(tx, r!.id)
  })
}

const getRequestRow = async (db: DbOrTx, id: string) =>
  (await db.select({ ...listColumns }).from(clientRequests).innerJoin(projects, eq(projects.id, clientRequests.projectId))
    .innerJoin(user, eq(user.id, clientRequests.createdBy)).where(eq(clientRequests.id, id)))[0]!

/**
 * Move a request (optimistic `version`). Any open state can go to any other; a closed one can be reopened by the
 * team. Discarding needs a reason, which the client sees; resolving may carry one.
 */
export async function setRequestStatus(actor: Actor, id: string, input: { version: number, status: RequestStatus, reason?: string | null }) {
  const current = await requireRequest(actor, id)
  requirePublisher(actor)
  const reason = input.reason?.trim() || null
  if (input.status === 'discarded' && !reason) fail(400, 'reason_required')
  const closing = CLOSED.includes(input.status)
  return getDb().transaction(async (tx) => {
    // Project before request, the order of the client's writes: the event below references the project, and asking for
    // it with the request already locked can deadlock with publishing.
    await tx.select({ id: projects.id }).from(projects).where(eq(projects.id, current.projectId)).for('key share')
    const [r] = await tx.update(clientRequests).set({
      status: input.status, closedReason: closing ? reason : null, closedAt: closing ? new Date() : null, closedBy: closing ? actor.userId : null,
      version: sql`${clientRequests.version} + 1`, updatedAt: new Date(),
    }).where(and(eq(clientRequests.id, id), eq(clientRequests.version, input.version))).returning({ id: clientRequests.id })
    if (!r) fail(409, 'stale')
    await audit(tx, actor, 'client_request.status', 'client_request', id, { from: current.status, to: input.status, withReason: !!reason })
    if (current.status !== input.status) await emitEvent(tx, actor, 'client_request.status_changed', current.projectId, { requestId: id, kind: current.kind, title: outwardTitle(current), from: current.status, to: input.status })
    const row = await getRequestRow(tx, id)
    // Closing with a message counts as an answer to the client (portal-client 05).
    if (closing && reason) await notifyRequestReplyToClient(tx, id, `close:${id}:${row.version}`)
    return row
  })
}

/** A message in one of the two threads. The client thread needs the publish permission. */
export async function commentOnRequest(actor: Actor, id: string, input: { audience: 'internal' | 'client', body: string }, key?: string) {
  const { projectId } = await requireRequest(actor, id)
  if (input.audience === 'client') requirePublisher(actor)
  return onceByKey(actor.userId, key, `requests.comment:${id}`, async (tx) => {
    const [row] = await tx.insert(comments).values({ resourceType: 'client_request', resourceId: id, audience: input.audience, authorId: actor.userId, body: input.body })
      .returning({ id: comments.id, audience: comments.audience, createdAt: comments.createdAt })
    if (input.audience === 'client') {
      await recordDelivery(tx, row!.id, projectId)
      await notifyRequestReplyToClient(tx, id, `reply:${row!.id}`)
    }
    // Last: a delivery holds the project, which every other write takes before the request.
    await tx.update(clientRequests).set({ updatedAt: new Date() }).where(eq(clientRequests.id, id))
    return row!
  })
}

/** Link an existing task of the same project. Linking never changes the request's state. */
export async function linkRequestTask(actor: Actor, id: string, taskId: string) {
  const r = await requireRequest(actor, id)
  const [t] = await getDb().select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, taskId))
  if (!t || t.projectId !== r.projectId) fail(400, 'invalid_relation')
  await getDb().transaction(async (tx) => {
    await tx.insert(clientRequestTasks).values({ requestId: id, taskId, createdBy: actor.userId }).onConflictDoNothing()
    await audit(tx, actor, 'client_request.task_link', 'client_request', id, { taskId })
  })
  return { ok: true as const }
}

export async function unlinkRequestTask(actor: Actor, id: string, taskId: string) {
  await requireRequest(actor, id)
  await getDb().transaction(async (tx) => {
    const gone = await tx.delete(clientRequestTasks).where(and(eq(clientRequestTasks.requestId, id), eq(clientRequestTasks.taskId, taskId))).returning()
    if (!gone.length) notFound()
    await audit(tx, actor, 'client_request.task_unlink', 'client_request', id, { taskId })
  })
  return { ok: true as const }
}

/** Create a task in the request's project (title defaults to the request's) and link it. */
export async function createTaskFromRequest(actor: Actor, id: string, input: { title?: string | null, assigneeId?: string | null }) {
  const r = await requireRequest(actor, id)
  const t = await createTask(actor, r.projectId, { title: input.title?.trim() || r.title, assigneeId: input.assigneeId ?? null })
  await linkRequestTask(actor, id, t.id)
  return t
}

