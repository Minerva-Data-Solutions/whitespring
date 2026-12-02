// installable-app OR-7: push notifications on this device. The `push` projects talk to a third copy of the server with
// VAPID keys and the default PWA_WORKER (`push`), so the worker only exists where a person turned notifications on.
// Nothing reaches a push service: the browser's subscription is a stand-in made here (headless Chromium has no push
// service), the server's queue is still, and «Envia una prova» is answered by the test.
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const MAIN = `http://127.0.0.1:${process.env.E2E_PORT ?? 38400}`
const DEVICES = '/api/v1/me/push-subscriptions'
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path = '/settings?tab=notifications') {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const card = (page: Page) => page.locator('[data-push]')
const state = (page: Page) => card(page).locator('[data-push-state]')
const registered = (page: Page) => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))
/** Tab (or Shift+Tab) until the focused element matches: keyboard only. */
async function tabTo(page: Page, match: (text: string) => boolean, key: 'Tab' | 'Shift+Tab' = 'Tab', max = 150) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key)
    const text = await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim() })
    if (match(text)) return
  }
  throw new Error('focus target not reached with the keyboard')
}
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'

/**
 * The browser's side of a subscription, kept in localStorage so it survives a reload as a real one does: a made-up
 * endpoint at a push service the server knows, with a real P-256 key and a 16-octet secret (the server checks both).
 * Also counts how often the browser's permission question is asked.
 */
const fakePushService = (page: Page) => page.addInitScript(() => {
  const KEY = 'e2e-push-subscription'
  interface Saved { endpoint: string, appKey: string, keys: { p256dh: string, auth: string } }
  const text = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0))
  const read = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
  const view = (saved: Saved | null) => saved && ({
    endpoint: saved.endpoint, expirationTime: null, options: { userVisibleOnly: true, applicationServerKey: bytes(saved.appKey).buffer },
    toJSON: () => ({ endpoint: saved.endpoint, expirationTime: null, keys: saved.keys }),
    unsubscribe: async () => { localStorage.removeItem(KEY); return true },
  })
  const manager = PushManager.prototype as unknown as { getSubscription: () => Promise<unknown>, subscribe: (o: { applicationServerKey: Uint8Array }) => Promise<unknown> }
  manager.getSubscription = async () => view(read())
  manager.subscribe = async (options) => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
    const saved: Saved = {
      endpoint: `https://fcm.googleapis.com/fcm/send/e2e-${crypto.randomUUID()}`,
      appKey: text(new Uint8Array(options.applicationServerKey)),
      keys: { p256dh: text(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), auth: text(crypto.getRandomValues(new Uint8Array(16))) },
    }
    localStorage.setItem(KEY, JSON.stringify(saved))
    return view(saved)
  }
  const w = window as unknown as { __asked: number }
  w.__asked = 0
  const ask = Notification.requestPermission.bind(Notification)
  Notification.requestPermission = () => { w.__asked++; return ask() }
})
const asked = (page: Page) => page.evaluate(() => (window as unknown as { __asked: number }).__asked)
const allow = (context: BrowserContext, page: Page) => context.grantPermissions(['notifications'], { origin: new URL(page.url() === 'about:blank' ? test.info().project.use.baseURL! : page.url()).origin })
/** Every device of the signed-in person, as the API gives them. */
const devices = async (page: Page) => (await (await page.request.get(DEVICES)).json()) as { id: string, label: string | null, current: boolean, endpoint?: string }[]
async function removeAll(page: Page) {
  for (const d of await devices(page)) await page.request.delete(`${DEVICES}/${d.id}`)
}

