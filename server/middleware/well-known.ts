// No OAuth authorization server yet (agents-mcp ticket 02): OAuth discovery must answer a plain 404, never a redirect
// to the sign-in page, so MCP clients do not start an OAuth flow that does not exist.
export default defineEventHandler((event) => {
  if (event.path.startsWith('/.well-known/oauth-') || event.path.startsWith('/.well-known/openid-configuration')) {
    throw createError({ statusCode: 404, statusMessage: 'not_found', data: { code: 'not_found' } })
  }
})
