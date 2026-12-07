// themes OR-1 (v0.34.0): El meu compte › Aparença picks a theme with the keyboard; it is drawn at once, saved, and the
// server's HTML already carries it after a reload (no flash). The installation's default reaches the login page when it
// is a preset; the client portal stays Whitespring whatever the default. Desktop and 375 px, as the admin.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const html = (page: Page) => page.locator('html')

test.afterEach(async ({ page }) => {
  // Back to the installation's theme and the installation back to «Automàtic»: the other suites expect both.
  expect((await page.request.patch('/api/v1/me/preferences', { data: { theme: null } })).ok()).toBe(true)
  const s = await (await page.request.get('/api/v1/settings')).json() as { defaultTheme: string }
  if (s.defaultTheme !== 'auto') expect((await page.request.patch('/api/v1/settings', { data: { defaultTheme: 'auto' } })).ok()).toBe(true)
})

test('pick Dracula with the arrows: drawn at once, saved, and served with it after a reload', async ({ page }) => {
  await page.goto('/settings?tab=appearance')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(html(page)).not.toHaveAttribute('data-theme')
  const group = page.getByRole('radiogroup', { name: 'Tema' })
  const installation = group.getByRole('radio', { name: /^El de la instal·lació/ })
  await expect(installation).toBeChecked()
  await installation.focus()
  // The installation's, Automàtic, Whitespring clar, Whitespring fosc, Dracula.
  const saved = page.waitForResponse(r => r.url().endsWith('/api/v1/me/preferences') && r.request().postDataJSON()?.theme === 'dracula')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(html(page)).toHaveAttribute('data-theme', 'dracula')
  const dracula = group.getByRole('radio', { name: /^Dracula/ })
  await expect(dracula).toBeChecked()
  await expect(dracula).toBeFocused()
  expect((await saved).ok()).toBe(true)
  await expect(page.getByText('Tema desat.')).toBeVisible()
  // The window takes the theme's surface.
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1)
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#282a36')

  // The server's own HTML, before any script: the theme is already there.
  const served = await (await page.request.get('/today')).text()
  expect(served).toMatch(/<html[^>]* data-theme="dracula"/)
  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'dracula')
  await expect(group.getByRole('radio', { name: /^Dracula/ })).toBeChecked()
  // Back to the installation's: no attribute, the system decides.
  await hydrated(page)
  // With the pointer: the whole card is the radio's label.
  await group.locator('label', { hasText: 'El de la instal·lació' }).click()
  await expect(group.getByRole('radio', { name: /^El de la instal·lació/ })).toBeChecked()
  await expect(html(page)).not.toHaveAttribute('data-theme')
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2)
})

test('the installation\'s default: the admin picks Nord in General; the login page shows it, the portal never', async ({ page, browser }) => {
  await page.goto('/settings?tab=general')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('combobox', { name: 'Tema per defecte' }).selectOption({ label: 'Nord' })
  const saved = page.waitForResponse(r => r.url().endsWith('/api/v1/settings') && r.request().method() === 'PATCH')
  await page.getByRole('button', { name: 'Desa', exact: true }).first().click()
  expect((await saved).ok()).toBe(true)
  // The admin has no theme of their own: the new default applies to them at once.
  await expect(html(page)).toHaveAttribute('data-theme', 'nord')

  const anonymous = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] } })
  const login = await anonymous.newPage()
  await login.goto('/login')
  await expect(login.locator('html')).toHaveAttribute('data-theme', 'nord')
  await anonymous.close()

  const client = await browser.newContext({ baseURL: test.info().project.use.baseURL, storageState: 'e2e/.state/client.json' })
  const portal = await client.newPage()
  await portal.goto('/portal')
  await portal.waitForLoadState('networkidle')
  await expect(portal.locator('html')).not.toHaveAttribute('data-theme')
  await client.close()
})
