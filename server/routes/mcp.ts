// MCP endpoint (v0.4.0, agents-mcp tickets 01–02): Streamable HTTP, stateless, Bearer only (never the session cookie):
// a `ws_…` token, or an OAuth access token when MCP_OAUTH=on (v0.7.0, agents-actius 06). Tool calls are counted against the
// token's per-minute limits through the API routes they forward to.
import { createMcpHandler } from '@modelcontextprotocol/server'
import { buildServer, type McpContext } from '../mcp/server'
import { parseToolsets } from '../mcp/tools'
import { actorFromBearer, hasBearer } from '../services/access/actor'
import { issuer, oauthEnabled } from '../services/oauth'

const handler = createMcpHandler(ctx => buildServer(ctx.authInfo!.extra!.mcp as McpContext), { legacy: 'stateless' })

function unauthorized(event: Parameters<typeof setHeader>[0], invalid: boolean): never {
  // With OAuth on, point clients to the protected resource metadata (RFC 9728) so they can start the flow.
  const discovery = oauthEnabled() ? `, resource_metadata="${issuer()}/.well-known/oauth-protected-resource/mcp", scope="read write"` : ''
  setHeader(event, 'WWW-Authenticate', `Bearer realm="whitespring"${invalid ? ', error="invalid_token"' : ''}${discovery}`)
  throw createError({ statusCode: 401, statusMessage: invalid ? 'invalid_token' : 'unauthenticated', data: { code: invalid ? 'invalid_token' : 'unauthenticated' } })
}

export default defineEventHandler(async (event) => {
  // The spec requires refusing foreign origins (DNS rebinding); non-browser clients send none.
  const origin = getHeader(event, 'origin')
  if (origin && origin !== new URL(process.env.APP_URL ?? 'http://localhost:3000').origin) {
    throw createError({ statusCode: 403, statusMessage: 'forbidden', data: { code: 'forbidden' } })
  }
  const authorization = getHeader(event, 'authorization')
  if (!hasBearer(authorization)) return unauthorized(event, false)
  const token = authorization.replace(/^bearer\s+/i, '').trim()
  const actor = await actorFromBearer(authorization).catch(() => unauthorized(event, true))
  const toolsets = parseToolsets(getQuery(event).toolsets as string | undefined) // 400 validation_error if unknown

  const mcp: McpContext = {
    actor, token, toolsets,
    fetch: (path, init) => useNitroApp().localFetch(path, init),
  }
  const response = await handler.fetch(toWebRequest(event), {
    authInfo: { token, clientId: actor.userId, scopes: [actor.scope ?? 'read'], extra: { mcp } },
  })
  return sendWebResponse(event, response)
})
