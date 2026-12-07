// Minimal OAuth 2.1 authorization server for MCP (v0.7.0, agents-actius 03/06). Off unless MCP_OAUTH=on.
// - Clients are public and identified by their metadata document (CIMD): `client_id` is an HTTPS URL we fetch.
//   No dynamic registration. Redirects must be declared there (loopback: any port).
// - Authorization code + PKCE S256, `resource` is APP_URL/mcp or (v0.32.0) APP_URL/api/v1, `iss` in the response (RFC 9207).
// - The Mac app (v0.32.0, desktop-app 03) is a client every installation serves itself (`APP_URL/oauth/clients/mac`),
//   resolved without the network; it comes back through a private-use scheme (RFC 8252 §7.1).
// - Access tokens are opaque `ws_…` rows in api_tokens (1 h) tied to the grant; refresh tokens (30 days) rotate and a
//   reused one revokes the whole grant. The token acts as the person, with the scope they chose (read by default).
// Errors follow RFC 6749: `{ error, error_description }`.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../database'
import { apiTokens, oauthCodes, oauthGrants, oauthRefreshTokens } from '../database/schema'
import { loadActor, type Actor } from './access/actor'
import { issueOAuthAccessToken } from './access/tokens'
import { audit } from './audit'
import { fail, notFound } from './errors'
import { safeFetch } from './net'
import { hashToken } from './tokens'
import ca from '../../i18n/locales/ca.json'

export const ACCESS_TTL_MS = 3600_000
export const REFRESH_TTL_MS = 30 * 86_400_000
const CODE_TTL_MS = 60_000
const CIMD_TTL_MS = 24 * 3600_000
const CIMD_MAX_BYTES = 64 * 1024
const CIMD_TIMEOUT_MS = 5000

export const oauthEnabled = () => process.env.MCP_OAUTH === 'on'
export const issuer = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
export const resourceUrl = () => `${issuer()}/mcp`
/** The JSON API as a resource of its own: what the Mac app asks for (a token works on both; nothing checks audience). */
export const apiResourceUrl = () => `${issuer()}/api/v1`
const knownResource = (r: string | undefined) => r === resourceUrl() || r === apiResourceUrl()

// ---- the Mac app: a client of every installation (desktop-app 03)

export const DESKTOP_REDIRECT = 'app.whitespring.desktop:/oauth'
export const desktopClientId = () => `${issuer()}/oauth/clients/mac`
/** Its client metadata document, served at its own client_id and never fetched over the network. */
export function desktopClientDocument() {
  return {
    client_id: desktopClientId(), client_name: ca.oauth.desktopClient, redirect_uris: [DESKTOP_REDIRECT],
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  }
}

/** OAuth error with its HTTP status. `redirect` = may be sent back to the client's redirect URI. */
export class OAuthError extends Error {
  constructor(public error: string, public description: string, public status = 400, public redirect = false) { super(error) }
}

/** RFC 9728: `mcp` at the root and at /mcp; `api` at /api/v1 (the Mac app). */
export function protectedResourceMetadata(which: 'mcp' | 'api' = 'mcp') {
  return {
    resource: which === 'api' ? apiResourceUrl() : resourceUrl(),
    authorization_servers: [issuer()],
    scopes_supported: ['read', 'write'],
    bearer_methods_supported: ['header'],
    resource_name: 'Whitespring',
  }
}

export function authorizationServerMetadata() {
  const base = issuer()
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['read', 'write'],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  }
}

// ---- client metadata documents (CIMD)

export interface ClientMetadata { clientId: string, clientName: string, redirectUris: string[] }
type Fetcher = (url: string) => Promise<unknown>
const cache = new Map<string, { meta: ClientMetadata, until: number }>()

const defaultFetcher: Fetcher = async (url) => {
  // No redirects for client documents; private addresses refused (services/net.ts).
  const res = await safeFetch(url, { headers: { accept: 'application/json' } }, { maxRedirects: 0, timeoutMs: CIMD_TIMEOUT_MS })
  if (res.status !== 200) throw new Error(`status_${res.status}`)
  const reader = res.body!.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > CIMD_MAX_BYTES) { await reader.cancel(); throw new Error('too_large') }
    chunks.push(value)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}
