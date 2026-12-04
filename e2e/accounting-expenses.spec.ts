// accounting-expenses OR-10 (A19): expenses with the keyboard only and a visible focus — the short form with a receipt
// picked from the keyboard (the phone's camera), the tax lines (a second line, another regime, the server's totals), pay
// and undo the payment, confirm an expense a recurring one made, review one an agent registered (the focus lands on
// «revisada el …»), the «Exporta» menu (Esc closes it and gives the focus back), the closed period (fiscal fields read
// only, the payment still works) and a late answer of the totals preview that never replaces the latest one. Desktop
// and 390 px; each run uses its own seeded expenses (e2e/seed.ts) or makes its own (the same admin runs both). «Nova
// despesa» is in the command palette. A `409 stale` keeps the withholding base typed (its type and base are one choice).
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as Record<string, string>
const RECEIPT = 'public/icons/icon-192.png'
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
/** Without a supplier the category is needed: «Altres», chosen by typing in the select. */
async function pickCategory(page: Page) {
  await tabTo(page, async () => (await focusLabel(page)) === 'Categoria')
  await focusShown(page)
  await page.keyboard.type('Altres')
  await expect(page.getByRole('combobox', { name: 'Categoria' })).toHaveValue(/[0-9a-f-]{36}/)
}
/** A recorded ticket of today made through the API, for the runs that change it. */
async function madeExpense(page: Page, description: string) {
  const categories = await (await page.request.get('/api/v1/expense-categories')).json() as { id: string, name: string }[]
  const categoryId = categories.find(c => c.name === 'Altres')!.id
  const res = await page.request.post('/api/v1/expenses', { data: { categoryId, documentKind: 'ticket', issueDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Andorra' }).format(new Date()), description, lines: [{ base: '18.00' }] } })
  expect(res.status()).toBe(200)
  return (await res.json() as { id: string }).id
}

test('keyboard only: quick add with a receipt from the camera field, then the receipt is on the expense', async ({ page }) => {
  const run = test.info().project.name
  await open(page, '/accounting/expenses/new')
  await expect(page.getByRole('heading', { level: 1, name: 'Nova despesa' })).toBeVisible()

  // The receipt field comes first; Space opens the picker (the phone offers the camera: images and PDF).
  await tabTo(page, async () => (await focusLabel(page)).startsWith('Foto o PDF del justificant'))
  await focusShown(page)
  await expect(page.locator(':focus')).toHaveAttribute('accept', 'image/*,application/pdf')
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Space')
  await (await chooser).setFiles(RECEIPT)

  // Supplier: typing highlights the first match and Enter picks it; its default category comes with it.
  await page.keyboard.press('Tab')
  const supplier = page.getByRole('combobox', { name: 'Proveïdor' })
  await expect(supplier).toBeFocused()
  await focusShown(page)
  await page.keyboard.type('Paper')
  await expect(supplier).toHaveAttribute('aria-expanded', 'true')
  const highlighted = () => supplier.evaluate(el => document.getElementById(el.getAttribute('aria-activedescendant') ?? '')?.textContent?.trim() ?? '')
  await expect.poll(highlighted).toContain('Papereria Fictícia')
  await page.keyboard.press('Enter')
  await expect(supplier).toHaveValue('Papereria Fictícia')
  await expect(page.getByRole('combobox', { name: 'Categoria' })).toHaveValue(/[0-9a-f-]{36}/)

  await tabTo(page, async () => (await focusLabel(page)) === 'Total (EUR)', { max: 10 })
  await focusShown(page)
  await page.keyboard.type('12,40')
  await page.keyboard.press('Tab')
  await page.keyboard.type(`Bolígrafs ${run}`)
  const totals = page.getByRole('region', { name: 'Totals' })
  await expect(totals).toContainText(/Total\s*12,40\s€/)

  await tabTo(page, async () => (await focusText(page)) === 'Registra', { max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/expenses\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: /^D-\d{4}-\d{4} · Papereria Fictícia$/ })).toBeVisible()
  const receipts = page.getByRole('region', { name: 'Justificants' })
  await expect(receipts.getByRole('link', { name: 'Baixa icon-192.png' })).toBeVisible()
  await expect(receipts.getByRole('listitem').filter({ hasText: 'icon-192.png' })).toContainText('Foto')
  await expect(page.getByRole('alert').filter({ hasText: 'no s\'ha pogut pujar' })).toHaveCount(0)
  await noSideScroll(page)
})

test('keyboard only: a refused receipt leaves the expense recorded and says why on its page', async ({ page }) => {
  const run = test.info().project.name
  await page.route('**/api/v1/expenses/*/files', route => (route.request().method() === 'POST' ? route.fulfill({ status: 507, json: { statusCode: 507, data: { code: 'insufficient_storage' } } }) : route.continue()))
  await open(page, '/accounting/expenses/new')
  await tabTo(page, async () => (await focusLabel(page)).startsWith('Foto o PDF del justificant'))
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Space')
  await (await chooser).setFiles(RECEIPT)
  await pickCategory(page)
  await tabTo(page, async () => (await focusLabel(page)) === 'Total (EUR)', { max: 10 })
  await page.keyboard.type('9')
  await page.keyboard.press('Tab')
  await page.keyboard.type(`Cafè ${run}`)
  await tabTo(page, async () => (await focusText(page)) === 'Registra', { max: 20 })
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/expenses\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^D-\\d{4}-\\d{4} · Cafè ${run}$`) })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'La despesa s\'ha registrat, però el justificant no s\'ha pogut pujar' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Justificants' })).toContainText('Sense justificant')
})

test('keyboard only: tax lines — a second line, another regime, and the server\'s totals', async ({ page }) => {
  await open(page, '/accounting/expenses/new')
  await pickCategory(page)
  await tabTo(page, async () => (await focusLabel(page)) === 'Total (EUR)')
  await page.keyboard.type('100')
  // «Desglossa l'impost» starts the lines from the total typed.
  await tabTo(page, async () => (await focusLabel(page)).startsWith('Desglossa l\'impost'), { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Space')
  const line = (n: number) => page.getByRole('group', { name: `Línia ${n}`, exact: true })
  await expect(line(1).getByRole('textbox', { name: 'Base', exact: true })).toHaveValue('100')
  // Line 1: IGI (a company rate), picked by typing in the select.
  await tabTo(page, async () => (await focusLabel(page)) === 'Tipus', { max: 6 })
  await focusShown(page)
  await page.keyboard.type('IGI')
  await expect(line(1).getByRole('combobox', { name: 'Tipus' })).toHaveValue(/^rate:/)
  // A second line: «Afegeix una línia» moves the focus to its base.
  await tabTo(page, async () => (await focusText(page)) === 'Afegeix una línia', { max: 10 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(line(2).getByRole('textbox', { name: 'Base', exact: true })).toBeFocused()
  await page.keyboard.type('50')
  await page.keyboard.press('Tab')
  await expect(line(2).getByRole('combobox', { name: 'Règim' })).toBeFocused()
  await page.keyboard.type('Ex')
  await expect(line(2).getByRole('combobox', { name: 'Règim' })).toHaveValue('exempt')
  const totals = page.getByRole('region', { name: 'Totals' })
  await expect(totals).toContainText(/Base\s*150,00\s€/)
  await expect(totals).toContainText(/Impost pagat\s*4,50\s€/)
  await expect(totals).toContainText(/Total\s*154,50\s€/)
  // A ticket's tax is not deductible: the line says why.
  await expect(line(1).locator('..')).toContainText('No deduïble: el justificant no ho permet.')

  // Line 1 in reverse charge: the tax is self-assessed (not paid to the supplier) and deductible.
  await tabTo(page, async () => (await page.evaluate(() => document.activeElement?.closest('fieldset')?.querySelector('legend')?.textContent ?? '')) === 'Línia 1' && (await focusLabel(page)) === 'Règim', { back: true, max: 20 })
  await focusShown(page)
  await page.keyboard.type('Inv')
  await expect(line(1).getByRole('combobox', { name: 'Règim' })).toHaveValue('reverse_charge')
  await expect(totals).toContainText(/Impost pagat\s*0,00\s€/)
  await expect(totals).toContainText(/Autoliquidat \(inversió\)\s*4,50\s€/)
  await expect(totals).toContainText(/Total\s*150,00\s€/)
  await expect(totals).toContainText(/Impost deduïble\s*4,50\s€/)

  // Removing line 2 moves the focus to line 1's base.
  await tabTo(page, async () => (await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')) === 'Treu la línia 2', { max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(line(2)).toHaveCount(0)
  await expect(line(1).getByRole('textbox', { name: 'Base', exact: true })).toBeFocused()
  await expect(totals).toContainText(/Total\s*100,00\s€/)
  await noSideScroll(page)
})

test('keyboard only: out-of-order answers of the totals preview — only the latest total is shown', async ({ page }) => {
  // The preview for «100» is held until the one for «50» has answered; then it arrives, late.
  let release!: () => void
  const held = new Promise<void>(r => (release = r))
  const isOld = (body: string | null) => /^100(\.0+)?$/.test((JSON.parse(body ?? '{}') as { lines?: { base: string }[] }).lines?.[0]?.base ?? '')
  await page.route('**/api/v1/accounting/expense-preview', async (route) => {
    if (!isOld(route.request().postData())) return route.continue()
    const response = await route.fetch()
    await held
    await route.fulfill({ response })
  })
  await open(page, '/accounting/expenses/new')
  await pickCategory(page)
  await tabTo(page, async () => (await focusLabel(page)) === 'Total (EUR)')
  const totals = page.getByRole('region', { name: 'Totals' })
  const oldAsked = page.waitForRequest(r => r.url().includes('/expense-preview') && isOld(r.postData()))
  await page.keyboard.type('100')
  await oldAsked
  await expect(totals.getByRole('status')).toContainText('S\'està calculant…')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('50')
  await expect(totals).toContainText(/Total\s*50,00\s€/)
  await expect(totals.getByRole('status')).not.toContainText('S\'està calculant…')
  const lateArrived = page.waitForResponse(r => r.url().includes('/expense-preview') && isOld(r.request().postData()))
  release()
  await lateArrived
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 100))))
  await expect(totals).toContainText(/Total\s*50,00\s€/)
  await expect(totals).not.toContainText('100,00')
  await expect(page.getByRole('textbox', { name: 'Total (EUR)' })).toHaveValue('50')
})

test('keyboard only: pay an expense in the dialog and undo it; the focus comes back each time', async ({ page }) => {
  const id = await madeExpense(page, `Taxi ${test.info().project.name}`)
  await open(page, `/accounting/expenses/${id}`)
  const payment = page.getByRole('region', { name: /^Pagament/ })
  await expect(payment).toContainText('Pendent de pagament')

  await tabTo(page, async () => (await focusText(page)) === 'Marca com a pagada')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: /^Marca com a pagada: D-\d{4}-\d{4} · Taxi/ })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Data del pagament')).toBeFocused()
  await expect(dialog.getByRole('combobox', { name: 'Compte des d\'on s\'ha pagat' })).toHaveValue(/[0-9a-f-]{36}/)
  // Esc says no and gives the focus back.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(await focusText(page)).toBe('Marca com a pagada')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await tabTo(page, async () => (await inside(dialog)) && (await focusText(page)) === 'Marca com a pagada', { max: 12 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(payment).toContainText('Pagada')
  await expect(payment).toContainText('Des de Compte principal.')
  expect(await focusText(page)).toBe('Desfés el pagament')

  // «Desfés el pagament» asks first; confirming leaves it pending again and the focus on «Marca com a pagada».
  await page.keyboard.press('Enter')
  const ask = page.getByRole('dialog', { name: 'Vols desfer el pagament?' })
  await expect(ask).toBeVisible()
  await tabTo(page, async () => (await inside(ask)) && (await focusText(page)) === 'Desfés el pagament', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(ask).toBeHidden()
  await expect(payment).toContainText('Pendent de pagament')
  await expect(page.getByRole('button', { name: 'Marca com a pagada' })).toBeFocused()
  await noSideScroll(page)
})

test('keyboard only: confirm an expense a recurring one made — it gets its register number', async ({ page }) => {
  const run = test.info().project.name
  await open(page, `/accounting/expenses/${state[`toConfirm:${run}`]}`)
  await expect(page.getByRole('heading', { level: 1, name: `Allotjament web ${run}` })).toBeVisible()
  await expect(page.locator('main .badge', { hasText: 'Per confirmar' })).toBeVisible()
  // «Ves a «Confirma»» in the notice takes the focus to the form's main button.
  await tabTo(page, async () => (await focusText(page)) === 'Ves a «Confirma»')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Confirma', exact: true })).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^D-\\d{4}-\\d{4} · Allotjament web ${run}$`) })).toBeVisible()
  await expect(page.locator('main .badge', { hasText: 'Per confirmar' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Desa', exact: true })).toBeVisible()
  await noSideScroll(page)
})

test('keyboard only: review an expense an agent registered — the focus lands on «revisada el …»', async ({ page }) => {
  const run = test.info().project.name
  await open(page, `/accounting/expenses/${state[`toReview:${run}`]}`)
  await expect(page.locator('main .badge', { hasText: 'Per revisar' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'L\'ha registrada un agent' })).toBeVisible()
  await tabTo(page, async () => (await focusText(page)) === 'Marca com a revisada')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('main .badge', { hasText: 'Per revisar' })).toHaveCount(0)
  await expect.poll(() => focusText(page)).toMatch(/^· revisada el /)
  await focusShown(page)
  await noSideScroll(page)
})

