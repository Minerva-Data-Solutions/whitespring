// accounting-treasury OR-8 (A19): the accounting home and treasury with the keyboard and a visible focus — the menu's
// «Comptabilitat» group marks its entry on every detail page (the old `?tab=` links are in accounting.spec.ts); on the
// home, the period, the currency and «Facturat | Cobrat i pagat» change from the keyboard and every figure is the API's,
// formatted; a chart's month is chosen with «‹ ›» and a sentence of its own says its values; «Mostra la taula mensual» opens a chart's
// table, and a figure (overdue receivables, a category) opens its list
// with the filter shown; an account opened from Inici › Comptes takes a transfer and an adjustment through dialogs that
// keep the focus (Esc closes them and gives it back), both balances move, the adjustment is deleted after a
// confirmation and «Exporta» carries the period; Configuració › Comptes adds a cash box without an IBAN with an opening
// balance and edits it; Vendes › Factures › «Exporta» carries the period in both registers. Desktop and 375 px, no
// horizontal scroll; each run makes its own accounts (the same admin runs both projects).
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as Record<string, string>
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const focusText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
const focusAria = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
const focusLabel = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLInputElement | null
  if (!el) return ''
  return (el.labels?.[0]?.querySelector('span') ?? el.labels?.[0])?.textContent?.trim() ?? el.getAttribute('aria-label') ?? ''
})
async function focusShown(page: Page) {
  expect(await page.evaluate(() => {
    // A visually hidden radio draws its ring on the segmented control around it.
    const el = document.activeElement as HTMLElement
    const s = getComputedStyle(el.closest('.seg') ?? el)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
}
/** Tab (or Shift+Tab) until `done`, at most `max` presses. */
async function tabTo(page: Page, done: () => Promise<boolean>, { max = 150, back = false } = {}) {
  for (let i = 0; i < max && !(await done()); i++) await page.keyboard.press(back ? 'Shift+Tab' : 'Tab')
  expect(await done()).toBe(true)
}
const inside = (box: Locator) => box.evaluate(d => d.contains(document.activeElement))
/** A modal keeps the focus: a full round of Tab never leaves it. */
async function trapped(page: Page, dialog: Locator) {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await inside(dialog), 'focus stays in the dialog').toBe(true)
  }
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Andorra' }).format(new Date())
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024
/** As the page writes an amount (useFormat → Intl, Catalan). */
const fmt = (page: Page, amount: string, currency: string) => page.evaluate(([a, c]) => new Intl.NumberFormat('ca', { style: 'currency', currency: c! }).format(a as unknown as number), [amount, currency])

interface Figures { income: string, expenses: string, result: string }
interface Outstanding { currency: string, total: string, overdue: string, overdueCount: number }
interface Month { month: string, cashIn: string, cashOut: string, net: string }
interface Dashboard {
  legalEntity: { id: string, name: string, currency: string }, from: string, to: string, currency: string, expensesApply: boolean, hasActivity: boolean, figures: Figures & { recordedExpenses: string | null, depreciation: string | null },
  months: Month[], cashTotals: { in: string, out: string, net: string }, receivables: Outstanding
  expensesByCategory: ({ kind: 'category', category: { id: string, name: string }, amount: string } | { kind: 'personnel', category: null, amount: string })[]
}
const dashboard = async (page: Page, q: Record<string, string> = {}) => {
  const res = await page.request.get(`/api/v1/accounting/dashboard?${new URLSearchParams(q)}`)
  expect(res.status()).toBe(200)
  return await res.json() as Dashboard
}
/**
 * The three figures and «Per cobrar» say what the API says, formatted as the page formats money. By role and name, not
 * by position: each figure is a region named after it (the layout of the home may change; what it says may not). The
 * names follow the basis: «Ingressos · Despeses · Resultat», or in «Cobrat i pagat» «Entrades · Sortides · Variació
 * de caixa». In another currency than the company's there is no result: the income of that currency leads
 * («Ingressos en USD») and «Resultat» says it is not available.
 */
async function figuresMatch(page: Page, d: Dashboard, basis: 'accrual' | 'cash') {
  const main = page.getByRole('main')
  await expect(main.locator('[aria-busy="true"]')).toHaveCount(0)
  // On a phone the controls may be folded under «Canvia»: the chosen basis is checked all the same.
  await expect(main.getByRole('radio', { name: basis === 'cash' ? 'Cobrat i pagat' : 'Facturat', includeHidden: true })).toBeChecked()
  const figure = (name: string) => main.getByRole('region', { name, exact: true })
  const unsigned = (a: string) => fmt(page, a.replace(/^-/, ''), d.currency)
  const [income, expenses, result] = basis === 'cash' ? ['Entrades', 'Sortides', 'Variació de caixa'] : ['Ingressos', 'Despeses', 'Resultat']
  if (!d.expensesApply) {
    await expect(figure(`${income} en ${d.currency}`)).toContainText(await unsigned(d.figures.income))
    await expect(figure(result)).toContainText(`Resultat no disponible: les despeses es registren en ${d.legalEntity.currency}.`)
    await expect(figure(expenses)).toHaveCount(0)
  }
  else {
    // A result that leaves something out is «provisional», and says right under it what is missing (UI review round 6).
    const gaps = d.incompleteExpenses > 0 || (basis !== 'cash' && d.unknownDepreciation > 0)
    const lead = figure(gaps ? `${result} provisional` : result)
    await expect(figure(income)).toContainText(await unsigned(d.figures.income))
    await expect(figure(expenses)).toContainText(await unsigned(d.figures.expenses))
    await expect(lead).toContainText(await unsigned(d.figures.result))
    if (basis !== 'cash' && d.unknownDepreciation > 0) {
      await expect(lead).toContainText('Falta amortització per incloure; el resultat pot disminuir.')
      await expect(lead.getByRole('link', { name: 'Revisa els actius' })).toHaveAttribute('href', `/accounting/expenses?tab=assets&legalEntityId=${d.legalEntity.id}`)
    }
  }
  const owed = figure(`Per cobrar · ${d.receivables.currency}`)
  if (d.receivables.overdueCount) {
    await expect(owed).toContainText(await fmt(page, d.receivables.total, d.receivables.currency))
    await expect(owed).toContainText(await fmt(page, d.receivables.overdue, d.receivables.currency))
  }
}

test('the «Comptabilitat» group marks its entry on every page and detail page; from the keyboard', async ({ page }) => {
  const entity = (await (await page.request.get('/api/v1/legal-entities')).json() as { id: string, name: string }[]).find(e => e.name === 'Exemple Serveis')!
  const pages: [string, string][] = [
    ['/accounting', 'Inici'],
    [`/accounting/accounts/${state.mainAccountId}`, 'Inici'],
    [`/accounting/sales?legalEntityId=${entity.id}`, 'Vendes'],
    [`/accounting/invoices/${state.issuedInvoiceId}`, 'Vendes'],
    [`/accounting/quotes/${state.quoteId}`, 'Vendes'],
    [`/accounting/expenses/${state.expenseId}`, 'Despeses'],
    ['/accounting/expenses/new', 'Despeses'],
    [`/accounting/assets/${state.assetId}`, 'Despeses'],
    ['/accounting/people', 'Personal i socis'],
    ['/accounting/settings', 'Configuració'],
  ]
  const group = page.getByRole('navigation', { name: 'Menú' }).getByRole('group', { name: 'Comptabilitat' })
  for (const [path, entry] of pages) {
    await open(page, path)
    if (mobile(page)) await page.getByRole('button', { name: /^Més(?! accions)/ }).click() // a quote has «Més accions»
    await expect(group.getByRole('link')).toHaveText(['Inici', 'Vendes', 'Despeses', 'Personal i socis', 'Configuració'])
    for (const name of ['Inici', 'Vendes', 'Despeses', 'Personal i socis', 'Configuració']) {
      if (name === entry) await expect(group.getByRole('link', { name, exact: true }), `${path} → ${name}`).toHaveAttribute('aria-current', 'page')
      else await expect(group.getByRole('link', { name, exact: true }), `${path} ≠ ${name}`).not.toHaveAttribute('aria-current')
    }
    await noSideScroll(page)
  }

  // From «Avui», the keyboard reaches each entry of the group (on a phone, behind «Més»).
  await open(page, '/today')
  if (mobile(page)) {
    await tabTo(page, async () => (await focusText(page)).startsWith('Més'))
    await focusShown(page)
    await page.keyboard.press('Enter')
  }
  const inGroup = (name: string) => page.evaluate(n => document.activeElement?.closest('[role=group]')?.textContent?.includes('Comptabilitat') === true && document.activeElement?.textContent?.trim() === n, name)
  await tabTo(page, () => inGroup('Despeses'))
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/expenses$/)
  await expect(page.getByRole('tab', { name: 'Despeses', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('keyboard only: the home\'s period, currency and basis; every figure is the API\'s', async ({ page }) => {
  await open(page, '/accounting')
  await expect(page.getByRole('heading', { level: 1, name: 'Inici' })).toBeVisible()
  const year = Number(today().slice(0, 4))
  // This year by default, by accrual, in the company's currency.
  await figuresMatch(page, await dashboard(page, { from: `${year}-01`, to: today().slice(0, 7), basis: 'accrual' }), 'accrual')

  // On a phone the controls fold into one line: «Canvia» (a disclosure button) opens them.
  if (mobile(page)) {
    await expect(page.getByText(/Aquest any · EUR$/)).toBeVisible()
    await tabTo(page, async () => (await focusText(page)).startsWith('Canvia'))
    await focusShown(page)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Canvia/ })).toHaveAttribute('aria-expanded', 'true')
  }
  // The period: «Any passat» typed on the select.
  await tabTo(page, async () => (await focusLabel(page)) === 'Període')
  await focusShown(page)
  await page.keyboard.type('Any passat')
  await expect(page.getByRole('combobox', { name: 'Període' })).toHaveValue('lastYear')
  await expect(page).toHaveURL(/[?&]period=lastYear/)
  const lastYear = { from: `${year - 1}-01`, to: `${year - 1}-12` }
  await figuresMatch(page, await dashboard(page, { ...lastYear, basis: 'accrual' }), 'accrual')

  // The currency (the company has a cash box in dollars): expenses are only in euros, so they do not apply.
  await tabTo(page, async () => (await focusLabel(page)) === 'Moneda', { max: 6 })
  await focusShown(page)
  await page.keyboard.type('USD')
  await expect(page.getByRole('combobox', { name: 'Moneda' })).toHaveValue('USD')
  const usd = await dashboard(page, { ...lastYear, basis: 'accrual', currency: 'USD' })
  expect(usd.expensesApply).toBe(false)
  await figuresMatch(page, usd, 'accrual')
  // What the currency filters is said by the controls; with nothing in dollars in the period, one line replaces the detail.
  await expect(page.getByText('La moneda filtra les factures i els cobraments. Les despeses es registren en EUR; els comptes mostren la seva moneda.')).toBeVisible()
  if (!usd.hasActivity) {
    await expect(page.getByText('No hi ha ingressos ni cobraments en USD en aquest període. Les despeses es registren en EUR.')).toBeVisible()
    // The cash flow stays at the top (the top always has the same shape) and says it in one line: no drawing of zeros.
    const usdFlow = page.getByRole('region', { name: 'Flux de caixa', exact: true })
    await expect(usdFlow).toContainText(/No hi ha (dades|moviment) (per a|en) aquest període\./)
    await expect(usdFlow.getByRole('img')).toHaveCount(0)
  }
  await page.waitForTimeout(1100) // the select's type-ahead starts again after a pause
  await page.keyboard.type('EUR')
  await expect(page.getByRole('combobox', { name: 'Moneda' })).toHaveValue('EUR')

  // «Facturat | Cobrat i pagat»: two radio buttons beside «Resultat del període» (v0.35.0: past today's cards and the cash
  // flow, which do not depend on it), the arrow keys choose; what the basis means is said under them.
  await tabTo(page, async () => page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type === 'radio'), { max: 30 })
  await expect(page.getByRole('radio', { name: 'Facturat' })).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Cobrat i pagat' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Cobrat i pagat' })).toBeFocused()
  await expect(page.getByText('Cobrat i pagat: segons la data en què has cobrat o pagat.')).toBeVisible()
  await expect(page).toHaveURL(/[?&]basis=cash/)
  await figuresMatch(page, await dashboard(page, { ...lastYear, basis: 'cash' }), 'cash')
  await expect(page.getByRole('region', { name: 'Flux de caixa', exact: true })).toBeVisible()
  await noSideScroll(page)
})