let fetcher: Fetcher = defaultFetcher
/** Tests replace the network. */
export function setClientMetadataFetcher(f: Fetcher | null) { fetcher = f ?? defaultFetcher; cache.clear() }

/** A valid client_id is an HTTPS URL with a path, no fragment, no credentials. */
function validClientIdUrl(id: string) {
  try {
    const u = new URL(id)
    return u.protocol === 'https:' && !u.hash && !u.username && !u.password && u.pathname.length > 1 && id.length <= 2000
  }
  catch { return false }
}

export async function clientMetadata(clientId: string): Promise<ClientMetadata> {
  if (clientId === desktopClientId()) {
    const d = desktopClientDocument()
    return { clientId: d.client_id, clientName: d.client_name, redirectUris: d.redirect_uris }
  }
  if (!validClientIdUrl(clientId)) throw new OAuthError('invalid_client', 'client_id must be an HTTPS metadata document URL', 400)
  const hit = cache.get(clientId)
  if (hit && hit.until > Date.now()) return hit.meta
  let doc: Record<string, unknown>
  try { doc = (await fetcher(clientId)) as Record<string, unknown> }
  catch { throw new OAuthError('invalid_client', 'client metadata document could not be fetched', 400) }
  const uris = Array.isArray(doc?.redirect_uris) ? doc.redirect_uris.filter((u): u is string => typeof u === 'string') : []
  if (doc?.client_id !== clientId || !uris.length) throw new OAuthError('invalid_client', 'client metadata document is invalid', 400)
  if (doc.token_endpoint_auth_method !== undefined && doc.token_endpoint_auth_method !== 'none') throw new OAuthError('invalid_client', 'only public clients are supported', 400)
  const name = typeof doc.client_name === 'string' && doc.client_name.trim() ? doc.client_name.trim().slice(0, 100) : new URL(clientId).host
  const meta = { clientId, clientName: name, redirectUris: uris }
  cache.set(clientId, { meta, until: Date.now() + CIMD_TTL_MS })
  return meta
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
export const isLoopback = (uri: string) => { try { const u = new URL(uri); return u.protocol === 'http:' && LOOPBACK.has(u.hostname) } catch { return false } }

/**
 * A native app's private-use scheme (RFC 8252 §7.1, §8.4): reverse-domain, so it has a dot (never `javascript:`,
 * `data:` or `file:`), and it is only ever accepted as an exact match with a declared redirect.
 */
export const isPrivateScheme = (uri: string) => { try { const p = new URL(uri).protocol; return /^[a-z][a-z0-9+-]*(\.[a-z0-9+-]+)+:$/.test(p) } catch { return false } }

/**
 * Exact match with a declared redirect, except that a loopback redirect may use any port (OAuth 2.1 §2.3.1). https,
 * loopback http or a private-use scheme only.
 */
export function redirectAllowed(meta: ClientMetadata, redirectUri: string) {
  let r: URL
  try { r = new URL(redirectUri) }
  catch { return false }
  if (r.hash) return false
  if (isPrivateScheme(redirectUri)) return meta.redirectUris.includes(redirectUri)
  if (r.protocol !== 'https:' && !isLoopback(redirectUri)) return false
  return meta.redirectUris.some((d) => {
    if (d === redirectUri) return true
    if (!isLoopback(d) || !isLoopback(redirectUri)) return false
    const a = new URL(d)
    return a.hostname === r.hostname && a.pathname === r.pathname && a.search === r.search
  })
}

// ---- authorization request

export interface AuthorizeParams {
  response_type?: string, client_id?: string, redirect_uri?: string, code_challenge?: string, code_challenge_method?: string
  resource?: string, scope?: string, state?: string
}

/**
 * Validate an authorization request. A bad client or redirect is fatal (never redirect to an unverified URI); the
 * rest is reported to the client's redirect URI.
 */
export async function validateAuthorize(q: AuthorizeParams) {
  if (!oauthEnabled()) notFound()
  if (!q.client_id) throw new OAuthError('invalid_request', 'client_id is required')
  const client = await clientMetadata(q.client_id)
  if (!q.redirect_uri || !redirectAllowed(client, q.redirect_uri)) throw new OAuthError('invalid_request', 'redirect_uri is not registered for this client')
  const later = (error: string, description: string): never => { throw new OAuthError(error, description, 400, true) }
  if (q.response_type !== 'code') later('unsupported_response_type', 'only response_type=code')
  if (q.code_challenge_method !== 'S256' || !/^[\w-]{43,128}$/.test(q.code_challenge ?? '')) later('invalid_request', 'PKCE with S256 is required')
  if (!knownResource(q.resource)) later('invalid_target', `resource must be ${resourceUrl()} or ${apiResourceUrl()}`)
  const requested = (q.scope ?? 'read').split(/\s+/).filter(Boolean)
  if (requested.some(s => s !== 'read' && s !== 'write')) later('invalid_scope', 'scopes: read, write')
  if ((q.state?.length ?? 0) > 1000) later('invalid_request', 'state too long')
  return {
    client, redirectUri: q.redirect_uri, codeChallenge: q.code_challenge!, state: q.state ?? null,
    requestedScope: (requested.includes('write') ? 'write' : 'read') as 'read' | 'write',
    resource: q.resource!,
    // A private scheme has no host: the scheme itself says where it goes back (e.g. app.whitespring.desktop).
    redirectHost: isPrivateScheme(q.redirect_uri) ? new URL(q.redirect_uri).protocol.slice(0, -1) : new URL(q.redirect_uri).host,
    loopback: isLoopback(q.redirect_uri), native: isPrivateScheme(q.redirect_uri),
    // Only the installation's own Mac app may be named as such on the consent page; any other native app is generic.
    official: client.clientId === desktopClientId(),
  }
}

/** Where to send the browser back, with `iss` (RFC 9207). */
export function redirectWith(redirectUri: string, params: Record<string, string | null | undefined>) {
  const u = new URL(redirectUri)
  for (const [k, v] of Object.entries({ ...params, iss: issuer() })) if (v != null) u.searchParams.set(k, v)
  return u.toString()
}

/** The person (browser session, never a token) approves or denies; approving creates or refreshes their grant. */
export async function consent(actor: Actor, q: AuthorizeParams, decision: { approve: boolean, scope: 'read' | 'write' }) {
  if (actor.tokenId || actor.kind !== 'person' || actor.role === 'client') fail(403, 'forbidden')
  const req = await validateAuthorize(q)
  if (!decision.approve) return { redirectTo: redirectWith(req.redirectUri, { error: 'access_denied', state: req.state }) }
  // The person may grant less than asked, never more.
  const scope = decision.scope === 'write' && req.requestedScope === 'write' ? 'write' : 'read'
  const code = randomBytes(32).toString('base64url')
  const db = getDb()
  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: oauthGrants.id }).from(oauthGrants)
      .where(and(eq(oauthGrants.userId, actor.userId), eq(oauthGrants.clientId, req.client.clientId), isNull(oauthGrants.revokedAt)))
    const grantId = existing?.id ?? randomUUID()
    if (existing) await tx.update(oauthGrants).set({ scope, clientName: req.client.clientName, redirectUri: req.redirectUri, updatedAt: new Date() }).where(eq(oauthGrants.id, grantId))
    else await tx.insert(oauthGrants).values({ id: grantId, userId: actor.userId, clientId: req.client.clientId, clientName: req.client.clientName, scope, redirectUri: req.redirectUri })
    await tx.insert(oauthCodes).values({ codeHash: hashToken(code), grantId, codeChallenge: req.codeChallenge, redirectUri: req.redirectUri, resource: req.resource, expiresAt: new Date(Date.now() + CODE_TTL_MS) })
    await audit(tx, actor, 'oauth.grant', 'oauth_grant', grantId, { client: req.client.clientName, clientId: req.client.clientId, scope, redirectHost: req.redirectHost })
  })
  return { redirectTo: redirectWith(req.redirectUri, { code, state: req.state }) }
}

