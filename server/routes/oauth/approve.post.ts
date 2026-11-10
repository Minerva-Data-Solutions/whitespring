// The person approves or denies (browser session, same-origin only). Answers where to send the browser.
import { requireActor } from '../../services/access/actor'
import { consent } from '../../services/oauth'
import { authorizeParams, oauthError } from '../../utils/oauth-http'

export default defineEventHandler(async (event) => {
  try {
    const site = getHeader(event, 'sec-fetch-site')
    const origin = getHeader(event, 'origin')
    if ((site && site !== 'same-origin') || (origin && origin !== new URL(process.env.APP_URL ?? 'http://localhost:3000').origin)) {
      throw createError({ statusCode: 403, data: { code: 'csrf' } })
    }
    if (getHeader(event, 'authorization')) throw createError({ statusCode: 403, data: { code: 'forbidden' } })
    const actor = await requireActor(event)
    const body = await readBody<Record<string, unknown>>(event)
    const scope = body?.scope === 'write' ? 'write' : 'read'
    setHeader(event, 'Cache-Control', 'no-store')
    return await consent(actor, authorizeParams((body?.params ?? {}) as Record<string, unknown>), { approve: body?.approve === true, scope })
  }
  catch (err) { return oauthError(event, err) }
})
