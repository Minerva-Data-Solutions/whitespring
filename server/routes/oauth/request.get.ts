// What the consent page shows (browser session only): who asks, where the browser goes back, what access.
import { requireActor } from '../../services/access/actor'
import { validateAuthorize } from '../../services/oauth'
import { authorizeParams, oauthError } from '../../utils/oauth-http'

export default defineEventHandler(async (event) => {
  try {
    const actor = await requireActor(event)
    if (actor.tokenId || actor.role === 'client') throw createError({ statusCode: 403, data: { code: 'forbidden' } })
    const r = await validateAuthorize(authorizeParams(getQuery(event)))
    setHeader(event, 'Cache-Control', 'no-store')
    return {
      clientName: r.client.clientName, clientId: r.client.clientId, clientHost: new URL(r.client.clientId).host,
      redirectHost: r.redirectHost, loopback: r.loopback, native: r.native, official: r.official, requestedScope: r.requestedScope,
    }
  }
  catch (err) { return oauthError(event, err) }
})
