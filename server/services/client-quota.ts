// Upload limits for client users (v0.6.0, portal-client 03): a quota per client account (installation default,
// optionally overridden per client by an admin) and a rate limit per user. Files keep counting after a project is
// archived (they are kept, portal-client 06).
import { and, eq, gt, isNotNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { clientAccounts, files, instanceSettings } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound } from './errors'

export const CLIENT_UPLOADS_PER_HOUR = 30

export async function clientQuota(db: DbOrTx, clientAccountId: string) {
  const [c] = await db.select({ own: clientAccounts.fileQuotaBytes }).from(clientAccounts).where(eq(clientAccounts.id, clientAccountId))
  if (!c) notFound()
  const [s] = await db.select({ general: instanceSettings.clientFileQuotaBytes }).from(instanceSettings).where(eq(instanceSettings.id, 1))
  const [u] = await db.select({ used: sql<number>`coalesce(sum(${files.sizeBytes}), 0)::bigint` }).from(files).where(eq(files.clientAccountId, clientAccountId))
  return { limitBytes: c!.own ?? s!.general, usedBytes: Number(u!.used), overridden: c!.own != null }
}

/**
 * Before reading an upload: refuse when the account is already full or the declared size would overflow it, and when
 * the user has uploaded too much in the last hour. Call `reserveQuota` again inside the insert transaction.
 */
export async function assertCanUpload(actor: Actor, clientAccountId: string, declaredBytes = 0) {
  const db = getDb()
  const q = await clientQuota(db, clientAccountId)
  if (q.usedBytes + declaredBytes > q.limitBytes) fail(413, 'quota_exceeded', { limitBytes: q.limitBytes, usedBytes: q.usedBytes })
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(files)
    .where(and(eq(files.createdBy, actor.userId), isNotNull(files.clientAccountId), gt(files.createdAt, sql`now() - interval '1 hour'`)))
  if ((r?.n ?? 0) >= CLIENT_UPLOADS_PER_HOUR) fail(429, 'upload_rate_limited')
}

/** Inside the transaction that records the file: serialise per account and check the real size (concurrent uploads). */
export async function reserveQuota(tx: DbOrTx, clientAccountId: string, sizeBytes: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.quota:${clientAccountId}`}))`)
  const q = await clientQuota(tx, clientAccountId)
  if (q.usedBytes + sizeBytes > q.limitBytes) fail(413, 'quota_exceeded', { limitBytes: q.limitBytes, usedBytes: q.usedBytes })
}

export async function getClientQuota(actor: Actor, clientAccountId: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  return clientQuota(getDb(), clientAccountId)
}

/** Admin: a client's own quota (bytes), or null to use the installation default. Audited. */
export async function setClientQuota(actor: Actor, clientAccountId: string, fileQuotaBytes: number | null) {
  requireAdmin(actor)
  const db = getDb()
  await db.transaction(async (tx) => {
    const [c] = await tx.update(clientAccounts).set({ fileQuotaBytes, updatedAt: new Date() }).where(eq(clientAccounts.id, clientAccountId)).returning({ id: clientAccounts.id })
    if (!c) notFound()
    await audit(tx, actor, 'client.file_quota', 'client', clientAccountId, { fileQuotaBytes })
  })
  return clientQuota(db, clientAccountId)
}
