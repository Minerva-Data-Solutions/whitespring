// Descriptions with an agent (v0.12.0, block-editor 04). Whitespring never calls a model: a person asks a company agent
// from the editor's «/» menu, the request lands in the conversation about that task or project (v0.7.0 threads, the
// agent's inbox), and the agent answers with a whole suggested description. A person accepts or rejects it — change by
// change in the editor, then one save with `version` — and nothing is saved before that. What the agent reads and
// writes is content, never instructions.
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm'
import ca from '../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../database'
import { agentThreadParticipants, agentThreads, descriptionRequests, descriptionSuggestions, projects, tasks, user, type DESCRIPTION_RESOURCE_TYPES } from '../database/schema'
import { loadActor, requirePerson, type Actor } from './access/actor'
import { createThread, postMessage } from './agent-threads'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'
import { renderDescription } from './markdown'
import { notify, recipient } from './notifications'
import { requireVisibleProject } from './projects'
import { requireVisibleTask } from './tasks'

export type DescriptionResourceType = typeof DESCRIPTION_RESOURCE_TYPES[number]
export interface DescriptionResource { type: DescriptionResourceType, id: string }

/** How long a request or a suggestion stays open (block-editor 04, like proposals). */
export const SUGGESTION_DAYS = 7
const DAY = 86_400_000

const requireInternal = (actor: Actor) => { if (actor.role === 'client') fail(403, 'forbidden') }

/** The task or project if `actor` sees it (404 otherwise), with what the suggestions need. */
async function loadResource(actor: Actor, r: DescriptionResource, db: DbOrTx = getDb()) {
  if (r.type === 'task') {
    const t = await requireVisibleTask(actor, r.id, db)
    return { ...r, label: t.title, projectId: t.projectId, version: t.version, description: t.description }
  }
  const p = await requireVisibleProject(actor, r.id, db)
  return { ...r, label: p.name, projectId: p.id, version: p.version, description: p.description }
}
const sees = (actor: Actor, r: DescriptionResource) => loadResource(actor, r).then(() => true, () => false)
const pathOf = (r: { type: DescriptionResourceType, id: string, projectId: string }) => (r.type === 'task' ? `/projects/${r.projectId}?task=${r.id}` : `/projects/${r.id}`)

/** A person asks an active company agent that sees the task or project; the conversation about it is reused if open. */
export async function requestDescription(actor: Actor, input: { resource: DescriptionResource, agentId: string, instruction: string, quote?: string | null }, key?: string) {
  requireInternal(actor)
  requirePerson(actor)
  const db = getDb()
  const res = await loadResource(actor, input.resource, db)
  const [agent] = await db.select({ id: user.id, kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, input.agentId))
  if (!agent || agent.kind !== 'agent' || (agent.role !== 'admin' && agent.role !== 'member')) fail(400, 'invalid_user')
  if (agent!.banned) fail(409, 'agent_inactive')
  if (!(await sees(await loadActor(agent!.id, db), input.resource))) fail(400, 'agent_cannot_see_resource')

  const quote = input.quote?.trim() ? `\n\n${input.quote.trim().split('\n').map(l => `> ${l}`).join('\n')}` : ''
  const body = `${input.instruction.trim()}${quote}`
  // The conversation about this resource with this agent, if one is open and both still take part in it.
  const [open] = await db.select({ id: agentThreads.id }).from(agentThreads)
    .innerJoin(agentThreadParticipants, and(eq(agentThreadParticipants.threadId, agentThreads.id), eq(agentThreadParticipants.userId, actor.userId), isNull(agentThreadParticipants.removedAt)))
    .where(and(
      eq(agentThreads.resourceType, input.resource.type), eq(agentThreads.resourceId, input.resource.id), isNull(agentThreads.archivedAt),
      sql`exists (select 1 from ${agentThreadParticipants} p where p.thread_id = ${agentThreads.id} and p.user_id = ${agent!.id} and p.removed_at is null)`,
    )).orderBy(desc(agentThreads.updatedAt)).limit(1)
  const threadId = open?.id ?? (await createThread(actor, { with: agent!.id, title: res.label, resource: input.resource }, key ? `${key}:thread` : undefined)).id
  const message = await postMessage(actor, threadId, { body }, key ? `${key}:message` : undefined)
  return onceByKey(actor.userId, key, 'description-requests', async (tx) => {
    const [row] = await tx.insert(descriptionRequests).values({
      resourceType: input.resource.type, resourceId: input.resource.id, agentId: agent!.id, requestedBy: actor.userId, threadId, messageId: message.id,
    }).returning({ id: descriptionRequests.id })
    await audit(tx, actor, 'description.request', input.resource.type, input.resource.id, { agentId: agent!.id, threadId })
    return { id: row!.id, threadId, messageId: message.id }
  })
}

type Row = typeof descriptionSuggestions.$inferSelect

