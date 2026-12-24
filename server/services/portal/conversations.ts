// The client's conversations on a project (client-portal OR-5): their requests and the threads of the shared files.
// What is unread is what their own notices say: there is no read table. Internal comments do not exist here.
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientRequests, comments, deliverableVersions, deliverables, notifications, user, versionDecisions } from '../../database/schema'
import type { Actor } from '../access/actor'
import { renderMarkdown } from '../markdown'
import { grantOf, sharedFile, visibleFileOr404, visibleProjectOr404, visibleRequestOr404 } from './access'
import type { View } from './view'

export type ConversationType = 'client_request' | 'deliverable'

/** My notices of something the team wrote and I have not opened. */
const unreadReply = (userId: string) => and(eq(notifications.userId, userId), eq(notifications.kind, 'request_reply'), isNull(notifications.readAt))!

/** Who wrote a message, as the client sees it: by name, never by id. */
export const writer = (userId: string, m: { authorId: string, authorName: string, authorRole: string | null }) =>
  ({ name: m.authorName, fromTeam: m.authorRole !== 'client', mine: m.authorId === userId })

const messageColumns = { body: comments.body, createdAt: comments.createdAt, authorId: comments.authorId, authorName: user.name, authorRole: user.role }

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
function cutAtWord(text: string, max: number) {
  if (text.length <= max) return text
  const space = text.slice(0, max + 1).lastIndexOf(' ')
  return `${text.slice(0, space > 0 ? space : max)}…`
}

