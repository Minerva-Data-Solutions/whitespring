import { randomBytes } from 'node:crypto'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { apiTokens, oauthGrants, user } from '../../database/schema'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { hashToken } from '../tokens'
import { asValidationError } from '../validation'
import { requireAdmin, type Actor } from './actor'

// API tokens (acces-api tickets 01, 02, 04). Format `ws_<8 prefix>_<43 secret>`; only the prefix and a SHA-256 hash are
// stored. What a token may reach (scope, session-only routes) is decided per contract in server/contracts/authorize.ts.

export type TokenScope = 'read' | 'write'
export const DEFAULT_TOKEN_DAYS = 90
export const MAX_TOKEN_DAYS = 365

export const TokenInput = z.object({
  name: z.string().trim().min(1).max(100),
  scope: z.enum(['read', 'write']),
  /** Days until expiry. `null` = never: only agent tokens issued by an admin. */
  expiresInDays: z.number().int().min(1).max(MAX_TOKEN_DAYS).nullable().default(DEFAULT_TOKEN_DAYS),
})
export type TokenInput = z.input<typeof TokenInput>

const TOKEN_RE = /^ws_[\w-]{8}_[\w-]{43}$/

const publicColumns = {
  id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, scope: apiTokens.scope, expiresAt: apiTokens.expiresAt,
  lastUsedAt: apiTokens.lastUsedAt, revokedAt: apiTokens.revokedAt, createdAt: apiTokens.createdAt,
}

function parseInput(input: TokenInput) {
  try {
    return TokenInput.parse(input)
  }
  catch (err) {
    throw asValidationError(err)
  }
}

/** A new `ws_…` secret and its stored parts. */
export function newApiSecret() {
  const prefix = `ws_${randomBytes(6).toString('base64url')}`
  const token = `${prefix}_${randomBytes(32).toString('base64url')}`
  return { prefix, token, tokenHash: hashToken(token) }
}

/** OAuth access token (agents-actius 06): an ordinary token row tied to its grant, valid for `ttlMs`. */
export async function issueOAuthAccessToken(db: DbOrTx, grant: { id: string, userId: string, clientName: string, scope: TokenScope }, ttlMs: number) {
  const { prefix, token, tokenHash } = newApiSecret()
  const expiresAt = new Date(Date.now() + ttlMs)
  await db.insert(apiTokens).values({ userId: grant.userId, name: grant.clientName.slice(0, 100), prefix, tokenHash, scope: grant.scope, expiresAt, createdBy: grant.userId, grantId: grant.id })
  return { token, expiresAt }
}

/** Insert a token for `userId`. Returns the secret once; it is never readable again. */
export async function issueToken(db: DbOrTx, userId: string, createdBy: string, raw: TokenInput) {
  const input = parseInput(raw)
  const { prefix, token } = newApiSecret()
  const expiresAt = input.expiresInDays === null ? null : new Date(Date.now() + input.expiresInDays * 86_400_000)
  const [row] = await db.insert(apiTokens).values({
    userId, name: input.name, prefix, tokenHash: hashToken(token), scope: input.scope, expiresAt, createdBy,
  }).returning(publicColumns)
  return { ...row!, token }
}

/** A person creates a token for themself (browser session only: its contract is `auth: session`). */
export async function createOwnToken(actor: Actor, raw: TokenInput) {
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
  if (parseInput(raw).expiresInDays === null) fail(400, 'expiry_required')
  const db = getDb()
  return db.transaction(async (tx) => {
    const t = await issueToken(tx, actor.userId, actor.userId, raw)
    await audit(tx, actor, 'api_token.create', 'api_token', t.id, { scope: t.scope, expiresAt: t.expiresAt })
    return t
  })
}

export async function listOwnTokens(actor: Actor) {
  return getDb().select(publicColumns).from(apiTokens).where(and(eq(apiTokens.userId, actor.userId), isNull(apiTokens.assistantVia))).orderBy(desc(apiTokens.createdAt))
}

