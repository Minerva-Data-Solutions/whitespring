// Upload limits for client users (v0.6.0, portal-client 03): a quota per client account (installation default,
// optionally overridden per client by an admin) and a rate limit per user. Files keep counting after a project is
// archived (they are kept, portal-client 06).
import { and, eq, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { auditEvents, clientAccounts, files, instanceSettings } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { audit } from './audit'
import { fail, notFound } from './errors'

/** Room for a few groups of photos in a row (a group takes up to 30). */
export const CLIENT_UPLOADS_PER_HOUR = 120

/** Files of a response the client has not sent yet: theirs alone, so the team's figure leaves them out. */
const unsent = sql`${files.ownerType} = 'client_document' and ${files.ownerId} in (select d.id from client_documents d
  join client_ask_answers a on a.id = d.ask_answer_id where a.submitted_at is null)`

export async function clientQuota(db: DbOrTx, clientAccountId: string, opts: { sentOnly?: boolean } = {}) {
  const [c] = await db.select({ own: clientAccounts.fileQuotaBytes }).from(clientAccounts).where(eq(clientAccounts.id, clientAccountId))
  if (!c) notFound()
  const [s] = await db.select({ general: instanceSettings.clientFileQuotaBytes }).from(instanceSettings).where(eq(instanceSettings.id, 1))
  const [u] = await db.select({ used: sql<number>`coalesce(sum(${files.sizeBytes}), 0)::bigint` }).from(files).where(and(eq(files.clientAccountId, clientAccountId), opts.sentOnly ? sql`not (${unsent})` : undefined))
  return { limitBytes: c!.own ?? s!.general, usedBytes: Number(u!.used), overridden: c!.own != null }
}

/** Told to a client user, so without what is used: that would measure what others of the account have not sent yet. */
const overQuota = (q: { limitBytes: number }) => fail(413, 'quota_exceeded', { limitBytes: q.limitBytes })

/**
 * Before reading an upload: refuse when the account is already full or the declared size would overflow it, and when
 * the user has uploaded too much in the last hour. Call `reserveQuota` again inside the insert transaction.
 */
export async function assertCanUpload(actor: Actor, clientAccountId: string, declaredBytes = 0) {
  const db = getDb()
  const q = await clientQuota(db, clientAccountId)
  if (q.usedBytes + declaredBytes > q.limitBytes) overQuota(q)
  // Also counted from the audit trail: taking back a file not sent yet deletes its row, not the upload.
  const [r] = await db.select({ n: sql<number>`greatest(
      (select count(*) from ${files} where ${files.createdBy} = ${actor.userId} and ${files.clientAccountId} is not null and ${files.createdAt} > now() - interval '1 hour'),
      (select count(*) from ${auditEvents} where ${auditEvents.actorId} = ${actor.userId} and ${auditEvents.action} = 'client_document.upload' and ${auditEvents.at} > now() - interval '1 hour')
    )::int` }).from(instanceSettings)
  if ((r?.n ?? 0) >= CLIENT_UPLOADS_PER_HOUR) fail(429, 'upload_rate_limited')
}

/** Inside the transaction that records the file: serialise per account and check the real size (concurrent uploads). */
export async function reserveQuota(tx: DbOrTx, clientAccountId: string, sizeBytes: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`whitespring.quota:${clientAccountId}`}))`)
  const q = await clientQuota(tx, clientAccountId)
  if (q.usedBytes + sizeBytes > q.limitBytes) overQuota(q)
}

export async function getClientQuota(actor: Actor, clientAccountId: string) {
  if (actor.role === 'client') fail(403, 'forbidden')
  return clientQuota(getDb(), clientAccountId, { sentOnly: true })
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
  return clientQuota(db, clientAccountId, { sentOnly: true })
}