test('keyboard only: «Exporta» opens, Esc closes it and the focus goes back to it', async ({ page }) => {
  await open(page, '/accounting/expenses?tab=expenses')
  await expect(page.getByRole('tab', { name: 'Despeses' })).toHaveAttribute('aria-selected', 'true')
  await tabTo(page, async () => (await focusText(page)) === 'Exporta')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const register = page.getByRole('link', { name: 'Llibre de factures rebudes (CSV)' })
  await expect(register).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(register).toBeFocused()
  await focusShown(page)
  const href = (await register.getAttribute('href'))!
  expect(href).toMatch(/^\/api\/v1\/expenses\/register\?legalEntityId=[0-9a-f-]{36}/)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: /^Retencions del \dT \d{4} \(CSV\)$/ })).toBeFocused()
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

test('409 stale: someone changes the withholding type while I edit its base — «Mantén el meu» keeps my base', async ({ page }) => {
  // The type and the base are one choice: taking the other type never overwrites the base typed here in silence.
  const run = test.info().project.name
  const id = await madeExpense(page, `Retenció ${run}`)
  const get = async () => (await (await page.request.get(`/api/v1/expenses/${id}`)).json()) as { version: number, legalEntity: { id: string }, withholding: { typeId: string, base: string } | null }
  const entityId = (await get()).legalEntity.id
  const types = await (await page.request.get(`/api/v1/legal-entities/${entityId}/withholding-types`)).json() as { id: string, name: string }[]
  const irpf = types.find(w => w.name === 'IRPF professionals')!.id
  const rent = await page.request.post(`/api/v1/legal-entities/${entityId}/withholding-types`, { data: { name: `Lloguer ${run}`, kind: 'rent', percent: '19' } })
  expect(rent.status()).toBe(200)
  const rentId = (await rent.json() as { id: string }).id
  expect((await page.request.patch(`/api/v1/expenses/${id}`, { data: { withholdingTypeId: irpf, version: (await get()).version } })).status()).toBe(200)

  await open(page, `/accounting/expenses/${id}`)
  await page.locator('summary').filter({ hasText: 'Altres dades' }).click()
  const baseField = page.getByRole('textbox', { name: /^Base de la retenció/ })
  await expect(baseField).toHaveValue('18.00')
  await baseField.fill('10')
  // Meanwhile someone else saves another withholding type (the base stays as it was).
  expect((await page.request.patch(`/api/v1/expenses/${id}`, { data: { withholdingTypeId: rentId, version: (await get()).version } })).status()).toBe(200)

  await page.locator('#expense-save').click()
  const choice = page.getByRole('radiogroup', { name: 'Retenció' })
  await expect(choice).toBeVisible()
  await expect(choice.getByRole('radio', { name: 'Mantén el meu' })).toBeChecked()
  await expect(baseField).toHaveValue('10')
  await page.getByRole('button', { name: 'Desa amb aquesta tria' }).click()
  await expect(page.locator('#expense-save-state')).toHaveText('Tot desat.')
  expect((await get()).withholding).toMatchObject({ typeId: irpf, base: '10.00' })
  await expect(baseField).toHaveValue('10.00')
})

