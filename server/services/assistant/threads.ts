// Assistant threads (agent-chat 06): private to their owner — anyone else, admins included, gets 404; never in lists,
// counts or exports. Deleting is real (messages and pending actions go too); the audit keeps actions without text.
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { assistantActions, assistantMessages, assistantSettings, assistantThreads, clientAccounts, clientContacts, milestones, plannedBlocks, projects, proposals, quickItems, tasks } from '../../database/schema'
import { ASSISTANT_CONTEXT_TYPES, type AssistantVia } from '../../database/schema/assistant'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { requireVisibleProject } from '../projects'
import { requireVisibleTask } from '../tasks'
import { getGoal } from '../goals/goals'
import { getClient } from '../clients'
import { syncApprovalActions } from './actions'
import { renderMarkdown } from '../markdown'

export type ContextType = typeof ASSISTANT_CONTEXT_TYPES[number]
export interface PageContext { type: ContextType, id: string }

/** The page context as the person sees it, or null when they cannot see it (silently ignored, spec «Context»). */
export async function resolveContext(actor: Actor, ctx: PageContext | null | undefined) {
  if (!ctx) return null
  const db = getDb()
  try {
    if (ctx.type === 'project') {
      await requireVisibleProject(actor, ctx.id)
      const [p] = await db.select({ label: projects.name }).from(projects).where(eq(projects.id, ctx.id))
      return p ? { ...ctx, label: p.label } : null
    }
    if (ctx.type === 'task') {
      await requireVisibleTask(actor, ctx.id)
      const [t] = await db.select({ label: tasks.title }).from(tasks).where(eq(tasks.id, ctx.id))
      return t ? { ...ctx, label: t.label } : null
    }
    if (ctx.type === 'client') {
      requireInternal(actor)
      const c = await getClient(actor, ctx.id)
      return { ...ctx, label: c.name }
    }
    const g = await getGoal(actor, ctx.id)
    return { ...ctx, label: g.title }
  }
  catch { return null }
}

/** The thread if it is `actor`'s own; 404 otherwise. */
export async function ownThread(actor: Actor, id: string, db: DbOrTx = getDb()) {
  const [t] = await db.select().from(assistantThreads).where(and(eq(assistantThreads.id, id), eq(assistantThreads.userId, actor.userId)))
  return t ?? notFound()
}

type ThreadRow = typeof assistantThreads.$inferSelect

async function summary(actor: Actor, t: ThreadRow) {
  const context = t.contextType ? await resolveContext(actor, { type: t.contextType, id: t.contextId! }) : null
  return {
    id: t.id, title: t.title, via: t.via, context, toolsets: t.toolsets, tools: t.extraTools, archived: !!t.archivedAt,
    lastActivityAt: t.lastActivityAt.toISOString(), createdAt: t.createdAt.toISOString(), version: t.version,
  }
}

export async function listThreads(actor: Actor, q: { archived?: boolean, q?: string, limit?: number, before?: Date | string }) {
  const rows = await getDb().select().from(assistantThreads).where(and(
    eq(assistantThreads.userId, actor.userId),
    q.archived ? isNotNull(assistantThreads.archivedAt) : isNull(assistantThreads.archivedAt),
    q.q?.trim() ? ilike(assistantThreads.title, `%${q.q.trim().replace(/[\\%_]/g, m => `\\${m}`)}%`) : undefined,
    q.before ? lt(assistantThreads.lastActivityAt, new Date(q.before)) : undefined,
  )).orderBy(desc(assistantThreads.lastActivityAt), desc(assistantThreads.id)).limit(q.limit ?? 50)
  // List items carry the context without resolving labels one by one: the type and id are enough to link.
  return rows.map(t => ({
    id: t.id, title: t.title, via: t.via, context: t.contextType ? { type: t.contextType, id: t.contextId! } : null,
    archived: !!t.archivedAt, lastActivityAt: t.lastActivityAt.toISOString(), version: t.version,
  }))
}

export async function createThread(actor: Actor, input: { context?: PageContext | null, via?: AssistantVia, title?: string }) {
  const ctx = await resolveContext(actor, input.context)
  const [t] = await getDb().insert(assistantThreads).values({
    userId: actor.userId, title: input.title?.trim() || '…', via: input.via ?? 'api',
    contextType: ctx?.type ?? null, contextId: ctx?.id ?? null,
  }).returning()
  return getThread(actor, t!.id)
}