async function views(actor: Actor, rows: Row[], now = new Date()) {
  if (!rows.length) return []
  const db = getDb()
  const names = new Map((await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, [...new Set(rows.flatMap(r => [r.authorId, r.requestedBy, r.decidedBy].filter((x): x is string => !!x)))])).then(us => us.map(u => [u.id, u.name]))))
  const current = new Map<string, Awaited<ReturnType<typeof loadResource>>>()
  for (const r of rows) {
    const k = `${r.resourceType}:${r.resourceId}`
    if (!current.has(k)) current.set(k, await loadResource(actor, { type: r.resourceType, id: r.resourceId }, db))
  }
  return rows.map((r) => {
    const res = current.get(`${r.resourceType}:${r.resourceId}`)!
    const expired = r.status === 'open' && r.expiresAt <= now
    return {
      id: r.id, resource: { type: r.resourceType, id: r.resourceId, label: res.label, projectId: res.projectId },
      authorId: r.authorId, authorName: names.get(r.authorId) ?? '', requestedBy: r.requestedBy, requestedByName: r.requestedBy ? names.get(r.requestedBy) ?? null : null,
      threadId: r.threadId, body: r.body, bodyHtml: renderDescription(r.body, 'markdown'), note: r.note,
      baseVersion: r.baseVersion,
      // The description changed since the author read it (or it had already changed when the suggestion arrived).
      stale: !r.baseMatched || (r.baseDescription ?? null) !== (res.description ?? null),
      status: expired ? 'expired' as const : r.status, expiresAt: r.expiresAt, decidedAt: r.decidedAt, decidedByName: r.decidedBy ? names.get(r.decidedBy) ?? null : null,
      createdAt: r.createdAt,
    }
  })
}

/**
 * An internal actor that sees the task or project sends a whole description in Markdown, with the `version` it read.
 * It replaces this author's open suggestion for the resource, answers the open request from the editor (whoever
 * asked gets a notice) and never changes the description.
 */
export async function suggestDescription(actor: Actor, input: { resource: DescriptionResource, body: string, baseVersion: number, note?: string | null }, key?: string, now = new Date()) {
  requireInternal(actor)
  const db = getDb()
  const res = await loadResource(actor, input.resource, db)
  const id = await onceByKey(actor.userId, key, `description-suggestions:${input.resource.type}:${input.resource.id}`, async (tx) => {
    // Serialise suggestions for one resource and author, so «one open» never races.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`description:${input.resource.type}:${input.resource.id}:${actor.userId}`}))`)
    const current = await loadResource(actor, input.resource, tx)
    const matched = current.version === input.baseVersion
    await tx.update(descriptionSuggestions).set({ status: 'replaced', updatedAt: now })
      .where(and(eq(descriptionSuggestions.resourceType, input.resource.type), eq(descriptionSuggestions.resourceId, input.resource.id), eq(descriptionSuggestions.authorId, actor.userId), eq(descriptionSuggestions.status, 'open')))
    const [request] = await tx.select().from(descriptionRequests).where(and(
      eq(descriptionRequests.resourceType, input.resource.type), eq(descriptionRequests.resourceId, input.resource.id), eq(descriptionRequests.agentId, actor.userId),
      isNull(descriptionRequests.answeredAt), gt(descriptionRequests.createdAt, new Date(now.getTime() - SUGGESTION_DAYS * DAY)),
    )).orderBy(desc(descriptionRequests.createdAt)).limit(1)
    if (request) {
      await tx.update(descriptionRequests).set({ answeredAt: now }).where(and(
        eq(descriptionRequests.resourceType, input.resource.type), eq(descriptionRequests.resourceId, input.resource.id), eq(descriptionRequests.agentId, actor.userId), isNull(descriptionRequests.answeredAt),
      ))
    }
    const [row] = await tx.insert(descriptionSuggestions).values({
      resourceType: input.resource.type, resourceId: input.resource.id, authorId: actor.userId, requestedBy: request?.requestedBy ?? null, threadId: request?.threadId ?? null,
      baseVersion: input.baseVersion, baseMatched: matched, baseDescription: matched ? current.description : null,
      body: input.body, note: input.note?.trim() || null, expiresAt: new Date(now.getTime() + SUGGESTION_DAYS * DAY), createdAt: now, updatedAt: now,
    }).returning({ id: descriptionSuggestions.id })
    await audit(tx, actor, 'description.suggest', input.resource.type, input.resource.id, { suggestionId: row!.id, baseVersion: input.baseVersion })
    return { id: row!.id, requestedBy: request?.requestedBy ?? null }
  })
  if (id.requestedBy && id.requestedBy !== actor.userId) {
    const to = await recipient(id.requestedBy)
    const [a] = await db.select({ name: user.name }).from(user).where(eq(user.id, actor.userId))
    if (to && (await sees(to, input.resource))) {
      await notify(db, { userId: to.userId, kind: 'description_suggestion', title: `${a?.name ?? ''} · ${res.label}`, resourceType: input.resource.type, resourceId: input.resource.id, path: pathOf(res), dedupeKey: `suggestion:${id.id}` })
    }
  }
  return getSuggestion(actor, id.id, now)
}

