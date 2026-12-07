// The Mac app's client metadata document (desktop-app 03): every installation serves its own, at the app's client_id,
// so signing in needs no outside service. The server resolves it in memory (services/oauth.ts) and never fetches it.
import { desktopClientDocument, oauthEnabled } from '../../../services/oauth'

export default defineEventHandler((event) => {
  if (!oauthEnabled()) throw createError({ statusCode: 404, statusMessage: 'not_found', data: { code: 'not_found' } })
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  return desktopClientDocument()
})
