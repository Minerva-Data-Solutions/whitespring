// payroll-dividends (v0.41.0): «Personal i socis» from the menu's accounting group; an employee and a partner added
// from their tabs (the form opens with the focus on the name, and saving gives it back to «Nou …»); a payroll whose
// CASS, net and cost the server works out while it is typed, recorded as paid from the bank: the account goes down by
// the net and the home counts the cost as personnel; a dividend paid with the company card: the card goes down by the
// net, and the home says it apart, never as an expense. Desktop and 375 px, axe clean with each form open, no
// horizontal scroll; each run makes its own employee and partner (the same admin runs both projects).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.use({ storageState: 'e2e/.state/admin.json' })

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
const fmt = (page: Page, amount: string) => page.evaluate(a => new Intl.NumberFormat('ca', { style: 'currency', currency: 'EUR' }).format(a as unknown as number), amount)
const cents = (amount: string) => Math.round(Number(amount) * 100)
async function axeClean(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(r.violations.map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
async function api<T>(page: Page, path: string) {
  const res = await page.request.get(path)
  expect(res.status(), path).toBe(200)
  return await res.json() as T
}
interface Account { id: string, name: string, balance: string }

test('a payroll paid from the bank and a dividend paid with the card', async ({ page }) => {
  const run = test.info().project.name
  const company = (await api<{ id: string, name: string }[]>(page, '/api/v1/legal-entities')).find(e => e.name === 'Exemple Serveis')!
  const accounts = await api<Account[]>(page, `/api/v1/legal-entities/${company.id}/bank-accounts`)
  const bank = accounts.find(a => a.name === 'Compte principal')!
  const card = accounts.find(a => a.name === 'Targeta de l\'empresa')!
  const balance = async (a: Account) => (await api<Account>(page, `/api/v1/bank-accounts/${a.id}`)).balance

  // The menu's accounting group leads here (on a phone, behind «Més»).
  await open(page, '/accounting')
  if (mobile(page)) await page.getByRole('button', { name: /^Més/ }).click()
  await page.getByRole('link', { name: 'Personal i socis' }).first().click()
  await page.waitForURL(/\/accounting\/people$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Personal i socis' })).toBeVisible()
  const picker = page.getByRole('combobox', { name: 'Societat', exact: true })
  if (await picker.count()) await picker.selectOption({ label: company.name })

  // ---- an employee and a partner
  const employee = `Treballador ${run}`
  await page.getByRole('tab', { name: 'Empleats', exact: true }).click()
  await page.getByRole('button', { name: 'Nou empleat', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Nom i cognoms' })).toBeFocused()
  await page.keyboard.type(employee)
  await page.getByRole('textbox', { name: /^NIA/ }).fill('NIA-E2E')
  await axeClean(page)
  await page.getByRole('button', { name: 'Afegeix', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: employee })).toContainText('NIA NIA-E2E')
  await expect(page.getByRole('button', { name: 'Nou empleat', exact: true })).toBeFocused()

  const partner = `Soci ${run}`
  await page.getByRole('tab', { name: 'Socis', exact: true }).click()
  await page.getByRole('button', { name: 'Nou soci', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Nom', exact: true })).toBeFocused()
  await page.keyboard.type(partner)
  await page.getByRole('button', { name: 'Afegeix', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: partner })).toBeVisible()
  if (mobile(page)) await noSideScroll(page)

  // ---- a payroll: the server works out the CASS (6,5 % and 15,5 %), the net and the cost while it is typed
  await page.getByRole('tab', { name: 'Nòmines', exact: true }).click()
  await page.getByRole('button', { name: 'Nova nòmina', exact: true }).click()
  const form = page.locator('#payroll-form')
  await expect(form.getByRole('combobox', { name: 'Empleat' })).toBeFocused()
  await form.getByRole('combobox', { name: 'Empleat' }).selectOption({ label: employee })
  await form.getByRole('textbox', { name: 'Brut', exact: true }).fill('1850')
  const calc = form.locator('dl')
  await expect(calc).toContainText(await fmt(page, '120.25'))
  await expect(calc).toContainText(await fmt(page, '1729.75'))
  await expect(calc).toContainText(await fmt(page, '286.75'))
  await expect(calc).toContainText(await fmt(page, '2136.75'))
  // Deductions over the gross: the server says so and nothing is saved.
  await form.getByRole('textbox', { name: /^Retenció d'IRPF/ }).fill('2000')
  await expect(form.getByRole('alert')).toHaveText('Les deduccions superen el brut: el net no pot ser negatiu.')
  await form.getByRole('textbox', { name: /^Retenció d'IRPF/ }).fill('')
  await expect(calc).toContainText(await fmt(page, '1729.75'))

  await form.getByRole('checkbox', { name: 'Ja s\'ha pagat' }).check()
  await form.getByRole('combobox', { name: 'Pagada des de' }).selectOption(bank.id)
  await axeClean(page)
  if (mobile(page)) await noSideScroll(page)
  const bankBefore = await balance(bank)
  await form.getByRole('button', { name: 'Registra la nòmina' }).click()
  await expect(page.getByText('Nòmina registrada i pagada: el net ja surt a tresoreria.')).toBeVisible()
  const row = page.getByRole('listitem').filter({ hasText: employee })
  await expect(row).toContainText(`net ${await fmt(page, '1729.75')}`)
  await expect(row).toContainText('Pagada el')
  expect(cents(await balance(bank))).toBe(cents(bankBefore) - 172975)

  // ---- a dividend paid with the company card: the net leaves the card, it is never an expense
  await page.getByRole('tab', { name: 'Dividends', exact: true }).click()
  await page.getByRole('button', { name: 'Nou dividend', exact: true }).click()
  const dform = page.locator('#distribution-form')
  await dform.getByRole('combobox', { name: 'Soci' }).selectOption({ label: partner })
  await dform.getByRole('textbox', { name: 'Brut', exact: true }).fill('810')
  await expect(dform).toContainText(`Net pagat${await fmt(page, '810.00')}`)
  await dform.getByRole('combobox', { name: 'Pagat des de' }).selectOption(card.id)
  await axeClean(page)
  if (mobile(page)) await noSideScroll(page)
  const cardBefore = await balance(card)
  await dform.getByRole('button', { name: 'Registra el dividend' }).click()
  await expect(page.getByText('Dividend registrat: el net ja surt a tresoreria.')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: partner })).toContainText(`Net ${await fmt(page, '810.00')} pagat`)
  expect(cents(await balance(card))).toBe(cents(cardBefore) - 81000)

  // The card's movements say what it was; the home counts the payroll as personnel and the dividend apart.
  await open(page, `/accounting/accounts/${card.id}`)
  await expect(page.getByRole('main')).toContainText('Dividend pagat')
  const home = await api<{ figures: { personnel: string | null, distributions: string | null }, expensesByCategory: { kind: string }[] }>(page, `/api/v1/accounting/dashboard?legalEntityId=${company.id}`)
  expect(cents(home.figures.personnel!)).toBeGreaterThanOrEqual(213675)
  expect(cents(home.figures.distributions!)).toBeGreaterThanOrEqual(81000)
  expect(home.expensesByCategory.some(c => c.kind === 'personnel')).toBe(true)
  if (mobile(page)) await noSideScroll(page)
})