/** A message as the person reads it (the model's private tool context stays out). */
const messageView = (m: typeof assistantMessages.$inferSelect) => ({
  id: m.id, seq: m.seq, role: m.role, kind: m.kind, content: m.role === 'tool' ? '' : m.content,
  // The model's Markdown, rendered safely on the server (raw HTML and images off) — content, never instructions.
  html: m.role === 'assistant' && m.content ? renderMarkdown(m.content) : null,
  tool: m.toolName ? { name: m.toolName, callId: m.toolCallId ?? '', status: m.toolStatus ?? 'done', resource: m.resourceType && m.resourceId ? { type: m.resourceType, id: m.resourceId } : null } : null,
  createdAt: m.createdAt.toISOString(),
})

export const actionView = (a: typeof assistantActions.$inferSelect) => ({
  id: a.id, messageId: a.messageId, toolCallId: a.toolCallId, operation: a.operation, args: a.args, kind: a.kind, proposalId: a.proposalId,
  status: a.status === 'pending' && a.expiresAt < new Date() ? 'expired' as const : a.status,
  result: a.result ?? null, decidedAt: a.decidedAt?.toISOString() ?? null, expiresAt: a.expiresAt.toISOString(),
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Names for the ids a card points at, so the person knows what they confirm («Web Acme», «Disseny · 2 de des.»). Only
 * what this person can see is named; anything else stays unnamed.
 */
async function labelOf(actor: Actor, id: string): Promise<string | null> {
  const db = getDb()
  const visibleProject = (pid: string) => requireVisibleProject(actor, pid).then(() => true, () => false)
  const [p] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, id))
  if (p) return (await visibleProject(id)) ? p.name : null
  const [t] = await db.select({ title: tasks.title }).from(tasks).where(eq(tasks.id, id))
  if (t) return (await requireVisibleTask(actor, id).then(() => true, () => false)) ? t.title : null
  const [b] = await db.select({ taskId: plannedBlocks.taskId, startsAt: plannedBlocks.startsAt, title: tasks.title }).from(plannedBlocks).innerJoin(tasks, eq(tasks.id, plannedBlocks.taskId)).where(eq(plannedBlocks.id, id))
  if (b) return (await requireVisibleTask(actor, b.taskId).then(() => true, () => false)) ? `${b.title} · ${b.startsAt.toISOString().slice(0, 16).replace('T', ' ')} UTC` : null
  const [m] = await db.select({ title: milestones.title, projectId: milestones.projectId }).from(milestones).where(eq(milestones.id, id))
  if (m) return (await visibleProject(m.projectId)) ? m.title : null
  if (actor.role !== 'client') {
    const [c] = await db.select({ name: clientAccounts.name }).from(clientAccounts).where(eq(clientAccounts.id, id))
    if (c) return c.name
    const [k] = await db.select({ name: clientContacts.name }).from(clientContacts).where(eq(clientContacts.id, id))
    if (k) return k.name
  }
  const [q] = await db.select({ title: quickItems.title }).from(quickItems).where(and(eq(quickItems.id, id), eq(quickItems.ownerId, actor.userId)))
  if (q) return q.title
  const g = await getGoal(actor, id).catch(() => null)
  return g?.title ?? null
}

async function labelsFor(actor: Actor, args: Record<string, unknown>) {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(args)) {
    if (typeof v !== 'string' || !UUID.test(v)) continue
    const l = await labelOf(actor, v)
    if (l) out[k] = l
  }
  return out
}

