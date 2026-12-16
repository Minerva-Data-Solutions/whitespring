// v0.28.1: the installation's address and the product's site (shared/utils/site.ts).
import { describe, expect, it } from 'vitest'
import { landingHosts, siteRoute } from '../shared/utils/site'

const env = { APP_URL: 'https://ops.example.com', LANDING: 'off', LANDING_HOSTS: 'Example.com, ops.example.com' }
const get = (host: string, path: string, method = 'GET') => siteRoute({ host, path, method }, env)

describe('site routing (v0.28.1)', () => {
  it('the product site serves the landing and its files, and sends everything else to the installation', () => {
    expect(landingHosts(env)).toEqual(['example.com']) // the installation's own host never counts as the product site
    // Nor does localhost: the server's own internal requests (page rendering, assistant tool calls) carry that name.
    expect(landingHosts({ ...env, LANDING_HOSTS: 'localhost,example.com' })).toEqual(['example.com'])
    expect(siteRoute({ host: 'localhost', path: '/api/v1/today', method: 'GET' }, { ...env, LANDING_HOSTS: 'localhost' })).toBeNull()
    for (const p of ['/', '/en', '/_nuxt/entry.js', '/_i18n/abc/ca/messages.json', '/_i18n/abc/en/messages.json', '/landing/app.png', '/icons/icon-192.png', '/api/v1/public/github', '/api/v1/settings/public'])
      expect(get('example.com', p)).toEqual({ kind: 'landing' })
    expect(get('EXAMPLE.com:443', '/')).toEqual({ kind: 'landing' }) // case and port do not matter
    expect(get('example.com', '/today')).toEqual({ kind: 'redirect', location: 'https://ops.example.com/today', status: 301 })
    // Links already given out keep working, query included.
    expect(get('example.com', '/d/abc?download=1')).toEqual({ kind: 'redirect', location: 'https://ops.example.com/d/abc?download=1', status: 301 })
    expect(get('example.com', '/feeds/tok.ics')).toMatchObject({ location: 'https://ops.example.com/feeds/tok.ics' })
    // A write keeps its method (308), and the API is never served from the product site.
    expect(get('example.com', '/mcp', 'POST')).toEqual({ kind: 'redirect', location: 'https://ops.example.com/mcp', status: 308 })
    expect(get('example.com', '/api/v1/me')).toMatchObject({ kind: 'redirect' })
    expect(get('example.com', '/manifest.webmanifest')).toMatchObject({ kind: 'redirect' }) // the product site is not the app
  })

  it('the installation opens the app at / with LANDING=off, and shows the landing otherwise', () => {
    expect(get('ops.example.com', '/')).toEqual({ kind: 'redirect', location: '/today', status: 302 })
    expect(get('ops.example.com', '/en')).toEqual({ kind: 'redirect', location: '/today', status: 302 }) // v0.43.0: the English landing too
    expect(get('ops.example.com', '/today')).toBeNull()
    expect(get('10.0.0.5:3000', '/')).toMatchObject({ location: '/today' }) // any other address is the installation
    expect(siteRoute({ host: 'ops.example.com', path: '/', method: 'GET' }, { APP_URL: 'https://ops.example.com' })).toBeNull()
    expect(siteRoute({ host: 'example.com', path: '/today', method: 'GET' }, { APP_URL: 'https://ops.example.com' })).toBeNull() // no LANDING_HOSTS: nothing changes
  })
})
