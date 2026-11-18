// Conversations with agents (v0.7.0, agents-actius 02). A person opens a thread with an agent (or an agent with a
// person), optionally about a project, task or client request that both can see. Only participants see a thread —
// not the admin, not in lists, counts or exports. Agents read their inbox (cursor on message `seq`) and answer; nothing
// is pushed to them. Messages are content: rendered as safe Markdown, never instructions; they are never edited.
import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { agentMessages, agentThreadParticipants, agentThreads, clientRequests, notifications, projects, proposals, tasks, THREAD_RESOURCE_TYPES, user } from '../database/schema'
import { loadActor, type Actor } from './access/actor'
import { audit } from './audit'
import { getRequest } from './client-requests'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { renderMarkdown } from './markdown'
import { notify, recipient } from './notifications'
import { requireVisibleProject } from './projects'
import { getProposal } from './proposals'
import { requireVisibleTask } from './tasks'

export type ThreadResourceType = typeof THREAD_RESOURCE_TYPES[number]
export interface ThreadResource { type: ThreadResourceType, id: string }

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }

/** The resource exists and `actor` sees it (404 semantics turned into a refusal the caller names). */
async function sees(actor: Actor, r: ThreadResource) {
  const check = r.type === 'project' ? requireVisibleProject(actor, r.id) : r.type === 'task' ? requireVisibleTask(actor, r.id) : getRequest(actor, r.id)
  return check.then(() => true, () => false)
}

async function resourceLabel(db: DbOrTx, type: string | null, id: string | null) {
  if (!type || !id) return null
  const one = async (q: Promise<{ label: string, projectId: string }[]>) => (await q)[0]
  const r = type === 'project'
    ? await one(db.select({ label: projects.name, projectId: projects.id }).from(projects).where(eq(projects.id, id)))
    : type === 'task'
      ? await one(db.select({ label: tasks.title, projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, id)))
      : await one(db.select({ label: clientRequests.title, projectId: clientRequests.projectId }).from(clientRequests).where(eq(clientRequests.id, id)))
  return r ? { type: type as ThreadResourceType, id, label: r.label, projectId: r.projectId } : null
}

/** The thread if `actor` is a current participant; 404 otherwise (admins included). */
async function requireThread(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireInternal(actor)
  const [t] = await db.select({ thread: agentThreads, lastReadSeq: agentThreadParticipants.lastReadSeq }).from(agentThreads)
    .innerJoin(agentThreadParticipants, and(eq(agentThreadParticipants.threadId, agentThreads.id), eq(agentThreadParticipants.userId, actor.userId), isNull(agentThreadParticipants.removedAt)))
    .where(eq(agentThreads.id, id))
  return t ?? notFound()
}

export interface NewThread { with: string, title: string, resource?: ThreadResource | null, body?: string | null }

/** A person opens a thread with an active agent, or an agent with an active person. */
export async function createThread(actor: Actor, input: NewThread, key?: string) {
  requireInternal(actor)
  const db = getDb()
  const [other] = await db.select({ id: user.id, kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, input.with))
  const wanted = actor.kind === 'person' ? 'agent' : 'person'
  if (!other || other.kind !== wanted || (other.role !== 'admin' && other.role !== 'member') || other.id === actor.userId) fail(400, 'invalid_user')
  if (other!.banned) fail(409, other!.kind === 'agent' ? 'agent_inactive' : 'invalid_user')
  if (input.resource) {
    const otherActor = await loadActor(other!.id)
    if (!(await sees(actor, input.resource)) || !(await sees(otherActor, input.resource))) fail(400, 'resource_not_visible')
  }
  const created = await onceByKey(actor.userId, key, 'threads.create', async (tx) => {
    const [t] = await tx.insert(agentThreads).values({
      title: input.title, resourceType: input.resource?.type ?? null, resourceId: input.resource?.id ?? null, createdBy: actor.userId,
    }).returning({ id: agentThreads.id })
    await tx.insert(agentThreadParticipants).values([actor.userId, other!.id].map(userId => ({ threadId: t!.id, userId, addedBy: actor.userId })))
    await audit(tx, actor, 'thread.create', 'agent_thread', t!.id, { with: other!.id, resource: input.resource ?? null })
    return { id: t!.id }
  })
  if (input.body?.trim()) await postMessage(actor, created.id, { body: input.body }, key ? `${key}:first` : undefined)
  return getThread(actor, created.id)
}

