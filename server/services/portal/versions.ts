// Reads and shared writes of a file's versions (client-portal OR-2), used by the team's lists, the publication
// registry and the version routes. Permissions belong to the callers.
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import type { DbOrTx, Tx } from '../../database'
import { deliverableVersions, deliverables, files, projects, user, versionDecisions } from '../../database/schema'
import { fromMyAccount } from './access'

export async function versionFiles(db: DbOrTx, versionIds: string[]) {
  const rows = versionIds.length
    ? await db.select({ versionId: files.ownerId, id: files.id, name: files.originalName, type: files.mimeType, size: files.sizeBytes }).from(files)
      .where(and(eq(files.ownerType, 'deliverable_version'), inArray(files.ownerId, versionIds)))
    : []
  return new Map(rows.map(({ versionId, ...file }) => [versionId, file]))
}

export type DecisionState = 'pending' | 'approved' | 'changes_requested'

/**
 * The current decision of each version: the latest one of the project's client. What another account decided, on a
 * project moved before its client was fixed, answers for nobody here. The id of who decided never leaves the services.
 */
export async function decisionsOf(db: DbOrTx, versionIds: string[]) {
  const rows = versionIds.length
    ? await db.selectDistinctOn([versionDecisions.versionId], {
      versionId: versionDecisions.versionId, state: versionDecisions.decision, decidedAt: versionDecisions.decidedAt, decidedByName: user.name, decidedBy: versionDecisions.decidedBy,
    }).from(versionDecisions).innerJoin(user, eq(user.id, versionDecisions.decidedBy))
      .innerJoin(deliverableVersions, eq(deliverableVersions.id, versionDecisions.versionId))
      .innerJoin(deliverables, eq(deliverables.id, deliverableVersions.deliverableId)).innerJoin(projects, eq(projects.id, deliverables.projectId))
      .where(and(inArray(versionDecisions.versionId, versionIds), fromMyAccount({ clientAccountId: projects.clientId }, versionDecisions.decidedBy)))
      .orderBy(versionDecisions.versionId, desc(versionDecisions.decidedAt), desc(versionDecisions.id))
    : []
  return new Map(rows.map(({ versionId, ...decision }) => [versionId, decision]))
}

export interface PublishedVersion { id: string, number: number, approvalRequested: boolean }

/** The versions the client sees of each file, the latest first. */
export async function publishedVersions(db: DbOrTx, deliverableIds: string[]) {
  const rows = deliverableIds.length
    ? await db.select({ deliverableId: deliverableVersions.deliverableId, id: deliverableVersions.id, number: deliverableVersions.number, approvalRequested: deliverableVersions.approvalRequested })
      .from(deliverableVersions).where(and(inArray(deliverableVersions.deliverableId, deliverableIds), eq(deliverableVersions.status, 'published')))
      .orderBy(desc(deliverableVersions.number))
    : []
  return new Map(deliverableIds.map(id => [id, rows.filter(r => r.deliverableId === id)]))
}

/**
 * What the client is left with if a published version is withdrawn (B11): the latest of the others, or nothing, and
 * the answer it has there (`none` = there is nothing to answer).
 */
export function afterWithdrawal(published: PublishedVersion[], versionId: string, decided: Map<string, { state: DecisionState }>) {
  const left = published.find(v => v.id !== versionId)
  const answer = left?.approvalRequested ? decided.get(left.id)?.state ?? 'pending' as const : 'none' as const
  return { seen: left?.number ?? null, answer }
}

/** What the portal history shows of each published version, and what taking it back would leave. */
export async function versionDetails(db: DbOrTx, versionIds: string[]) {
  const rows = versionIds.length ? await db.select().from(deliverableVersions).where(inArray(deliverableVersions.id, versionIds)) : []
  const attached = await versionFiles(db, versionIds)
  const seen = await publishedVersions(db, [...new Set(rows.map(r => r.deliverableId))])
  const decided = await decisionsOf(db, [...seen.values()].flat().map(v => v.id))
  return new Map(rows.map(v => [v.id, {
    deliverableId: v.deliverableId, url: v.url, file: attached.get(v.id) ?? null, approvalRequested: v.approvalRequested, dueDate: v.dueDate, revision: v.revision,
    withdrawal: v.status === 'published' ? afterWithdrawal(seen.get(v.deliverableId)!, v.id, decided) : null,
  }]))
}

/**
 * Per file: the number the next new version takes (one past the highest, whatever its state) and that of its newest
 * draft.
 */
export async function numbering(db: DbOrTx, deliverableIds: string[]) {
  const rows = deliverableIds.length
    ? await db.select({
        id: deliverableVersions.deliverableId, next: sql<number>`max(${deliverableVersions.number}) + 1`,
        draft: sql<number | null>`max(${deliverableVersions.number}) filter (where ${deliverableVersions.status} = 'draft')`,
      }).from(deliverableVersions).where(inArray(deliverableVersions.deliverableId, deliverableIds)).groupBy(deliverableVersions.deliverableId)
    : []
  return new Map(rows.map(({ id, ...numbers }) => [id, numbers]))
}

/** The number a new version of this file takes, holding the file's row so two cannot take the same one. */
export async function lockNumbering(tx: Tx, deliverableId: string) {
  await tx.execute(sql`select 1 from ${deliverables} where ${deliverables.id} = ${deliverableId} for update`)
  const [last] = await tx.select({ number: deliverableVersions.number, approvalRequested: deliverableVersions.approvalRequested }).from(deliverableVersions)
    .where(eq(deliverableVersions.deliverableId, deliverableId)).orderBy(desc(deliverableVersions.number)).limit(1)
  return { number: (last?.number ?? 0) + 1, approvalRequested: last?.approvalRequested }
}

/** Removes the stored files of a draft version from the database; the caller discards the bytes after committing. */
export async function detachFiles(tx: Tx, versionId: string) {
  const gone = await tx.delete(files).where(and(eq(files.ownerType, 'deliverable_version'), eq(files.ownerId, versionId))).returning({ key: files.storageKey })
  return gone.map(f => f.key)
}

export async function deleteDraftVersion(tx: Tx, versionId: string) {
  const storageKeys = await detachFiles(tx, versionId)
  await tx.delete(deliverableVersions).where(and(eq(deliverableVersions.id, versionId), eq(deliverableVersions.status, 'draft')))
  return storageKeys
}
