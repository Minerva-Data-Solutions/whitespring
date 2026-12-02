// The installable app (installable-app OR-1, OR-2): the manifest and icons every browser asks for, «Instal·la l'app»
// with the browser's own install or written steps, and nothing to install once the app runs installed.
// Runs as the admin at desktop width and at 375 px; the portal checks sign in as the client.
import { expect, test, type Locator, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'
const pretend = (page: Page, userAgent: string) => page.addInitScript((ua) => { Object.defineProperty(navigator, 'userAgent', { get: () => ua }) }, userAgent)
/**
 * Chromium cannot be told it runs installed (no emulation of `display-mode`), so this checks the rule itself: in an
 * installed display mode the element is not rendered. The real check is on a device (docs/verification.md).
 */
const hiddenWhenInstalled = (target: Locator) => target.evaluate((el) => {
  const walk = (rules: CSSRule[]): CSSRule[] => rules.flatMap(r => ('cssRules' in r ? [r, ...walk([...(r as CSSGroupingRule).cssRules])] : [r]))
  return walk([...document.styleSheets].flatMap(s => [...s.cssRules])).some(r => r instanceof CSSMediaRule && /display-mode:\s*standalone/.test(r.conditionText)
    && [...r.cssRules].some(x => x instanceof CSSStyleRule && el.matches(x.selectorText) && x.style.display === 'none'))
})
/** Tab until the focused element matches (keyboard only: no pointer, no script focus). */
async function tabTo(page: Page, match: (el: { tag: string, type: string | null, text: string }) => boolean, max = 150, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key)
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null
      return { tag: a?.tagName ?? '', type: a?.getAttribute('type') ?? null, text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim() }
    })
    if (match(el)) return
  }
  throw new Error('focus target not reached with Tab')
}
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
const entry = (page: Page) => page.getByRole('button', { name: 'Instal·la l\'app', exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Instal·la l\'app' })
/** The entry lives at the foot of the menu; on a phone the menu is behind «Més». */
async function openMenu(page: Page) {
  await page.goto('/today')
  await ready(page)
  if (phone(page)) await page.getByRole('button', { name: /^Més/ }).click()
}

test('every page links one public manifest, the icon and the window colours', async ({ page, playwright, baseURL }) => {
  await page.goto('/login')
  await ready(page) // after hydration: each tag once, not once from the server and once from the browser
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  const icon = await page.locator('link[rel="icon"]').getAttribute('href')
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute('content', '#fbf8f2')
  await expect(page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute('content', '#24211e')
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2)

  // Asked without a session (as the operating system does): same answer, and no cookie set.
  const anonymous = await playwright.request.newContext({ baseURL })
  const res = await anonymous.get('/manifest.webmanifest')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('application/manifest+json')
  expect(res.headers()['set-cookie']).toBeUndefined()
  const manifest = await res.json() as { id: string, start_url: string, scope: string, display: string, name: string, short_name: string, icons: { src: string, sizes: string, purpose: string }[], shortcuts: { name: string, url: string }[] }
  expect(manifest).toMatchObject({ id: '/', start_url: '/today', scope: '/', display: 'standalone' })
  expect(manifest.name).toBeTruthy()
  expect(manifest.shortcuts.map(s => s.name)).toEqual(['Avui', 'Tasques', 'Planificació', 'Temps'])
  expect(manifest.icons.map(i => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable'])
  for (const src of [...manifest.icons.map(i => i.src), touch!, icon!]) {
    const file = await anonymous.get(src)
    expect(file.status(), src).toBe(200)
    expect(file.headers()['content-type'], src).toBe('image/png')
  }
  await anonymous.dispose()
})

test('«Instal·la l\'app» says where to look when the browser offers nothing, and installs when it does', async ({ page }) => {
  await openMenu(page)
  await entry(page).focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page).getByText(/Aquest navegador no ens deixa instal·lar-la des d'aquí/)).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Instal·la', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(entry(page)).toBeFocused()

  // The browser's offer (Chrome, Edge): held until the person asks, then one button.
  await page.evaluate(() => {
    const w = window as unknown as { asked: number }
    w.asked = 0
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { w.asked++ }, userChoice: Promise.resolve({ outcome: 'accepted' }) }))
  })
  await page.keyboard.press('Enter')
  await dialog(page).getByRole('button', { name: 'Instal·la', exact: true }).click()
  await expect(dialog(page)).toBeHidden()
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(1)

  // Once installed there is nothing left to offer.
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(entry(page)).toHaveCount(0)
  await expect(page.getByText('App instal·lada')).toBeVisible()
})