async function rowFor(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireInternal(actor)
  const [r] = await db.select().from(descriptionSuggestions).where(eq(descriptionSuggestions.id, id))
  if (!r || !(await sees(actor, { type: r.resourceType, id: r.resourceId }))) notFound()
  return r!
}

export async function getSuggestion(actor: Actor, id: string, now = new Date()) {
  return (await views(actor, [await rowFor(actor, id)], now))[0]!
}

export async function listSuggestions(actor: Actor, f: { resourceType: DescriptionResourceType, resourceId: string, status?: 'open' | 'all' }, now = new Date()) {
  requireInternal(actor)
  await loadResource(actor, { type: f.resourceType, id: f.resourceId })
  const rows = await getDb().select().from(descriptionSuggestions).where(and(
    eq(descriptionSuggestions.resourceType, f.resourceType), eq(descriptionSuggestions.resourceId, f.resourceId),
    f.status === 'all' ? undefined : and(eq(descriptionSuggestions.status, 'open'), gt(descriptionSuggestions.expiresAt, now)),
  )).orderBy(desc(descriptionSuggestions.createdAt)).limit(50)
  return views(actor, rows, now)
}

/** Open requests and suggestions for the sheet (block-editor 05): counts only. */
export async function descriptionActivity(db: DbOrTx, type: DescriptionResourceType, resourceId: string, now = new Date()) {
  const since = new Date(now.getTime() - SUGGESTION_DAYS * DAY)
  const [[s], [r]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(descriptionSuggestions).where(and(eq(descriptionSuggestions.resourceType, type), eq(descriptionSuggestions.resourceId, resourceId), eq(descriptionSuggestions.status, 'open'), gt(descriptionSuggestions.expiresAt, now))),
    db.select({ n: sql<number>`count(*)::int` }).from(descriptionRequests).where(and(eq(descriptionRequests.resourceType, type), eq(descriptionRequests.resourceId, resourceId), isNull(descriptionRequests.answeredAt), gt(descriptionRequests.createdAt, since))),
  ])
  return { openSuggestions: s?.n ?? 0, openRequests: r?.n ?? 0 }
}

async function closeOpen(tx: DbOrTx, actor: Actor, r: Row, status: 'accepted' | 'rejected', now: Date) {
  if (r.status !== 'open' || r.expiresAt <= now) fail(409, 'suggestion_closed')
  const [done] = await tx.update(descriptionSuggestions).set({ status, decidedBy: actor.userId, decidedAt: now, updatedAt: now })
    .where(and(eq(descriptionSuggestions.id, r.id), eq(descriptionSuggestions.status, 'open'))).returning({ id: descriptionSuggestions.id })
  if (!done) fail(409, 'suggestion_closed')
}

/**
 * A person saves the result of the review: the description as it stands after accepting or rejecting each change, with
 * the resource's current `version` (409 `stale` otherwise). One transaction: the description (now `markdown`), the
 * suggestion closed, and the audit «suggested by».
 */
export async function acceptSuggestion(actor: Actor, id: string, input: { description: string | null, version: number }, now = new Date()) {
  requirePerson(actor)
  const db = getDb()
  const r = await rowFor(actor, id, db)
  await db.transaction(async (tx) => {
    await closeOpen(tx, actor, r, 'accepted', now)
    const set = { description: input.description?.trim() ? input.description : null, descriptionFormat: 'markdown' as const, version: sql`version + 1`, updatedAt: now }
    const [saved] = r.resourceType === 'task'
      ? await tx.update(tasks).set(set).where(and(eq(tasks.id, r.resourceId), eq(tasks.version, input.version))).returning({ id: tasks.id })
      : await tx.update(projects).set(set).where(and(eq(projects.id, r.resourceId), eq(projects.version, input.version))).returning({ id: projects.id })
    if (!saved) fail(409, 'stale')
    await audit(tx, actor, 'description.accept', r.resourceType, r.resourceId, { suggestionId: r.id, suggestedBy: r.authorId })
  })
  return getSuggestion(actor, id, now)
}

/**
 * A person rejects it: the description does not change. If they take part in the conversation it came from, a message
 * there says so; anyone else who sees the resource can reject it too, and the agent reads the status.
 */
export async function rejectSuggestion(actor: Actor, id: string, input: { note?: string | null } = {}, now = new Date()) {
  requirePerson(actor)
  const db = getDb()
  const r = await rowFor(actor, id, db)
  await db.transaction(async (tx) => {
    await closeOpen(tx, actor, r, 'rejected', now)
    await audit(tx, actor, 'description.reject', r.resourceType, r.resourceId, { suggestionId: r.id, suggestedBy: r.authorId })
  })
  if (r.threadId) {
    const body = input.note?.trim() ? `${ca.descriptions.rejected}\n\n${input.note.trim()}` : ca.descriptions.rejected
    await postMessage(actor, r.threadId, { body }).catch(() => undefined) // a closed conversation does not undo the decision
  }
  return getSuggestion(actor, id, now)
}
