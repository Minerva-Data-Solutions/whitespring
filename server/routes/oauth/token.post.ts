// Token endpoint (public clients, form-encoded): authorization_code with PKCE, and refresh_token with rotation.
import { tokenRequest } from '../../services/oauth'
import { oauthError } from '../../utils/oauth-http'

export default defineEventHandler(async (event) => {
  try {
    const form = await readBody<Record<string, string | undefined>>(event)
    const tokens = await tokenRequest(form ?? {})
    setHeaders(event, { 'Cache-Control': 'no-store', Pragma: 'no-cache' })
    return tokens
  }
  catch (err) { return oauthError(event, err) }
})
