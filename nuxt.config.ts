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
  app: {
    head: { htmlAttrs: { lang: 'ca' }, meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }] },
  },
  nitro: {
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
