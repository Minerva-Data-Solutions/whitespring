import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  devtools: { enabled: false },
  telemetry: false,
  ssr: true,
  modules: ['@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  typescript: { strict: true },
  i18n: {
    defaultLocale: 'ca',
    strategy: 'no_prefix',
    locales: [{ code: 'ca', name: 'Català', file: 'ca.json' }],
  },
  runtimeConfig: {
    // Public source repository shown on the landing (owner/name). Empty hides the GitHub button. Env: NUXT_PUBLIC_GITHUB_REPO
    public: { githubRepo: '' },
  },
  app: {
    head: { htmlAttrs: { lang: 'ca' }, meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }] },
  },
  nitro: {
    // Build-time gzip and brotli copies of the static files (`/_nuxt/**`, `public/`): the server picks one by
    // `Accept-Encoding`, at no runtime cost. Rendered pages and API responses are not compressed here.
    compressPublicAssets: true,
    // Nitro types every route path for `$fetch`; past ~190 paths, matching a plain string against all of them exceeds
    // TypeScript's depth. Pages infer what they read (GET); writes name their own types, so paths without a GET are
    // left untyped (any string is still accepted) and keep the count down.
    hooks: {
      'types:extend': (types) => {
        const routes = types.routes as Record<string, Record<string, string[]>>
        for (const [path, methods] of Object.entries(routes)) if (!methods.get && !methods.default) delete routes[path]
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
