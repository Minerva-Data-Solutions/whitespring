// OAuth discovery (agents-actius 06). With MCP_OAUTH=on: protected resource metadata (RFC 9728, at the root and at
// the /mcp suffix; at /api/v1 for the Mac app, v0.32.0) and authorization server metadata (RFC 8414). Off (default),
// or for OpenID discovery: a plain 404, never a redirect to the sign-in page, so MCP clients do not start an OAuth flow
// that does not exist.
import { authorizationServerMetadata, oauthEnabled, protectedResourceMetadata } from '../services/oauth'

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0]!
  if (!path.startsWith('/.well-known/oauth-') && !path.startsWith('/.well-known/openid-configuration')) return
  if (oauthEnabled()) {
    setHeader(event, 'Cache-Control', 'public, max-age=300')
    if (path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/mcp') return protectedResourceMetadata()
    if (path === '/.well-known/oauth-protected-resource/api/v1') return protectedResourceMetadata('api')
    if (path === '/.well-known/oauth-authorization-server') return authorizationServerMetadata()
  }
  throw createError({ statusCode: 404, statusMessage: 'not_found', data: { code: 'not_found' } })
})
