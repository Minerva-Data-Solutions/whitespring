// keyboard-first OR-6 and OR-9: ⌘K acts on the open task (its actions first, each with its key), suggests my open and
// recent tasks with nothing typed, finds tasks without accents with their status, person and due date, shows a result's
// actions with → or Tab without opening it, and opens a task over the page. `?` lists every shortcut in groups and
// filters them; with «Dreceres d'una tecla» off no letter answers but ⌘K does. Axe on the palette and the help.
// Desktop and 375 px.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const list = (page: Page) => page.locator('#palette-list')
const combobox = (page: Page) => page.getByRole('combobox', { name: /Cerca tasques/ })
/** The option the combobox points at (aria-activedescendant). */
const activeOption = (page: Page) => page.evaluate(() => {
  const id = document.querySelector('#palette-list')?.closest('dialog')?.querySelector('input[role="combobox"]')?.getAttribute('aria-activedescendant')
  return id ? document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? null : null
})
const taskId = async (page: Page, title: string) => {
  const r = await page.request.get(`/api/v1/search?q=${encodeURIComponent(title)}`)
  const found = ((await r.json()) as { tasks: { id: string, title: string }[] }).tasks.find(x => x.title === title)
  expect(found, `seeded task «${title}»`).toBeTruthy()
  return found!.id
}
async function axe(page: Page) {
  await page.waitForTimeout(300) // the dialog's opening animation
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
}