// ---- token endpoint

const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url')

async function issueTokens(db: DbOrTx, grant: typeof oauthGrants.$inferSelect, family: string) {
  const access = await issueOAuthAccessToken(db, { id: grant.id, userId: grant.userId, clientName: grant.clientName, scope: grant.scope }, ACCESS_TTL_MS)
  const refresh = randomBytes(32).toString('base64url')
  await db.insert(oauthRefreshTokens).values({ tokenHash: hashToken(refresh), grantId: grant.id, family, expiresAt: new Date(Date.now() + REFRESH_TTL_MS) })
  await db.update(oauthGrants).set({ lastUsedAt: new Date() }).where(eq(oauthGrants.id, grant.id))
  return { access_token: access.token, token_type: 'Bearer', expires_in: Math.round(ACCESS_TTL_MS / 1000), refresh_token: refresh, scope: grant.scope }
}

/** Revoke a grant and everything issued under it. */
async function revokeGrantTx(db: DbOrTx, grantId: string, by: string | null, reason: string) {
  const now = new Date()
  await db.update(oauthGrants).set({ revokedAt: now, revokedBy: by, updatedAt: now }).where(and(eq(oauthGrants.id, grantId), isNull(oauthGrants.revokedAt)))
  await db.update(apiTokens).set({ revokedAt: now, revokedBy: by, updatedAt: now }).where(and(eq(apiTokens.grantId, grantId), isNull(apiTokens.revokedAt)))
  await db.update(oauthRefreshTokens).set({ revokedAt: now }).where(and(eq(oauthRefreshTokens.grantId, grantId), isNull(oauthRefreshTokens.revokedAt)))
  await audit(db, by, 'oauth.revoke', 'oauth_grant', grantId, { reason })
}