export async function listThreads(actor: Actor, f: { archived?: boolean, limit?: number } = {}) {
  requireInternal(actor)
  const db = getDb()
  const mine = and(eq(agentThreadParticipants.userId, actor.userId), isNull(agentThreadParticipants.removedAt))
  const rows = await db.select({
    id: agentThreads.id, title: agentThreads.title, resourceType: agentThreads.resourceType, resourceId: agentThreads.resourceId,
    archivedAt: agentThreads.archivedAt, createdAt: agentThreads.createdAt, lastReadSeq: agentThreadParticipants.lastReadSeq,
    lastMessageAt: sql<string | null>`(select max(${agentMessages.createdAt}) from ${agentMessages} where ${agentMessages.threadId} = ${agentThreads.id})`,
    unread: sql<number>`(select count(*)::int from ${agentMessages} where ${agentMessages.threadId} = ${agentThreads.id} and ${agentMessages.seq} > ${agentThreadParticipants.lastReadSeq} and ${agentMessages.authorId} <> ${actor.userId})`,
  }).from(agentThreads).innerJoin(agentThreadParticipants, and(eq(agentThreadParticipants.threadId, agentThreads.id), mine))
    .where(f.archived ? sql`${agentThreads.archivedAt} is not null` : isNull(agentThreads.archivedAt))
    .orderBy(desc(sql`coalesce((select max(${agentMessages.createdAt}) from ${agentMessages} where ${agentMessages.threadId} = ${agentThreads.id}), ${agentThreads.createdAt})`))
    .limit(f.limit ?? 100)
  const people = rows.length ? await participantsOf(db, rows.map(r => r.id)) : new Map()
  return Promise.all(rows.map(async ({ lastReadSeq: _l, resourceType, resourceId, lastMessageAt, ...r }) => ({
    ...r, lastMessageAt: lastMessageAt ? new Date(lastMessageAt) : null,
    resource: await resourceFor(actor, db, resourceType, resourceId),
    participants: (people.get(r.id) ?? []).map(({ lastReadSeq: _x, ...p }: Participant) => p),
  })))
}

interface Participant { userId: string, name: string, kind: 'person' | 'agent', active: boolean, lastReadSeq: number }
async function participantsOf(db: DbOrTx, threadIds: string[]) {
  const rows = await db.select({ threadId: agentThreadParticipants.threadId, userId: user.id, name: user.name, kind: user.kind, removedAt: agentThreadParticipants.removedAt, banned: user.banned, lastReadSeq: agentThreadParticipants.lastReadSeq })
    .from(agentThreadParticipants).innerJoin(user, eq(user.id, agentThreadParticipants.userId))
    // Same-instant rows (the first two are inserted together): whoever opened the thread (added themself) comes first.
    .where(inArray(agentThreadParticipants.threadId, threadIds))
    .orderBy(asc(agentThreadParticipants.createdAt), sql`${agentThreadParticipants.userId} <> ${agentThreadParticipants.addedBy}`, asc(agentThreadParticipants.userId))
  const out = new Map<string, Participant[]>()
  for (const r of rows) {
    const list = out.get(r.threadId) ?? []
    list.push({ userId: r.userId, name: r.name, kind: r.kind, active: !r.removedAt && !r.banned, lastReadSeq: r.lastReadSeq })
    out.set(r.threadId, list)
  }
  return out
}

/** The linked resource, with its label only if the actor still sees it. */
async function resourceFor(actor: Actor, db: DbOrTx, type: string | null, id: string | null) {
  if (!type || !id) return null
  const visible = await sees(actor, { type: type as ThreadResourceType, id })
  if (!visible) return { type: type as ThreadResourceType, id, label: null, projectId: null }
  return resourceLabel(db, type, id)
}

export async function getThread(actor: Actor, id: string) {
  const db = getDb()
  const { thread: t } = await requireThread(actor, id, db)
  const people = (await participantsOf(db, [id])).get(id) ?? []
  return {
    id: t.id, title: t.title, createdBy: t.createdBy, createdAt: t.createdAt, archivedAt: t.archivedAt,
    resource: await resourceFor(actor, db, t.resourceType, t.resourceId),
    participants: people,
    canWrite: !t.archivedAt && people.some(p => p.kind === 'agent' && p.active) && people.some(p => p.kind === 'person' && p.active),
    canInvite: actor.kind === 'person' && t.createdBy === actor.userId && !t.archivedAt,
  }
}

async function proposalSummary(actor: Actor, proposalId: string | null) {
  if (!proposalId) return null
  try {
    const p = await getProposal(actor, proposalId)
    return { id: p.id, title: p.title, status: p.status, canApprove: p.canApprove, visible: true }
  }
  catch { return { id: proposalId, title: null, status: null, canApprove: false, visible: false } }
}

