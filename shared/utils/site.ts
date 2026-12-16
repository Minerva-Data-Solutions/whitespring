// Which address answers what (v0.28.1, owner decision 2026-12-04). One server can answer to two kinds of address:
//   - the installation itself, `APP_URL` (and any address not listed below: an IP, localhost in development);
//   - the product's own site, `LANDING_HOSTS`: there `/` shows Whitespring's landing and every other path is sent to
//     the installation, so links already given out (portal, documents, calendar feeds) keep working.
// `LANDING=off` makes `/` of the installation open the app instead of the landing.

export type SiteRoute
  = | { kind: 'landing' }
    | { kind: 'redirect', location: string, status: 301 | 302 | 308 }
    | null

/** `APP_URL`, `LANDING` and `LANDING_HOSTS` (the process environment by default). */
type Env = Record<string, string | undefined>

/** What the product's site serves itself: the landing, its build files and pictures, and the two public reads it makes. */
const LANDING_PATHS = new Set(['/', '/en', '/favicon.ico', '/robots.txt', '/api/v1/public/github', '/api/v1/settings/public'])
const LANDING_PREFIXES = ['/_nuxt/', '/_i18n/', '/landing/', '/icons/']

const hostname = (host: string) => host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')

/**
 * The product site's host names. The installation's own host never counts as one, and neither does `localhost`: the
 * server's own internal requests (rendering a page, the assistant's tool calls) arrive with that name.
 */
export function landingHosts(env: Env = process.env) {
  const app = env.APP_URL ? hostname(new URL(env.APP_URL).host) : null
  return (env.LANDING_HOSTS ?? '').split(',').map(hostname).filter(h => h && h !== app && h !== 'localhost')
}

/** Whether `/` (and `/en`, v0.43.0) of the installation shows the landing (default) or opens the app. */
export const landingOnApp = (env: Env = process.env) => env.LANDING?.trim().toLowerCase() !== 'off'

/**
 * What to do with one request before anything else: serve the product's landing, send it elsewhere, or carry on
 * (null). `path` is the request path with its query.
 */
export function siteRoute(req: { host: string, path: string, method: string }, env: Env = process.env): SiteRoute {
  const pathname = req.path.split('?')[0] || '/'
  if (landingHosts(env).includes(hostname(req.host))) {
    if (LANDING_PATHS.has(pathname) || LANDING_PREFIXES.some(p => pathname.startsWith(p))) return { kind: 'landing' }
    const origin = new URL(env.APP_URL ?? 'http://localhost:3000').origin
    // 308 keeps the method and body (a POST stays a POST); 301 is what search engines and calendar apps know best.
    return { kind: 'redirect', location: `${origin}${req.path}`, status: ['GET', 'HEAD'].includes(req.method) ? 301 : 308 }
  }
  if ((pathname === '/' || pathname === '/en') && !landingOnApp(env) && ['GET', 'HEAD'].includes(req.method)) return { kind: 'redirect', location: '/today', status: 302 }
  return null
}
