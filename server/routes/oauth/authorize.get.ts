// Authorization endpoint: validate, then hand over to the consent page (browser session). A bad client or redirect
// URI is answered here and never redirected; other errors go back to the client's redirect URI.
import { OAuthError, redirectWith, validateAuthorize } from '../../services/oauth'
import { authorizeParams, oauthError } from '../../utils/oauth-http'

export default defineEventHandler(async (event) => {
  const params = authorizeParams(getQuery(event))
  try {
    await validateAuthorize(params)
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null) as [string, string][]).toString()
    return sendRedirect(event, `/oauth/consent?${qs}`, 302)
  }
  catch (err) {
    if (err instanceof OAuthError && err.redirect) return sendRedirect(event, redirectWith(params.redirect_uri!, { error: err.error, error_description: err.description, state: params.state }), 302)
    return oauthError(event, err)
  }
})