export async function getThread(actor: Actor, id: string) {
  const db = getDb()
  const t = await ownThread(actor, id, db)
  await syncApprovalActions(id)
  const [messages, actions] = await Promise.all([
    db.select().from(assistantMessages).where(eq(assistantMessages.threadId, id)).orderBy(asc(assistantMessages.seq)),
    db.select().from(assistantActions).where(eq(assistantActions.threadId, id)).orderBy(asc(assistantActions.createdAt)),
  ])
  const { changeSetsOf } = await import('./transcripts')
  return {
    ...await summary(actor, t), messages: messages.map(messageView), changeSets: await changeSetsOf(actor, id),
    actions: await Promise.all(actions.map(async (a) => {
      const open = a.status === 'pending' || a.status === 'executing'
      // A proposal can be edited by an approver at /proposals: the card shows what would run now, with its version.
      const p = open && a.proposalId ? (await db.select({ version: proposals.version, operations: proposals.operations }).from(proposals).where(eq(proposals.id, a.proposalId)))[0] : null
      const op = p?.operations[0]
      const args = op ? { ...(op.params ?? {}), ...(op.query ?? {}), ...(op.body && typeof op.body === 'object' ? op.body as Record<string, unknown> : {}) } : a.args
      return { ...actionView(a), args, proposalVersion: p?.version ?? null, labels: open ? await labelsFor(actor, args) : {} }
    })),
  }
}

export async function updateThread(actor: Actor, id: string, patch: { version: number, title?: string, archived?: boolean }) {
  const db = getDb()
  await ownThread(actor, id, db)
  const [t] = await db.update(assistantThreads).set({
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.archived !== undefined ? { archivedAt: patch.archived ? new Date() : null } : {}),
    version: sql`${assistantThreads.version} + 1`, updatedAt: new Date(),
  }).where(and(eq(assistantThreads.id, id), eq(assistantThreads.version, patch.version))).returning({ id: assistantThreads.id })
  if (!t) fail(409, 'stale')
  return getThread(actor, id)
}

/** Real deletion: messages and actions cascade. The audit records that a thread was deleted, never its text. */
export async function deleteThread(actor: Actor, id: string) {
  const db = getDb()
  await ownThread(actor, id, db)
  await db.transaction(async (tx) => {
    await expireProposalsOf(tx, [id])
    await tx.delete(assistantThreads).where(eq(assistantThreads.id, id))
    await audit(tx, actor, 'assistant.thread_delete', 'assistant_thread', id)
  })
  return { ok: true as const }
}

/** Nightly: threads without activity for longer than the retention are deleted (when the admin set one). */
export async function purgeExpiredThreads(now = new Date()) {
  const db = getDb()
  const [s] = await db.select({ days: assistantSettings.retentionDays }).from(assistantSettings).where(eq(assistantSettings.id, 1))
  if (!s?.days) return 0
  const cutoff = new Date(now.getTime() - s.days * 86_400_000)
  const gone = await db.transaction(async (tx) => {
    const old = await tx.select({ id: assistantThreads.id }).from(assistantThreads).where(lt(assistantThreads.lastActivityAt, cutoff))
    if (!old.length) return []
    await expireProposalsOf(tx, old.map(t => t.id))
    return tx.delete(assistantThreads).where(inArray(assistantThreads.id, old.map(t => t.id))).returning({ id: assistantThreads.id })
  })
  if (gone.length) await audit(db, null, 'assistant.retention_purge', 'assistant_settings', '1', { threads: gone.length })
  return gone.length
}

/** Proposals still waiting that the assistant made in these threads die with them (nobody can approve them later). */
async function expireProposalsOf(db: DbOrTx, threadIds: string[]) {
  await db.update(proposals).set({ status: 'expired', updatedAt: new Date() })
    .where(and(inArray(proposals.viaAssistantThreadId, threadIds), eq(proposals.status, 'pending')))
}

/** Deactivating a person archives their threads (inside the caller's transaction). */
export async function archiveThreadsOf(db: DbOrTx, userId: string) {
  await db.update(assistantThreads).set({ archivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(assistantThreads.userId, userId), isNull(assistantThreads.archivedAt)))
}

/** Pending actions die with their 7 days (spec «Confirmació»). */
export async function expireActions(now = new Date()) {
  await getDb().update(assistantActions).set({ status: 'expired' })
    .where(and(eq(assistantActions.status, 'pending'), lt(assistantActions.expiresAt, now)))
}

/** Append a message at the end of a thread (next `seq`, under the thread's one-turn claim). */
export async function appendMessage(db: DbOrTx, threadId: string, row: Omit<typeof assistantMessages.$inferInsert, 'threadId' | 'seq'>) {
  const [m] = await db.insert(assistantMessages).values({ ...row, threadId, seq: sql`(select coalesce(max(seq), 0) + 1 from assistant_messages where thread_id = ${threadId})` as never }).returning()
  return m!
}
