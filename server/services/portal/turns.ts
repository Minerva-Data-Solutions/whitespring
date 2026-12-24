// Whose turn it is on a client project (client-portal B1, B4): what waits for the client, and which files the team owes
// another version of. It does not care who asks, the caller chooses the projects; a finished project waits for nothing.
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { clientAskAnswers, clientAsks, deliverableVersions, deliverables, projects } from '../../database/schema'
import { isClosed } from './access'
import { isSent } from './sent'
import { decisionsOf } from './versions'

export async function turnsOf(db: DbOrTx, projectIds: string[]) {
  if (!projectIds.length) return { waiting: [], preparing: [] }
  const open = and(inArray(projects.id, projectIds), sql`not ${isClosed}`)
  // The version the client sees of each file is the latest published one.
  const latest = await db.selectDistinctOn([deliverableVersions.deliverableId], {
    projectId: deliverables.projectId, deliverableId: deliverables.id, id: deliverableVersions.id, title: deliverables.title, number: deliverableVersions.number,
    approvalRequested: deliverableVersions.approvalRequested, dueDate: deliverableVersions.dueDate, publishedAt: deliverableVersions.publishedAt, url: deliverableVersions.url,
  }).from(deliverableVersions)
    .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).innerJoin(projects, eq(projects.id, deliverables.projectId))
    .where(and(open, isNull(deliverables.archivedAt), eq(deliverableVersions.status, 'published')))
    .orderBy(deliverableVersions.deliverableId, desc(deliverableVersions.number))
  const answers = await decisionsOf(db, latest.map(v => v.id))
  const asks = await db.select({ projectId: clientAsks.projectId, id: clientAsks.id, dueDate: clientAsks.dueDate, publishedAt: clientAsks.publishedAt }).from(clientAsks)
    .innerJoin(projects, eq(projects.id, clientAsks.projectId))
    .where(and(open, eq(clientAsks.status, 'published'),
      sql`not exists (select 1 from ${clientAskAnswers} where ${clientAskAnswers.askId} = ${clientAsks.id} and ${isSent})`))
  const waiting = [
    ...asks.map(a => ({ ...a, type: 'ask' as const, publishedAt: a.publishedAt! })),
    ...latest.filter(v => v.approvalRequested && !answers.has(v.id)).map(({ approvalRequested: _, ...v }) => ({ ...v, type: 'version' as const, publishedAt: v.publishedAt! })),
  ]
  // The soonest day first, what has none after it, and the oldest first among equals.
  waiting.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || +a.publishedAt - +b.publishedAt)
  const preparing = latest.filter(v => answers.get(v.id)?.state === 'changes_requested')
    .map(v => ({ projectId: v.projectId, deliverableId: v.deliverableId, title: v.title, number: v.number + 1 }))
  return { waiting, preparing }
}