test.describe('a person of the team', () => {
  test.use({ storageState: 'e2e/.state/member.json' })
  test.afterEach(async ({ page }) => { await removeAll(page) })

  test('turning notifications on asks the browser on that click only, registers this device and the worker; turning them off removes both', async ({ page, context }) => {
    await fakePushService(page)
    await allow(context, page)
    await open(page)
    await expect(card(page).getByRole('heading', { name: 'Notificacions en aquest dispositiu' })).toBeVisible()
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    // The default mode: nothing was registered or asked just by opening the app.
    expect(await registered(page)).toBe(false)
    expect(await asked(page)).toBe(0)
    await expect(card(page).getByText('Encara no tens cap dispositiu amb notificacions.')).toBeVisible()

    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    await expect(state(page).getByText('Activades en aquest dispositiu')).toBeVisible()
    expect(await asked(page)).toBe(1)
    expect(await registered(page)).toBe(true)
    const row = card(page).getByRole('listitem').filter({ hasText: 'Aquest dispositiu' })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Chrome')
    await expect(row).toContainText('encara no se n\'hi ha enviat cap')
    // The server knows the device as this session's, and never says where it is.
    const mine = await devices(page)
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ current: true })
    expect(JSON.stringify(mine)).not.toContain('fcm.googleapis.com')
    expect(Object.keys(mine[0]!).sort()).toEqual(['createdAt', 'current', 'id', 'label', 'lastSuccessAt'])

    // Opening the app again re-sends the same subscription as a refresh (one device, still this one) and keeps the worker.
    const again = page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === DEVICES)
    await page.reload()
    expect((await again).postDataJSON()).toMatchObject({ refresh: true })
    await hydrated(page)
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    expect((await devices(page)).map(d => d.id)).toEqual([mine[0]!.id])
    expect(await registered(page)).toBe(true)

    await card(page).getByRole('button', { name: 'Desactiva-les en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    await expect(card(page).getByText('Encara no tens cap dispositiu amb notificacions.')).toBeVisible()
    expect(await devices(page)).toEqual([])
    // In `push` mode the worker only lives while this device has notifications on.
    await expect.poll(() => registered(page)).toBe(false)
  })

  test('a device removed from the list elsewhere does not come back when its browser opens the app: it says so once and stays off', async ({ page, context }) => {
    await fakePushService(page)
    await allow(context, page)
    await open(page)
    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    // Removed on the server only, as from another browser: this one still holds its subscription.
    await removeAll(page)
    const refused = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === DEVICES)
    await page.reload()
    expect((await refused).status()).toBe(409)
    await hydrated(page)
    await expect(page.getByText('Les notificacions d\'aquest dispositiu s\'han aturat. Les pots tornar a activar a Configuració → Avisos.').first()).toBeVisible()
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    expect(await devices(page)).toEqual([])
    // The browser let go of the subscription and, in `push` mode, of the worker.
    expect(await page.evaluate(() => localStorage.getItem('e2e-push-subscription'))).toBeNull()
    await expect.poll(() => registered(page)).toBe(false)
    // Nothing is sent or said the next time.
    let posts = 0
    page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === DEVICES) posts++ })
    await open(page)
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    await expect(page.getByText('Les notificacions d\'aquest dispositiu s\'han aturat.', { exact: false })).toHaveCount(0)
    expect(posts).toBe(0)
    // Turning it on again is the person's click (permission is still granted).
    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    expect(await devices(page)).toHaveLength(1)
  })

  test('«Envia una prova» says what the push service answered; removing a device asks first', async ({ page, context }) => {
    await fakePushService(page)
    await allow(context, page)
    await open(page)
    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    const row = card(page).getByRole('listitem').filter({ hasText: 'Aquest dispositiu' })
    const name = (await devices(page))[0]!.label!

    // Answered here: a real test would go to Google's push service.
    let answer: { status: string, code: string | null } = { status: 'sent', code: null }
    await page.route(`**${DEVICES}/*/test`, r => r.fulfill({ json: answer }))
    await row.getByRole('button', { name: `Envia una prova a ${name}` }).click()
    await expect(row.getByRole('status')).toHaveText('El servei de notificacions ha acceptat la prova. Hauria d\'arribar al dispositiu en uns segons.')
    answer = { status: 'failed', code: 'http_403' }
    await row.getByRole('button', { name: `Envia una prova a ${name}` }).click()
    await expect(row.getByRole('status')).toHaveText('No s\'ha pogut enviar la prova (http_403).')

    await row.getByRole('button', { name: `Treu ${name}` }).click()
    const ask = page.getByRole('dialog').filter({ hasText: `Vols treure «${name}»?` })
    await ask.getByRole('button', { name: 'Cancel·la', exact: true }).click()
    expect(await devices(page)).toHaveLength(1)
    await row.getByRole('button', { name: `Treu ${name}` }).click()
    await ask.getByRole('button', { name: 'Treu', exact: true }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    await expect(card(page).getByText('Encara no tens cap dispositiu amb notificacions.')).toBeVisible()
    expect(await devices(page)).toEqual([])
    await expect.poll(() => registered(page)).toBe(false)
  })

  test('each kind has its own push switch next to the email one, saved on the spot', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { name: 'Avisos per correu i al dispositiu' })).toBeVisible()
    const email = page.getByRole('checkbox', { name: 'Per correu: Tasca assignada' })
    const push = page.getByRole('checkbox', { name: 'Notificació push: Tasca assignada' })
    // The kinds that ask for action come on; the rest are off until the person says otherwise.
    await expect(push).toBeChecked()
    await expect(page.getByRole('checkbox', { name: 'Notificació push: Venciments propers (resum diari)' })).not.toBeChecked()
    const emailBefore = await email.isChecked()
    const prefs = async () => (await (await page.request.get('/api/v1/me/notification-preferences')).json() as { kind: string, email: boolean, push: boolean }[]).find(p => p.kind === 'task_assigned')!

    await push.focus()
    await page.keyboard.press('Space')
    await expect(push).not.toBeChecked()
    await expect(push).toHaveAttribute('aria-busy', 'false')
    expect(await prefs()).toMatchObject({ push: false, email: emailBefore }) // the other switch is left as it was
    await page.reload()
    await hydrated(page)
    await expect(push).not.toBeChecked()

    await push.click()
    await expect(push).toBeChecked()
    await expect(push).toHaveAttribute('aria-busy', 'false')
    expect(await prefs()).toMatchObject({ push: true, email: emailBefore })
    // At 375 px the two switches fit beside the text.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  })

  test('why it cannot be turned on is said in words: blocked, declined, an iPhone in a tab, an installation without push', async ({ page, context, browser }) => {
    // Blocked in the browser: how to allow it again, and no button that would do nothing.
    await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'denied' }))
    await open(page)
    await expect(state(page)).toHaveAttribute('data-push-state', 'denied')
    await expect(state(page).getByText('Les notificacions estan blocades')).toBeVisible()
    await expect(state(page)).toContainText('Permet-les des de la icona que hi ha al costat de l\'adreça')
    await expect(card(page).getByRole('button', { name: /Activa/ })).toHaveCount(0)
    await page.close()

    // The permission question closed without an answer: nothing is registered and the app says so.
    const declined = await context.newPage()
    await fakePushService(declined)
    await declined.addInitScript(() => { Notification.requestPermission = async () => 'default' })
    await open(declined)
    await card(declined).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(declined.getByText('No has donat permís: les notificacions continuen desactivades.').first()).toBeVisible()
    await expect(state(declined)).toHaveAttribute('data-push-state', 'off')
    expect(await registered(declined)).toBe(false)
    expect(await devices(declined)).toEqual([])
    await declined.close()

    // An iPhone in a browser tab has no Push API: the way is to install the app, with the steps one click away.
    const phone = await context.newPage()
    await phone.addInitScript((ua) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => ua })
      delete (window as unknown as { PushManager?: unknown }).PushManager
    }, IPHONE)
    await open(phone)
    await expect(state(phone)).toHaveAttribute('data-push-state', 'ios_install')
    await expect(state(phone).getByText('Primer cal instal·lar l\'app')).toBeVisible()
    await state(phone).getByRole('button', { name: 'Com instal·lar l\'app' }).click()
    await expect(phone.getByRole('dialog', { name: 'Instal·la l\'app' }).getByText('Tria «Afegeix a la pantalla d\'inici».')).toBeVisible()
    await phone.close()

    // An installation without VAPID keys (the main e2e server): said once; no devices, no push switches.
    const plain = await (await browser.newContext({ storageState: 'e2e/.state/member.json' })).newPage()
    await open(plain, `${MAIN}/settings?tab=notifications`)
    await expect(state(plain)).toHaveAttribute('data-push-state', 'not_configured')
    await expect(state(plain).getByText('No estan configurades')).toBeVisible()
    await expect(card(plain).getByText('Els meus dispositius')).toHaveCount(0)
    await expect(plain.getByRole('heading', { name: 'Avisos per correu', exact: true })).toBeVisible()
    await expect(plain.getByRole('checkbox', { name: /^Notificació push/ })).toHaveCount(0)
    await plain.context().close()
  })

  test('signing out makes this browser stop receiving', async ({ browser }) => {
    // Its own sign-in: signing out ends the session, and the shared one must stay for the other tests.
    const creds = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { member: { email: string, password: string } }
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.66' } })
    const page = await context.newPage()
    await fakePushService(page)
    await page.goto('/login')
    await context.grantPermissions(['notifications'], { origin: new URL(page.url()).origin })
    await page.getByLabel('Correu', { exact: true }).fill(creds.member.email)
    await page.getByLabel('Contrasenya', { exact: true }).fill(creds.member.password)
    await page.getByRole('button', { name: 'Entra', exact: true }).click()
    await page.waitForURL(/\/today/)
    await open(page)
    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    expect((await devices(page)).filter(d => d.current)).toHaveLength(1)

    if ((page.viewportSize()?.width ?? 1280) < 1024) await page.getByRole('button', { name: /^Més/ }).click()
    await page.getByRole('button', { name: 'Tanca la sessió' }).click()
    await page.waitForURL(/\/login/)
    // The browser has no subscription left and, in `push` mode, no worker.
    expect(await page.evaluate(() => localStorage.getItem('e2e-push-subscription'))).toBeNull()
    await expect.poll(() => registered(page)).toBe(false)
    await context.close()
  })

  // OR-8 (A19): the whole path without a pointer, with a visible focus that is never dropped.
  test('keyboard only: turn notifications on, try the device, change one kind and turn them off', async ({ page, context }) => {
    await fakePushService(page)
    await allow(context, page)
    await open(page)
    await tabTo(page, t => t === 'Activa les notificacions en aquest dispositiu')
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    // The same button now turns them off, and it kept the focus.
    await expect(card(page).getByRole('button', { name: 'Desactiva-les en aquest dispositiu' })).toBeFocused()

    await page.route(`**${DEVICES}/*/test`, r => r.fulfill({ json: { status: 'sent', code: null } }))
    await expect(card(page).getByRole('listitem')).toHaveCount(1) // the list has this device before Tab moves on
    await tabTo(page, t => t.startsWith('Envia una prova a '), 'Tab', 10)
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(card(page).getByRole('listitem').getByRole('status')).toContainText('El servei de notificacions ha acceptat la prova.')

    const push = page.getByRole('checkbox', { name: 'Notificació push: Tasca assignada' })
    const before = await push.isChecked()
    await tabTo(page, t => t === 'Notificació push: Tasca assignada')
    await expect(push).toBeFocused()
    await expectVisibleFocus(page)
    await page.keyboard.press('Space')
    await expect(push).toBeChecked({ checked: !before })
    await expect(push).toHaveAttribute('aria-busy', 'false')
    await expect(push).toBeFocused()
    await page.keyboard.press('Space')
    await expect(push).toBeChecked({ checked: before })
    await expect(push).toHaveAttribute('aria-busy', 'false')

    await tabTo(page, t => t === 'Desactiva-les en aquest dispositiu', 'Shift+Tab')
    await page.keyboard.press('Enter')
    await expect(state(page)).toHaveAttribute('data-push-state', 'off')
    await expect(card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' })).toBeFocused()
    await expect(card(page).getByText('Encara no tens cap dispositiu amb notificacions.')).toBeVisible()
  })

  test('with notifications on, the card has no accessibility violation in light or dark', async ({ page, context }) => {
    await fakePushService(page)
    await allow(context, page)
    await open(page)
    await card(page).getByRole('button', { name: 'Activa les notificacions en aquest dispositiu' }).click()
    await expect(state(page)).toHaveAttribute('data-push-state', 'on')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await page.waitForTimeout(300)
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
      expect(r.violations.map(v => `${colorScheme} ${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
    }
  })
})

test.describe('the service worker', () => {
  // Against the server that registers the worker everywhere (PWA_WORKER=all, same ports rule as playwright.config.ts):
  // on the push server (mode `push`) the app's own load-time check removes a worker that has no subscription, which
  // raced with the registration this test makes by hand.
  const workerPort = Number(process.env.E2E_WORKER_PORT ?? Number(process.env.E2E_PORT ?? 38400) + 1)
  test.use({ storageState: 'e2e/.state/member.json', baseURL: `http://127.0.0.1:${workerPort}` })

  test('shows what the server sends — even what it cannot read — and a tap brings the open window to the page without reloading it', async ({ page, context }) => {
    await page.goto('/today')
    await hydrated(page)
    const origin = new URL(page.url()).origin
    await context.grantPermissions(['notifications'], { origin })
    await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready })
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const worker = context.serviceWorkers().find(w => w.url() === `${origin}/sw.js`) ?? await context.waitForEvent('serviceworker')
    // The badge cannot be read back from the system: note what the worker asks for.
    await worker.evaluate(() => {
      const nav = self.navigator as unknown as { setAppBadge: (n: number) => Promise<void>, clearAppBadge: () => Promise<void> }
      nav.setAppBadge = async (n) => { (self as unknown as { __badge: number }).__badge = n }
      nav.clearAppBadge = async () => { (self as unknown as { __badge: number }).__badge = 0 }
    })

    // A push delivered as the browser would (DevTools protocol), with exactly what `pushPayload` builds on the server.
    const cdp = await context.newCDPSession(page)
    const registrationId = await new Promise<string>((resolve) => {
      cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { const mine = e.registrations.find(r => r.scopeURL === `${origin}/`); if (mine) resolve(mine.registrationId) })
      void cdp.send('ServiceWorker.enable')
    })
    const deliver = (data: string) => cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data })
    const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => ({ title: n.title, tag: n.tag, navigate: (n.data as { navigate: string }).navigate })).sort((a, b) => a.tag.localeCompare(b.tag)))

    await deliver(JSON.stringify({ web_push: 8030, notification: { title: 'T\'han assignat la tasca «Logo»', navigate: `${origin}/time`, tag: 'task_assigned:task:1', lang: 'ca', app_badge: '3' }, app_badge: '3' }))
    await expect.poll(shown).toEqual([{ title: 'T\'han assignat la tasca «Logo»', tag: 'task_assigned:task:1', navigate: `${origin}/time` }])
    expect(await worker.evaluate(() => (self as unknown as { __badge: number }).__badge)).toBe(3)

    // Not our JSON, and an address that is not this installation's: still shown (a silent push costs the
    // subscription), with the host as the title and the app's start as where a tap goes.
    await deliver('not json')
    await deliver(JSON.stringify({ web_push: 8030, notification: { title: 'Fora', navigate: 'https://example.org/somewhere', tag: 'elsewhere' } }))
    await expect.poll(shown).toEqual([
      { title: new URL(origin).host, tag: '', navigate: `${origin}/` },
      { title: 'Fora', tag: 'elsewhere', navigate: `${origin}/` },
      { title: 'T\'han assignat la tasca «Logo»', tag: 'task_assigned:task:1', navigate: `${origin}/time` },
    ])

    // The tap: the notification closes and the window that is already open goes to the page, in the app.
    await page.evaluate(() => { (window as unknown as { __same: boolean }).__same = true })
    await worker.evaluate(async () => {
      const sw = self as unknown as ServiceWorkerGlobalScope
      const [n] = await sw.registration.getNotifications({ tag: 'task_assigned:task:1' })
      sw.dispatchEvent(new NotificationEvent('notificationclick', { notification: n! }))
    })
    await expect(page).toHaveURL(/\/time$/)
    await expect(page.getByRole('heading', { name: 'Temps', level: 1 })).toBeVisible()
    expect(await page.evaluate(() => (window as unknown as { __same?: boolean }).__same)).toBe(true) // not reloaded
    await expect.poll(async () => (await shown()).map(n => n.tag)).toEqual(['', 'elsewhere'])

    // Leave the browser as it was.
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      for (const n of await reg?.getNotifications() ?? []) n.close()
      await reg?.unregister()
    })
  })
})

test.describe('a client user', () => {
  test.use({ storageState: 'e2e/.state/client.json' })

  test('has no push anywhere: the portal\'s notices only offer email', async ({ page }) => {
    await open(page, '/portal/notifications')
    await expect(page.getByRole('heading', { name: 'Avisos per correu', exact: true })).toBeVisible()
    await expect(page.locator('[data-push]')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /^Notificació push/ })).toHaveCount(0)
    expect((await page.request.get('/api/v1/push/config')).status()).toBe(403)
    expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()))).toBe(false)
  })
})
