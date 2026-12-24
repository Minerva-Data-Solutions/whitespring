// The conversations of client projects as the team reads them (client-portal B2): every request and every shared file
// written about, where each one stands, and setting aside a client message that needs no answer.
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { clientRequests, clientThreadHandled, commentDeliveries, comments, deliverables, user, versionDecisions } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { notFound } from '../errors'
import { requireVisibleProject } from '../projects'
import { sharedFile } from './access'

export type ThreadType = 'client_request' | 'deliverable'

/** The latest message the client can read. A decision's own comment is told as a decision, not as a message. */
interface Message { at: Date, authorId: string, by: string, fromClient: boolean, undelivered: boolean }

export interface Thread {
  projectId: string
  type: ThreadType
  id: string
  title: string
  /** A closed request: nobody's turn, and the client cannot write in it. */
  closed: 'resolved' | 'discarded' | null
  closedAt: Date | null
  last: Message
  handledThrough: Date | null
}

export async function threadsOf(db: DbOrTx, projectIds: string[]): Promise<Thread[]> {
  if (!projectIds.length) return []
  const requests = await db.select({
    projectId: clientRequests.projectId, id: clientRequests.id, title: clientRequests.title, status: clientRequests.status, closedAt: clientRequests.closedAt,
    at: clientRequests.createdAt, authorId: clientRequests.createdBy, by: user.name, role: user.role,
  }).from(clientRequests).innerJoin(user, eq(user.id, clientRequests.createdBy)).where(inArray(clientRequests.projectId, projectIds))
  const files = await db.select({ projectId: deliverables.projectId, id: deliverables.id, title: deliverables.title }).from(deliverables)
    .where(and(inArray(deliverables.projectId, projectIds), sharedFile()))
  const ids = [...requests, ...files].map(x => x.id)
  if (!ids.length) return []
  const lasts = await db.selectDistinctOn([comments.resourceId], {
    id: comments.resourceId, at: comments.createdAt, authorId: comments.authorId, by: user.name, role: user.role,
    undelivered: sql<boolean>`${commentDeliveries.commentId} is not null and ${commentDeliveries.deliveredAt} is null`,
  }).from(comments).innerJoin(user, eq(user.id, comments.authorId)).leftJoin(commentDeliveries, eq(commentDeliveries.commentId, comments.id))
    .where(and(inArray(comments.resourceId, ids), eq(comments.audience, 'client'),
      sql`not exists (select 1 from ${versionDecisions} where ${versionDecisions.commentId} = ${comments.id})`))
    .orderBy(comments.resourceId, desc(comments.createdAt), desc(comments.id))
  const handled = await db.select().from(clientThreadHandled).where(inArray(clientThreadHandled.resourceId, ids))

  const lastOf = new Map(lasts.map(m => [m.id, m]))
  const thread = (type: ThreadType, of: { projectId: string, id: string, title: string }, m: { at: Date, authorId: string, by: string, role: string | null, undelivered?: boolean }, status: string | null = null, closedAt: Date | null = null): Thread => ({
    projectId: of.projectId, type, id: of.id, title: of.title,
    closed: status === 'resolved' || status === 'discarded' ? status : null, closedAt,
    last: { at: m.at, authorId: m.authorId, by: m.by, fromClient: m.role === 'client', undelivered: !!m.undelivered },
    handledThrough: handled.find(h => h.resourceType === type && h.resourceId === of.id)?.handledThrough ?? null,
  })
  return [
    // Without a message of its own a request says what it was opened with.
    ...requests.map(r => thread('client_request', r, lastOf.get(r.id) ?? r, r.status, r.closedAt)),
    ...files.flatMap(f => (lastOf.has(f.id) ? [thread('deliverable', f, lastOf.get(f.id)!)] : [])),
  ]
}

/** Whose turn a thread is, if it is the team's: an answer to give, or one that reached nobody. */
export function threadTurn(t: Thread) {
  if (t.closed) return null
  if (t.last.fromClient) return t.handledThrough && t.handledThrough >= t.last.at ? null : 'reply' as const
  return t.last.undelivered ? 'undelivered' as const : null
}

/**
 * «The client's last message asks for no answer.» `through` is the moment of the message the person was looking at, so
 * one that arrived meanwhile is still their turn.
 */
export async function markThreadHandled(actor: Actor, projectId: string, type: ThreadType, id: string, through?: string) {
  requireInternal(actor)
  await requireVisibleProject(actor, projectId)
  await getDb().transaction(async (tx) => {
    const found = (await threadsOf(tx, [projectId])).find(t => t.type === type && t.id === id)
    if (!found) notFound()
    if (!found!.last.fromClient) return
    const handledThrough = new Date(Math.min(+found!.last.at, through ? Date.parse(through) : Infinity))
    const mine = { handledThrough, by: actor.userId, updatedAt: new Date() }
    await tx.insert(clientThreadHandled).values({ resourceType: type, resourceId: id, ...mine })
      // It only moves forward: a late or repeated call changes neither the moment nor who set it.
      .onConflictDoUpdate({ target: [clientThreadHandled.resourceType, clientThreadHandled.resourceId], set: mine, setWhere: lt(clientThreadHandled.handledThrough, handledThrough) })
    await audit(tx, actor, 'portal.thread_handled', type, id, { projectId })
  })
  return { ok: true as const }
}
