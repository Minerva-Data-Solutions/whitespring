// Whose turn it is on a client project (client-portal B1, B2, B4): what waits for the client and what waits for the
// team. It does not care who asks, the caller chooses the projects, so a project and its client's card can never count
// differently. A finished project waits for nothing from the client.
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { clientAskAnswers, clientAsks, clientDocuments, deliverableVersions, deliverables, files, projects, user, type AskKind } from '../../database/schema'
import { isClosed } from './access'
import { isSent } from './sent'
import { threadTurn, threadsOf, type ThreadType } from './threads'
import { decisionsOf } from './versions'
import { seenVersion, type View } from './view'

/** The client's side. `draft`: as it would be once everything prepared were published. */
export async function turnsOf(db: DbOrTx, projectIds: string[], view: View = 'live') {
  if (!projectIds.length) return { waiting: [], preparing: [] }
  const now = new Date()
  const open = and(inArray(projects.id, projectIds), sql`not ${isClosed}`)
  // The version the client sees of each file is the latest one in view.
  const latest = await db.selectDistinctOn([deliverableVersions.deliverableId], {
    projectId: deliverables.projectId, deliverableId: deliverables.id, id: deliverableVersions.id, title: deliverables.title, number: deliverableVersions.number,
    approvalRequested: deliverableVersions.approvalRequested, dueDate: deliverableVersions.dueDate, publishedAt: deliverableVersions.publishedAt, url: deliverableVersions.url,
    revision: deliverableVersions.revision, lastRemindedAt: deliverableVersions.lastRemindedAt,
  }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).innerJoin(projects, eq(projects.id, deliverables.projectId))
    .where(and(open, isNull(deliverables.archivedAt), seenVersion(view)))
    .orderBy(deliverableVersions.deliverableId, desc(deliverableVersions.number))
  const answers = await decisionsOf(db, latest.map(v => v.id))
  const asks = await db.select({
    projectId: clientAsks.projectId, id: clientAsks.id, title: clientAsks.title, dueDate: clientAsks.dueDate, publishedAt: clientAsks.publishedAt,
    revision: clientAsks.version, lastRemindedAt: clientAsks.lastRemindedAt,
  }).from(clientAsks)
    .innerJoin(projects, eq(projects.id, clientAsks.projectId))
    .where(and(open, inArray(clientAsks.status, view === 'live' ? ['published'] : ['published', 'draft']),
      sql`not exists (select 1 from ${clientAskAnswers} where ${clientAskAnswers.askId} = ${clientAsks.id} and ${isSent})`))
  const waiting = [
    ...asks.map(a => ({ ...a, type: 'ask' as const, publishedAt: a.publishedAt ?? now })),
    ...latest.filter(v => v.approvalRequested && !answers.has(v.id)).map(({ approvalRequested: _, ...v }) => ({ ...v, type: 'version' as const, publishedAt: v.publishedAt ?? now })),
  ]
  // The soonest day first, what has none after it, and the oldest first among equals.
  waiting.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || +a.publishedAt - +b.publishedAt)
  const preparing = latest.flatMap((v) => {
    const answer = answers.get(v.id)
    return answer?.state === 'changes_requested'
      ? [{ projectId: v.projectId, deliverableId: v.deliverableId, title: v.title, number: v.number + 1, by: answer.decidedByName, at: answer.decidedAt }]
      : []
  })
  return { waiting, preparing }
}

export type TeamTurn = { projectId: string, id: string, title: string, by: string, at: Date } & (
  /** A thread: the client wrote and nobody answered, or the team's reply reached nobody. */
  | { kind: 'reply' | 'undelivered', type: ThreadType, authorId: string }
  /** Changes asked on a file with no later version; `draft`: it is already prepared. */
  | { kind: 'changes', number: number, draft: boolean }
  /** A response to an ask, sent and not looked at. */
  | { kind: 'answer', askId: string, askKind: AskKind, files: number }
  /** Files a person of the client sent on their own, not looked at. `id` is the first of `ids`. */
  | { kind: 'documents', ids: string[] }
)

/**
 * The team's side (B2), the oldest first, as `ours`; with the client's side and the threads it was read from, which the
 * team's screens show too.
 */
export async function teamTurnsOf(db: DbOrTx, projectIds: string[]) {
  const threads = await threadsOf(db, projectIds)
  const { waiting, preparing } = await turnsOf(db, projectIds)
  const written: TeamTurn[] = threads.flatMap((t) => {
    const kind = threadTurn(t)
    return kind ? [{ kind, projectId: t.projectId, type: t.type, id: t.id, title: t.title, by: t.last.by, authorId: t.last.authorId, at: t.last.at }] : []
  })

  const drafts = preparing.length
    ? await db.select({ deliverableId: deliverableVersions.deliverableId, number: deliverableVersions.number }).from(deliverableVersions)
      .where(and(inArray(deliverableVersions.deliverableId, preparing.map(p => p.deliverableId)), eq(deliverableVersions.status, 'draft')))
    : []
  const changes: TeamTurn[] = preparing.map(({ deliverableId: id, ...p }) => ({
    kind: 'changes', id, ...p, draft: drafts.some(d => d.deliverableId === id && d.number >= p.number),
  }))

  const sent = await db.select({
    projectId: clientAsks.projectId, id: clientAskAnswers.id, askId: clientAsks.id, askKind: clientAsks.kind, title: clientAsks.title, by: user.name,
    at: clientAskAnswers.submittedAt,
    files: sql<number>`(select count(*)::int from client_documents d where d.ask_answer_id = "client_ask_answers"."id" and d.archived_at is null)`,
  }).from(clientAskAnswers).innerJoin(clientAsks, eq(clientAsks.id, clientAskAnswers.askId)).innerJoin(user, eq(user.id, clientAskAnswers.createdBy))
    .where(and(inArray(clientAsks.projectId, projectIds), isSent, isNull(clientAskAnswers.reviewedAt)))
  const answers: TeamTurn[] = sent.map(a => ({ kind: 'answer', ...a, at: a.at! }))

  const loose = await db.select({
    projectId: clientDocuments.projectId, id: clientDocuments.id, uploadedBy: clientDocuments.uploadedBy, title: files.originalName, by: user.name, at: clientDocuments.createdAt,
  }).from(clientDocuments)
    .innerJoin(files, and(eq(files.ownerType, 'client_document'), eq(files.ownerId, clientDocuments.id)))
    .innerJoin(user, eq(user.id, clientDocuments.uploadedBy))
    .where(and(inArray(clientDocuments.projectId, projectIds), isNull(clientDocuments.askAnswerId), isNull(clientDocuments.archivedAt), eq(clientDocuments.reviewStatus, 'pending')))
    .orderBy(clientDocuments.createdAt, clientDocuments.id)
  const uploads = new Map<string, TeamTurn & { kind: 'documents' }>()
  for (const { uploadedBy, ...d } of loose) {
    const key = `${d.projectId}:${uploadedBy}`
    const known = uploads.get(key)
    if (known) known.ids.push(d.id)
    else uploads.set(key, { kind: 'documents', ...d, ids: [d.id] })
  }

  const ours = [...written, ...changes, ...answers, ...uploads.values()].sort((a, b) => +a.at - +b.at)
  return { ours, waiting, threads }
}
