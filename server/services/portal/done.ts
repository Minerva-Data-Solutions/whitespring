// «Ja fet» on a project's Portal tab (client-portal B2): what nobody has to do anything about, newest first. It is also
// where the files, closed conversations and looked-at material stay reachable.
import { and, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { clientAskAnswers, clientAsks, clientDocuments, commentDeliveries, comments, deliverableVersions, deliverables, files, user } from '../../database/schema'
import { isSent } from './sent'
import { threadTurn, type Thread } from './threads'
import { decisionsOf } from './versions'

export type Done = { id: string, title: string, at: Date } & (
  | { kind: 'thread', state: 'replied' | 'handled' | 'resolved' | 'discarded' }
  | { kind: 'answer', askId: string, by: string }
  | { kind: 'document', by: string, archived: boolean }
  | { kind: 'file', number: number | null, state: 'approved' | 'shared' | 'withdrawn' | 'archived' | 'empty' }
)

/** Requests that are nobody's turn. A file's thread is told on the file's own row. */
const doneThreads = (threads: Thread[]): Done[] => threads
  .filter(t => t.type === 'client_request' && !threadTurn(t))
  .map((t) => {
    if (t.closed) return { kind: 'thread', id: t.id, title: t.title, state: t.closed, at: t.closedAt ?? t.last.at }
    return t.last.fromClient
      ? { kind: 'thread', id: t.id, title: t.title, state: 'handled', at: t.handledThrough! }
      : { kind: 'thread', id: t.id, title: t.title, state: 'replied', at: t.last.at }
  })

/** Files whose turn is neither side's. One that has only ever been a draft is listed with the drafts. */
async function doneFiles(db: DbOrTx, projectId: string, busy: Set<string>): Promise<Done[]> {
  const rows = await db.select({
    id: deliverables.id, title: deliverables.title, createdAt: deliverables.createdAt, archivedAt: deliverables.archivedAt,
    versionId: deliverableVersions.id, number: deliverableVersions.number, status: deliverableVersions.status,
    publishedAt: deliverableVersions.publishedAt, withdrawnAt: deliverableVersions.withdrawnAt,
  }).from(deliverables).leftJoin(deliverableVersions, eq(deliverableVersions.deliverableId, deliverables.id))
    .where(eq(deliverables.projectId, projectId)).orderBy(desc(deliverableVersions.number))
  const approvals = await decisionsOf(db, rows.flatMap(r => r.status === 'published' ? [r.versionId!] : []))
  const talked = await db.selectDistinctOn([comments.resourceId], { id: comments.resourceId, at: comments.createdAt }).from(comments)
    .where(and(eq(comments.resourceType, 'deliverable'), inArray(comments.resourceId, rows.map(r => r.id))))
    .orderBy(comments.resourceId, desc(comments.createdAt))

  return [...Map.groupBy(rows, r => r.id).values()].flatMap((versions): Done[] => {
    const { id, title, createdAt, archivedAt } = versions[0]!
    const published = versions.find(v => v.status === 'published')
    const withdrawn = versions.find(v => v.status === 'withdrawn')
    const row = (state: (Done & { kind: 'file' })['state'], number: number | null, at: Date): Done => {
      const said = talked.find(t => t.id === id)?.at
      return { kind: 'file', id, title, number, state, at: said && said > at ? said : at }
    }
    if (archivedAt) return [row('archived', published?.number ?? null, archivedAt)]
    if (busy.has(id)) return []
    if (published) {
      const answer = approvals.get(published.versionId!)
      return [answer?.state === 'approved' ? row('approved', published.number, answer.decidedAt) : row('shared', published.number, published.publishedAt!)]
    }
    if (withdrawn) return [row('withdrawn', withdrawn.number, withdrawn.withdrawnAt!)]
    return versions[0]!.versionId ? [] : [row('empty', null, createdAt)]
  })
}

/** `busy`: the files that are somebody's turn right now. */
export async function doneOf(db: DbOrTx, projectId: string, threads: Thread[], busy: Set<string>): Promise<Done[]> {
  const answers = await db.select({
    id: clientAskAnswers.id, askId: clientAsks.id, title: clientAsks.title, by: user.name, at: clientAskAnswers.reviewedAt,
  }).from(clientAskAnswers).innerJoin(clientAsks, eq(clientAsks.id, clientAskAnswers.askId)).innerJoin(user, eq(user.id, clientAskAnswers.createdBy))
    .where(and(eq(clientAsks.projectId, projectId), isSent, isNotNull(clientAskAnswers.reviewedAt)))
  // Files of a response are told by the response; what was brought on its own has its row.
  const documents = await db.select({
    id: clientDocuments.id, title: files.originalName, by: user.name, reviewedAt: clientDocuments.reviewedAt, archivedAt: clientDocuments.archivedAt,
  }).from(clientDocuments)
    .innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
    .innerJoin(user, eq(user.id, clientDocuments.uploadedBy))
    .where(and(eq(clientDocuments.projectId, projectId), isNull(clientDocuments.askAnswerId),
      or(eq(clientDocuments.reviewStatus, 'reviewed'), isNotNull(clientDocuments.archivedAt))))

  return [
    ...doneThreads(threads),
    ...answers.map(a => ({ kind: 'answer' as const, ...a, at: a.at! })),
    ...documents.map(({ reviewedAt, archivedAt, ...d }) => ({ kind: 'document' as const, ...d, archived: !!archivedAt, at: archivedAt ?? reviewedAt! })),
    ...await doneFiles(db, projectId, busy),
  ].sort((a, b) => +b.at - +a.at)
}
