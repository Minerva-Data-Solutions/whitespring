// v0.7.0 agents-actius OR-4: OAuth for MCP (product/specs/agents-actius.md, behaviors 5 and 6).
import { createHash, randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { apiTokens, auditEvents, internalMemberships, oauthGrants, proposals } from '../server/database/schema'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createArea, setAreaMember } from '../server/services/areas'
import {
  authorizationServerMetadata, consent, desktopClientDocument, listGrants, protectedResourceMetadata, redirectAllowed, revokeGrant, revokeRequest,
  setClientMetadataFetcher, tokenRequest, validateAuthorize,
} from '../server/services/oauth'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal, getProposal, listProposals } from '../server/services/proposals'
import { listNotifications } from '../server/services/notifications'
import { updateUser } from '../server/services/users'
import { DEFAULT_TOOLSETS, toolsFor } from '../server/mcp/tools'
import { expectFail, makeUser, resetDb } from './helpers'

const APP = process.env.APP_URL ?? 'http://localhost:3000'
const CLIENT = 'https://claude.example/oauth/client-metadata'
const doc = { client_id: CLIENT, client_name: 'Claude Code', redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback', 'https://claude.example/api/mcp/auth_callback'], token_endpoint_auth_method: 'none' }
let fetched = 0

beforeEach(async () => {
  await resetDb()
  process.env.MCP_OAUTH = 'on'
  fetched = 0
  setClientMetadataFetcher(async (url) => {
    fetched++
    if (url === CLIENT) return doc
    if (url === 'https://evil.example/meta') return { ...doc, client_id: 'https://other.example/meta' }
    throw new Error('unreachable')
  })
})
afterEach(() => { delete process.env.MCP_OAUTH; setClientMetadataFetcher(null) })

const pkce = () => { const verifier = randomBytes(32).toString('base64url'); return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') } }
const params = (challenge: string, over: Record<string, string> = {}) => ({
  response_type: 'code', client_id: CLIENT, redirect_uri: 'http://127.0.0.1:53111/callback', code_challenge: challenge, code_challenge_method: 'S256',
  resource: `${APP}/mcp`, scope: 'read write', state: 'xyz', ...over,
})

/** Full flow up to tokens for `actor`. */
async function connect(actor: Actor, scope: 'read' | 'write' = 'read') {
  const { verifier, challenge } = pkce()
  const p = params(challenge)
  const { redirectTo } = await consent(actor, p, { approve: true, scope })
  const back = new URL(redirectTo)
  expect(back.searchParams.get('state')).toBe('xyz')
  expect(back.searchParams.get('iss')).toBe(APP.replace(/\/$/, ''))
  const tokens = await tokenRequest({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, code_verifier: verifier, redirect_uri: p.redirect_uri, client_id: CLIENT, resource: p.resource })
  return { tokens, code: back.searchParams.get('code')!, verifier, redirectUri: p.redirect_uri }
}

describe('OAuth for MCP (agents-actius 06)', () => {
  it('publishes the metadata MCP clients need', () => {
    expect(protectedResourceMetadata()).toMatchObject({ resource: `${APP}/mcp`, authorization_servers: [APP], scopes_supported: ['read', 'write'] })
    expect(authorizationServerMetadata()).toMatchObject({
      issuer: APP, code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, grant_types_supported: ['authorization_code', 'refresh_token'],
    })
    expect(authorizationServerMetadata()).not.toHaveProperty('registration_endpoint') // no DCR
  })

  it('validates the request: client document, registered redirect (loopback any port), PKCE S256, resource', async () => {
    const { challenge } = pkce()
    expect((await validateAuthorize(params(challenge))).client.clientName).toBe('Claude Code')
    await validateAuthorize(params(challenge, { redirect_uri: 'http://localhost:61000/callback' }))
    expect(fetched).toBe(1) // cached
    const bad = async (over: Record<string, string>, error: string, redirect: boolean) => {
      const e = await validateAuthorize(params(challenge, over)).then(() => null, (x: { error?: string, redirect?: boolean }) => x)
      expect(e).toMatchObject({ error, redirect })
    }
    await bad({ client_id: 'http://claude.example/meta' }, 'invalid_client', false) // not https
    await bad({ client_id: 'https://evil.example/meta' }, 'invalid_client', false) // client_id mismatch inside
    await bad({ client_id: 'https://down.example/meta' }, 'invalid_client', false)
    await bad({ redirect_uri: 'https://attacker.example/cb' }, 'invalid_request', false) // never redirected there
    await bad({ redirect_uri: 'http://127.0.0.1:53111/other' }, 'invalid_request', false)
    await bad({ code_challenge_method: 'plain' }, 'invalid_request', true)
    await bad({ resource: 'https://elsewhere.example/mcp' }, 'invalid_target', true)
    await bad({ response_type: 'token' }, 'unsupported_response_type', true)
    await bad({ scope: 'admin' }, 'invalid_scope', true)
    expect(redirectAllowed({ clientId: CLIENT, clientName: 'x', redirectUris: ['http://localhost/callback'] }, 'http://localhost:1/callback')).toBe(true)
    expect(redirectAllowed({ clientId: CLIENT, clientName: 'x', redirectUris: ['http://localhost/callback'] }, 'http://127.0.0.1:1/callback')).toBe(false)
    // Off: everything is 404.
    delete process.env.MCP_OAUTH
    await expectFail(validateAuthorize(params(challenge)), 404)
    await expectFail(tokenRequest({ grant_type: 'refresh_token' }), 404)
  })

  it('code + PKCE → tokens acting as the person with the scope they chose; codes are single use', async () => {
    const ana = await makeUser('member', 'Ana')
    const { tokens, code, verifier, redirectUri } = await connect(ana)
    expect(tokens).toMatchObject({ token_type: 'Bearer', expires_in: 3600, scope: 'read' }) // asked write, chose read
    const actor = await actorFromBearer(`Bearer ${tokens.access_token}`)
    expect(actor).toMatchObject({ userId: ana.userId, kind: 'person', scope: 'read', oauth: { clientName: 'Claude Code' } })
    expect(() => authorize(routes.createTask, actor)).toThrow() // read only
    // The same code again: refused, and the grant is revoked (stolen code).
    await expect(tokenRequest({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri, client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    await expectFail(actorFromBearer(`Bearer ${tokens.access_token}`), 401, 'invalid_token')
    expect((await listGrants(ana))[0]!.revokedAt).not.toBeNull()
  })

  it('wrong verifier, redirect or client → invalid_grant; the person may not grant write when only read was asked', async () => {
    const ana = await makeUser('member', 'Ana')
    const { challenge } = pkce()
    const p = params(challenge, { scope: 'read' })
    const code = new URL((await consent(ana, p, { approve: true, scope: 'write' })).redirectTo).searchParams.get('code')!
    await expect(tokenRequest({ grant_type: 'authorization_code', code, code_verifier: 'x'.repeat(43), redirect_uri: p.redirect_uri, client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    const p2 = params(pkce().challenge)
    const code2 = new URL((await consent(ana, p2, { approve: true, scope: 'write' })).redirectTo).searchParams.get('code')!
    await expect(tokenRequest({ grant_type: 'authorization_code', code: code2, code_verifier: 'y'.repeat(43), redirect_uri: 'http://127.0.0.1:1/callback', client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    // Denied consent: back to the client with access_denied, nothing granted.
    const denied = new URL((await consent(ana, params(pkce().challenge), { approve: false, scope: 'read' })).redirectTo)
    expect(denied.searchParams.get('error')).toBe('access_denied')
    expect((await listGrants(ana)).every(g => g.scope === 'read' || g.scope === 'write')).toBe(true)
    const [g] = await getDb().select().from(oauthGrants).where(eq(oauthGrants.userId, ana.userId))
    expect(g!.scope).toBe('write') // the later consent asked for write
    // Agents and token sessions cannot consent.
    await expectFail(consent({ ...ana, tokenId: 't' }, params(pkce().challenge), { approve: true, scope: 'read' }), 403)
  })

  it('refresh rotates; reusing an old refresh token revokes everything under the grant', async () => {
    const ana = await makeUser('member', 'Ana')
    const { tokens } = await connect(ana)
    const next = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: CLIENT })
    expect(next.refresh_token).not.toBe(tokens.refresh_token)
    await actorFromBearer(`Bearer ${next.access_token}`)
    await expect(tokenRequest({ grant_type: 'refresh_token', refresh_token: next.refresh_token, client_id: 'https://other.example/x' })).rejects.toMatchObject({ error: 'invalid_grant' })
    // Replay of the first (already rotated) refresh token.
    await expect(tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    await expectFail(actorFromBearer(`Bearer ${next.access_token}`), 401, 'invalid_token')
    await expect(tokenRequest({ grant_type: 'refresh_token', refresh_token: next.refresh_token, client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'oauth.revoke'))).map(e => (e.changes as { reason: string }).reason)).toEqual(['refresh_reuse'])
  })

  it('the person disconnects an assistant; revoking by the client too; deactivation stops it', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const a = await connect(ana)
    const [g] = await listGrants(ana)
    expect(g).toMatchObject({ clientName: 'Claude Code', scope: 'read', redirectHost: '127.0.0.1:53111', revokedAt: null })
    await expectFail(revokeGrant(admin, g!.id), 404) // only the person's own
    await revokeGrant(ana, g!.id)
    await expectFail(actorFromBearer(`Bearer ${a.tokens.access_token}`), 401)
    const b = await connect(ana)
    await revokeRequest({ token: b.tokens.refresh_token, client_id: CLIENT })
    await expectFail(actorFromBearer(`Bearer ${b.tokens.access_token}`), 401)
    const c = await connect(ana)
    await updateUser(admin, ana.userId, { active: false })
    await expect(tokenRequest({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: CLIENT })).rejects.toMatchObject({ error: 'invalid_grant' })
    // Turning OAuth off disables issued tokens at once.
    await updateUser(admin, ana.userId, { active: true })
    const d = await connect(ana)
    delete process.env.MCP_OAUTH
    await expectFail(actorFromBearer(`Bearer ${d.tokens.access_token}`), 401)
  })

  it('with write access, outward actions become a proposal that the same person confirms in the UI', async () => {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    await getDb().update(internalMemberships).set({ canPublish: true }).where(eq(internalMemberships.userId, ana.userId))
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const web = await createProject(admin, { areaId: area.id, name: 'Web', ownerId: ana.userId })
    const { tokens } = await connect(await loadActor(ana.userId), 'write')
    const assistant = await actorFromBearer(`Bearer ${tokens.access_token}`)
    expect(needsApproval(routes.publishUpdate, assistant, {})).toBe(true)
    expect(needsApproval(routes.createTask, assistant, {})).toBe(false)
    expect(() => authorize(routes.approveProposal, assistant)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'assistant_not_allowed' }) }))
    expect(toolsFor(assistant, DEFAULT_TOOLSETS).map(t => t.name).filter(n => /Proposals?$/.test(n)).sort()).toEqual(['createProposal', 'getProposal', 'listProposals'])

    const p = await createProposal(assistant, { title: 'Portal', reason: 'M\'ho has demanat', operations: [{ operation: 'setProjectPortal', params: { id: web.id }, body: { version: 1, enabled: true } }] })
    expect(p).toMatchObject({ viaClient: 'Claude Code', canApprove: false }) // the assistant cannot approve it
    await expectFail(approveProposal(assistant, p.id, { version: p.version }, async () => ({ ok: true, response: {} })), 403, 'assistant_not_allowed')
    const person = await loadActor(ana.userId)
    expect((await getProposal(person, p.id)).canApprove).toBe(true) // the same person, in the browser
    expect((await listProposals(person, { mine: 'to_approve' })).map(x => x.id)).toEqual([p.id])
    expect((await listNotifications(person, {})).map(n => n.kind)).toContain('proposal_received')
    const done = await approveProposal(person, p.id, { version: p.version }, async () => ({ ok: true, response: {} }))
    expect(done.status).toBe('approved')
    const [row] = await getDb().select().from(proposals).where(eq(proposals.id, p.id))
    expect(row!.viaGrantId).not.toBeNull()
    // The token row records the client name (audit shows token_id → "Claude Code").
    const [tok] = await getDb().select({ name: apiTokens.name }).from(apiTokens).where(eq(apiTokens.id, assistant.tokenId!))
    expect(tok!.name).toBe('Claude Code')
  })
})

// v0.32.0 desktop-app OR-1: the Mac app signs in with the client every installation serves itself.
describe('the Mac app (desktop-app 03)', () => {
  const MAC = `${APP.replace(/\/$/, '')}/oauth/clients/mac`
  const REDIRECT = 'app.whitespring.desktop:/oauth'
  const macParams = (challenge: string, over: Record<string, string> = {}) => params(challenge, { client_id: MAC, redirect_uri: REDIRECT, resource: `${APP.replace(/\/$/, '')}/api/v1`, scope: 'write', ...over })

  it('the installation serves the Mac client and resolves it without the network', async () => {
    const { challenge } = pkce()
    const r = await validateAuthorize(macParams(challenge))
    expect(fetched).toBe(0) // never fetched: it is the installation's own client
    expect(r).toMatchObject({ client: { clientId: MAC, clientName: 'Whitespring per a Mac' }, redirectHost: 'app.whitespring.desktop', loopback: false, native: true, official: true })
    expect(desktopClientDocument()).toMatchObject({ client_id: MAC, client_name: 'Whitespring per a Mac', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' })
  })

  it('a private-use scheme only for a client that declares exactly it, and only with a dot in the scheme', async () => {
    const { challenge } = pkce()
    const e = (over: Record<string, string>) => validateAuthorize(macParams(challenge, over)).then(() => null, (x: { error?: string, redirect?: boolean }) => x)
    expect(await e({ redirect_uri: 'app.whitespring.desktop:/other' })).toMatchObject({ error: 'invalid_request', redirect: false })
    expect(await e({ redirect_uri: 'evil.app:/oauth' })).toMatchObject({ error: 'invalid_request', redirect: false })
    // Another client cannot declare its way to a scheme without a dot, nor use one it did not declare.
    setClientMetadataFetcher(async () => ({ ...doc, redirect_uris: ['myapp:/cb', 'com.example.app:/cb'] }))
    const other = (uri: string) => validateAuthorize(params(challenge, { redirect_uri: uri })).then(() => true, () => false)
    expect(await other('myapp:/cb')).toBe(false)
    expect(await other('com.example.app:/cb')).toBe(true)
    expect(await other('com.example.app:/elsewhere')).toBe(false)
    // A native app that is not the installation's own is never presented as Whitespring's.
    expect(await validateAuthorize(params(challenge, { redirect_uri: 'com.example.app:/cb' }))).toMatchObject({ native: true, official: false })
    expect(redirectAllowed({ clientId: CLIENT, clientName: 'x', redirectUris: ['com.example.app:/cb'] }, 'com.example.app:/cb#x')).toBe(false)
  })

  it('a full sign-in gives a token that works on /api/v1, and the API is a resource of its own', async () => {
    const ana = await makeUser('member', 'Ana')
    const { verifier, challenge } = pkce()
    const p = macParams(challenge)
    const { redirectTo } = await consent(ana, p, { approve: true, scope: 'write' })
    const back = new URL(redirectTo)
    expect(back.protocol).toBe('app.whitespring.desktop:')
    const tokens = await tokenRequest({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, code_verifier: verifier, redirect_uri: REDIRECT, client_id: MAC, resource: p.resource })
    const actor = await actorFromBearer(tokens.access_token)
    expect(actor).toMatchObject({ userId: ana.userId, scope: 'write', oauth: { clientName: 'Whitespring per a Mac' } })
    authorize(routes.getTimer, actor!)
    authorize(routes.startTimer, actor!)
    authorize(routes.createQuickItem, actor!)
    // The refresh may name either resource; any other is refused.
    const again = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: MAC, resource: p.resource })
    expect(again.access_token).toBeTruthy()
    await expect(tokenRequest({ grant_type: 'refresh_token', refresh_token: again.refresh_token, client_id: MAC, resource: 'https://elsewhere.example/api' })).rejects.toMatchObject({ error: 'invalid_target' })
    // Settings → API shows where it goes back to.
    expect((await listGrants(ana)).map(g => [g.clientName, g.redirectHost])).toEqual([['Whitespring per a Mac', 'app.whitespring.desktop']])
  })

  it('discovery names the API as a protected resource too', () => {
    expect(protectedResourceMetadata('api')).toMatchObject({ resource: `${APP.replace(/\/$/, '')}/api/v1`, authorization_servers: [APP.replace(/\/$/, '')] })
    expect(protectedResourceMetadata()).toMatchObject({ resource: `${APP.replace(/\/$/, '')}/mcp` })
  })
})
