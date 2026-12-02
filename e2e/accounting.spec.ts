// accounting-invoicing OR-11 (A19): invoicing with the keyboard only and a visible focus — create an invoice draft, add a
// catalogue line and a free line, change the unit, the discount and the tax, reorder the lines with their buttons, see
// the server's totals, issue it through the confirmation, register a payment, open «Rectifica» and cancel it; correct
// some lines of an invoice with the server's preview; and on a quote, build its billing plan (with the server's check
// of what is assigned; leaving with the plan unsaved asks first). A draft saved by someone else meanwhile keeps the
// person's edits and asks only about the field both changed. Dialogs keep the focus inside and give it back to the
// button that opened them; states are text, not only colour. Desktop and 375 px; each run makes its own documents (the
// same admin runs both).
import { readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { accountingClientId: string }
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const focusText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
const focusAria = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
const focusLabel = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null
  return el?.closest('label')?.querySelector('span')?.textContent?.trim() ?? el?.getAttribute('aria-label') ?? ''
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
/** A modal keeps the focus: a full round of Tab never leaves it. */
async function trapped(page: Page, dialog: Locator) {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await inside(dialog), 'focus stays in the dialog').toBe(true)
  }
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test('keyboard only: an invoice from draft to issued, paid in part, «Rectifica» cancelled', async ({ page }) => {
  await page.goto('/accounting')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Factures' })).toHaveAttribute('aria-selected', 'true')

  // «Nova factura» reveals the creation form with the focus on the client; Esc closes it and gives the focus back.
  await tabTo(page, async () => (await focusText(page)) === 'Nova factura')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const client = page.getByRole('combobox', { name: 'Client' })
  await expect(client).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(client).toHaveCount(0)
  expect(await focusText(page)).toBe('Nova factura')
  await page.keyboard.press('Enter')
  await expect(client).toBeFocused()
  await focusShown(page)
  // The client is one searchable field (a combobox searched on the server): typing highlights the first match, the
  // arrows move, Enter picks it and closes the list; then «Crea l'esborrany».
  await page.keyboard.type('Client Ex')
  await expect(client).toHaveAttribute('aria-expanded', 'true')
  const highlighted = () => client.evaluate(el => document.getElementById(el.getAttribute('aria-activedescendant') ?? '')?.textContent?.trim() ?? '')
  await expect.poll(highlighted).toBe('Client Exemple')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect.poll(highlighted).toBe('Client Exemple')
  await page.keyboard.press('Enter')
  await expect(client).toHaveValue('Client Exemple')
  await expect(client).toHaveAttribute('aria-expanded', 'false')
  await expect(client).toBeFocused()
  await tabTo(page, async () => (await focusText(page)) === 'Crea l\'esborrany', { max: 5 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/invoices\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Esborrany de factura' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(page.locator('.badge', { hasText: 'Esborrany' })).toBeVisible()

  // A catalogue line: its text, unit and price come from the item; the server proposes the tax (IGI).
  await tabTo(page, async () => (await focusLabel(page)) === 'Afegeix del catàleg')
  await focusShown(page)
  await page.keyboard.type('Hora')
  await page.keyboard.press('Tab')
  expect(await focusText(page)).toBe('Afegeix')
  await page.keyboard.press('Enter')
  const line = (n: number) => page.getByRole('group', { name: `Línia ${n}`, exact: true })
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toBeFocused()
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toHaveValue('Consultoria tècnica')
  await expect(line(1).getByRole('combobox', { name: 'Impost' })).toHaveValue(/^rate:/)

  // A free line: text, 3 hours at 50 with 10 % off, and «no tax» with its reason instead of the proposed rate.
  await tabTo(page, async () => (await focusText(page)) === 'Afegeix una línia')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(line(2).getByRole('textbox', { name: 'Concepte' })).toBeFocused()
  await page.keyboard.type('Revisió de textos')
  await page.keyboard.press('Tab')
  await focusShown(page)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('3')
  await page.keyboard.press('Tab')
  await page.keyboard.type('h')
  await expect(line(2).getByRole('combobox', { name: 'Unitat' })).toHaveValue('hour')
  await page.keyboard.press('Tab')
  await page.keyboard.type('50')
  await page.keyboard.press('Tab')
  await page.keyboard.type('10')
  await page.keyboard.press('Tab')
  const tax = line(2).getByRole('combobox', { name: 'Impost' })
  await expect(tax).toBeFocused()
  await expect(tax).toHaveValue(/^rate:/)
  await page.keyboard.type('Exp')
  await expect(tax).toHaveValue(/^exempt:/)

  // The server's totals: 60 at 4.5 % plus 135 with no tax.
  const totals = page.getByRole('region', { name: 'Totals' })
  await expect(totals).toContainText(/Sense impost · Exportació de serveis/)
  await expect(totals).toContainText(/Base imposable\s*195,00\s€/)
  await expect(totals).toContainText(/Total\s*197,70\s€/)
  await expect(line(2)).toBeVisible()
  await expect(page.getByText(/135,00\s€ \(150,00\s€ − 10 %\)/).first()).toBeVisible()

  // Reorder with the buttons: the free line goes first and the focus stays on it (on the button still enabled).
  await tabTo(page, async () => (await focusAria(page)) === 'Puja la línia 2', { max: 5 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toHaveValue('Revisió de textos')
  expect(await focusAria(page)).toBe('Baixa la línia 1')
  await page.keyboard.press('Enter')
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toHaveValue('Consultoria tècnica')
  expect(await focusAria(page)).toBe('Puja la línia 2')
  await page.keyboard.press('Enter')
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toHaveValue('Revisió de textos')

  // Unsaved edits: leaving asks first, and «Cancel·la» keeps the page and the edits.
  // Opened from the list: the way back is the invoices tab.
  const back = page.locator('main').getByRole('link', { name: 'Torna a les factures' })
  await back.focus()
  await page.keyboard.press('Enter')
  const leave = page.getByRole('dialog', { name: 'Vols sortir sense desar?' })
  await expect(leave).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(leave).toBeHidden()
  await expect(page).toHaveURL(/\/accounting\/invoices\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Hi ha canvis sense desar.')).toBeVisible()
  await expect(line(1).getByRole('textbox', { name: 'Concepte' })).toHaveValue('Revisió de textos')

  // Save; «Emet» needs the edits saved first.
  await tabTo(page, async () => (await focusText(page)) === 'Desa')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.getByText('Hi ha canvis sense desar.')).toBeHidden()

  // «Emet»: the confirmation shows what gets frozen — the number the server will give, the recipient and the amounts;
  // Esc says no and the focus goes back.
  await tabTo(page, async () => (await focusText(page)) === 'Emet', { back: true })
  await focusShown(page)
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('dialog', { name: /^Vols emetre-la amb el número F-\d{4}-\d{4}\?$/ })
  await expect(confirm).toBeVisible()
  await expect(confirm).toContainText('Client Exemple SA')
  await expect(confirm).toContainText(/Base imposable\s*195,00\s€/)
  await expect(confirm).toContainText(/Total\s*197,70\s€/)
  await page.keyboard.press('Escape')
  await expect(confirm).toBeHidden()
  expect(await focusText(page)).toBe('Emet')
  await page.keyboard.press('Enter')
  await expect(confirm).toBeVisible()
  await tabTo(page, async () => (await inside(confirm)) && (await focusText(page)) === 'Emet la factura', { max: 5 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: /^Factura F-\d{4}-\d{4}$/ })).toBeVisible()
  await expect(page.locator('.badge', { hasText: 'Emesa' })).toBeVisible()
  await expect(page.locator('.badge', { hasText: 'Pendent de cobrament' })).toBeVisible()

  // «Registra un cobrament»: the focus goes into the dialog and stays there; 100 of 197.70 leaves it paid in part.
  await tabTo(page, async () => (await focusText(page)) === 'Registra un cobrament')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const pay = page.getByRole('dialog', { name: /^Registra un cobrament de F-/ })
  await expect(pay).toBeVisible()
  await expect(pay.getByLabel('Data del cobrament')).toBeFocused()
  await trapped(page, pay)
  await tabTo(page, async () => (await focusLabel(page)) === 'Import (EUR)', { max: 10 })
  await expect(page.locator(':focus')).toHaveValue('197.70')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('100')
  await tabTo(page, async () => (await inside(pay)) && (await focusText(page)) === 'Registra', { max: 10 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(pay).toBeHidden()
  await expect(page.locator('.badge', { hasText: 'Cobrada en part' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Cobraments' })).toContainText(/Pendent\s*97,70\s€/)
  expect(await focusText(page)).toBe('Registra un cobrament')

  // «Rectifica»: open, Esc, open again, «Cancel·la»; nothing is created and the focus comes back each time.
  await tabTo(page, async () => (await focusText(page)) === 'Rectifica', { back: true })
  await focusShown(page)
  await page.keyboard.press('Enter')
  const rectify = page.getByRole('dialog', { name: /^Rectificar la factura F-/ })
  await expect(rectify.getByRole('textbox', { name: 'Motiu' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(rectify).toBeHidden()
  expect(await focusText(page)).toBe('Rectifica')
  await page.keyboard.press('Enter')
  await expect(rectify.getByRole('textbox', { name: 'Motiu' })).toBeFocused()
  await tabTo(page, async () => (await inside(rectify)) && (await focusText(page)) === 'Cancel·la', { max: 6 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(rectify).toBeHidden()
  expect(await focusText(page)).toBe('Rectifica')
  const id = page.url().split('/').pop()!
  expect((await (await page.request.get(`/api/v1/invoices/${id}`)).json() as { creditNotes: unknown[] }).creditNotes).toEqual([])
  await noSideScroll(page)
})

test('keyboard only: «Rectifica» some lines — the server previews the reduction, the draft has the lines', async ({ page }) => {
  const run = test.info().project.name
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, lines: [{ description: `Disseny ${run}`, quantity: '10', unitPrice: '50' }, { description: 'Allotjament', quantity: '1', unitPrice: '100' }] } })
  expect(made.status()).toBe(200)
  const draft = await made.json() as { id: string, version: number }
  const issuedRes = await page.request.post(`/api/v1/invoices/${draft.id}/issue`, { data: { version: draft.version } })
  expect(issuedRes.status()).toBe(200)
  const issued = await issuedRes.json() as { lines: { id: string }[] }
  await page.goto(`/accounting/invoices/${draft.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)

  await tabTo(page, async () => (await focusText(page)) === 'Rectifica')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const rectify = page.getByRole('dialog', { name: /^Rectificar la factura F-/ })
  await expect(rectify.getByRole('textbox', { name: 'Motiu' })).toBeFocused()
  await page.keyboard.type('Hores de menys')
  // «Només algunes línies»: the arrows move within the radio group.
  await tabTo(page, async () => (await inside(rectify)) && (await page.evaluate(() => (document.activeElement as HTMLInputElement).type)) === 'radio', { max: 3 })
  await page.keyboard.press('ArrowDown')
  await expect(rectify.getByRole('radio', { name: /Només algunes línies/ })).toBeChecked()
  const effect = rectify.getByRole('region', { name: 'Efecte sobre la factura' }).getByRole('status')
  await expect(effect).toContainText('Tria almenys una línia')
  // Ticking a line moves to its amount; the server's preview says what it takes off and what is left.
  await tabTo(page, async () => (await page.evaluate(() => (document.activeElement as HTMLInputElement).type)) === 'checkbox', { max: 3 })
  await focusShown(page)
  await page.keyboard.press('Space')
  const amount = rectify.getByRole('textbox', { name: 'Redueix la base en (EUR)' })
  await expect(amount).toBeFocused()
  await page.keyboard.type('600')
  await expect(rectify.getByRole('alert').filter({ hasText: 'més que la seva base' })).toBeVisible()
  await expect(amount).toHaveAttribute('aria-invalid', 'true')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('50')
  await expect(effect).toContainText(/Es redueix en\s*−52,25\s€/)
  await expect(effect).toContainText(/Total resultant\s*574,75\s€/)
  await trapped(page, rectify)
  await tabTo(page, async () => (await inside(rectify)) && (await focusText(page)) === 'Crea l\'esborrany', { max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/accounting\/invoices\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Esborrany de rectificativa' })).toBeVisible()
  const cnId = page.url().split('/').pop()!
  const cn = await (await page.request.get(`/api/v1/invoices/${cnId}`)).json() as { total: string, rectifyReason: string, lines: { description: string, base: string }[] }
  expect([cn.total, cn.rectifyReason, cn.lines.map(l => [l.description, l.base])]).toEqual(['-52.25', 'Hores de menys', [[`Disseny ${run}`, '-50.00']]])
  expect(issued.lines.length).toBe(2)
  await noSideScroll(page)
})

test('keyboard only: a quote\'s billing plan, reordered and saved', async ({ page }) => {
  const run = test.info().project.name
  const res = await page.request.post('/api/v1/quotes', { data: { clientId: state.accountingClientId, lines: [{ description: `Projecte ${run}`, quantity: '1', unitPrice: '1000.00' }] } })
  expect(res.status()).toBe(200)
  const quote = await res.json() as { id: string }
  await page.goto(`/accounting/quotes/${quote.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(page.locator('.badge', { hasText: 'Esborrany' })).toBeVisible()

  // «Crea un pla de fites»: the form opens with the focus on the first milestone's name.
  await tabTo(page, async () => (await focusText(page)) === 'Crea un pla de fites')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const plan = page.getByRole('region', { name: 'Facturació' })
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toBeFocused()
  await page.keyboard.type('Inici')
  await page.keyboard.press('Tab')
  await page.keyboard.type('30')
  // The server checks the split as it is typed: what is assigned, what is missing, and what each milestone invoices.
  await expect(plan.locator('#plan-summary')).toContainText(/Assignat 30\s%\s\(300,00\s€\)\s*·\s*Falta 70\s%\s\(700,00\s€\)/)
  await tabTo(page, async () => (await focusLabel(page)) === 'Fita 2', { max: 10 })
  await focusShown(page)
  await page.keyboard.type('Lliurament')
  await page.keyboard.press('Tab')
  await page.keyboard.type('70')
  await expect(plan.locator('#plan-summary')).toContainText('Quadra amb la base')
  await expect(plan.getByText(/^Factura 700,00\s€$/)).toBeVisible()
  await expect(plan.locator('#plan-state')).toHaveText('Canvis pendents')

  // Only the plan has unsaved changes (the draft's lines are saved): leaving asks first, and staying keeps the plan.
  const back = page.locator('main').getByRole('link', { name: 'Torna als pressupostos' })
  await back.focus()
  await page.keyboard.press('Enter')
  const leave = page.getByRole('dialog', { name: 'Vols sortir sense desar?' })
  await expect(leave).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(leave).toBeHidden()
  await expect(page).toHaveURL(/\/accounting\/quotes\/[0-9a-f-]{36}$/)
  await expect(plan.getByRole('textbox', { name: 'Fita 2' })).toHaveValue('Lliurament')
  await plan.getByRole('textbox', { name: 'Fita 2' }).focus()

  // Move «Lliurament» up: the focus stays on it.
  await tabTo(page, async () => (await focusAria(page)) === 'Puja la fita 2', { max: 8 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toHaveValue('Lliurament')
  expect(await focusAria(page)).toBe('Baixa la fita 1')

  // A third one added and removed again: the focus follows.
  await tabTo(page, async () => (await focusText(page)) === 'Afegeix una fita')
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 3' })).toBeFocused()
  await tabTo(page, async () => (await focusAria(page)) === 'Treu la fita 3', { max: 10 })
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 3' })).toHaveCount(0)
  await expect(plan.getByRole('textbox', { name: 'Fita 2' })).toBeFocused()

  // Save: the list in the new order, and the focus back on «Edita el pla».
  await tabTo(page, async () => (await focusText(page)) === 'Desa', { max: 10 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('button', { name: 'Edita el pla' })).toBeFocused()
  await expect(plan.getByRole('listitem').first()).toContainText('Lliurament · 70 %')
  await expect(plan.getByRole('listitem').nth(1)).toContainText('Inici · 30 %')
  const saved = await (await page.request.get(`/api/v1/quotes/${quote.id}`)).json() as { billingPlan: { milestones: { label: string, percent: string }[] } }
  expect(saved.billingPlan.milestones.map(m => m.label)).toEqual(['Lliurament', 'Inici'])

  // Opening and cancelling gives the focus back too.
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toHaveValue('Lliurament')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toBeFocused()
  await tabTo(page, async () => (await focusText(page)) === 'Cancel·la', { max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('button', { name: 'Edita el pla' })).toBeFocused()
  await noSideScroll(page)
})

test('keyboard only: a draft saved by someone else meanwhile — the edits stay, only the shared field is asked', async ({ page }) => {
  const run = test.info().project.name
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, notes: 'Nota inicial', lines: [{ description: `Línia ${run}`, quantity: '1', unitPrice: '100' }] } })
  expect(made.status()).toBe(200)
  const draft = await made.json() as { id: string, version: number }
  await page.goto(`/accounting/invoices/${draft.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)

  // The person edits the line's text and the notes…
  const concept = page.getByRole('group', { name: 'Línia 1', exact: true }).getByRole('textbox', { name: 'Concepte' })
  await concept.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Text meu')
  await page.locator('summary', { hasText: 'Altres dades' }).focus()
  await page.keyboard.press('Enter')
  const notes = page.getByRole('textbox', { name: /^Notes del document/ })
  await notes.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Nota meva')
  // …while someone else (an agent, over the API) saves other notes and a second language.
  const other = await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, notes: 'Nota seva', secondLocale: 'es' } })
  expect(other.status()).toBe(200)

  // «Desa» gets 409: nothing is lost; the panel takes the second language and asks only about the notes.
  await tabTo(page, async () => (await focusText(page)) === 'Desa')
  await page.keyboard.press('Enter')
  const panel = page.getByRole('region', { name: /^El document ha canviat mentre l'editaves/ })
  await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
  await expect(panel).toContainText('Segona llengua')
  await expect(panel.getByRole('radiogroup')).toHaveCount(1)
  await expect(panel.getByRole('radiogroup', { name: 'Notes del document' })).toBeVisible()
  await expect(concept).toHaveValue('Text meu')
  // «Agafa el nou» with the arrows, then «Desa amb aquesta tria» saves over the current version.
  await tabTo(page, async () => (await page.evaluate(() => (document.activeElement as HTMLInputElement).type)) === 'radio', { max: 3 })
  await focusShown(page)
  await page.keyboard.press('ArrowRight')
  await expect(panel.getByRole('radio', { name: /^Agafa el nou/ })).toBeChecked()
  await tabTo(page, async () => (await focusText(page)) === 'Desa amb aquesta tria', { max: 5 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('Tot desat.')).toBeVisible()
  const saved = await (await page.request.get(`/api/v1/invoices/${draft.id}`)).json() as { notes: string, secondLocale: string, lines: { description: string }[] }
  expect([saved.lines[0]!.description, saved.notes, saved.secondLocale]).toEqual(['Text meu', 'Nota seva', 'es'])
  await noSideScroll(page)
})
