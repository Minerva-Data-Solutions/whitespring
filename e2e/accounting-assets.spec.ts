// accounting-assets OR-10 (A19): assets with the keyboard only and a visible focus — an expense turned into three assets
// in the «Converteix en actiu» dialog (rows added from the keyboard, the cost split evenly, Esc gives the focus back),
// then the asset it made; the useful life revised from this month on; a sale with its invoice and undoing it (the focus
// lands on the disposal card, then back on «Dona de baixa»); the list's filters and «Exporta» (Esc closes it and gives
// the focus back); and «Nou actiu» from the command palette, registered from the keyboard. Desktop and 375 px, no
// horizontal scroll; each run uses its own seeded expense and asset (e2e/seed.ts) or makes its own (the same admin runs
// both projects).
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as Record<string, string>
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const focusText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
const focusLabel = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLInputElement | null
  if (!el) return ''
  return (el.labels?.[0]?.querySelector('span') ?? el.labels?.[0])?.textContent?.trim() ?? el.getAttribute('aria-label') ?? ''
})
async function focusShown(page: Page) {
  expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
}
/** Tab (or Shift+Tab) until `done`, at most `max` presses. */
async function tabTo(page: Page, done: () => Promise<boolean>, { max = 150, back = false } = {}) {
  for (let i = 0; i < max && !(await done()); i++) await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
  expect(await done()).toBe(true)
}
const inside = (dialog: Locator) => dialog.evaluate(d => d.contains(document.activeElement))
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Andorra' }).format(new Date())

test('keyboard only: an expense becomes three assets in the dialog, then the asset it made', async ({ page }) => {
  const run = test.info().project.name
  await open(page, `/accounting/expenses/${state[`convert:${run}`]}`)
  const section = page.getByRole('region', { name: 'Actius', exact: true })
  // 3.600 € reaches the company's threshold: the button is the main one and a notice says why.
  await expect(section.getByRole('status')).toContainText('arriba al llindar d\'actius')
  await tabTo(page, async () => (await focusText(page)) === 'Converteix en actiu')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Converteix en actius' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Disponible: 3.600,00 €')
  // Esc says no and gives the focus back.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await focusText(page)).toBe('Converteix en actiu')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()

  const row = (n: number) => dialog.getByRole('group', { name: `Actiu ${n}`, exact: true })
  const fill = async (n: number) => {
    await expect(row(n).getByRole('textbox', { name: 'Nom' })).toBeFocused()
    await focusShown(page)
    await page.keyboard.type(`Portàtil ${n} ${run}`)
    await page.keyboard.press('Tab')
    await expect(row(n).getByRole('combobox', { name: 'Categoria' })).toBeFocused()
    await focusShown(page)
    await page.keyboard.type('Equips')
    await expect(row(n).getByRole('combobox', { name: 'Categoria' })).toHaveValue(/[0-9a-f-]{36}/)
  }
  // One row takes all that is available; the focus starts on its name.
  await tabTo(page, async () => (await inside(dialog)) && (await focusLabel(page)) === 'Nom', { max: 4 })
  await fill(1)
  await expect(row(1).getByRole('textbox', { name: 'Cost (EUR)' })).toHaveValue('3600.00')
  // «Afegeix un actiu» moves the focus to the new row's name and splits the cost evenly.
  for (const n of [2, 3]) {
    await tabTo(page, async () => (await focusText(page)) === 'Afegeix un actiu', { max: 20 })
    await focusShown(page)
    await page.keyboard.press('Enter')
    await fill(n)
  }
  for (const n of [1, 2, 3]) await expect(row(n).getByRole('textbox', { name: 'Cost (EUR)' })).toHaveValue('1200.00')
  await expect(dialog).toContainText('Es converteix tot el disponible.')

  await tabTo(page, async () => (await inside(dialog)) && (await focusText(page)) === 'Crea 3 actius', { max: 30 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  // It is all assets now: the button goes and the focus lands on the list of what it made.
  await expect(section).toContainText('Tot el cost d\'aquesta despesa ja són actius.')
  const list = section.getByRole('list', { name: 'Actius que en surten' })
  await expect(list).toBeFocused()
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await page.keyboard.press('Tab')
  await expect(list.getByRole('link').first()).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/assets\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^A-\\d{4} · Portàtil 1 ${run}$`) })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Justificants de compra' })).toBeVisible()
  await noSideScroll(page)
})

test('keyboard only: revise the useful life from this month on; Esc gives the focus back', async ({ page }) => {
  const run = test.info().project.name
  await open(page, `/accounting/assets/${state[`asset:${run}`]}`)
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^A-\\d{4} · Càmera ${run}$`) })).toBeVisible()
  await tabTo(page, async () => (await focusText(page)) === 'Revisa la vida útil')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Revisa la vida útil o el valor residual' })
  await expect(dialog).toBeVisible()
  expect(await inside(dialog)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await focusText(page)).toBe('Revisa la vida útil')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()

  // The month starts at this one; the life starts at the one in force (48 months, the category's).
  await expect(dialog.getByLabel('Des del mes')).toHaveValue(today().slice(0, 7))
  await tabTo(page, async () => (await inside(dialog)) && (await focusLabel(page)) === 'Vida útil total (mesos)', { max: 10 })
  await focusShown(page)
  await expect(page.locator(':focus')).toHaveValue('48')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('36')
  // Before saving, the server's preview says what changes: the quota of that month and the last month, now and after.
  const changes = dialog.getByRole('region', { name: 'Què canvia' })
  await expect(changes).toContainText(/Quota de .+\(ara 25,00\s€\)/)
  await expect(changes).toContainText('Últim mes')
  await tabTo(page, async () => (await inside(dialog)) && (await focusLabel(page)) === 'Motiu', { max: 6 })
  await focusShown(page)
  await page.keyboard.type(`Es renovarà abans (${run})`)
  await tabTo(page, async () => (await inside(dialog)) && (await focusText(page)) === 'Desa la revisió', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  const revisions = page.getByRole('region', { name: 'Revisions de la vida útil' })
  await expect(revisions).toContainText('36 mesos de vida')
  await expect(revisions).toContainText(`Es renovarà abans (${run})`)
  await expect(page.getByText(/^36 mesos de vida des del /)).toBeVisible()
  expect(await focusText(page)).toBe('Revisa la vida útil')
  await focusShown(page)
  await noSideScroll(page)
})

