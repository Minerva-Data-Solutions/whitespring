// Runs first: the product's site (`LANDING_HOSTS`) only serves the landing and sends the rest to the installation;
// `LANDING=off` opens the app at `/`. The rule lives in shared/utils/site.ts.
import { siteRoute } from '../../shared/utils/site'

export default defineEventHandler((event) => {
  const route = siteRoute({ host: getRequestHost(event, { xForwardedHost: true }), path: event.path, method: event.method })
  if (!route) return
  if (route.kind === 'landing') {
    event.context.site = 'product'
    return
  }
  setHeader(event, 'Cache-Control', 'no-store')
  return sendRedirect(event, route.location, route.status)
})
