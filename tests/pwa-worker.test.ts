// installable-app OR-4: where the service worker is registered (`PWA_WORKER`), and the «Sense connexió» page it keeps.
import { beforeAll, describe, expect, it } from 'vitest'
import { PWA_WORKER_DEFAULT, pwaWorkerMode, workerAction } from '../shared/utils/pwa-worker'
import { offlinePage } from '../server/services/offline-page'
import { getPublicSettings, updateSettings } from '../server/services/settings'
import { makeUser, resetDb } from './helpers'

describe('PWA_WORKER (installable-app OR-4)', () => {
  it('is all, push or off; anything else is the prudent default', () => {
    expect(PWA_WORKER_DEFAULT).toBe('push')
    expect(pwaWorkerMode('all')).toBe('all')
    expect(pwaWorkerMode(' OFF ')).toBe('off')
    expect(pwaWorkerMode('push')).toBe('push')
    expect(pwaWorkerMode(undefined)).toBe('push')
    expect(pwaWorkerMode('')).toBe('push')
    expect(pwaWorkerMode('everywhere')).toBe('push')
  })

  it('never registers in development, and removes a worker left from a production build', () => {
    expect(workerAction('all', { dev: true, registered: false, subscribed: false })).toBe('none')
    expect(workerAction('all', { dev: true, registered: true, subscribed: true })).toBe('unregister')
  })

  it('all: every browser registers it', () => {
    expect(workerAction('all', { dev: false, registered: false, subscribed: false })).toBe('register')
    expect(workerAction('all', { dev: false, registered: true, subscribed: false })).toBe('register') // idempotent: checks for a newer worker
  })

  it('push: loading the app registers nothing; a worker stays only while the device has a push subscription', () => {
    expect(workerAction('push', { dev: false, registered: false, subscribed: false })).toBe('none')
    expect(workerAction('push', { dev: false, registered: true, subscribed: true })).toBe('none')
    expect(workerAction('push', { dev: false, registered: true, subscribed: false })).toBe('unregister')
  })

  it('off: nowhere, and an existing worker is removed', () => {
    expect(workerAction('off', { dev: false, registered: false, subscribed: false })).toBe('none')
    expect(workerAction('off', { dev: false, registered: true, subscribed: true })).toBe('unregister')
  })
})

describe('the browser learns the mode and the offline page stands alone', () => {
  beforeAll(async () => { await resetDb() })

  it('settings/public says the mode of the installation, from the environment', async () => {
    const before = process.env.PWA_WORKER
    try {
      delete process.env.PWA_WORKER
      expect((await getPublicSettings()).pwaWorker).toBe('push')
      process.env.PWA_WORKER = 'all'
      expect((await getPublicSettings()).pwaWorker).toBe('all')
      process.env.PWA_WORKER = 'nonsense'
      expect((await getPublicSettings()).pwaWorker).toBe('push')
    }
    finally {
      if (before === undefined) delete process.env.PWA_WORKER
      else process.env.PWA_WORKER = before
    }
  })

  it('the «Sense connexió» page needs nothing else: no build file, no other address, and only the installation\'s name', async () => {
    const admin = await makeUser('admin', 'Admin')
    await updateSettings(admin, { brandName: 'Estudi <b>Nord</b> & Co' })
    const html = await offlinePage()
    expect(html).toContain('Sense connexió')
    expect(html).toContain('Torna-ho a provar')
    expect(html).toContain('Estudi &lt;b&gt;Nord&lt;/b&gt; &amp; Co') // the name is text, never markup
    expect(html).not.toContain('<b>Nord')
    expect(html).not.toMatch(/\/_nuxt\//)
    expect(html).not.toMatch(/(src|href)=/) // no script, style sheet, image or link to fetch
    expect(html).not.toMatch(/https?:\/\//)
    expect(html).not.toContain('Admin') // nothing about anyone
    expect(html).toContain('prefers-color-scheme: dark')
  })
})