test('on an iPhone the steps are written out', async ({ page }) => {
  await pretend(page, IPHONE)
  await openMenu(page)
  await entry(page).click()
  await expect(dialog(page).getByText('A l\'iPhone o a l\'iPad')).toBeVisible()
  await expect(dialog(page).getByRole('listitem')).toHaveText([/Comparteix/, /Afegeix a la pantalla d'inici/, /Afegeix/])
  await expect(dialog(page).getByText(/et demanarà que iniciïs la sessió/)).toBeVisible()
})

test('in Safari on a Mac the steps point to «Afegeix al Dock»', async ({ page }) => {
  await pretend(page, SAFARI_MAC)
  await openMenu(page)
  await entry(page).click()
  await expect(dialog(page).getByRole('listitem')).toHaveText([/Afegeix al Dock/, /Afegeix/])
})

test('the installed app does not offer to install itself', async ({ page }) => {
  await openMenu(page)
  expect(await hiddenWhenInstalled(entry(page))).toBe(true)
  // The account row next to it stays: only the offer goes.
  expect(await hiddenWhenInstalled(page.getByRole('link', { name: /El meu compte/ }))).toBe(false)
})

test('the administration gives the app its own icon and short name, and can go back to the Whitespring mark', async ({ page, playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({ baseURL })
  const manifest = async () => await (await anonymous.get('/manifest.webmanifest')).json() as { name: string, short_name: string, icons: { src: string }[] }
  const favicon = page.locator('link[rel="icon"]')
  const card = page.getByRole('region', { name: 'Icona de l\'app' })
  await page.goto('/settings?tab=general')
  await ready(page)
  // Start from the Whitespring mark whatever an earlier run left.
  await page.evaluate(() => fetch('/api/v1/settings/app-icon', { method: 'DELETE' }))
  await page.reload()
  await ready(page)
  await expect(card.getByText('Ara es fa servir la marca de Whitespring.')).toBeVisible()
  await expect(favicon).toHaveAttribute('href', '/icons/icon-192.png')

  // The short name goes under the icon.
  const short = page.getByLabel('Nom curt de l\'app')
  await short.fill('Nord')
  await short.press('Enter')
  await expect(page.getByText('Desat', { exact: true }).first()).toBeVisible()
  expect((await manifest()).short_name).toBe('Nord')

  // What is not a square image of 512 px or more is refused, in words, before anything is sent.
  const picker = card.getByLabel('Imatge quadrada')
  await picker.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') })
  await expect(card.getByRole('alert')).toHaveText('Aquest fitxer no és una imatge PNG, JPEG o WebP.')
  await picker.setInputFiles('public/icons/icon-192.png')
  await expect(card.getByRole('alert')).toHaveText(/massa petita/)
  await expect(card.getByRole('button', { name: 'Desa la icona' })).toHaveCount(0)

  // A square image: preview, then save with the keyboard. What is being typed in the form above stays as typed.
  const company = page.getByLabel('Empresa operadora')
  const saved = await company.inputValue()
  await company.fill('Canvi sense desar')
  await picker.setInputFiles('public/icons/maskable-512.png')
  await expect(card.getByText('Vista prèvia: encara no s\'ha desat.')).toBeVisible()
  await expect(card.getByRole('img')).toHaveCount(2)
  await card.getByRole('button', { name: 'Desa la icona' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Icona desada')).toBeVisible()
  await expect(card.getByText('Ara es fa servir la icona que vau pujar.')).toBeVisible()
  await expect(company).toHaveValue('Canvi sense desar')
  await expect(favicon).toHaveAttribute('href', /^\/app-icon\/[0-9a-f]{16}-192\.png$/)
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /^\/app-icon\/[0-9a-f]{16}-180\.png$/)
  const own = (await manifest()).icons.map(i => i.src)
  expect(own).toEqual([expect.stringMatching(/^\/app-icon\/[0-9a-f]{16}-192\.png$/), expect.stringMatching(/-512\.png$/), expect.stringMatching(/-maskable\.png$/)])
  for (const src of own) {
    const file = await anonymous.get(src) // no session: the operating system asks like this
    expect(file.status(), src).toBe(200)
    expect(file.headers()['content-type'], src).toBe('image/png')
    expect(file.headers()['cache-control'], src).toContain('immutable')
  }

  // Back to the Whitespring mark; an address already handed out still answers with an icon.
  await card.getByRole('button', { name: 'Treu la icona' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Treu la icona' }).click()
  await expect(page.getByText('Icona treta')).toBeVisible()
  await expect(card.getByText('Ara es fa servir la marca de Whitespring.')).toBeVisible()
  await expect(company).toHaveValue('Canvi sense desar')
  await company.fill(saved) // the short name below is saved with the whole form
  await expect(favicon).toHaveAttribute('href', '/icons/icon-192.png')
  expect((await manifest()).icons[0]!.src).toBe('/icons/icon-192.png')
  const old = await anonymous.get(own[0]!)
  expect(old.status()).toBe(200)
  expect(old.url()).toContain('/icons/icon-192.png')

  await short.fill('')
  await short.press('Enter')
  await expect.poll(async () => { const m = await manifest(); return m.short_name === m.name }).toBe(true)
  await anonymous.dispose()
})

// OR-8 (A19): the same paths without a pointer, with a visible focus.
test.describe('keyboard only', () => {
  test('«Instal·la l\'app» is reached with Tab, opened with Enter and closed with Escape', async ({ page }) => {
    await page.goto('/today')
    await ready(page)
    // The menu comes after the page's content, and «Avui» grows with the fixture: walk backwards from the end
    // (Shift+Tab), as someone at a keyboard would, instead of through every control of the page.
    if (phone(page)) {
      await tabTo(page, el => /^Més/.test(el.text), 150, 'Shift+Tab')
      await page.keyboard.press('Enter')
      await tabTo(page, el => el.text === 'Instal·la l\'app')
    }
    else await tabTo(page, el => el.text === 'Instal·la l\'app', 150, 'Shift+Tab')
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page).getByText('Aquest navegador no ens deixa instal·lar-la des d\'aquí.', { exact: false })).toBeVisible()
    // Focus is inside the dialog, and Tab stays in it.
    const inside = () => page.evaluate(() => !!document.activeElement?.closest('dialog[open]'))
    expect(await inside()).toBe(true)
    await page.keyboard.press('Tab')
    expect(await inside()).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    // Focus is given back, not dropped: to the entry (on a phone the menu may close with the same key, to «Més»).
    if (phone(page)) expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true)
    else await expect(entry(page)).toBeFocused()
  })

  test('the app icon is chosen, saved and taken away again without a pointer', async ({ page }) => {
    const card = page.getByRole('region', { name: 'Icona de l\'app' })
    await page.goto('/settings?tab=general')
    await ready(page)
    await page.evaluate(() => fetch('/api/v1/settings/app-icon', { method: 'DELETE' }))
    await page.reload()
    await ready(page)

    await tabTo(page, el => el.tag === 'INPUT' && el.type === 'file')
    await expect(card.getByLabel('Imatge quadrada')).toBeFocused()
    await expectVisibleFocus(page)
    // Choosing the file goes through the system's dialog, which Playwright replaces; reaching the field and
    // everything after it is the keyboard.
    await card.getByLabel('Imatge quadrada').setInputFiles('public/icons/maskable-512.png')
    await expect(card.getByText('Vista prèvia: encara no s\'ha desat.')).toBeVisible()
    await tabTo(page, el => el.text === 'Desa la icona', 10)
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(page.getByText('Icona desada')).toBeVisible()
    await expect(card.getByText('Ara es fa servir la icona que vau pujar.')).toBeVisible()

    await tabTo(page, el => el.text === 'Treu la icona')
    await page.keyboard.press('Enter')
    const ask = page.getByRole('dialog').filter({ hasText: 'Treu la icona' })
    await expect(ask).toBeVisible()
    await tabTo(page, el => el.text === 'Treu la icona', 10)
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog[open]'))).toBe(true)
    await page.keyboard.press('Enter')
    await expect(page.getByText('Icona treta')).toBeVisible()
    await expect(card.getByText('Ara es fa servir la marca de Whitespring.')).toBeVisible()
  })
})

test.describe('portal', () => {
  test.use({ storageState: 'e2e/.state/client.json' })

  test('a client finds «Instal·la l\'app» next to their notices, and not once installed', async ({ page }) => {
    await page.goto('/portal/notifications')
    await ready(page)
    await entry(page).click()
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    expect(await hiddenWhenInstalled(page.getByRole('region', { name: 'Instal·la l\'app' }))).toBe(true)
  })
})
