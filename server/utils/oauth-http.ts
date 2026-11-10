// Shared bits of the /oauth endpoints (agents-actius 06).
import type { H3Event } from 'h3'
import { OAuthError, type AuthorizeParams } from '../services/oauth'

export const AUTHORIZE_KEYS = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'resource', 'scope', 'state'] as const

export function authorizeParams(src: Record<string, unknown>): AuthorizeParams {
  return Object.fromEntries(AUTHORIZE_KEYS.map(k => [k, typeof src[k] === 'string' ? src[k] : undefined])) as AuthorizeParams
}

/** RFC 6749 error body; never cached. Unknown failures become `server_error` without details. */
export function oauthError(event: H3Event, err: unknown) {
  setHeaders(event, { 'Cache-Control': 'no-store', Pragma: 'no-cache' })
  if (err instanceof OAuthError) {
    setResponseStatus(event, err.status)
    return { error: err.error, error_description: err.description }
  }
  const status = (err as { statusCode?: number }).statusCode
  if (status === 404) throw err
  console.error('[oauth] request failed', (err as { code?: string }).code ?? (err as Error).name)
  setResponseStatus(event, status && status < 500 ? status : 500)
  return { error: status === 401 || status === 403 ? 'access_denied' : 'server_error' }
}
