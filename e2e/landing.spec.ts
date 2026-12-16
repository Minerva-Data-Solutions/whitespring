// v0.28.1: the product's own site (LANDING_HOSTS, here `site.test`, reached with X-Forwarded-Host as a proxy sends it)
// and the installation's address (127.0.0.1).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SITE = { 'x-forwarded-host': 'site.test' }
const hydrated = (page: Page) => page.waitForFunction(() => !(document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating)

test('the product site is the landing: Whitespring, the code and the install guide, no sign-in and nothing to install', async ({ page, baseURL }) => {
  await page.setExtraHTTPHeaders(SITE)
  await page.goto(`${baseURL}/`)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El dia a dia de l\'equip, de la primera tasca a la factura')
  await expect(page.getByRole('link', { name: 'Entra', exact: true })).toHaveCount(0)
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)
  await expect(page).toHaveTitle(/Whitespring/)
  // The sections are reached from the menu (behind «Menú» on a phone).
  const menu = page.locator('summary', { hasText: 'Menú' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('link', { name: 'Instal·lació' }).filter({ visible: true }).first().click()
  await expect(page.getByRole('heading', { name: 'S\'instal·la al teu servidor en tres passos' })).toBeInViewport()
})

test('the landing in English (v0.43.0): /en, its own texts and a way back to Catalan; the app stays in Catalan', async ({ page, baseURL }) => {
  await page.setExtraHTTPHeaders(SITE)
  await page.goto(`${baseURL}/en`)
  await hydrated(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your team\'s day, from the first task to the invoice')
  await expect(page.getByRole('link', { name: 'Català' })).toHaveAttribute('href', '/')
  await page.goto(`${baseURL}/`)
  await hydrated(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ca')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El dia a dia de l\'equip, de la primera tasca a la factura')
})

test('the product site sends every other address to the installation, path and method kept', async ({ request, baseURL }) => {
  const site = baseURL!
  const today = await request.get(`${site}/today?x=1`, { maxRedirects: 0, headers: SITE })
  expect(today.status()).toBe(301)
  expect(today.headers().location).toBe(`${baseURL}/today?x=1`)
  const mcp = await request.post(`${site}/mcp`, { maxRedirects: 0, data: {}, headers: SITE })
  expect(mcp.status()).toBe(308)
  expect(mcp.headers().location).toBe(`${baseURL}/mcp`)
  expect((await request.get(`${site}/api/v1/me`, { maxRedirects: 0, headers: SITE })).status()).toBe(301)
  expect((await request.get(`${site}/api/v1/settings/public`, { maxRedirects: 0, headers: SITE })).status()).toBe(200)
})

test('the installation keeps its landing with «Entra» unless LANDING=off', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/`)
  await hydrated(page)
  // In the header on a wide screen and in the footer everywhere.
  await expect(page.getByRole('link', { name: 'Entra', exact: true }).last()).toBeVisible()
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`axe on the product site, ${scheme}`, async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: test.info().project.use.viewport ?? undefined, extraHTTPHeaders: SITE })
    const page = await ctx.newPage()
    for (const path of ['/', '/en']) {
      await page.goto(`${baseURL}${path}`)
      await hydrated(page)
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
      expect(r.violations.map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
    }
    await ctx.close()
  })
}