const messageColumns = {
  id: agentMessages.id, seq: agentMessages.seq, threadId: agentMessages.threadId, authorId: agentMessages.authorId, authorName: user.name, authorKind: user.kind,
  body: agentMessages.body, proposalId: agentMessages.proposalId, createdAt: agentMessages.createdAt,
}
async function project<T extends { proposalId: string | null, body: string }>(actor: Actor, rows: T[]) {
  return Promise.all(rows.map(async ({ proposalId, ...m }) => ({ ...m, bodyHtml: renderMarkdown(m.body), proposal: await proposalSummary(actor, proposalId) })))
}

export async function listMessages(actor: Actor, id: string, f: { after?: number, limit?: number } = {}) {
  await requireThread(actor, id)
  const rows = await getDb().select(messageColumns).from(agentMessages).innerJoin(user, eq(user.id, agentMessages.authorId))
    .where(and(eq(agentMessages.threadId, id), f.after ? gt(agentMessages.seq, f.after) : undefined))
    .orderBy(asc(agentMessages.seq)).limit(f.limit ?? 200)
  return project(actor, rows)
}

/** Write in a thread. Agents may attach one of their proposals; people may attach one they can see. */
export async function postMessage(actor: Actor, id: string, input: { body: string, proposalId?: string | null }, key?: string) {
  const db = getDb()
  const { thread } = await requireThread(actor, id, db)
  if (thread.archivedAt) fail(409, 'thread_archived')
  const people = (await participantsOf(db, [id])).get(id) ?? []
  if (!people.some(p => p.kind === 'agent' && p.active)) fail(409, 'agent_inactive')
  if (input.proposalId) {
    const [p] = await db.select({ id: proposals.id }).from(proposals).where(eq(proposals.id, input.proposalId))
    if (!p || !(await getProposal(actor, input.proposalId).then(() => true, () => false))) fail(400, 'resource_not_visible')
  }
  const msg = await onceByKey(actor.userId, key, `threads.message:${id}`, async (tx) => {
    const [m] = await tx.insert(agentMessages).values({ threadId: id, authorId: actor.userId, body: input.body, proposalId: input.proposalId ?? null }).returning({ id: agentMessages.id, seq: agentMessages.seq })
    // Writing implies having read up to here.
    await tx.update(agentThreadParticipants).set({ lastReadSeq: m!.seq }).where(and(eq(agentThreadParticipants.threadId, id), eq(agentThreadParticipants.userId, actor.userId)))
    await tx.update(agentThreads).set({ updatedAt: new Date() }).where(eq(agentThreads.id, id))
    return { id: m!.id, seq: m!.seq }
  })
  if (actor.kind === 'agent') await notifyAgentMessage(id, actor.userId).catch(() => undefined)
  const [row] = await db.select(messageColumns).from(agentMessages).innerJoin(user, eq(user.id, agentMessages.authorId)).where(eq(agentMessages.id, msg.id))
  return (await project(actor, [row!]))[0]!
}

/**
 * An agent answered: each person in the thread gets one notice (title of the thread and the agent's name, never the
 * text) until they read it; more messages before that do not add notices.
 */
async function notifyAgentMessage(threadId: string, agentId: string) {
  const db = getDb()
  const [t] = await db.select({ title: agentThreads.title }).from(agentThreads).where(eq(agentThreads.id, threadId))
  const [a] = await db.select({ name: user.name }).from(user).where(eq(user.id, agentId))
  const people = ((await participantsOf(db, [threadId])).get(threadId) ?? []).filter(p => p.kind === 'person' && p.active)
  for (const p of people) {
    if (!(await recipient(p.userId))) continue
    const [open] = await db.select({ id: notifications.id }).from(notifications)
      .where(and(eq(notifications.userId, p.userId), eq(notifications.kind, 'agent_message'), eq(notifications.resourceId, threadId), isNull(notifications.readAt)))
    if (open) continue
    await notify(db, { userId: p.userId, kind: 'agent_message', title: `${a?.name ?? ''} · ${t!.title}`, resourceType: 'agent_thread', resourceId: threadId, path: `/conversations/${threadId}` })
  }
}