test('⌘K over an open task: its actions first, status → Feta with a toast', async ({ page }) => {
  const title = `Paleta ${test.info().project.name} (full)`
  await open(page, `/tasks?task=${await taskId(page, title)}`)
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', true)
  await expect(page.locator('dialog.task-sheet').getByLabel('Títol')).toHaveValue(title)

  await page.keyboard.press('ControlOrMeta+k')
  const actions = list(page).getByRole('group', { name: `Accions de «${title}»` })
  await expect(actions).toBeVisible()
  await expect(actions.getByRole('option', { name: /^Canvia l'estat/ })).toHaveAttribute('aria-keyshortcuts', 'S')
  // The sheet is open already: no «Obre la tasca».
  await expect(actions.getByRole('option', { name: /^Obre la tasca/ })).toHaveCount(0)
  expect(await activeOption(page)).toMatch(/^Canvia l'estat/)
  await axe(page)

  await page.keyboard.press('Enter')
  const picker = page.getByRole('dialog', { name: /^Estat ·/ })
  await expect(picker.getByRole('combobox')).toBeFocused()
  await page.keyboard.type('fet')
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').getByText('Estat: Feta')).toBeVisible()
  await expect(page.locator('[role="status"]').getByRole('button', { name: 'Desfés' })).toBeVisible()
  const saved = await (await page.request.get(`/api/v1/tasks/${await taskId(page, title)}`)).json() as { status: string }
  expect(saved.status).toBe('done')

  // Inside the description editor ⌘K is still the editor's link, not the palette.
  const doc = page.locator('dialog.task-sheet .be-doc')
  await page.locator('dialog.task-sheet').getByRole('button', { name: 'Afegeix una descripció' }).click() // no description yet
  await expect(doc).toBeFocused()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('web')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByRole('dialog', { name: 'Enllaç' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Paleta d\'ordres' })).toBeHidden()
  await page.keyboard.press('Escape')
})

test('⌘K with nothing typed suggests my open and recent tasks, once each', async ({ page }) => {
  await open(page, '/today')
  await page.keyboard.press('ControlOrMeta+k')
  const mine = list(page).getByRole('group', { name: 'Les meves obertes' })
  await expect(mine.getByRole('option', { name: /Incidències del mes/ })).toBeVisible()
  await expect(list(page).getByRole('option', { name: /Incidències del mes/ })).toHaveCount(1)
  // Status and project on each suggestion.
  await expect(mine.getByRole('option', { name: /Incidències del mes/ })).toContainText('Suport Acme')
  await axe(page)
})

test('accents do not matter; → or Tab shows a result\'s actions, ← and Maj+Tab go back; Enter opens it here', async ({ page }) => {
  await open(page, '/today')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('incidencies del')
  const found = list(page).getByRole('group', { name: 'Tasques' }).getByRole('option', { name: /Incidències del mes/ })
  await expect(found).toBeVisible()
  await expect(found).toContainText('Pendent')
  await expect(found).toContainText('Admin E2E')

  const title = `Paleta ${test.info().project.name} (resultat)`
  await combobox(page).fill(title)
  const result = list(page).getByRole('option').filter({ has: page.getByText(title, { exact: true }) })
  await expect(result).toBeVisible()
  await expect.poll(() => activeOption(page)).toContain(title)

  await page.keyboard.press('ArrowRight')
  const actions = list(page).getByRole('group', { name: `Accions de «${title}»` })
  await expect(actions.getByRole('option', { name: /^Assigna-me-la/ })).toBeVisible()
  await expect(actions.getByRole('option', { name: /^Obre la tasca/ })).toBeVisible()
  await expect(page).toHaveURL(/\/today$/) // not opened
  await axe(page)
  await page.keyboard.press('ArrowLeft')
  await expect(result).toBeVisible()
  await expect.poll(() => activeOption(page)).toContain(title)
  await page.keyboard.press('Tab')
  await expect(actions.getByRole('option', { name: /^Assigna-me-la/ })).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(result).toBeVisible()
  await expect(combobox(page)).toBeFocused()

  // Act on the result: «Assigna-me-la», with no picker.
  await page.keyboard.press('Tab')
  await expect(actions.getByRole('option', { name: /^Assigna-me-la/ })).toBeVisible()
  for (let i = 0; i < 8 && !(await activeOption(page))?.startsWith('Assigna-me-la'); i++) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').getByText('Persona: Admin E2E')).toBeVisible()

  // Enter on a task opens its sheet over this page.
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type(title)
  await expect(result).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/today\?task=/)
  await expect(page.locator('dialog.task-sheet').getByLabel('Títol')).toHaveValue(title)
})

test('? lists every shortcut in groups, and its field filters them', async ({ page }) => {
  await open(page, '/today')
  await page.keyboard.press('Shift+?')
  const help = page.getByRole('dialog', { name: 'Dreceres de teclat' })
  await expect(help).toBeVisible()
  for (const g of ['Anar a', 'Tasca', 'Llistes', 'Selecció', 'Paleta']) await expect(help.getByRole('heading', { name: g, exact: true })).toBeVisible()
  await expect(help.getByRole('row', { name: /Canvia l'estat/ })).toBeVisible()
  const field = help.getByRole('searchbox', { name: 'Cerca una drecera' })
  await expect(field).toBeFocused()
  await axe(page)

  await page.keyboard.type('estat')
  await expect(help.getByRole('row', { name: /Canvia l'estat/ })).toBeVisible()
  await expect(help.getByRole('row', { name: /Nova tasca/ })).toHaveCount(0)
  await expect(help.getByRole('heading', { name: 'Anar a', exact: true })).toHaveCount(0)
  // A key finds its shortcut: «x» is the selection's.
  await field.fill('x')
  await expect(help.getByRole('row', { name: /Marca o desmarca/ })).toBeVisible()
  await expect(help.getByRole('row')).toHaveCount(1)
  await field.fill('zzzz')
  await expect(help.getByText('Cap drecera coincideix.')).toBeVisible()
  // Esc first empties the field (as any search field does), then closes the help.
  await page.keyboard.press('Escape')
  await expect(field).toHaveValue('')
  await expect(help.getByRole('row', { name: /Nova tasca/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
})

test.describe('with «Dreceres d\'una tecla» off', () => {
  test.use({ storageState: 'e2e/.state/member.json' })
  test('letters, ? and g + letter do nothing; ⌘K still opens the palette', async ({ page }) => {
    await open(page, '/settings?tab=keyboard')
    const toggle = page.getByRole('switch', { name: 'Dreceres d\'una tecla' })
    await expect(toggle).toBeChecked()
    await toggle.focus()
    await page.keyboard.press('Space')
    await expect(page.locator('[role="status"]').getByText('Dreceres d\'una tecla desactivades.')).toBeVisible()
    await expect(toggle).not.toBeChecked()
    try {
      // Takes effect at once, on this page and after a reload (saved on the server).
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await page.keyboard.press('Shift+?')
      await page.keyboard.press('c')
      await page.keyboard.press('g')
      await page.keyboard.press('t')
      await expect(page).toHaveURL(/\/settings/)
      expect(await page.evaluate(() => document.querySelectorAll('dialog[open]').length)).toBe(0)
      await open(page, '/today')
      await page.keyboard.press('Shift+?')
      await page.keyboard.press('/')
      expect(await page.evaluate(() => document.querySelectorAll('dialog[open]').length)).toBe(0)
      await page.keyboard.press('ControlOrMeta+k')
      await expect(combobox(page)).toBeFocused()
      // Letters are not offered in the palette either; ⌘K is.
      await expect(list(page).getByRole('option', { name: /^Avui/ }).locator('kbd')).toHaveCount(0)
      await page.keyboard.press('Escape')
    }
    finally {
      await open(page, '/settings?tab=keyboard')
      if (!(await toggle.isChecked())) await toggle.check()
      await expect(page.locator('[role="status"]').getByText('Dreceres d\'una tecla activades.')).toBeVisible()
    }
    await page.keyboard.press('Shift+?')
    await expect(page.getByRole('dialog', { name: 'Dreceres de teclat' })).toBeVisible()
  })
})
