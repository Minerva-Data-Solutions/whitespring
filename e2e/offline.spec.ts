// installable-app OR-4: the service worker and the «Sense connexió» page, on the production build. The `offline`
// projects talk to a second copy of the server with PWA_WORKER=all (playwright.config.ts); the last test goes to the
// main server, whose default (`push`) registers no worker by itself. The worker keeps one thing on the device — the
// offline page — and answers page loads only.
import { expect, test, type Page } from '@playwright/test'

const MAIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 38400}`
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
/** The worker is registered after load, when the browser is idle: wait until it controls the page. */
const controlled = (page: Page) => page.waitForFunction(() => !!navigator.serviceWorker.controller)
/** Everything the worker keeps on the device: cache name → paths. */
const kept = (page: Page) => page.evaluate(async () => {
  const out: Record<string, string[]> = {}
  for (const name of await caches.keys()) out[name] = (await (await caches.open(name)).keys()).map(r => new URL(r.url).pathname)
  return out
})

test('PWA_WORKER=all: the worker registers after load and keeps only the offline page, whatever is visited', async ({ page }) => {
  await page.goto('/today')
  await hydrated(page)
  await controlled(page)
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.scope)).toBe(`${new URL(page.url()).origin}/`)
  expect(await kept(page)).toEqual({ 'ws-offline-v1': ['/offline'] })
  // Pages rendered for this person, their data and build files go by: none of it stays.
  await page.goto('/tasks')
  await page.goto('/planning')
  await page.waitForLoadState('networkidle')
  expect((await page.evaluate(() => fetch('/api/v1/me').then(r => r.status)))).toBe(200)
  expect(await kept(page)).toEqual({ 'ws-offline-v1': ['/offline'] })
})

test('a page load without network shows «Sense connexió» at the address that was asked for, and recovers by itself', async ({ page, context }) => {
  await page.goto('/today')
  await hydrated(page)
  await controlled(page)

  await context.setOffline(true)
  await page.goto('/tasks')
  await expect(page.getByRole('heading', { name: 'Sense connexió', level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page).toHaveTitle(/Sense connexió/)
  // Nothing of the person or the app's data on it, and it needs nothing from the network.
  await expect(page.locator('body')).not.toContainText('Admin E2E')
  expect(await page.evaluate(() => document.querySelectorAll('script[src], link[href], img').length)).toBe(0)
  // Only page loads are answered: a request for data fails as it would without a worker.
  expect(await page.evaluate(() => fetch('/api/v1/me').then(() => 'answered', () => 'failed'))).toBe('failed')

  // «Torna-ho a provar» with the network still gone: the same page again.
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('heading', { name: 'Sense connexió', level: 1 })).toBeVisible()

  // The network returns: the page that was asked for loads without touching anything.
  await context.setOffline(false)
  await expect(page.getByRole('heading', { name: 'Tasques', level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/tasks$/)
})

test('the offline page is reachable with the keyboard and follows the device\'s light or dark', async ({ page, context }) => {
  await page.goto('/today')
  await hydrated(page)
  await controlled(page)
  await context.setOffline(true)
  await page.goto('/time')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Torna-ho a provar' })).toBeFocused()
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await bg()).toBe('rgb(251, 248, 242)')
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await bg()).toBe('rgb(36, 33, 30)')
  // At phone width nothing is cut off sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await context.setOffline(false)
})

test('the default (PWA_WORKER=push): loading the app registers nothing, and a worker without a push subscription is removed', async ({ page }) => {
  await page.goto(`${MAIN}/today`)
  await hydrated(page)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500) // past the idle moment in which `all` would have registered it
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))).toBe(false)
  expect(await kept(page)).toEqual({})

  // A worker left behind (the mode was `all` before, or push was turned off on this device).
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready })
  expect(await kept(page)).toEqual({ 'ws-offline-v1': ['/offline'] })
  await page.reload()
  await hydrated(page)
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))).toBe(false)
  await expect.poll(() => kept(page)).toEqual({})
})