test('keyboard only: «Mostra la taula mensual» opens a chart\'s table; a figure opens its list, filtered', async ({ page }) => {
  await open(page, '/accounting')
  const d = await dashboard(page, { from: `${today().slice(0, 4)}-01`, to: today().slice(0, 7), basis: 'accrual' })

  // A month of the cash flow, from the keyboard: «Mes anterior» moves the chosen month and a sentence of its own (a live
  // region) says that month's values, the API's, named by the month (never read as the period's totals).
  const flow = page.getByRole('region', { name: 'Flux de caixa', exact: true })
  const monthSelect = flow.getByRole('combobox', { name: 'Mes: Flux de caixa', exact: true })
  const chosen = Number(await monthSelect.inputValue())
  expect(chosen).toBeGreaterThan(0)
  await tabTo(page, async () => (await inside(flow)) && (await focusAria(page)) === 'Mes anterior — Flux de caixa')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(monthSelect).toHaveValue(String(chosen - 1))
  const readout = flow.locator('[aria-live="polite"]')
  const prev = d.months[chosen - 1]!
  const prevName = await monthSelect.locator('option:checked').textContent()
  await expect(readout).toContainText(`${prevName}: entrades ${await fmt(page, prev.cashIn, d.currency)} · sortides ${await fmt(page, prev.cashOut, d.currency)}`)
  // The period's totals, the server's: «Entrades − Sortides = Variació de caixa» (beside the drawing on a wide screen,
  // under it on a phone, where a legend of names and marks goes above it).
  const totals = flow.getByRole('list', { name: 'Totals del període' })
  await expect(totals.getByRole('listitem')).toHaveCount(3)
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  await expect(totals.getByRole('listitem').nth(0)).toHaveText(new RegExp(`^\\s*Entrades\\s*↑\\s*${esc(await fmt(page, d.cashTotals.in, d.currency))}\\s*$`))
  await expect(totals.getByRole('listitem').nth(1)).toHaveText(new RegExp(`^\\s*−\\s*menys\\s*Sortides\\s*↓\\s*${esc(await fmt(page, d.cashTotals.out, d.currency))}\\s*$`))
  await expect(totals.getByRole('listitem').nth(2)).toContainText('igual a Variació de caixa')
  if (mobile(page)) await expect(flow.getByRole('list', { name: 'Llegenda' })).toHaveText(/^\s*Entrades\s*↑\s*Sortides\s*↓\s*Variació de caixa\s*$/)
  else await expect(flow.getByRole('list', { name: 'Llegenda' })).toBeHidden()

  // The cash flow's table has one row per month of the period.
  await tabTo(page, async () => (await inside(flow)) && (await focusText(page)).startsWith('Mostra la taula mensual'))
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(flow.getByRole('button', { name: 'Amaga la taula mensual: Flux de caixa' })).toHaveAttribute('aria-expanded', 'true')
  const flowData = flow.getByRole('region', { name: 'Dades: Flux de caixa' })
  await expect(flowData.getByRole('table')).toBeVisible()
  await expect(flowData.locator('tbody tr')).toHaveCount(d.months.length)
  await page.keyboard.press('Tab')
  await expect(flowData).toBeFocused() // a wide table scrolls inside its own region
  await focusShown(page)

  // Expenses per category: a list (full names, amounts, bars), each row one link to the expenses of the period, named
  // «Mostra les despeses de …» (UI review round 4); under it, how they add up to the expenses of the period (with
  // depreciation apart).
  const top = d.expensesByCategory.find(c => c.kind === 'category')!
  const categories = page.getByRole('region', { name: 'Despeses per categoria', exact: true })
  await expect(categories.getByRole('listitem').filter({ hasText: top.category.name }).first()).toContainText(await fmt(page, top.amount, d.currency))
  const money = (a: string | null) => fmt(page, a!, d.currency)
  await expect(categories).toContainText(Number(d.figures.depreciation) !== 0
    ? `Per categoria ${await money(d.figures.recordedExpenses)} + amortització ${await money(d.figures.depreciation)} = despeses ${await money(d.figures.expenses)}`
    : `Despeses del període: ${await money(d.figures.recordedExpenses)}.`)
  const topLink = categories.getByRole('link', { name: `Mostra les despeses de ${top.category.name}` }).first()
  await tabTo(page, async () => topLink.evaluate(el => el === document.activeElement), { max: 30 })
  await expect(topLink).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/expenses(\?|$)/)
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Despeses', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /^Filtres/ })).toHaveAttribute('aria-expanded', 'true')
  const category = page.getByRole('combobox', { name: 'Categoria', exact: true })
  await expect(category).toHaveValue(top.category.id)
  await expect(category.locator('option:checked')).toHaveText(top.category.name)
  await noSideScroll(page)

  // «Per cobrar» › «Mostra les factures vençudes»: the invoices overdue today, as many as the home says.
  await open(page, '/accounting')
  const owed = page.getByRole('region', { name: `Per cobrar · ${d.receivables.currency}`, exact: true })
  await expect(owed).toContainText(await fmt(page, d.receivables.overdue, d.receivables.currency))
  await tabTo(page, async () => (await inside(owed)) && (await focusText(page)).endsWith('Mostra les factures vençudes'))
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/sales(\?|$)/)
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Factures', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /^Filtres/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('combobox', { name: 'Cobrament', exact: true })).toHaveValue('overdue')
  // The list says what it shows (not «every invoice»).
  // Opened from a link, the card's heading is what it shows, with the company under it (UI review round 5).
  await expect(page.getByRole('heading', { level: 2, name: 'Factures vençudes', exact: true })).toBeVisible()
  await expect(page.getByText(new RegExp(`^${d.legalEntity.name} — `))).toBeVisible()
  const rows = page.getByRole('tabpanel').locator('ul.rows > li')
  await expect(rows).toHaveCount(d.receivables.overdueCount)
  for (const row of await rows.all()) await expect(row).toContainText('Vençuda')
  await noSideScroll(page)
})

