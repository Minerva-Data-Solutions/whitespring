// CSRF for our own cookie-authenticated mutations: browsers send Origin / Sec-Fetch-Site; cross-site writes are refused.
// Better Auth protects /api/auth itself. Bearer-token requests are exempt (no ambient credentials).
export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/v1/') || ['GET', 'HEAD', 'OPTIONS'].includes(event.method)) return
  // API-token requests are not ambient credentials, so they cannot be forged cross-site; requireActor never falls back
  // to the cookie when a Bearer header is present.
  if (/^bearer\s/i.test(getHeader(event, 'authorization') ?? '')) return
  const site = getHeader(event, 'sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') throw createError({ statusCode: 403, statusMessage: 'csrf', data: { code: 'csrf' } })
  const origin = getHeader(event, 'origin')
  const allowed = new URL(process.env.APP_URL ?? 'http://localhost:3000').origin
  if (origin && origin !== allowed) throw createError({ statusCode: 403, statusMessage: 'csrf', data: { code: 'csrf' } })
})
