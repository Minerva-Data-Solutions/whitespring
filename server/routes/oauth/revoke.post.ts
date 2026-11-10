// Revocation endpoint (RFC 7009): always 200.
import { revokeRequest } from '../../services/oauth'
import { oauthError } from '../../utils/oauth-http'

export default defineEventHandler(async (event) => {
  try {
    await revokeRequest((await readBody<Record<string, string | undefined>>(event)) ?? {})
    setHeader(event, 'Cache-Control', 'no-store')
    return {}
  }
  catch (err) { return oauthError(event, err) }
})