test('keyboard only: dispose of an asset with its sale invoice, then undo it', async ({ page }) => {
  const run = test.info().project.name
  const categories = await (await page.request.get('/api/v1/asset-categories')).json() as { id: string, name: string }[]
  const made = await page.request.post('/api/v1/assets', { data: { name: `Tauleta ${run}`, categoryId: categories.find(c => c.name === 'Equips informàtics')!.id, acquiredOn: today(), cost: '1200.00' } })
  expect(made.status()).toBe(200)
  const asset = await made.json() as { id: string }
  const invoice = await (await page.request.get(`/api/v1/invoices/${state.issuedInvoiceId}`)).json() as { number: string }

  await open(page, `/accounting/assets/${asset.id}`)
  await tabTo(page, async () => (await focusText(page)) === 'Dona de baixa')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: new RegExp(`^Dona de baixa A-\\d{4} · Tauleta ${run}$`) })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Data de baixa')).toHaveValue(today())
  await expect(dialog.getByRole('combobox', { name: 'Tipus' })).toHaveValue('sale')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await focusText(page)).toBe('Dona de baixa')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()

  await tabTo(page, async () => (await inside(dialog)) && (await focusLabel(page)).startsWith('Import obtingut (EUR)'), { max: 10 })
  await focusShown(page)
  await page.keyboard.type('500')
  // Before confirming, the server's preview says the result in words.
  await expect(dialog.getByRole('region', { name: 'Resultat de la baixa' })).toContainText(/Pèrdua de [\d.,]+\s€/)
  // The sale invoice: typing its number highlights it and Enter picks it.
  await page.keyboard.press('Tab')
  const picker = dialog.getByRole('combobox', { name: 'Factura de venda' })
  await expect(picker).toBeFocused()
  await focusShown(page)
  await page.keyboard.type(invoice.number)
  await expect(picker).toHaveAttribute('aria-expanded', 'true')
  const highlighted = () => picker.evaluate(el => document.getElementById(el.getAttribute('aria-activedescendant') ?? '')?.textContent?.trim() ?? '')
  await expect.poll(highlighted).toContain(invoice.number)
  await page.keyboard.press('Enter')
  await expect(picker).toHaveValue(invoice.number)
  await tabTo(page, async () => (await inside(dialog)) && (await focusText(page)) === 'Dona de baixa', { max: 10 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()

  // The disposal card: the focus lands on its heading; the result is said in words.
  const card = page.getByRole('region', { name: 'Baixa', exact: true })
  await expect(card).toContainText('Venda, el ')
  await expect(card).toContainText(/Pèrdua de [\d.,]+\s€/)
  await expect(card.getByRole('link', { name: invoice.number })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Baixa' })).toBeFocused()
  await focusShown(page)
  await expect(page.getByRole('button', { name: 'Dona de baixa' })).toHaveCount(0)

  // «Desfés la baixa» asks first; confirming puts it back in use and the focus on «Dona de baixa».
  await page.keyboard.press('Tab')
  expect(await focusText(page)).toBe('Desfés la baixa')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const ask = page.getByRole('dialog', { name: 'Vols desfer la baixa?' })
  await expect(ask).toBeVisible()
  await tabTo(page, async () => (await inside(ask)) && (await focusText(page)) === 'Desfés la baixa', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(ask).toBeHidden()
  await expect(card).toBeHidden()
  await expect(page.getByRole('button', { name: 'Dona de baixa' })).toBeFocused()
  await focusShown(page)
  await noSideScroll(page)
})

test('keyboard only: the list\'s filters and «Exporta» (Esc closes it and gives the focus back)', async ({ page }) => {
  await open(page, '/accounting/expenses?tab=assets')
  await expect(page.getByRole('tab', { name: 'Actius' })).toHaveAttribute('aria-selected', 'true')
  const list = page.getByRole('tabpanel')
  await expect(list).toContainText('Portàtil de disseny')

  await tabTo(page, async () => (await focusText(page)).startsWith('Filtres'))
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^Filtres/ })).toHaveAttribute('aria-expanded', 'true')
  await tabTo(page, async () => (await focusLabel(page)) === 'Estat', { max: 6 })
  await focusShown(page)
  await page.keyboard.type('Donat')
  await expect(page.getByRole('combobox', { name: 'Estat' })).toHaveValue('disposed')
  await expect(list).toContainText('Tauleta de proves')
  await expect(list).not.toContainText('Portàtil de disseny')

  // «Exporta» comes before the filters.
  await tabTo(page, async () => (await focusText(page)) === 'Exporta', { back: true, max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  const register = page.getByRole('link', { name: /^Registre de \d{4} \(CSV\)$/ })
  await expect(register).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('spinbutton', { name: 'Any' })).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('Tab')
  await expect(register).toBeFocused()
  await focusShown(page)
  const href = (await register.getAttribute('href'))!
  expect(href).toMatch(/^\/api\/v1\/assets\/register\?legalEntityId=[0-9a-f-]{36}&year=\d{4}$/)
  await tabTo(page, async () => (await focusText(page)) === 'Quadre per mesos (CSV)', { max: 12 })
  await focusShown(page)
  await page.keyboard.press('Escape')
  await expect(register).toBeHidden()
  expect(await focusText(page)).toBe('Exporta')
  await focusShown(page)
  // The register downloads with the session.
  const res = await page.request.get(href)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('text/csv')
  await noSideScroll(page)
})