/** The thread's creator invites another person (never an agent: one agent per thread). */
export async function addParticipant(actor: Actor, id: string, input: { userId: string }) {
  const db = getDb()
  const { thread } = await requireThread(actor, id, db)
  if (actor.kind !== 'person' || thread.createdBy !== actor.userId) fail(403, 'forbidden')
  if (thread.archivedAt) fail(409, 'thread_archived')
  const [u] = await db.select({ kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, input.userId))
  if (!u || u.kind !== 'person' || (u.role !== 'admin' && u.role !== 'member') || u.banned) fail(400, 'invalid_user')
  if (thread.resourceType && thread.resourceId && !(await sees(await loadActor(input.userId), { type: thread.resourceType, id: thread.resourceId }))) fail(400, 'resource_not_visible')
  await db.transaction(async (tx) => {
    await tx.insert(agentThreadParticipants).values({ threadId: id, userId: input.userId, addedBy: actor.userId })
      .onConflictDoUpdate({ target: [agentThreadParticipants.threadId, agentThreadParticipants.userId], set: { removedAt: null } })
    await audit(tx, actor, 'thread.participant_add', 'agent_thread', id, { userId: input.userId })
  })
  return getThread(actor, id)
}

/** Any person in the thread archives it (or brings it back); messages are kept, never deleted. */
export async function archiveThread(actor: Actor, id: string, input: { archived: boolean }) {
  const db = getDb()
  await requireThread(actor, id, db)
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
  await db.transaction(async (tx) => {
    await tx.update(agentThreads).set(input.archived ? { archivedAt: new Date(), archivedBy: actor.userId, updatedAt: new Date() } : { archivedAt: null, archivedBy: null, updatedAt: new Date() })
      .where(eq(agentThreads.id, id))
    await audit(tx, actor, input.archived ? 'thread.archive' : 'thread.unarchive', 'agent_thread', id)
  })
  return getThread(actor, id)
}

/**
 * Unread messages from others in my open threads, oldest first. `after` is a cursor (a `seq` already handled) for
 * agents that poll; without it, everything past my read mark. Reading does not mark: call markThreadRead.
 */
export async function inbox(actor: Actor, f: { after?: number, limit?: number } = {}) {
  requireInternal(actor)
  const db = getDb()
  const rows = await db.select({ ...messageColumns, threadTitle: agentThreads.title, resourceType: agentThreads.resourceType, resourceId: agentThreads.resourceId })
    .from(agentMessages).innerJoin(user, eq(user.id, agentMessages.authorId))
    .innerJoin(agentThreads, eq(agentThreads.id, agentMessages.threadId))
    .innerJoin(agentThreadParticipants, and(eq(agentThreadParticipants.threadId, agentMessages.threadId), eq(agentThreadParticipants.userId, actor.userId), isNull(agentThreadParticipants.removedAt)))
    .where(and(isNull(agentThreads.archivedAt), ne(agentMessages.authorId, actor.userId), sql`${agentMessages.seq} > ${agentThreadParticipants.lastReadSeq}`, f.after ? gt(agentMessages.seq, f.after) : undefined))
    .orderBy(asc(agentMessages.seq)).limit(f.limit ?? 50)
  const messages = await Promise.all((await project(actor, rows.map(({ threadTitle: _t, resourceType: _r, resourceId: _i, ...m }) => m)))
    .map(async (m, i) => ({ ...m, threadTitle: rows[i]!.threadTitle, resource: await resourceFor(actor, db, rows[i]!.resourceType, rows[i]!.resourceId) })))
  return { messages, cursor: rows.length ? rows[rows.length - 1]!.seq : f.after ?? null }
}

/** Move my read mark forward in one thread (never backwards). */
export async function markThreadRead(actor: Actor, input: { threadId: string, upTo?: number }) {
  const db = getDb()
  await requireThread(actor, input.threadId, db)
  const [max] = await db.select({ seq: sql<number | null>`max(${agentMessages.seq})` }).from(agentMessages).where(eq(agentMessages.threadId, input.threadId))
  const upTo = Math.min(input.upTo ?? Number(max?.seq ?? 0), Number(max?.seq ?? 0))
  const [row] = await db.update(agentThreadParticipants).set({ lastReadSeq: sql`greatest(${agentThreadParticipants.lastReadSeq}, ${upTo})` })
    .where(and(eq(agentThreadParticipants.threadId, input.threadId), eq(agentThreadParticipants.userId, actor.userId))).returning({ lastReadSeq: agentThreadParticipants.lastReadSeq })
  await db.update(notifications).set({ readAt: new Date() })
    .where(and(eq(notifications.userId, actor.userId), eq(notifications.kind, 'agent_message'), eq(notifications.resourceId, input.threadId), isNull(notifications.readAt)))
  return { threadId: input.threadId, lastReadSeq: row!.lastReadSeq }
}
