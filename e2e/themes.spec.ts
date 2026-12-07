// themes OR-1 and OR-3 (v0.34.0): El meu compte › Aparença picks a theme with the keyboard; it is drawn at once, saved, and the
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

// themes OR-3: own themes from El meu compte › Aparença, by keyboard where a person would use it.
const editor = (page: Page) => page.locator('dialog[data-theme-editor]')
const cssVar = (page: Page, name: string) => page.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name)
/** A hex field of the editor: select what is there and type a new value (Tab leaves it, as a person would). */
async function typeHex(page: Page, color: string, value: string) {
  const field = editor(page).getByRole('textbox', { name: `${color}: hexadecimal`, exact: true })
  await field.focus()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(value)
  await page.keyboard.press('Tab')
}
const saveButton = (page: Page) => editor(page).locator('.modal-action').getByRole('button', { name: 'Desa', exact: true })
const unique = (name: string) => `${name} ${test.info().project.name}`

test('create a theme with the keyboard: a contrast error keeps it from saving; fixed, saved, picked and served after a reload; archived, back to the default', async ({ page }) => {
  const name = unique('Bosc')
  await page.goto('/settings?tab=appearance')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const opener = page.getByRole('button', { name: 'Nou tema', exact: true })
  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(editor(page)).toBeVisible()
  await expect(editor(page).getByRole('textbox', { name: 'Nom', exact: true })).toBeFocused()
  await page.keyboard.type(name)
  await expect(editor(page).locator('[data-contrast-report]')).toBeVisible()
  // Every colour row fits the dialog, also on a phone: its reset button is inside the visible width.
  const reset = editor(page).locator('[data-color="toneTeal"] button').last()
  const box = (await reset.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)

  // Light text on the light page: refused, in words and with the ratio; «Desa» is off and says why.
  await typeHex(page, 'Text', '#eeeeee')
  const textOnPage = editor(page).locator('[data-contrast-report] li', { hasText: 'Text sobre Fons de la pàgina' })
  await expect(textOnPage).toHaveAttribute('data-verdict', 'error')
  await expect(textOnPage).toContainText('Error')
  await expect(textOnPage).toContainText(/\d+(,\d+)?:1 \(mínim 4,5:1\)/)
  await expect(saveButton(page)).toBeDisabled()
  await expect(editor(page).getByText('Corregeix els errors de contrast per poder desar.')).toBeVisible()
  // The sample takes the theme; the page does not.
  await expect(editor(page).locator('[data-theme-sample]')).toHaveCSS('color', 'rgb(238, 238, 238)')
  await expect(html(page)).not.toHaveAttribute('data-theme')

  // Fixed: dark text, a green page and button.
  await typeHex(page, 'Text', '#1f2a1f')
  await typeHex(page, 'Fons de la pàgina', '#e8efe6')
  await typeHex(page, 'Principal', '#2f5d3a')
  await expect(textOnPage).toHaveAttribute('data-verdict', 'ok')
  await expect(textOnPage).toContainText('✓ Correcte')
  await expect(saveButton(page)).toBeEnabled()
  // «Per defecte» takes a colour back from the base.
  await typeHex(page, 'Accent', '#123456')
  await editor(page).getByRole('button', { name: 'Per defecte: Accent torna a ser el de la base' }).press('Enter')
  await expect(editor(page).getByRole('textbox', { name: 'Accent: hexadecimal', exact: true })).toHaveValue('#e56343')

  const created = page.waitForResponse(r => r.url().endsWith('/api/v1/themes') && r.request().method() === 'POST' && !r.request().postDataJSON()?.preview)
  await expect(saveButton(page)).toBeEnabled()
  await saveButton(page).focus()
  await page.keyboard.press('Enter')
  const res = await created
  expect(res.ok()).toBe(true)
  expect(res.request().headers()['idempotency-key']).toBeTruthy()
  await expect(editor(page)).toBeHidden()
  await expect(page.getByText('Tema creat.')).toBeVisible()
  await expect(opener).toBeFocused()

  // Pick it with the keyboard: drawn at once with the server's CSS.
  const group = page.getByRole('radiogroup', { name: 'Tema' })
  const radio = group.getByRole('radio', { name: new RegExp(`^${name}`) })
  await radio.focus()
  await page.keyboard.press('Space')
  await expect(html(page)).toHaveAttribute('data-theme', 'custom')
  await expect.poll(() => cssVar(page, '--color-base-200')).toBe('#e8efe6')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fbf8f2')

  // The server's own HTML carries it (no flash), and never the name in the <style>.
  const served = await (await page.request.get('/today')).text()
  expect(served).toMatch(/<html[^>]* data-theme="custom"/)
  expect(served).toMatch(/:root\[data-theme="custom"\]\{[^}]*--color-base-200:#e8efe6/)
  expect(served.match(/<style[^>]*>[^<]*data-theme="custom"[^<]*<\/style>/)?.[0]).not.toContain(name)
  await page.reload()
  await expect(html(page)).toHaveAttribute('data-theme', 'custom')
  expect(await cssVar(page, '--color-base-200')).toBe('#e8efe6')
  await expect(group.getByRole('radio', { name: new RegExp(`^${name}`) })).toBeChecked()

  // Archive it (confirmed): the person goes back to the installation's theme at once.
  await hydrated(page)
  await page.getByRole('button', { name: `Arxiva «${name}»` }).click()
  await page.getByRole('dialog', { name: `Arxivar «${name}»?` }).getByRole('button', { name: 'Arxiva', exact: true }).click()
  await expect(page.getByText('Tema arxivat.')).toBeVisible()
  await expect(html(page)).not.toHaveAttribute('data-theme')
  await expect(group.getByRole('radio', { name: /^El de la instal·lació/ })).toBeChecked()
  await expect(page.locator('[data-archived-themes]')).toContainText(name)
})

test('import a DaisyUI theme, share it, the admin makes it the default (dark), export it; archived, the installation goes back to automatic', async ({ page }) => {
  const name = unique('Mar')
  await page.goto('/settings?tab=appearance')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('button', { name: 'Importar JSON', exact: true }).click()
  await expect(editor(page).getByRole('textbox', { name: 'Enganxa el tema' })).toBeFocused()
  await page.keyboard.insertText([
    '@plugin "daisyui/theme" {',
    `  name: "${name}";`,
    '  default: false;',
    '  color-scheme: dark;',
    '  --color-base-100: #1e2a33;',
    '  --color-base-200: #16202a;',
    '  --color-base-content: #e6eef2;',
    '  --color-primary: oklch(78% 0.09 220);',
    '  --color-primary-content: #10202a;',
    '  --radius-box: 1rem;',
    '}',
  ].join('\n'))
  await editor(page).getByRole('button', { name: 'Llegeix', exact: true }).click()
  await expect(editor(page).locator('#theme-import-result')).toContainText(`«${name}» (Fosc), en format DaisyUI`)
  const ignored = editor(page).locator('[data-ignored-keys]')
  await expect(ignored).toContainText('default')
  await expect(ignored).toContainText('--radius-box')
  await editor(page).getByRole('button', { name: 'Obre a l\'editor' }).click()
  await expect(editor(page).getByRole('textbox', { name: 'Nom', exact: true })).toHaveValue(name)
  await expect(editor(page).getByRole('radio', { name: 'Fosc' })).toBeChecked()
  await expect(editor(page).getByRole('textbox', { name: 'Fons de la pàgina: hexadecimal', exact: true })).toHaveValue('#16202a')
  await expect(saveButton(page)).toBeEnabled()
  await saveButton(page).click()
  await expect(editor(page)).toBeHidden()

  // Share it from the editor (PATCH with its version).
  await page.getByRole('button', { name: `Edita «${name}»` }).click()
  await editor(page).getByRole('checkbox', { name: /Compartir amb l'equip/ }).check()
  const patched = page.waitForResponse(r => /\/api\/v1\/themes\/[0-9a-f-]+$/.test(r.url()) && r.request().method() === 'PATCH')
  await expect(saveButton(page)).toBeEnabled()
  await saveButton(page).click()
  const p = await patched
  expect(p.ok()).toBe(true)
  expect(p.request().postDataJSON()).toMatchObject({ shared: true, version: 1 })
  await expect(page.locator('[data-theme-row]', { hasText: name })).toContainText('Compartit amb l\'equip')

  // Export: Whitespring's own JSON, read back as the same theme.
  const href = await page.getByRole('link', { name: `Exporta JSON de «${name}»` }).getAttribute('href')
  const exported = await (await page.request.get(href!)).json()
  expect(exported).toMatchObject({ format: 'whitespring-theme/1', name, base: 'dark', colors: { background: '#16202a', surface: '#1e2a33' } })

  // The admin makes it the installation's default: shared themes are in the list; the admin (no theme of their own) sees it, dark.
  await page.goto('/settings?tab=general')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('combobox', { name: 'Tema per defecte' }).selectOption({ label: name })
  const saved = page.waitForResponse(r => r.url().endsWith('/api/v1/settings') && r.request().method() === 'PATCH')
  await page.getByRole('button', { name: 'Desa', exact: true }).first().click()
  expect((await saved).ok()).toBe(true)
  await expect(html(page)).toHaveAttribute('data-theme', 'custom')
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark')
  expect(await cssVar(page, '--color-base-200')).toBe('#16202a')

  // Archived: nobody has it, and the installation is back to «Automàtic».
  await page.goto('/settings?tab=appearance')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('button', { name: `Arxiva «${name}»` }).click()
  await page.getByRole('dialog', { name: `Arxivar «${name}»?` }).getByRole('button', { name: 'Arxiva', exact: true }).click()
  await expect(html(page)).not.toHaveAttribute('data-theme')
  expect((await (await page.request.get('/api/v1/settings')).json()).defaultTheme).toBe('auto')
  // And brought back from «Arxivats» (nobody's choice comes back with it).
  await page.locator('[data-archived-themes]').getByRole('button', { name: `Recupera «${name}»` }).click()
  await expect(page.getByText('Tema recuperat.')).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Tema' }).getByRole('radio', { name: new RegExp(`^${name}`) })).not.toBeChecked()
  // Leave it archived for the next run.
  const list = await (await page.request.get('/api/v1/themes')).json() as { id: string, name: string }[]
  const id = list.find(x => x.name === name)!.id
  expect((await page.request.post(`/api/v1/themes/${id}/archive`)).ok()).toBe(true)
})