/** The title of a message written in a single field: its first line, without Markdown markers. */
export function titleFrom(body: string) {
  const first = body.trim().split('\n')[0]!
  return cutAtWord(oneLine(first.replace(/^(?:(?:#{1,6}|>|[*+-])\s+)+/, '')), 80)
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"' }
function excerptOf(markdown: string) {
  const text = renderMarkdown(markdown).replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot);/g, (_, e: string) => ENTITIES[e]!)
  return cutAtWord(oneLine(text), 140)
}

export async function portalConversations(actor: Actor, projectId: string) {
  const a = await grantOf(actor)
  await visibleProjectOr404(a, projectId)
  return conversationsOf(getDb(), projectId, actor.userId, { view: 'live', unread: true })
}

/**
 * Every request of the project and every shared file someone has written about, the latest activity first. Without
 * `unread` nothing says what the reader has opened (the team's preview, B26).
 */
export async function conversationsOf(db: DbOrTx, projectId: string, userId: string, opts: { view: View, unread: boolean }) {
  const requests = await db.select({
    id: clientRequests.id, title: clientRequests.title, status: clientRequests.status, closedAt: clientRequests.closedAt,
    body: clientRequests.body, createdAt: clientRequests.createdAt, authorId: clientRequests.createdBy, authorName: user.name, authorRole: user.role,
  }).from(clientRequests).innerJoin(user, eq(user.id, clientRequests.createdBy)).where(eq(clientRequests.projectId, projectId))
  const shared = await db.select({ id: deliverables.id, title: deliverables.title }).from(deliverables).where(and(eq(deliverables.projectId, projectId), sharedFile(opts.view)))
  const ids = [...requests, ...shared].map(x => x.id)
  if (!ids.length) return []
  const lasts = await db.selectDistinctOn([comments.resourceId], { resourceId: comments.resourceId, ...messageColumns })
    .from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(inArray(comments.resourceId, ids), eq(comments.audience, 'client')))
    .orderBy(comments.resourceId, desc(comments.createdAt), desc(comments.id))
  const unread = opts.unread
    ? await db.select({ resourceId: notifications.resourceId, n: count() }).from(notifications)
      .where(and(unreadReply(userId), inArray(notifications.resourceId, ids))).groupBy(notifications.resourceId)
    : []
  const lastOf = new Map(lasts.map(m => [m.resourceId, m]))
  const unreadOf = new Map(unread.map(u => [u.resourceId, u.n]))

  const talk = (type: ConversationType, of: { id: string, title: string }, status: typeof requests[number]['status'] | null, message: Omit<typeof lasts[number], 'resourceId'>, closedAt?: Date | null) => ({
    type, id: of.id, title: of.title, status, unread: unreadOf.get(of.id) ?? 0,
    at: closedAt && closedAt > message.createdAt ? closedAt : message.createdAt,
    excerpt: excerptOf(message.body), last: writer(userId, message),
  })
  return [
    ...requests.map(r => talk('client_request', r, r.status, lastOf.get(r.id) ?? r, r.closedAt)),
    ...shared.flatMap(d => lastOf.has(d.id) ? [talk('deliverable', d, null, lastOf.get(d.id)!)] : []),
  ].sort((x, y) => +y.at - +x.at)
}

/** Opening a conversation reads its notices, mine and only those. */
export async function portalReadConversation(actor: Actor, type: ConversationType, id: string) {
  const a = await grantOf(actor)
  await (type === 'deliverable' ? visibleFileOr404(a, id) : visibleRequestOr404(a, id))
  const read = await getDb().update(notifications).set({ readAt: new Date() })
    .where(and(unreadReply(actor.userId), eq(notifications.resourceType, type), eq(notifications.resourceId, id)))
    .returning({ id: notifications.id })
  return { updated: read.length }
}

/**
 * A file's thread (J5): comments and decisions in the order they happened. A decision is told with its comment when it
 * has one. Each entry carries the version that was the latest then (the decided one, for a decision).
 */
export async function portalComments(actor: Actor, deliverableId: string) {
  const a = await grantOf(actor)
  await visibleFileOr404(a, deliverableId)
  return commentsOf(getDb(), deliverableId, actor.userId)
}

export async function commentsOf(db: DbOrTx, deliverableId: string, userId: string) {
  const written = await db.select({ id: comments.id, ...messageColumns }).from(comments).innerJoin(user, eq(user.id, comments.authorId))
    .where(and(eq(comments.resourceType, 'deliverable'), eq(comments.resourceId, deliverableId), eq(comments.audience, 'client')))
  const versions = await db.select({
    id: deliverableVersions.id, number: deliverableVersions.number, status: deliverableVersions.status,
    publishedAt: deliverableVersions.publishedAt, withdrawnAt: deliverableVersions.withdrawnAt,
  }).from(deliverableVersions)
    .where(and(eq(deliverableVersions.deliverableId, deliverableId), inArray(deliverableVersions.status, ['published', 'withdrawn'])))
    .orderBy(desc(deliverableVersions.number))
  const decisions = await db.select({
    id: versionDecisions.id, versionId: versionDecisions.versionId, commentId: versionDecisions.commentId, state: versionDecisions.decision,
    createdAt: versionDecisions.decidedAt, authorId: versionDecisions.decidedBy, authorName: user.name, authorRole: user.role,
  }).from(versionDecisions).innerJoin(user, eq(user.id, versionDecisions.decidedBy))
    .where(inArray(versionDecisions.versionId, versions.map(v => v.id))).orderBy(asc(versionDecisions.decidedAt), asc(versionDecisions.id))

  const latestAt = (at: Date) => versions.find(v => v.publishedAt! <= at && (!v.withdrawnAt || v.withdrawnAt > at))?.number ?? null
  const told = (d: typeof decisions[number]) => {
    const version = versions.find(v => v.id === d.versionId)!
    const later = decisions.slice(decisions.indexOf(d) + 1)
    return {
      versionNumber: version.number,
      decision: { state: d.state, replaced: later.some(x => x.versionId === d.versionId), withdrawn: version.status === 'withdrawn' },
    }
  }
  const entry = (m: { id: string, createdAt: Date, authorId: string, authorName: string, authorRole: string | null }, bodyHtml: string) => {
    const { name: authorName, fromTeam, mine } = writer(userId, m)
    return { id: m.id, authorName, fromTeam, mine, bodyHtml, createdAt: m.createdAt }
  }
  return [
    ...written.map((c) => {
      const d = decisions.find(x => x.commentId === c.id)
      return { ...entry(c, renderMarkdown(c.body)), ...(d ? told(d) : { versionNumber: latestAt(c.createdAt), decision: null }) }
    }),
    ...decisions.filter(d => !d.commentId).map(d => ({ ...entry(d, ''), ...told(d) })),
  ].sort((x, y) => +x.createdAt - +y.createdAt || x.id.localeCompare(y.id))
}
