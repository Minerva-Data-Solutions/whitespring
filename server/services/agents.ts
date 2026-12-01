import { randomUUID } from 'node:crypto'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../database'
import { agentThreadParticipants, internalMemberships, user } from '../database/schema'
import { requireAdmin, requireInternalUser, type Actor } from './access/actor'
import { issueToken, revokeAllTokens, TokenInput } from './access/tokens'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { onceByKey } from './idempotency'

// Agent (service) accounts: `user.kind = 'agent'`, role member, no password, no personal area. Token-only, managed by
// the admin (acces-api ticket 03). Area and project membership reuse the person endpoints.

export const AgentInput = TokenInput.extend({ name: z.string().trim().min(1).max(100) })
export const AgentPatch = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  active: z.boolean().optional(),
  canViewFinance: z.boolean().optional(),
  canPublish: z.boolean().optional(),
  canEditOthersTime: z.boolean().optional(),
  canManageAccounting: z.boolean().optional(),
  ownerId: z.string().min(1).nullable().optional().meta({ description: 'Person told about this agent\'s proposals; null = the admins' }),
})

const agentColumns = {
  id: user.id, name: user.name, kind: user.kind, banned: user.banned, createdAt: user.createdAt, ownerId: user.agentOwnerId,
  canViewFinance: internalMemberships.canViewFinance, canPublish: internalMemberships.canPublish, canEditOthersTime: internalMemberships.canEditOthersTime,
  canManageAccounting: internalMemberships.canManageAccounting,
}

export async function listAgents(actor: Actor) {
  requireAdmin(actor)
  return getDb().select(agentColumns).from(user).innerJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(eq(user.kind, 'agent')).orderBy(asc(user.name))
}

/**
 * Create the agent and its first token in one transaction. With an `Idempotency-Key` a replay returns the same agent
 * with `token: null`: the secret is never stored, not even in the idempotency record.
 */
export async function createAgent(actor: Actor, input: z.input<typeof AgentInput>, key?: string) {
  requireAdmin(actor)
  let secret: string | null = null
  const result = await onceByKey(actor.userId, key, 'agents.create', async (tx) => {
    const id = randomUUID()
    // Synthetic, non-deliverable address (RFC 2606 `.invalid`): `user.email` is unique and required by Better Auth.
    await tx.insert(user).values({ id, name: input.name.trim(), email: `agent-${id}@agents.invalid`, role: 'member', kind: 'agent', agentOwnerId: actor.userId })
    await tx.insert(internalMemberships).values({ userId: id })
    const t = await issueToken(tx, id, actor.userId, { name: input.name, scope: input.scope, expiresInDays: input.expiresInDays })
    secret = t.token
    await audit(tx, actor, 'agent.create', 'user', id, { tokenId: t.id, scope: t.scope, expiresAt: t.expiresAt })
    const { token: _secret, ...tokenMeta } = t
    return { agent: { id, name: input.name.trim(), kind: 'agent' as const }, tokenMeta }
  })
  return { agent: result.agent, ...result.tokenMeta, token: secret as string | null }
}

async function requireAgent(id: string) {
  const [u] = await getDb().select({ id: user.id, kind: user.kind, banned: user.banned }).from(user).where(eq(user.id, id))
  if (!u) notFound()
  return u!
}

/** Admin issues another token for an agent; agent tokens may have no expiry. */
export async function issueAgentToken(actor: Actor, agentId: string, input: TokenInput) {
  requireAdmin(actor)
  const a = await requireAgent(agentId)
  if (a.kind !== 'agent') fail(400, 'not_agent')
  if (a.banned) fail(409, 'agent_inactive')
  return getDb().transaction(async (tx) => {
    const t = await issueToken(tx, agentId, actor.userId, input)
    await audit(tx, actor, 'api_token.create', 'api_token', t.id, { ownerId: agentId, scope: t.scope, expiresAt: t.expiresAt })
    return t
  })
}

/** Rename, (de)activate and set sensitive flags. Deactivating revokes every token at once. */
export async function updateAgent(actor: Actor, id: string, patch: z.infer<typeof AgentPatch>) {
  requireAdmin(actor)
  const a = await requireAgent(id)
  if (a.kind !== 'agent') notFound()
  await getDb().transaction(async (tx) => {
    if (patch.ownerId) await requireInternalUser(tx, patch.ownerId, { personOnly: true })
    const set = {
      ...(patch.name ? { name: patch.name } : {}), ...(patch.active === undefined ? {} : { banned: !patch.active }),
      ...(patch.ownerId === undefined ? {} : { agentOwnerId: patch.ownerId }),
    }
    if (Object.keys(set).length) await tx.update(user).set({ ...set, updatedAt: new Date() }).where(and(eq(user.id, id), eq(user.kind, 'agent')))
    if (patch.active === false) {
      await revokeAllTokens(tx, id, actor.userId)
      // It leaves its conversations; the history stays (agents-actius 02).
      await tx.update(agentThreadParticipants).set({ removedAt: new Date() }).where(and(eq(agentThreadParticipants.userId, id), isNull(agentThreadParticipants.removedAt)))
    }
    const flags = Object.fromEntries(Object.entries({ canViewFinance: patch.canViewFinance, canPublish: patch.canPublish, canEditOthersTime: patch.canEditOthersTime, canManageAccounting: patch.canManageAccounting }).filter(([, v]) => v !== undefined))
    const [before] = await tx.select({ accounting: internalMemberships.canManageAccounting }).from(internalMemberships).where(eq(internalMemberships.userId, id))
    if (Object.keys(flags).length) await tx.update(internalMemberships).set({ ...flags, updatedAt: new Date() }).where(eq(internalMemberships.userId, id))
    if (patch.canManageAccounting !== undefined && patch.canManageAccounting !== before?.accounting) {
      await audit(tx, actor, 'user.accounting_flag', 'user', id, { canManageAccounting: patch.canManageAccounting })
    }
    await audit(tx, actor, patch.active === false ? 'agent.deactivate' : 'agent.update', 'user', id, { ...patch })
  })
  return { ok: true }
}