async function liveGrant(db: DbOrTx, grantId: string, clientId: string | undefined) {
  const [g] = await db.select().from(oauthGrants).where(eq(oauthGrants.id, grantId))
  if (!g || g.revokedAt) throw new OAuthError('invalid_grant', 'grant revoked')
  if (clientId !== g.clientId) throw new OAuthError('invalid_grant', 'client_id does not match')
  // The person must still be active and internal.
  const person = await loadActor(g.userId, db).catch(() => null)
  if (!person || person.role === 'client' || person.kind !== 'person') throw new OAuthError('invalid_grant', 'user no longer active')
  return g
}

export async function tokenRequest(form: Record<string, string | undefined>) {
  if (!oauthEnabled()) notFound()
  const db = getDb()
  if (form.grant_type === 'authorization_code') {
    if (!form.code || !form.code_verifier || !form.redirect_uri || !form.client_id) throw new OAuthError('invalid_request', 'code, code_verifier, redirect_uri and client_id are required')
    if (form.resource !== undefined && !knownResource(form.resource)) throw new OAuthError('invalid_target', `resource must be ${resourceUrl()} or ${apiResourceUrl()}`)
    const outcome = await db.transaction(async (tx) => {
      // One use: claim the code atomically. A second use revokes the grant (RFC 6749 §4.1.2), so this returns
      // instead of throwing: the revocation must commit.
      const [c] = await tx.update(oauthCodes).set({ usedAt: new Date() })
        .where(and(eq(oauthCodes.codeHash, hashToken(form.code!)), isNull(oauthCodes.usedAt))).returning()
      if (!c) {
        const [used] = await tx.select({ grantId: oauthCodes.grantId }).from(oauthCodes).where(eq(oauthCodes.codeHash, hashToken(form.code!)))
        if (used) await revokeGrantTx(tx, used.grantId, null, 'code_reuse')
        return { error: 'invalid or used code' }
      }
      if (c.expiresAt < new Date()) return { error: 'code expired' }
      if (c.redirectUri !== form.redirect_uri) return { error: 'redirect_uri does not match' }
      if (s256(form.code_verifier!) !== c.codeChallenge) return { error: 'PKCE verification failed' }
      const grant = await liveGrant(tx, c.grantId, form.client_id)
      return { tokens: await issueTokens(tx, grant, randomUUID()) }
    })
    if ('error' in outcome) throw new OAuthError('invalid_grant', outcome.error!)
    return outcome.tokens
  }
  if (form.grant_type === 'refresh_token') {
    if (!form.refresh_token || !form.client_id) throw new OAuthError('invalid_request', 'refresh_token and client_id are required')
    if (form.resource !== undefined && !knownResource(form.resource)) throw new OAuthError('invalid_target', `resource must be ${resourceUrl()} or ${apiResourceUrl()}`)
    const hash = hashToken(form.refresh_token)
    const outcome = await db.transaction(async (tx) => {
      const [r] = await tx.select().from(oauthRefreshTokens).where(eq(oauthRefreshTokens.tokenHash, hash)).for('update')
      if (!r) return { error: 'invalid or unknown refresh token' as const }
      if (r.usedAt || r.revokedAt) {
        // Reuse of a rotated refresh token: someone else may hold it. Everything under the grant goes.
        if (!r.revokedAt) await revokeGrantTx(tx, r.grantId, null, 'refresh_reuse')
        return { error: 'refresh token already used' as const }
      }
      if (r.expiresAt < new Date()) return { error: 'refresh token expired' as const }
      const grant = await liveGrant(tx, r.grantId, form.client_id)
      await tx.update(oauthRefreshTokens).set({ usedAt: new Date() }).where(eq(oauthRefreshTokens.tokenHash, hash))
      return { tokens: await issueTokens(tx, grant, r.family) }
    })
    if ('error' in outcome) throw new OAuthError('invalid_grant', outcome.error!)
    return outcome.tokens
  }
  throw new OAuthError('unsupported_grant_type', 'authorization_code or refresh_token')
}