test('keyboard only: an account from Inici › Comptes — a transfer and an adjustment, both balances, delete, «Exporta»', async ({ page }) => {
  const run = test.info().project.name
  const entity = (await (await page.request.get('/api/v1/legal-entities')).json() as { id: string, name: string }[]).find(e => e.name === 'Exemple Serveis')!
  const make = async (name: string) => {
    const res = await page.request.post(`/api/v1/legal-entities/${entity.id}/bank-accounts`, { data: { name, kind: 'cash', openingBalance: '100.00', openingDate: today(), isDefault: false } })
    expect(res.status()).toBe(200)
    return (await res.json() as { id: string }).id
  }
  // Names that differ from the first letter between the two runs: «Al compte» is picked by typing the name.
  const tag = run.endsWith('-mobile') ? 'Mòbil' : 'Escriptori'
  const from = { name: `${tag} origen`, id: await make(`${tag} origen`) }
  const to = { name: `${tag} destí`, id: await make(`${tag} destí`) }

  await open(page, '/accounting')
  const accounts = page.getByRole('region', { name: /^Comptes/ })
  // Three accounts show, the rest behind «Mostra'n N més» (UI review rounds 4 and 5): opened from the keyboard.
  const more = accounts.getByRole('button', { name: /^Mostra'n \d+ més$/ })
  if (await more.count()) {
    await tabTo(page, async () => more.evaluate(el => el === document.activeElement), { max: 200 })
    await focusShown(page)
    await page.keyboard.press('Enter')
    await expect(accounts.getByRole('button', { name: 'Mostra\'n menys' })).toHaveAttribute('aria-expanded', 'true')
  }
  await expect(accounts.getByRole('listitem').filter({ hasText: from.name })).toContainText('100,00')
  await tabTo(page, async () => (await inside(accounts)) && (await focusText(page)).startsWith(from.name), { max: 200 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(new RegExp(`/accounting/accounts/${from.id}$`))
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: from.name })).toBeVisible()
  const balance = page.getByRole('region', { name: 'Saldo', exact: true }).locator('dd').first()
  await expect(balance).toHaveText('100,00 €')

  // «Transferència»: Esc closes and gives the focus back; the dialog keeps it.
  await tabTo(page, async () => (await focusText(page)) === 'Transferència')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const transfer = page.getByRole('dialog', { name: `Transferència des de ${from.name}` })
  await expect(transfer).toBeVisible()
  await expect(transfer.getByRole('combobox', { name: 'Al compte' })).toBeEnabled()
  expect(await inside(transfer)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(transfer).toBeHidden()
  expect(await focusText(page)).toBe('Transferència')
  await page.keyboard.press('Enter')
  await expect(transfer.getByRole('combobox', { name: 'Al compte' })).toBeEnabled()
  await trapped(page, transfer)
  await tabTo(page, async () => (await inside(transfer)) && (await focusLabel(page)) === 'Al compte', { max: 12 })
  await focusShown(page)
  await page.keyboard.type(to.name)
  await expect(transfer.getByRole('combobox', { name: 'Al compte' })).toHaveValue(to.id)
  await expect(transfer.getByLabel('Data')).toHaveValue(today())
  await tabTo(page, async () => (await inside(transfer)) && (await focusLabel(page)) === 'Import (EUR)', { max: 8 })
  await focusShown(page)
  await page.keyboard.type('40')
  await tabTo(page, async () => (await inside(transfer)) && (await focusLabel(page)).startsWith('Concepte'), { max: 4 })
  await page.keyboard.type(`Canvi per a ${run}`)
  await tabTo(page, async () => (await inside(transfer)) && (await focusText(page)) === 'Anota-ho', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(transfer).toBeHidden()
  expect(await focusText(page)).toBe('Transferència')
  await expect(balance).toHaveText('60,00 €')
  const table = page.getByRole('region', { name: new RegExp(`^Moviments de ${from.name} del `) })
  await expect(table).toContainText(`Transferència a ${to.name}`)

  // «Ajust»: an exit with a concept (the sign comes from «Sentit», never typed).
  await page.keyboard.press('Tab')
  expect(await focusText(page)).toBe('Ajust')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const adjustment = page.getByRole('dialog', { name: `Ajust de ${from.name}` })
  await expect(adjustment).toBeVisible()
  await expect(adjustment.getByRole('radio', { name: 'Sortida (resta del saldo)' })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(adjustment).toBeHidden()
  expect(await focusText(page)).toBe('Ajust')
  await page.keyboard.press('Enter')
  await expect(adjustment).toBeVisible()
  await trapped(page, adjustment)
  await tabTo(page, async () => (await inside(adjustment)) && (await focusLabel(page)) === 'Import (EUR)', { max: 12 })
  await focusShown(page)
  await page.keyboard.type('5')
  await page.keyboard.press('Tab')
  await page.keyboard.type(`Comissió ${run}`)
  await tabTo(page, async () => (await inside(adjustment)) && (await focusText(page)) === 'Anota-ho', { max: 6 })
  await page.keyboard.press('Enter')
  await expect(adjustment).toBeHidden()
  expect(await focusText(page)).toBe('Ajust')
  await expect(balance).toHaveText('55,00 €')
  await expect(table).toContainText(`Comissió ${run}`)

  // Delete the adjustment: the button names the movement; a confirmation first; the focus lands on «Moviments».
  await tabTo(page, async () => { const a = await focusAria(page); return a.startsWith('Esborra l\'ajust del ') && a.endsWith(`: Comissió ${run}`) })
  await focusShown(page)
  await page.keyboard.press('Enter')
  const ask = page.getByRole('dialog', { name: 'Vols esborrar aquest moviment?' })
  await expect(ask).toBeVisible()
  await expect(ask).toContainText('Sortida 5,00 €')
  await expect(ask).toContainText('L\'ajust desapareix i canvia el saldo de ')
  await tabTo(page, async () => (await inside(ask)) && (await focusText(page)) === 'Esborra', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(ask).toBeHidden()
  await expect(page.getByRole('heading', { level: 2, name: 'Moviments' })).toBeFocused()
  await expect(balance).toHaveText('60,00 €')
  await expect(table).not.toContainText(`Comissió ${run}`)

  // «Exporta»: the CSV of the period on screen; Esc closes it and gives the focus back.
  await page.keyboard.press('Tab')
  expect(await focusText(page)).toBe('Exporta')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const csv = page.getByRole('link', { name: 'Moviments del període (CSV)' })
  await expect(csv).toBeVisible()
  const href = (await csv.getAttribute('href'))!
  const start = new Date(Date.parse(`${today()}T00:00:00Z`) - 89 * 86_400_000).toISOString().slice(0, 10)
  expect(href).toBe(`/api/v1/bank-accounts/${from.id}/movements/export?from=${start}&to=${today()}`)
  await page.keyboard.press('Tab')
  await expect(csv).toBeFocused()
  await focusShown(page)
  await page.keyboard.press('Escape')
  await expect(csv).toBeHidden()
  expect(await focusText(page)).toBe('Exporta')
  const res = await page.request.get(href)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('text/csv')
  expect(await res.text()).toContain(`Canvi per a ${run}`)
  await noSideScroll(page)

  // The other account got the transfer: 100 + 40.
  await open(page, '/accounting')
  if (await more.count()) await more.click()
  await expect(accounts.getByRole('listitem').filter({ hasText: to.name })).toContainText('140,00')
  await expect(accounts.getByRole('listitem').filter({ hasText: from.name })).toContainText('60,00')
})

test('keyboard only: Configuració › Comptes — a cash box without an IBAN, with an opening balance; then edited', async ({ page }) => {
  const run = test.info().project.name
  const name = `Caixa del taller ${run}`
  await open(page, '/accounting/settings')
  const section = page.locator('#cfg-banks')
  await tabTo(page, async () => (await focusText(page)) === 'Afegeix un compte')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(section.getByRole('heading', { name: 'Nou compte' })).toBeVisible()
  // The focus starts on the name.
  await expect(section.getByRole('textbox', { name: 'Nom' })).toBeFocused()
  await focusShown(page)
  await page.keyboard.type(name)
  await page.keyboard.press('Tab')
  await expect(section.getByRole('combobox', { name: 'Tipus' })).toBeFocused()
  await page.keyboard.type('Caixa')
  await expect(section.getByRole('combobox', { name: 'Tipus' })).toHaveValue('cash')
  // A cash box does not ask for an IBAN.
  const iban = section.getByRole('textbox', { name: /^IBAN/ })
  await expect(iban).not.toHaveAttribute('required')
  await expect(iban).toHaveAccessibleName('IBAN (opcional)')
  await tabTo(page, async () => (await focusLabel(page)).startsWith('Saldo inicial'), { max: 8 })
  await focusShown(page)
  await page.keyboard.type('150,50')
  await tabTo(page, async () => (await focusText(page)) === 'Afegeix', { max: 12 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(section.getByRole('heading', { name: 'Nou compte' })).toBeHidden()
  expect(await focusText(page)).toBe('Afegeix un compte')
  const row = section.getByRole('listitem').filter({ has: page.getByRole('link', { name: `Moviments de ${name}` }) })
  await expect(row).toContainText('Caixa')
  await expect(row).toContainText('Saldo inicial 150,50 €')

  // «Edita» opens the same form with the saved values; only what changed travels.
  await tabTo(page, async () => (await focusAria(page)) === `Edita ${name}`)
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(section.getByRole('heading', { name: `Edita ${name}` })).toBeVisible()
  await expect(section.getByRole('textbox', { name: 'Nom' })).toHaveValue(name)
  await tabTo(page, async () => (await focusLabel(page)).startsWith('Saldo inicial'), { max: 8 })
  await expect(page.locator(':focus')).toHaveValue('150.5')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('200')
  await tabTo(page, async () => (await focusText(page)) === 'Desa', { max: 12 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(section.getByRole('heading', { name: `Edita ${name}` })).toBeHidden()
  expect(await focusAria(page)).toBe(`Edita ${name}`)
  await expect(row).toContainText('Saldo inicial 200,00 €')

  const entity = (await (await page.request.get('/api/v1/legal-entities')).json() as { id: string, name: string }[]).find(e => e.name === 'Exemple Serveis')!
  const saved = (await (await page.request.get(`/api/v1/legal-entities/${entity.id}/bank-accounts`)).json() as { name: string, kind: string, iban: string | null, openingBalance: string, balance: string }[]).find(a => a.name === name)!
  expect(saved).toMatchObject({ kind: 'cash', iban: null, openingBalance: '200.00', balance: '200.00' })
  await noSideScroll(page)
})

test('keyboard only: Vendes › Factures › «Exporta» — both registers carry the company and the period', async ({ page }) => {
  await open(page, '/accounting/sales?tab=invoices')
  const entity = (await (await page.request.get('/api/v1/legal-entities')).json() as { id: string, name: string }[]).find(e => e.name === 'Exemple Serveis')!
  await tabTo(page, async () => (await focusText(page)) === 'Exporta')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const register = page.getByRole('link', { name: 'Registre de factures emeses (CSV)' })
  const payments = page.getByRole('link', { name: 'Registre de cobraments (CSV)' })
  await expect(register).toBeVisible()
  // This quarter by default.
  const y = Number(today().slice(0, 4))
  const q = Math.floor((Number(today().slice(5, 7)) - 1) / 3)
  const end = new Date(Date.UTC(y, q * 3 + 3, 0)).toISOString().slice(0, 10)
  const quarter = `legalEntityId=${entity.id}&from=${y}-${String(q * 3 + 1).padStart(2, '0')}-01&to=${end}`
  await expect(register).toHaveAttribute('href', `/api/v1/invoices/register?${quarter}`)
  await expect(payments).toHaveAttribute('href', `/api/v1/invoice-payments/register?${quarter}`)

  await page.keyboard.press('Tab')
  await expect(page.getByRole('combobox', { name: 'Període' })).toBeFocused()
  await focusShown(page)
  await page.keyboard.type('Any passat')
  const lastYear = `legalEntityId=${entity.id}&from=${y - 1}-01-01&to=${y - 1}-12-31`
  await expect(register).toHaveAttribute('href', `/api/v1/invoices/register?${lastYear}`)
  await expect(payments).toHaveAttribute('href', `/api/v1/invoice-payments/register?${lastYear}`)
  await tabTo(page, async () => (await focusText(page)) === 'Registre de cobraments (CSV)', { max: 12 })
  await focusShown(page)
  await page.keyboard.press('Escape')
  await expect(register).toBeHidden()
  expect(await focusText(page)).toBe('Exporta')
  for (const link of [`/api/v1/invoices/register?${lastYear}`, `/api/v1/invoice-payments/register?${lastYear}`]) {
    const res = await page.request.get(link)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('text/csv')
  }
  await noSideScroll(page)
})
