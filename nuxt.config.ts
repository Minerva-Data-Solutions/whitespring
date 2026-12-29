import tailwindcss from '@tailwindcss/vite'

// Charts (accounting-treasury OR-5a, research accounting 19): `maplibre-gl`, a dependency of Unovis that Whitespring never
// uses, names its worker with `new URL('./maplibre-gl-worker.mjs', import.meta.url)`, and Vite writes that file (485 kB)
// to `_nuxt` before tree-shaking drops the code. Nothing loads it; this drops it from the client build unless a chunk
// names it.
const dropOrphanMaplibreWorker = {
  name: 'drop-orphan-maplibre-worker',
  apply: 'build' as const,
  generateBundle(_: unknown, bundle: Record<string, { type: string, code?: string }>) {
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type !== 'asset' || !/maplibre-gl-worker/.test(name)) continue
      const base = name.split('/').pop()!
      if (!Object.values(bundle).some(c => c.type === 'chunk' && c.code?.includes(base))) delete bundle[name]
    }
  },
}

export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  devtools: { enabled: false },
  telemetry: false,
  ssr: true,
  modules: ['@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss(), dropOrphanMaplibreWorker] },
  typescript: { strict: true },
  i18n: {
    defaultLocale: 'ca',
    strategy: 'no_prefix',
    // English holds only the landing's texts (`/en`, v0.43.0): the app stays in Catalan, so nothing picks a locale
    // from the browser; the landing asks for English messages explicitly.
    locales: [{ code: 'ca', name: 'Català', file: 'ca.json' }, { code: 'en', name: 'English', file: 'en.json' }],
    detectBrowserLanguage: false,
  },
  // The app reads its API with `useRead` (app/composables/useRead.ts): like `useFetch`, each call gets its key here.
  optimization: { keyedComposables: [{ name: 'useRead', source: '~/composables/useRead', argumentLength: 3 }] },
  runtimeConfig: {
    // Public source repository shown on the landing (owner/name). Empty hides the GitHub button. Env: NUXT_PUBLIC_GITHUB_REPO
    // Download page of the Mac app (v0.32.0), shown in Settings → API access and on the landing. Empty hides it.
    // Env: NUXT_PUBLIC_DESKTOP_APP_URL
    public: { githubRepo: '', desktopAppUrl: '' },
  },
  app: {
    head: { htmlAttrs: { lang: 'ca' }, meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }] },
  },
  // Nothing reads them in production (Node runs without `--enable-source-maps`) and they cost the build over 1 GB.
  sourcemap: false,
  nitro: {
    // Build-time gzip and brotli copies of the static files (`/_nuxt/**`, `public/`): the server picks one by
    // `Accept-Encoding`, at no runtime cost. Pages and API answers are compressed as they leave (server/plugins/compress.ts).
    compressPublicAssets: true,
    // Nitro types every route path for `$fetch`; past ~190 paths, matching a plain string against all of them exceeds
    // TypeScript's depth. Pages infer what they read (GET); writes name their own types, so paths without a GET are
    // left untyped (any string is still accepted) and keep the count down. So are the routes the UI never fetches
    // (pages, files, health, MCP, public links): only `/api/**` and the OAuth consent's request stay typed (v0.31.0).
    hooks: {
      'types:extend': (types) => {
        const routes = types.routes as Record<string, Record<string, string[]>>
        // `/api/v1/projects/health` (and `/timeline`) would also match `/projects/{id}` in typed fetches (every project read becomes a
        // union): the portfolio names its own type instead (v0.30.0).
        // Files the browser downloads through links (CSV, ICS, ZIP, PDF, uploaded files, logos) are never read with `$fetch`
        // either: untyped too, to keep room under the limit (v0.38.0). The chain views of a project name their own types
        // too (v0.37.0), and so do the client's home, its news, its conversations, the team's preview of them and the client
        // record's portal (v0.48.0), and so does «Coses ben fetes» (v0.49.0).
        const wellDone = (path: string) => /\/(well-done(\/:id)?|private-notes|private-vault)$/.test(path)
        const download = (path: string) => /^\/api\/v1\/(exports\/|.*\.(csv|ics|zip)$|.*\/(pdf|file|logo)$|files\/|asset-files\/|expense-files\/|imports\/csv\/template$)/.test(path)
        const untyped = new Set(['/api/v1/projects/health', '/api/v1/projects/timeline', '/api/v1/projects/:id/origin', '/api/v1/projects/:id/chain', '/api/v1/portal/home', '/api/v1/portal/projects/:id/news', '/api/v1/portal/projects/:id/conversations', '/api/v1/projects/:id/portal/preview', '/api/v1/clients/:id/portal'])
        const fetched = (path: string) => (path.startsWith('/api/') && !untyped.has(path) && !download(path) && !wellDone(path)) || path === '/oauth/request'
        for (const [path, methods] of Object.entries(routes)) if ((!methods.get && !methods.default) || !fetched(path)) delete routes[path]
      },
    },
    routeRules: {
      '/**': {
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'same-origin',
          'X-Frame-Options': 'DENY',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        },
      },
      '/api/**': { headers: { 'Cache-Control': 'no-store' } },
    },
  },
})