test('keyboard only: in the closed period the fiscal fields are read only and paying still works', async ({ page }) => {
  const run = test.info().project.name
  await open(page, `/accounting/expenses/${state[`locked:${run}`]}`)
  await expect(page.getByRole('status').filter({ hasText: /Període tancat fins al / })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Proveïdor' })).toBeDisabled()
  await expect(page.getByLabel('Data del document')).toBeDisabled()
  await expect(page.getByRole('combobox', { name: 'Categoria' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Arxiva', exact: true })).toHaveCount(0)
  // The concept is not fiscal: it can still be edited.
  await expect(page.getByRole('textbox', { name: /^Concepte/ })).toBeEnabled()

  await tabTo(page, async () => (await focusText(page)) === 'Marca com a pagada')
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: /^Marca com a pagada: / })
  await expect(dialog).toBeVisible()
  await tabTo(page, async () => (await inside(dialog)) && (await focusText(page)) === 'Marca com a pagada', { max: 12 })
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('region', { name: /^Pagament/ })).toContainText('Pagada')
  expect(await focusText(page)).toBe('Desfés el pagament')
  await noSideScroll(page)
})

test('keyboard only: «Nova despesa» from the command palette', async ({ page }) => {
  await open(page, '/today')
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.locator('#palette-list')
  await expect(palette.getByRole('option', { name: /^Nova despesa/ })).toBeVisible()
  await page.keyboard.type('despesa')
  await expect(palette.getByRole('option', { name: /^Nova despesa/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/expenses\/new$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Nova despesa' })).toBeVisible()
})