/** Assistant turn tokens (agent-chat): a few minutes long, the person's, tied to one thread; revoked when the turn ends. */
export const TURN_TOKEN_TTL_MS = 15 * 60_000
export async function issueTurnToken(userId: string, threadId: string, via: 'api' | 'codex') {
  const db = getDb()
  const { prefix, token, tokenHash } = newApiSecret()
  const [row] = await db.insert(apiTokens).values({
    userId, name: via === 'codex' ? 'Assistent (Codex)' : 'Assistent', prefix, tokenHash, scope: 'write',
    expiresAt: new Date(Date.now() + TURN_TOKEN_TTL_MS), createdBy: userId, assistantThreadId: threadId, assistantVia: via,
  }).returning({ id: apiTokens.id })
  const revoke = () => db.update(apiTokens).set({ revokedAt: new Date(), revokedBy: userId, updatedAt: new Date() })
    .where(and(eq(apiTokens.id, row!.id), isNull(apiTokens.revokedAt))).then(() => undefined)
  return { token, tokenId: row!.id, revoke }
}

async function revoke(actor: Actor, ownerId: string, tokenId: string) {
  const db = getDb()
  const [t] = await db.select({ id: apiTokens.id, revokedAt: apiTokens.revokedAt }).from(apiTokens)
    .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, ownerId)))
  if (!t) notFound()
  if (t!.revokedAt) return { ok: true }
  await db.transaction(async (tx) => {
    const done = await tx.update(apiTokens).set({ revokedAt: new Date(), revokedBy: actor.userId, updatedAt: new Date() })
      .where(and(eq(apiTokens.id, tokenId), isNull(apiTokens.revokedAt))).returning({ id: apiTokens.id })
    if (done.length) await audit(tx, actor, 'api_token.revoke', 'api_token', tokenId, { ownerId })
  })
  return { ok: true }
}

export const revokeOwnToken = (actor: Actor, tokenId: string) => revoke(actor, actor.userId, tokenId)

async function requireUserExists(id: string) {
  const [u] = await getDb().select({ id: user.id }).from(user).where(eq(user.id, id))
  if (!u) notFound()
}

/** Admin: metadata of any person's or agent's tokens (never the secret). */
export async function listUserTokens(actor: Actor, userId: string) {
  requireAdmin(actor)
  await requireUserExists(userId)
  return getDb().select(publicColumns).from(apiTokens).where(and(eq(apiTokens.userId, userId), isNull(apiTokens.assistantVia))).orderBy(desc(apiTokens.createdAt))
}

export async function revokeUserToken(actor: Actor, userId: string, tokenId: string) {
  requireAdmin(actor)
  return revoke(actor, userId, tokenId)
}

/** Deactivation: revoke every live token of `userId` inside the caller's transaction. */
export async function revokeAllTokens(db: DbOrTx, userId: string, by: string) {
  return db.update(apiTokens).set({ revokedAt: new Date(), revokedBy: by, updatedAt: new Date() })
    .where(and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt))).returning({ id: apiTokens.id })
}

/** Resolve a bearer secret to its live token, or 401 `invalid_token`. Touches last_used_at at most once a minute. */
export async function resolveToken(secret: string) {
  if (!TOKEN_RE.test(secret)) fail(401, 'invalid_token')
  const db = getDb()
  const [t] = await db.select({ id: apiTokens.id, userId: apiTokens.userId, scope: apiTokens.scope, grantId: apiTokens.grantId, clientName: oauthGrants.clientName, threadId: apiTokens.assistantThreadId, via: apiTokens.assistantVia }).from(apiTokens)
    .leftJoin(oauthGrants, eq(oauthGrants.id, apiTokens.grantId))
    .where(and(eq(apiTokens.tokenHash, hashToken(secret)), isNull(apiTokens.revokedAt), sql`(${apiTokens.expiresAt} is null or ${apiTokens.expiresAt} > now())`,
      // An OAuth token dies with its grant, and only works while OAuth is enabled.
      sql`(${apiTokens.grantId} is null or (${oauthGrants.revokedAt} is null and ${process.env.MCP_OAUTH === 'on'}))`,
      // An assistant turn token dies with its thread.
      sql`(${apiTokens.assistantVia} is null or ${apiTokens.assistantThreadId} is not null)`))
  if (!t) fail(401, 'invalid_token')
  await db.update(apiTokens).set({ lastUsedAt: sql`now()` })
    .where(and(eq(apiTokens.id, t!.id), sql`(${apiTokens.lastUsedAt} is null or ${apiTokens.lastUsedAt} < now() - interval '1 minute')`))
  return {
    tokenId: t!.id, userId: t!.userId, scope: t!.scope as TokenScope,
    oauth: t!.grantId ? { grantId: t!.grantId, clientName: t!.clientName ?? '' } : undefined,
    assistant: t!.via && t!.threadId ? { threadId: t!.threadId, via: t!.via } : undefined,
  }
}
