// Recoverable access (v0.5.0, us-diari ticket 01). One-use links valid for one hour, stored only as hashes.
// - Self-service through email when SMTP is configured; the answer never reveals whether an address exists.
// - Without SMTP (or always, for support) an admin — or, for client users, whoever manages client access — generates a
//   link and shares it by hand, like invitations. Completing a reset closes every session. Agents have no password.
import { and, eq, gt, isNull, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { account, clientAccess, passwordResets, session, user } from '../database/schema'
import type { Actor } from './access/actor'
import { audit } from './audit'
import { getAuth } from './auth'
import { fail, notFound } from './errors'
import { enqueueMail } from './mail'
import { hashToken, newToken } from './tokens'

const HOUR = 3600_000
const linkFor = (token: string) => `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/reset/${token}`

/** Can this user sign in with a password right now (active person with credentials; client with an active grant)? */
async function resettable(userId: string) {
  const db = getDb()
  const [u] = await db.select({ id: user.id, email: user.email, kind: user.kind, role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId))
  if (!u || u.kind !== 'person' || u.banned) return null
  const [cred] = await db.select({ id: account.id }).from(account).where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
  if (!cred) return null
  if (u.role === 'client') {
    const [a] = await db.select({ id: clientAccess.id }).from(clientAccess).where(and(eq(clientAccess.userId, userId), isNull(clientAccess.revokedAt)))
    if (!a) return null
  }
  return u
}

async function issue(userId: string, createdBy: string | null) {
  const { token, tokenHash } = newToken()
  const expiresAt = new Date(Date.now() + HOUR)
  await getDb().insert(passwordResets).values({ userId, tokenHash, expiresAt, createdBy })
  return { token, expiresAt }
}

/** Public, rate limited by the route. Always the same answer. */
export async function requestPasswordReset(email: string) {
  const [u] = await getDb().select({ id: user.id }).from(user).where(eq(sql`lower(${user.email})`, email.trim().toLowerCase()))
  const target = u ? await resettable(u.id) : null
  if (target) {
    const { token } = await issue(target.id, null)
    const queued = await enqueueMail(getDb(), 'reset', target.email, { link: linkFor(token) })
    if (queued) await audit(getDb(), target.id, 'password_reset.request', 'user', target.id)
  }
  return { ok: true as const }
}

/** Admin (anyone with a password) or client-access manager (client users only). The token is shown once. */
export async function createResetLink(actor: Actor, userId: string) {
  const [u] = await getDb().select({ id: user.id, role: user.role }).from(user).where(eq(user.id, userId))
  if (!u) notFound()
  const allowed = actor.role === 'admin' || (u!.role === 'client' && actor.role !== 'client' && actor.canPublish)
  if (!allowed) fail(403, 'forbidden')
  if (!(await resettable(userId))) fail(400, 'invalid_user')
  const link = await issue(userId, actor.userId)
  await audit(getDb(), actor, 'password_reset.link', 'user', userId)
  return { ...link, url: linkFor(link.token) }
}

async function liveReset(token: string) {
  const [r] = await getDb().select({ id: passwordResets.id, userId: passwordResets.userId, email: user.email, role: user.role }).from(passwordResets)
    .innerJoin(user, eq(user.id, passwordResets.userId))
    .where(and(eq(passwordResets.tokenHash, hashToken(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
  return r
}

export async function peekPasswordReset(token: string) {
  const r = await liveReset(token)
  if (!r) fail(400, 'reset_invalid')
  return { email: r!.email, isTeam: r!.role !== 'client' }
}

/** Single use: the link is claimed atomically before the password changes; sessions are closed. */
export async function completePasswordReset(token: string, password: string) {
  if (password.length < 10 || password.length > 128) fail(400, 'weak_password')
  const ctx = await getAuth().$context
  const hash = await ctx.password.hash(password)
  const db = getDb()
  const [claimed] = await db.update(passwordResets).set({ usedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(passwordResets.tokenHash, hashToken(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
    .returning({ userId: passwordResets.userId })
  if (!claimed || !(await resettable(claimed.userId))) fail(400, 'reset_invalid')
  await ctx.internalAdapter.updatePassword(claimed!.userId, hash)
  await db.delete(session).where(eq(session.userId, claimed!.userId))
  await audit(db, claimed!.userId, 'password_reset.complete', 'user', claimed!.userId)
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, claimed!.userId))
  return { email: u!.email }
}
