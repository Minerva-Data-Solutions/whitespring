import { feedIcs } from '../../services/calendar'

// Public subscription feed: /feeds/<token>.ics. No cookie; the token is the credential.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'feed', 120, 60 * 60 * 1000)
  const file = getRouterParam(event, 'file') ?? ''
  if (!file.endsWith('.ics')) throw createError({ statusCode: 404 })
  const body = await feedIcs(file.slice(0, -4))
  setHeader(event, 'Content-Type', 'text/calendar; charset=utf-8')
  setHeader(event, 'Cache-Control', 'private, max-age=300')
  return body
})
