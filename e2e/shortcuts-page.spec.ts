// The shortcuts page (/shortcuts): the same rows as the `?` help, in groups, with ⌘ or Ctrl for this device; a drawn
// keyboard whose keys filter the list (S, again or «Mostra-les totes» to undo it, said in a status line); the search
// field; and the ways in: the `?` help's link, the ⌘K palette and Settings › Teclat. Axe on the page. Desktop and 375 px.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
}
const status = (page: Page) => page.locator('#shortcuts-page-count')
const row = (page: Page, name: RegExp) => page.getByRole('main').getByRole('row', { name })

test('lists every group and filters by a key of the drawn keyboard or by the search field', async ({ page }) => {
  await open(page, '/shortcuts')
  await expect(page.getByRole('heading', { level: 1, name: 'Dreceres de teclat' })).toBeVisible()
  for (const g of ['General', 'Anar a', 'Tasca', 'Dins d\'un selector', 'Llistes', 'Selecció', 'Paleta', 'Planificació', 'Editor']) {
    await expect(page.getByRole('heading', { level: 2, name: g, exact: true })).toBeVisible()
  }
  await expect(row(page, /Canvia l'estat/)).toBeVisible()
  await expect(row(page, /Entra o surt de la llista/)).toBeVisible()
  await expect(row(page, /línia del temps: mou el bloc 15 minuts/)).toBeVisible()
  await expect(row(page, /Mou un bloc seleccionat/), 'the planning grid\'s arrows are not hidden by the week\'s').toBeVisible()
  await expect(row(page, /Negreta o cursiva/)).toBeVisible()
  await expect(row(page, /^.*Venciment: avui/).locator('kbd', { hasText: 'demà' })).toBeVisible()
  // ⌘ or Ctrl, as this device writes it.
  await expect(row(page, /Obre la paleta d'ordres/).locator('kbd').first()).toHaveText(/^(⌘K|Ctrl\+K)$/)
  const all = Number((await status(page).textContent())!.match(/^(\d+) dreceres$/)![1])
  expect(all).toBeGreaterThan(40)
  // On a phone the keyboard scrolls inside its card, never the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  await axe(page)

  // S: only the rows that use it (its letter, g s), said in the status line.
  const s = page.getByRole('button', { name: 'S: estat' })
  await s.click()
  await expect(s).toHaveAttribute('aria-pressed', 'true')
  await expect(status(page)).toHaveText(new RegExp(`^\\d+ de ${all} dreceres amb la tecla S$`))
  await expect(row(page, /Canvia l'estat/)).toBeVisible()
  await expect(row(page, /Configuració/)).toBeVisible()
  await expect(row(page, /Nova tasca/)).toHaveCount(0)
  await axe(page)
  // «Mostra-les totes» shows them all again and the focus goes back to the key.
  await page.getByRole('button', { name: 'Mostra-les totes' }).click()
  await expect(status(page)).toHaveText(`${all} dreceres`)
  await expect(s).toHaveAttribute('aria-pressed', 'false')
  await expect(s).toBeFocused()
  // With the keyboard: Space presses the key, again releases it.
  await page.keyboard.press('Space')
  await expect(s).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(s).toHaveAttribute('aria-pressed', 'false')
  // Keys without a shortcut are drawn but are not buttons.
  await expect(page.getByRole('button', { name: /^Q:/ })).toHaveCount(0)

  // The search field: what a shortcut does.
  await page.getByRole('searchbox', { name: 'Cerca una drecera' }).fill('estat')
  await expect(row(page, /Canvia l'estat/)).toBeVisible()
  await expect(row(page, /Nova tasca/)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Anar a', exact: true })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Cerca una drecera' }).fill('zzzz')
  await expect(page.getByText('Cap drecera coincideix.')).toBeVisible()
})

test('ways in: the ? help\'s link, the ⌘K palette and Settings › Teclat', async ({ page }) => {
  await open(page, '/today')
  await page.keyboard.press('Shift+?')
  const help = page.getByRole('dialog', { name: 'Dreceres de teclat' })
  await expect(help).toBeVisible()
  // The help lists the same new rows.
  await expect(help.getByRole('heading', { name: 'Dins d\'un selector', exact: true })).toBeVisible()
  await help.getByRole('link', { name: 'Veure totes les dreceres' }).click()
  await expect(page).toHaveURL(/\/shortcuts$/)
  await expect(help).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Dreceres de teclat' })).toBeVisible()

  await open(page, '/today')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('dreceres')
  await expect(page.locator('#palette-list').getByRole('option', { name: /^Dreceres de teclat/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/shortcuts$/)

  await open(page, '/settings?tab=keyboard')
  await page.getByRole('main').getByRole('link', { name: 'Veure totes les dreceres' }).click()
  await expect(page).toHaveURL(/\/shortcuts$/)
})