test('keyboard only: «Nou actiu» from the command palette, registered from the keyboard', async ({ page }) => {
  const run = test.info().project.name
  await open(page, '/today')
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.locator('#palette-list')
  await expect(palette.getByRole('option', { name: /^Nou actiu/ })).toBeVisible()
  await page.keyboard.type('actiu')
  await expect(palette.getByRole('option', { name: /^Nou actiu/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/assets\/new$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Nou actiu' })).toBeVisible()
  await hydrated(page)

  await tabTo(page, async () => (await focusLabel(page)) === 'Nom')
  await focusShown(page)
  await page.keyboard.type(`Programa de disseny ${run}`)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: 'Categoria' })).toBeFocused()
  await focusShown(page)
  await page.keyboard.type('Programari')
  await expect(page.getByRole('combobox', { name: 'Categoria' })).toHaveValue(/[0-9a-f-]{36}/)
  // The category proposes its life (60 months); the server's preview says the quota.
  await expect(page.getByRole('textbox', { name: 'Vida útil, anys' })).toHaveValue('5')
  await tabTo(page, async () => (await focusLabel(page)) === 'Cost (EUR)', { max: 6 })
  await focusShown(page)
  await page.keyboard.type('1200')
  const quota = page.getByRole('region', { name: 'Amortització', exact: true })
  await expect(quota).toContainText(/Quota d'un mes sencer\s*20,00\s€/)
  await expect(page.getByRole('region', { name: 'Quadre d\'amortització' }).locator('details[open] table')).toBeVisible()

  await tabTo(page, async () => (await focusText(page)) === 'Registra l\'actiu')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/assets\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^A-\\d{4} · Programa de disseny ${run}$`) })).toBeVisible()
  await expect(page.getByRole('main').getByText('En amortització')).toBeVisible()
  await noSideScroll(page)
})
