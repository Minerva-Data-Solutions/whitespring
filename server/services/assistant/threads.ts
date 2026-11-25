// Assistant threads (agent-chat 06): private to their owner — anyone else, admins included, gets 404; never in lists,
// counts or exports. Deleting is real (messages and pending actions go too); the audit keeps actions without text.
import { and, asc, desc, eq, ilike, isNotNull, isNull, lt, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { assistantActions, assistantMessages, assistantSettings, assistantThreads, projects, tasks } from '../../database/schema'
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
    id: t.id, title: t.title, via: t.via, context, toolsets: t.toolsets, archived: !!t.archivedAt,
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
  id: m.id, seq: m.seq, role: m.role, content: m.role === 'tool' ? '' : m.content,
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

export async function getThread(actor: Actor, id: string) {
  const db = getDb()
  const t = await ownThread(actor, id, db)
  await syncApprovalActions(id)
  const [messages, actions] = await Promise.all([
    db.select().from(assistantMessages).where(eq(assistantMessages.threadId, id)).orderBy(asc(assistantMessages.seq)),
    db.select().from(assistantActions).where(eq(assistantActions.threadId, id)).orderBy(asc(assistantActions.createdAt)),
  ])
  return { ...await summary(actor, t), messages: messages.map(messageView), actions: actions.map(actionView) }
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
  const gone = await db.delete(assistantThreads).where(lt(assistantThreads.lastActivityAt, cutoff)).returning({ id: assistantThreads.id })
  if (gone.length) await audit(db, null, 'assistant.retention_purge', 'assistant_settings', '1', { threads: gone.length })
  return gone.length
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
