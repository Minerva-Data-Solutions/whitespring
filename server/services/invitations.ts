import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { getDb } from '../database'
import { clientAccounts, internalMemberships, invitations, user } from '../database/schema'
import { ensureInternalProfile, requireAdmin, type Actor, type InternalRole } from './access/actor'
import { audit } from './audit'
import { createAccount } from './auth'
import { enqueueMail } from './mail'
import { grantFromInvitation } from './client-access'
import { fail, pgCode } from './errors'
import { hashToken, newToken } from './tokens'

const DAY = 24 * 60 * 60 * 1000
export const inviteLink = (token: string) => `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/invite/${token}`
export const civilDay = (d: Date) => d.toISOString().slice(0, 10)

/** Admin invites an internal member. The raw token is returned once and never stored. */
export async function createInvitation(actor: Actor, input: { email?: string | null, role: InternalRole, canManageAccounting?: boolean }) {
  requireAdmin(actor)
  const { token, tokenHash } = newToken()
  const email = input.email?.trim().toLowerCase() || null
  return getDb().transaction(async (tx) => {
    const [inv] = await tx.insert(invitations).values({
      tokenHash, email, role: input.role, expiresAt: new Date(Date.now() + 7 * DAY), createdBy: actor.userId,
      // Admins always get the accounting flag (ensureInternalProfile); a member only when the admin ticks it.
      canManageAccounting: input.role === 'admin' || !!input.canManageAccounting,
    }).returning({ id: invitations.id, expiresAt: invitations.expiresAt })
    // Optional email (us-diari 01): the link is still returned so it can be shared by hand.
    const emailed = email ? await enqueueMail(tx, 'invite', email, { link: inviteLink(token), date: civilDay(inv!.expiresAt) }) : false
    await audit(tx, actor, 'invitation.create', 'invitation', inv!.id, { role: input.role, canManageAccounting: input.role === 'admin' || !!input.canManageAccounting, emailed })
    return { id: inv!.id, token, expiresAt: inv!.expiresAt, emailed }
  })
}

export async function listPendingInvitations(actor: Actor) {
  requireAdmin(actor)
  return getDb().select({ id: invitations.id, email: invitations.email, role: invitations.role, canManageAccounting: invitations.canManageAccounting, expiresAt: invitations.expiresAt, createdAt: invitations.createdAt })
    .from(invitations)
    .where(and(eq(invitations.scope, 'internal'), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
    .orderBy(desc(invitations.createdAt))
}

export async function revokeInvitation(actor: Actor, id: string) {
  requireAdmin(actor)
  const rows = await getDb().update(invitations).set({ revokedAt: new Date() })
    .where(and(eq(invitations.id, id), eq(invitations.scope, 'internal'), isNull(invitations.usedAt), isNull(invitations.revokedAt))).returning({ id: invitations.id })
  if (rows.length) await audit(getDb(), actor, 'invitation.revoke', 'invitation', id)
}

async function adminExists() {
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(user).where(eq(user.role, 'admin'))
  return (r?.n ?? 0) > 0
}

/** First-admin bootstrap: a one-hour admin invitation, only while no admin exists. At most one pending (DB index). */
export async function createBootstrapInvitation(opts: { replace?: boolean, email?: string } = {}) {
  if (await adminExists()) fail(409, 'admin_exists')
  const db = getDb()
  if (opts.replace) {
    await db.update(invitations).set({ revokedAt: new Date() })
      .where(and(isNull(invitations.createdBy), isNull(invitations.usedAt), isNull(invitations.revokedAt)))
  }
  const { token, tokenHash } = newToken()
  try {
    await db.insert(invitations).values({ tokenHash, role: 'admin', email: opts.email?.trim().toLowerCase() || null, expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdBy: null })
  }
  catch (err) {
    if (pgCode(err) === '23505') fail(409, 'bootstrap_pending')
    throw err
  }
  return { token }
}

/** Public view of a token before accepting. Same answer for unknown, used, revoked and expired. */
export async function peekInvitation(token: string) {
  const [inv] = await getDb().select({ email: invitations.email, role: invitations.role, clientName: clientAccounts.name })
    .from(invitations).leftJoin(clientAccounts, eq(clientAccounts.id, invitations.clientAccountId))
    .where(and(eq(invitations.tokenHash, hashToken(token)), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
  if (!inv) fail(400, 'invitation_invalid')
  return inv
}

/**
 * Single-use acceptance: claim atomically, create the credential account, then the internal profile.
 * If account creation fails the claim is released so the link stays usable.
 */
export async function acceptInvitation(input: { token: string, name: string, email?: string, password: string }) {
  const db = getDb()
  const [inv] = await db.update(invitations).set({ usedAt: new Date() })
    .where(and(eq(invitations.tokenHash, hashToken(input.token)), isNull(invitations.usedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
    .returning()
  if (!inv) fail(400, 'invitation_invalid')
  const release = () => db.update(invitations).set({ usedAt: null }).where(eq(invitations.id, inv.id))

  if (inv.createdBy === null && await adminExists()) {
    await db.update(invitations).set({ revokedAt: new Date() }).where(eq(invitations.id, inv.id))
    fail(400, 'invitation_invalid')
  }
  const email = inv.email ?? input.email?.trim().toLowerCase()
  if (!email) {
    await release()
    fail(400, 'email_required')
  }
  let userId: string | undefined
  try {
    const created = await createAccount({ email, name: input.name, password: input.password, role: inv.role })
    if ('error' in created) fail(400, created.error === 'email_taken' ? 'invitation_invalid' : created.error!)
    userId = created.userId
    await db.transaction(async (tx) => {
      await tx.update(invitations).set({ usedBy: userId }).where(eq(invitations.id, inv.id))
      if (inv.scope === 'client') {
        // The grant was fixed when inviting; it is created atomically with the account (P17).
        await grantFromInvitation(tx, userId!, inv)
        return
      }
      await ensureInternalProfile(tx, userId!, inv.role as InternalRole)
      if (inv.canManageAccounting) await tx.update(internalMemberships).set({ canManageAccounting: true, updatedAt: new Date() }).where(eq(internalMemberships.userId, userId!))
      await audit(tx, userId!, inv.createdBy ? 'invitation.accept' : 'bootstrap.admin_created', 'user', userId!, { role: inv.role })
    })
  }
  catch (err) {
    // Compensate: no half-created user, and the link stays usable.
    console.error('[invitations] acceptance failed; rolling back', (err as { data?: { code?: string } }).data?.code ?? (err instanceof Error ? err.message : err))
    if (userId) await db.delete(user).where(eq(user.id, userId))
    await release()
    throw err
  }
  return { userId, email }
}