/** RFC 7009: revoking a refresh or access token of a client revokes its grant. Always 200, even for unknown tokens. */
export async function revokeRequest(form: Record<string, string | undefined>) {
  if (!oauthEnabled()) notFound()
  if (!form.token) return { ok: true }
  const db = getDb()
  const hash = hashToken(form.token)
  const [r] = await db.select({ grantId: oauthRefreshTokens.grantId }).from(oauthRefreshTokens).where(eq(oauthRefreshTokens.tokenHash, hash))
  const [a] = r ? [] : await db.select({ grantId: apiTokens.grantId }).from(apiTokens).where(and(eq(apiTokens.tokenHash, hash), sql`${apiTokens.grantId} is not null`))
  const grantId = r?.grantId ?? a?.grantId
  if (!grantId) return { ok: true }
  const [g] = await db.select({ clientId: oauthGrants.clientId, userId: oauthGrants.userId }).from(oauthGrants).where(eq(oauthGrants.id, grantId))
  if (g && (!form.client_id || form.client_id === g.clientId)) await db.transaction(tx => revokeGrantTx(tx, grantId, g.userId, 'client_revoke'))
  return { ok: true }
}

// ---- the person's authorizations (Settings → API)

export async function listGrants(actor: Actor) {
  if (actor.kind !== 'person') fail(403, 'agent_not_allowed')
  return getDb().select({
    id: oauthGrants.id, clientId: oauthGrants.clientId, clientName: oauthGrants.clientName, scope: oauthGrants.scope,
    // The host it goes back to, or the private scheme of a native app (which has no host).
    redirectHost: sql<string>`coalesce(substring(${oauthGrants.redirectUri} from '^[a-z][a-z0-9+.-]*://([^/?#]+)'), substring(${oauthGrants.redirectUri} from '^([a-z][a-z0-9+-]*(?:\.[a-z0-9+-]+)+):'))`,
    createdAt: oauthGrants.createdAt, lastUsedAt: oauthGrants.lastUsedAt, revokedAt: oauthGrants.revokedAt,
  }).from(oauthGrants).where(eq(oauthGrants.userId, actor.userId)).orderBy(desc(oauthGrants.createdAt))
}

export async function revokeGrant(actor: Actor, id: string) {
  const db = getDb()
  const [g] = await db.select({ id: oauthGrants.id, revokedAt: oauthGrants.revokedAt }).from(oauthGrants).where(and(eq(oauthGrants.id, id), eq(oauthGrants.userId, actor.userId)))
  if (!g) notFound()
  if (!g!.revokedAt) await db.transaction(tx => revokeGrantTx(tx, id, actor.userId, 'person'))
  return { ok: true as const }
}

/** Housekeeping: codes are short-lived; drop the ones older than a day. */
export async function purgeOAuthCodes(now = new Date()) {
  await getDb().delete(oauthCodes).where(sql`${oauthCodes.createdAt} < ${new Date(now.getTime() - 86_400_000)}`)
}
