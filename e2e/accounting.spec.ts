// accounting-invoicing OR-11 (A19): invoicing with the keyboard only and a visible focus — create an invoice draft, add a
// catalogue line and a free line, change the unit, the discount and the tax, reorder the lines with their buttons, see
// the server's totals, issue it through the confirmation, register a payment, open «Rectifica» and cancel it; correct
// some lines of an invoice with the server's preview; and on a quote, build its billing plan (with the server's check
// of what is assigned; leaving with the plan unsaved asks first). A draft saved by someone else meanwhile keeps the
// person's edits and asks only about the field both changed; concurrent reorders show each line's position in both
// versions and save the order chosen; late answers of the credit-note and billing-plan previews never replace the
// latest one (the routes hold the first answer back). Dialogs keep the focus inside and give it back to the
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
  await page.goto('/accounting/sales?tab=invoices')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Factures', exact: true })).toHaveAttribute('aria-selected', 'true')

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

// UI/UX round 3: conflicts decided with the facts in front, plans that recover from a change made meanwhile, slow saves
// that cannot be cancelled under the person's feet, and a failed read of the current version that is not mistaken for a
// change of state.
async function openDraft(page: Page, kind: 'invoices' | 'quotes', id: string) {
  await page.goto(`/accounting/${kind}/${id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}

test('keyboard only: a conflict on the lines with the same total — «Compara les línies» shows what differs; «Revisa el conflicte» is the one action', async ({ page }) => {
  const run = test.info().project.name
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, lines: [{ description: `Disseny ${run}`, quantity: '1', unitPrice: '100' }] } })
  expect(made.status()).toBe(200)
  const draft = await made.json() as { id: string, version: number, lines: { id: string, taxRateId: string | null, taxExemptionId: string | null }[] }
  await openDraft(page, 'invoices', draft.id)

  // The person rewrites the concept; an agent rewrites it too, same quantity, price and tax: the same total.
  const concept = page.getByRole('group', { name: 'Línia 1', exact: true }).getByRole('textbox', { name: 'Concepte' })
  await concept.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Disseny web')
  const l = draft.lines[0]!
  const other = await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, lines: [{ id: l.id, description: 'Disseny de marca', quantity: '1', unitPrice: '100', taxRateId: l.taxRateId, taxExemptionId: l.taxExemptionId }] } })
  expect(other.status()).toBe(200)
  await tabTo(page, async () => (await focusText(page)) === 'Desa')
  await page.keyboard.press('Enter')

  const panel = page.getByRole('region', { name: /^El document ha canviat mentre l'editaves/ })
  await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
  const linesGroup = panel.getByRole('radiogroup', { name: 'Línies' })
  await expect(linesGroup.getByRole('radio', { name: /^Conserva totes les meves línies/ })).toBeChecked()
  await expect(linesGroup.getByRole('radio', { name: /^Utilitza totes les línies actuals/ })).toBeVisible()
  // Both options read «1 línia · total …» with the same figure (once the server has added up the edit): the
  // comparison is what tells them apart.
  await expect(linesGroup.locator('label').nth(0)).toContainText('total')
  const mineText = await linesGroup.locator('label').nth(0).innerText()
  const theirsText = await linesGroup.locator('label').nth(1).innerText()
  expect(mineText.split('\n').at(-1)).toBe(theirsText.split('\n').at(-1))

  // While the conflict is open, the bar and the header offer only «Revisa el conflicte», and the bar says why.
  await expect(page.locator('#doc-save')).toHaveCount(0)
  await expect(page.getByRole('button', { name: "Desa i revisa l'emissió" })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Emet', exact: true })).toHaveCount(0)
  await expect(page.locator('#doc-save-state')).toHaveText('Abans de desar, tria què es queda dels canvis que coincideixen.')
  await expect(page.locator('#doc-save-state')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisa el conflicte' })).toHaveCount(2)
  for (const button of [page.locator('#doc-review-conflict'), page.locator('main').getByRole('button', { name: 'Revisa el conflicte' }).first()]) {
    await button.focus()
    await focusShown(page)
    await page.keyboard.press('Enter')
    await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
  }

  // «Compara les línies»: the concept differs, in words and marked, and the rest is the same.
  await tabTo(page, async () => (await focusText(page)).startsWith('Compara les línies'), { max: 8 })
  await focusShown(page)
  await expect(page.locator(':focus')).toContainText('1 diferència')
  await page.keyboard.press('Enter')
  const compare = panel.locator('details', { hasText: 'Compara les línies' })
  await expect(compare).toHaveAttribute('open', '')
  await expect(compare).toContainText('Diferent: concepte')
  await expect(compare.locator('mark.diff-mark', { hasText: 'Disseny web' })).toBeVisible()
  await expect(compare.locator('mark.diff-mark', { hasText: 'Disseny de marca' })).toBeVisible()
  await expect(compare.locator('mark.diff-mark')).toHaveCount(2)

  // The current lines, with the arrows; then «Desa amb aquesta tria»: saved, and «Desa» and «Emet» are back.
  await linesGroup.getByRole('radio', { name: /^Conserva totes les meves línies/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(linesGroup.getByRole('radio', { name: /^Utilitza totes les línies actuals/ })).toBeChecked()
  await tabTo(page, async () => (await focusText(page)) === 'Desa amb aquesta tria', { max: 12 })
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('Tot desat.')).toBeVisible()
  await expect(page.locator('#doc-save')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Emet', exact: true })).toBeVisible()
  await expect(concept).toHaveValue('Disseny de marca')
  const saved = await (await page.request.get(`/api/v1/invoices/${draft.id}`)).json() as { lines: { description: string }[] }
  expect(saved.lines.map(x => x.description)).toEqual(['Disseny de marca'])
  await noSideScroll(page)
})

test('keyboard only: concurrent reorders with the same lines and total — the comparison shows the order, and the chosen order is saved', async ({ page }) => {
  const run = test.info().project.name
  const names = [`Alfa ${run}`, `Beta ${run}`, `Gamma ${run}`]
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, lines: names.map(description => ({ description, quantity: '1', unitPrice: '100' })) } })
  expect(made.status()).toBe(200)
  const draft = await made.json() as { id: string, version: number, total: string, lines: { id: string, description: string, taxRateId: string | null, taxExemptionId: string | null }[] }
  const [a, b, c] = draft.lines
  await openDraft(page, 'invoices', draft.id)

  // The person moves Beta up (B–A–C); meanwhile an agent saves A–C–B: same lines, same content, same total.
  const concept = (n: number) => page.getByRole('group', { name: `Línia ${n}`, exact: true }).getByRole('textbox', { name: 'Concepte' })
  await concept(2).focus()
  await tabTo(page, async () => (await focusAria(page)) === 'Puja la línia 2', { max: 8 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(concept(1)).toHaveValue(names[1]!)
  const asLine = (l: typeof a) => ({ id: l!.id, description: l!.description, quantity: '1', unitPrice: '100', taxRateId: l!.taxRateId, taxExemptionId: l!.taxExemptionId })
  const other = await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, lines: [a, c, b].map(asLine) } })
  expect(other.status()).toBe(200)
  expect((await other.json() as { total: string }).total).toBe(draft.total)
  await tabTo(page, async () => (await focusText(page)) === 'Desa')
  await page.keyboard.press('Enter')

  const panel = page.getByRole('region', { name: /^El document ha canviat mentre l'editaves/ })
  await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
  const linesGroup = panel.getByRole('radiogroup', { name: 'Línies' })
  await expect(linesGroup.getByRole('radio', { name: /^Conserva totes les meves línies/ })).toBeChecked()

  // «Compara les línies»: never «cap diferència» — three lines in another order, each with its position in both.
  await tabTo(page, async () => (await focusText(page)).startsWith('Compara les línies'), { max: 8 })
  await focusShown(page)
  const summary = page.locator(':focus')
  await expect(summary).toContainText('3 línies en un altre ordre: el contingut és el mateix')
  await expect(summary).not.toContainText('cap diferència')
  await page.keyboard.press('Enter')
  const compare = panel.locator('details', { hasText: 'Compara les línies' })
  await expect(compare).toHaveAttribute('open', '')
  await expect(compare).toContainText("el document es desarà en l'ordre de la versió que triïs")
  const pairs = compare.locator('ol > li')
  await expect(pairs).toHaveCount(3)
  // In the person's order: Beta 1 → 3, Alfa 2 → 1, Gamma 3 → 2 (read out as «Posició 1 a la teva versió, 3 a la versió actual»).
  for (const [i, [mine, theirs, name]] of ([[1, 3, names[1]], [2, 1, names[0]], [3, 2, names[2]]] as const).entries()) {
    const pair = pairs.nth(i)
    await expect(pair.locator('[aria-hidden="true"]', { hasText: `Posició ${mine} → ${theirs}` })).toBeVisible()
    await expect(pair.locator('.sr-only')).toHaveText(`Posició ${mine} a la teva versió, ${theirs} a la versió actual`)
    await expect(pair).toContainText('Mateix contingut')
    await expect(pair.getByText('Ordre diferent', { exact: true })).toBeVisible()
    await expect(pair).toContainText(name)
  }
  await expect(compare.locator('mark.diff-mark')).toHaveCount(0)

  // Keep the person's order: what is saved is B–A–C.
  await tabTo(page, async () => (await focusText(page)) === 'Desa amb aquesta tria', { max: 20 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('Tot desat.')).toBeVisible()
  const saved = await (await page.request.get(`/api/v1/invoices/${draft.id}`)).json() as { total: string, lines: { id: string, description: string }[] }
  expect(saved.lines.map(l => l.id)).toEqual([b!.id, a!.id, c!.id])
  expect(saved.total).toBe(draft.total)
  for (const [i, name] of [names[1], names[0], names[2]].entries()) await expect(concept(i + 1)).toHaveValue(name!)
  await noSideScroll(page)
})

test('keyboard only: out-of-order answers of the credit-note preview — «Recalculant…» while pending, then only the latest amount', async ({ page }) => {
  const run = test.info().project.name
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, lines: [{ description: `Disseny ${run}`, quantity: '10', unitPrice: '50' }, { description: 'Allotjament', quantity: '1', unitPrice: '100' }] } })
  const draft = await made.json() as { id: string, version: number }
  expect((await page.request.post(`/api/v1/invoices/${draft.id}/issue`, { data: { version: draft.version } })).status()).toBe(200)
  // The preview for «100» is held until the one for «50» has answered; then it arrives, late.
  let release!: () => void
  const held = new Promise<void>(r => (release = r))
  const isOld = (body: string | null) => (JSON.parse(body ?? '{}') as { lines?: { reduceBy: string }[] }).lines?.[0]?.reduceBy === '100'
  await page.route('**/credit-notes/preview', async (route) => {
    if (!isOld(route.request().postData())) return route.continue()
    const response = await route.fetch()
    await held
    await route.fulfill({ response })
  })
  await openDraft(page, 'invoices', draft.id)

  await tabTo(page, async () => (await focusText(page)) === 'Rectifica')
  await page.keyboard.press('Enter')
  const rectify = page.getByRole('dialog', { name: /^Rectificar la factura F-/ })
  await expect(rectify.getByRole('textbox', { name: 'Motiu' })).toBeFocused()
  await page.keyboard.type('Hores de menys')
  await tabTo(page, async () => (await inside(rectify)) && (await page.evaluate(() => (document.activeElement as HTMLInputElement).type)) === 'radio', { max: 3 })
  await page.keyboard.press('ArrowDown')
  await tabTo(page, async () => (await page.evaluate(() => (document.activeElement as HTMLInputElement).type)) === 'checkbox', { max: 3 })
  await page.keyboard.press('Space')
  const amount = rectify.getByRole('textbox', { name: 'Redueix la base en (EUR)' })
  await expect(amount).toBeFocused()
  const effect = rectify.getByRole('region', { name: 'Efecte sobre la factura' }).getByRole('status')

  // «100»: its answer is on its way, so the summary says «Recalculant…» and shows no figure.
  const oldAsked = page.waitForRequest(r => r.url().includes('/credit-notes/preview') && isOld(r.postData()))
  await page.keyboard.type('100')
  await oldAsked
  await expect(effect).toContainText('Recalculant…')
  await expect(effect).not.toContainText('€')
  // «50» answers first: its figures.
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('50')
  await expect(effect).toContainText(/Es redueix en\s*−52,25\s€/)
  await expect(effect).toContainText(/Total resultant\s*574,75\s€/)
  // The late answer for «100» (−104,50 €, 522,50 €) arrives and is dropped.
  const lateArrived = page.waitForResponse(r => r.url().includes('/credit-notes/preview') && isOld(r.request().postData()))
  release()
  await lateArrived
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 100))))
  await expect(effect).toContainText(/Es redueix en\s*−52,25\s€/)
  await expect(effect).toContainText(/Total resultant\s*574,75\s€/)
  await expect(effect).not.toContainText('104,50')
  await expect(effect).not.toContainText('Recalculant…')
  await expect(amount).toHaveValue('50')
})

test('keyboard only: out-of-order answers of the billing-plan check — «Recalculant…» while pending, then only the latest split', async ({ page }) => {
  const run = test.info().project.name
  const res = await page.request.post('/api/v1/quotes', { data: { clientId: state.accountingClientId, lines: [{ description: `Projecte ${run}`, quantity: '1', unitPrice: '1000.00' }] } })
  const quote = await res.json() as { id: string }
  // The check for «30 %» is held until the one for «40 %» has answered; then it arrives, late.
  let release!: () => void
  const held = new Promise<void>(r => (release = r))
  const isOld = (body: string | null) => (JSON.parse(body ?? '{}') as { shares?: (string | null)[] }).shares?.[0] === '30'
  await page.route('**/billing-plan/preview', async (route) => {
    if (!isOld(route.request().postData())) return route.continue()
    const response = await route.fetch()
    await held
    await route.fulfill({ response })
  })
  await page.goto(`/accounting/quotes/${quote.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)

  await tabTo(page, async () => (await focusText(page)) === 'Crea un pla de fites')
  await page.keyboard.press('Enter')
  const plan = page.getByRole('region', { name: 'Facturació' })
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toBeFocused()
  await page.keyboard.type('Inici')
  await page.keyboard.press('Tab')
  const summary = plan.locator('#plan-summary')

  // «30»: its check is on its way, so the summary says «Recalculant…» and no split.
  const oldAsked = page.waitForRequest(r => r.url().includes('/billing-plan/preview') && isOld(r.postData()))
  await page.keyboard.type('30')
  await oldAsked
  await expect(summary).toHaveText('Recalculant…')
  // «40» answers first: its split.
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('40')
  await expect(summary).toContainText(/Assignat 40\s%\s\(400,00\s€\)\s*·\s*Falta 60\s%\s\(600,00\s€\)/)
  // The late answer for «30» (Falta 70 %) arrives and is dropped.
  const lateArrived = page.waitForResponse(r => r.url().includes('/billing-plan/preview') && isOld(r.request().postData()))
  release()
  await lateArrived
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 100))))
  await expect(summary).toContainText(/Assignat 40\s%\s\(400,00\s€\)\s*·\s*Falta 60\s%\s\(600,00\s€\)/)
  await expect(summary).not.toContainText('70')
  await expect(summary).not.toContainText('Recalculant…')
})

test('keyboard only: the current version cannot be read after a conflict — said as such, the edits stay, «Torna-ho a provar» recovers', async ({ page }) => {
  const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, notes: 'Nota inicial', lines: [{ description: 'Línia', quantity: '1', unitPrice: '100' }] } })
  const draft = await made.json() as { id: string, version: number }
  await openDraft(page, 'invoices', draft.id)
  await page.locator('summary', { hasText: 'Altres dades' }).focus()
  await page.keyboard.press('Enter')
  const notes = page.getByRole('textbox', { name: /^Notes del document/ })
  await notes.focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Nota meva')
  expect((await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, notes: 'Nota seva' } })).status()).toBe(200)

  // The read of the current version fails (the network): not «someone issued it», but «could not be read».
  const url = `**/api/v1/invoices/${draft.id}`
  await page.route(url, route => (route.request().method() === 'GET' ? route.abort('failed') : route.continue()))
  await tabTo(page, async () => (await focusText(page)) === 'Desa')
  await page.keyboard.press('Enter')
  const failed = page.getByRole('alert').filter({ hasText: "No s'ha pogut recuperar la versió actual" })
  await expect(failed).toBeVisible()
  await expect(page.getByText(/ja no és un esborrany|s'ha esborrat/)).toHaveCount(0)
  await expect(notes).toHaveValue('Nota meva')
  await expect(page.locator('#doc-save-state')).toHaveText('Hi ha canvis sense desar.')

  // Back online: «Torna-ho a provar» reads it and opens the conflict, with the person's notes still there.
  await page.unroute(url)
  await failed.getByRole('button', { name: 'Torna-ho a provar' }).focus()
  await focusShown(page)
  await page.keyboard.press('Enter')
  const panel = page.getByRole('region', { name: /^El document ha canviat mentre l'editaves/ })
  await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
  await expect(failed).toHaveCount(0)
  await expect(panel.getByRole('radiogroup', { name: 'Notes del document' })).toBeVisible()
  await expect(notes).toHaveValue('Nota meva')
})

test('keyboard only: a billing plan changed by an agent meanwhile — the plan is kept, the changes are shown, and it is checked again before saving', async ({ page }) => {
  const run = test.info().project.name
  const res = await page.request.post('/api/v1/quotes', { data: { clientId: state.accountingClientId, lines: [{ description: `Obra ${run}`, quantity: '1', unitPrice: '1000.00' }] } })
  let quote = await res.json() as { id: string, version: number, billingPlan: { milestones: { id: string }[] } }
  quote = await (await page.request.put(`/api/v1/quotes/${quote.id}/billing-plan`, { data: { version: quote.version, milestones: [{ label: 'Inici', percent: '50' }, { label: 'Final', percent: '50' }] } })).json()
  quote = await (await page.request.post(`/api/v1/quotes/${quote.id}/send`, { headers: { 'Idempotency-Key': crypto.randomUUID() }, data: { version: quote.version, sentManually: true } })).json()
  quote = await (await page.request.post(`/api/v1/quotes/${quote.id}/accept`, { headers: { 'Idempotency-Key': crypto.randomUUID() }, data: { version: quote.version } })).json()
  const [first, second] = quote.billingPlan.milestones
  expect(second).toBeTruthy()
  await openDraft(page, 'quotes', quote.id)

  // The person moves the split to 30 / 70…
  const plan = page.getByRole('region', { name: 'Facturació' })
  await tabTo(page, async () => (await focusText(page)) === 'Edita el pla')
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('30')
  await tabTo(page, async () => (await focusLabel(page)) === 'Fita 2', { max: 10 })
  await page.keyboard.press('Tab')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('70')
  await expect(plan.locator('#plan-summary')).toContainText('Quadra amb la base')
  // …while an agent (over the API) renames the last milestone and invoices the first one, at 50 %.
  const now = await (await page.request.get(`/api/v1/quotes/${quote.id}`)).json() as { version: number }
  expect((await page.request.put(`/api/v1/quotes/${quote.id}/billing-plan`, { data: { version: now.version, milestones: [{ id: first!.id, label: 'Inici', percent: '50' }, { id: second!.id, label: 'Tancament', percent: '50' }] } })).status()).toBe(200)
  expect((await page.request.post(`/api/v1/quotes/${quote.id}/invoices`, { headers: { 'Idempotency-Key': crypto.randomUUID() }, data: { milestoneId: first!.id } })).status()).toBe(200)

  // «Desa» gets 409: the plan stays, the panel says what changed and the invoiced milestone keeps its 50 %.
  await tabTo(page, async () => (await focusText(page)) === 'Desa', { max: 20 })
  await page.keyboard.press('Enter')
  const panel = plan.getByRole('region', { name: 'El pressupost ha canviat. El teu pla es conserva.' })
  await expect(panel.getByRole('heading', { level: 3 })).toBeFocused()
  await expect(panel).toContainText('El pla desat ha canviat.')
  await expect(panel).toContainText(/La fita «Inici» s'ha facturat mentrestant .*: es manté amb la seva part \(50 %\)/)
  await expect(plan.getByRole('textbox', { name: '%' }).first()).toHaveValue('50')
  await expect(plan.getByRole('textbox', { name: '%' }).nth(1)).toHaveValue('70')
  await expect(plan.locator('#plan-state')).toHaveText('Conflicte per revisar')
  await expect(plan.getByRole('button', { name: 'Desa', exact: true })).toHaveCount(0)
  await expect(plan.getByRole('button', { name: 'Revisa el conflicte' })).toBeVisible()
  // The server checks it again against the new version: 120 %, and nothing is saved.
  await expect(plan.locator('#plan-summary')).toContainText('Sobra 20')

  // «Revisa els canvis»: the plan when it started, the one saved now and the person's.
  await tabTo(page, async () => (await focusText(page)) === 'Revisa els canvis', { max: 4 })
  await focusShown(page)
  await page.keyboard.press('Enter')
  const review = panel.locator('details', { hasText: 'Revisa els canvis' })
  await expect(review).toHaveAttribute('open', '')
  for (const col of ['Quan vas començar', 'Desat ara', 'El teu pla (sense desar)']) await expect(review).toContainText(col)
  await expect(review).toContainText(/Inici · 50 % · factura en esborrany/)
  await expect(review).toContainText(/Tancament · 50 % · canviada/)
  await expect(review).toContainText(/Final · 70 % · canviada/)

  // «Desa el meu pla» checks first: it does not add up, so it says so and does not save.
  await tabTo(page, async () => (await focusText(page)) === 'Desa el meu pla', { max: 4 })
  await page.keyboard.press('Enter')
  await expect(plan.locator('#plan-error')).toContainText('no quadra amb la versió actual')
  await expect(panel).toBeVisible()
  // Fixed to 50: then it saves on the new version.
  await plan.getByRole('textbox', { name: '%' }).nth(1).focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('50')
  await expect(plan.locator('#plan-summary')).toContainText('Quadra amb la base')
  await panel.getByRole('button', { name: 'Desa el meu pla' }).focus()
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('button', { name: 'Edita el pla' })).toBeFocused()
  const saved = await (await page.request.get(`/api/v1/quotes/${quote.id}`)).json() as { billingPlan: { matches: boolean, milestones: { percent: string, invoice: unknown }[] } }
  expect(saved.billingPlan.milestones.map(m => [m.percent, !!m.invoice])).toEqual([['50.000', true], ['50.000', false]])
  await noSideScroll(page)
})

test('keyboard only: a slow plan save — «Cancel·la» and «Treu el pla» wait for it, so its answer never closes a newer edit', async ({ page }) => {
  const run = test.info().project.name
  const res = await page.request.post('/api/v1/quotes', { data: { clientId: state.accountingClientId, lines: [{ description: `Lent ${run}`, quantity: '1', unitPrice: '800.00' }] } })
  let quote = await res.json() as { id: string, version: number }
  quote = await (await page.request.put(`/api/v1/quotes/${quote.id}/billing-plan`, { data: { version: quote.version, milestones: [{ label: 'Inici', percent: '50' }, { label: 'Final', percent: '50' }] } })).json()
  await openDraft(page, 'quotes', quote.id)

  const plan = page.getByRole('region', { name: 'Facturació' })
  await tabTo(page, async () => (await focusText(page)) === 'Edita el pla')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Arrencada')
  await expect(plan.locator('#plan-summary')).toContainText('Quadra amb la base')

  // The save is held on its way until the test lets it go.
  let release!: () => void
  const held = new Promise<void>((r) => { release = r })
  await page.route(`**/api/v1/quotes/${quote.id}/billing-plan`, async (route) => {
    if (route.request().method() === 'PUT') await held
    await route.continue()
  })
  await tabTo(page, async () => (await focusText(page)) === 'Desa', { max: 20 })
  await page.keyboard.press('Enter')
  await expect(plan.locator('#plan-state')).toHaveText('Desant…')

  // «Treu el pla» and «Cancel·la» are held: no question, the form stays, the focus too.
  for (const name of ['Treu el pla', 'Cancel·la']) {
    await tabTo(page, async () => (await focusText(page)) === name, { max: 6 })
    await expect(page.locator(':focus')).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator(':focus')).toHaveText(name)
    await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toHaveValue('Arrencada')
  }
  await expect(plan.getByRole('button', { name: 'Edita el pla' })).toHaveCount(0)

  // The answer: saved, the form closes once, the focus back on «Edita el pla».
  release()
  await expect(plan.getByRole('button', { name: 'Edita el pla' })).toBeFocused()
  await expect(plan.getByRole('listitem').first()).toContainText('Arrencada · 50 %')
  await page.unroute(`**/api/v1/quotes/${quote.id}/billing-plan`)
  // Opened again straight away, the new edit stays open.
  await page.keyboard.press('Enter')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type(' bis')
  await expect(plan.locator('#plan-state')).toHaveText('Canvis pendents')
  await expect(plan.getByRole('textbox', { name: 'Fita 1' })).toHaveValue('Arrencada bis')
})

// accounting-treasury OR-1: Comptabilitat is a menu group of four entries, each a page; the old `/accounting?tab=…`
// links (bookmarks, notifications already sent) land on the page that has that tab, with the client filter.
test('Comptabilitat is a menu group of four, and the old ?tab= links land on the page that has the tab', async ({ page }) => {
  const ready = async () => { await page.waitForLoadState('networkidle'); await hydrated(page) }
  await page.goto(`/accounting?tab=quotes&clientId=${state.accountingClientId}`)
  await ready()
  await expect(page).toHaveURL(/\/accounting\/sales$/) // applied, then out of the address
  await expect(page.getByRole('tab', { name: 'Pressupostos', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: /^Filtres/ })).toContainText('1 actiu')

  if ((page.viewportSize()?.width ?? 1280) < 1024) await page.getByRole('button', { name: /^Més/ }).click()
  const group = page.getByRole('navigation', { name: 'Menú' }).getByRole('group', { name: 'Comptabilitat' })
  await expect(group.getByRole('link')).toHaveText(['Inici', 'Vendes', 'Despeses', 'Personal i socis', 'Configuració'])
  await expect(group.getByRole('link', { name: 'Vendes' })).toHaveAttribute('aria-current', 'page')
  await expect(group.getByRole('link', { name: 'Inici' })).not.toHaveAttribute('aria-current', 'page')

  for (const [tab, path, name] of [['recurring', '/accounting/expenses', 'Recurrents'], ['assets', '/accounting/expenses', 'Actius'], ['catalog', '/accounting/sales', 'Catàleg']] as const) {
    await page.goto(`/accounting?tab=${tab}`)
    await ready()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true')
  }
  await page.goto('/accounting?tab=config')
  await ready()
  await expect(page).toHaveURL(/\/accounting\/settings$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Configuració' })).toBeVisible()
})

test('recurring invoice: preview, authorize, review a single extra, open the draft and pause', async ({ page }, info) => {
  const name = info.project.name.endsWith('mobile') ? 'Suport tècnic mensual' : 'Manteniment de la plataforma'
  const button = (label: string) => page.getByRole('button', { name: label, exact: true })
  const capture = async (step: string) => {
    await noSideScroll(page)
    if (process.env.WS_REVIEW) await page.screenshot({ fullPage: true, animations: 'disabled', path: info.outputPath(`${info.project.name}-${step}.png`) })
  }
  await page.goto('/accounting/sales?tab=recurring')
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Factures recurrents' })).toHaveAttribute('aria-selected', 'true')
  await button('Nou contracte').click()
  const client = page.getByRole('combobox', { name: 'Client' })
  await expect(client).toBeFocused()
  await client.fill('Client Ex')
  await expect(client).toHaveAttribute('aria-expanded', 'true')
  await client.press('Enter')
  await expect(client).toHaveValue('Client Exemple')
  await page.getByLabel('Concepte', { exact: true }).fill(name)
  await page.getByLabel(/Quota neta/).fill('300,00')
  await page.getByLabel('Durada del contracte').selectOption('count')
  await page.getByLabel('Períodes en total').fill('12')
  await expect(button('Crea el contracte')).toBeEnabled()
  await page.getByLabel('Períodes en total').press('Escape')
  const discard = page.getByRole('dialog', { name: 'Vols descartar els canvis?' })
  await expect(discard).toBeVisible()
  await discard.getByRole('button', { name: 'Cancel·la' }).click()
  await expect(page.getByLabel('Concepte', { exact: true })).toHaveValue(name)
  await page.getByRole('tab', { name: 'Factures', exact: true }).click()
  await discard.getByRole('button', { name: 'Cancel·la' }).click({ timeout: 3000 })
  await expect(page.getByRole('tab', { name: 'Factures recurrents' })).toBeFocused()
  await expect(page.getByLabel('Concepte', { exact: true })).toHaveValue(name)
  await expect(page.getByText(/Impost · IGI general · 4,5\s*%/)).toBeVisible()
  await capture('create')
  await button('Crea el contracte').click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await capture('detail')
  if (info.project.name === 'accounting') {
    await button('Automatització').focus()
    await page.keyboard.press('Tab')
    await expect(button('Posa en pausa')).toBeFocused()
  }
  await button('Automatització').click()
  await page.getByRole('radio', { name: /Emissió automàtica/ }).check()
  await expect(page.getByRole('radio', { name: /Emissió i enviament/ })).toBeDisabled()
  await expect(button('Autoritza l’emissió')).toBeEnabled()
  await expect(page.getByText('Revisa i emet cada factura a mà.')).toBeVisible()
  await expect(page.getByText(/Si ho autoritzes, la quota .* s’emetrà automàticament/)).toBeVisible()
  await capture('authorize')
  await button('Autoritza l’emissió').click()
  await button('Afegeix un extra').click()
  await page.getByLabel('Concepte de l’extra').fill('Intervenció puntual')
  await page.getByLabel(/Import net ·/).fill('75')
  await page.getByRole('link', { name: 'Tots els contractes' }).click()
  await discard.getByRole('button', { name: 'Cancel·la' }).click()
  await expect(page.getByLabel(/Import net ·/)).toHaveValue('75')
  // A second accountant edits the same installment. Confirm overwriting it without losing the local extra.
  const url = '/api/v1/recurring-invoices/' + new URL(page.url()).searchParams.get('recurringId')
  const { version } = await (await page.request.get(url)).json()
  const other = await page.request.post(url + '/action', { data: { version, action: 'extra', extra: { description: 'Una altra intervenció', amount: '50' } } })
  expect(other.ok()).toBe(true)
  await button('Desa').click()
  const conflict = page.getByRole('alert').filter({ hasText: 'Una altra intervenció' })
  await expect(conflict).toBeFocused()
  await expect(conflict).toContainText(/IGI general · 4,5\s*%/)
  await expect(page.getByLabel('Concepte de l’extra')).toHaveValue('Intervenció puntual')
  await expect(button('Desa')).toBeDisabled()
  await page.getByRole('checkbox', { name: /He revisat la versió actual/ }).check()
  await button('Desa').click()
  await expect(page.getByText(/Intervenció puntual/)).toBeVisible()
  await expect(page.getByText(/375,00\s*€/)).toBeVisible()
  await expect(page.getByText('Esborrany per revisar', { exact: true })).toBeVisible()
  await expect(page.getByText(/L’extra s’aplica una sola vegada/)).toBeVisible()
  await capture('extra')
  await button('Automatització').click()
  await expect(page.getByText('Propera quota abans del canvi', { exact: true }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText(/L’extra s’aplica una sola vegada/).filter({ visible: true })).toBeVisible()
  await expect(page.getByText(/Aquesta quota quedarà en esborrany perquè inclou un extra/)).toBeVisible()
  await capture('authorize-extra')
  await button('Cancel·la').click()
  await button('Genera l’esborrany').click()
  await expect(page.getByRole('dialog')).toContainText(/375,00\s*€/)
  await page.getByRole('dialog').getByRole('button', { name: 'Genera l’esborrany' }).click()
  const link = page.locator('a[href*="/accounting/invoices/"]').first()
  await expect(link).toBeVisible()
  await link.click()
  await expect(page.getByRole('heading', { name: 'Esborrany de factura' })).toBeVisible()
  await page.getByRole('link', { name: 'Contracte recurrent', exact: true }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await button('Posa en pausa').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Posa en pausa' }).click()
  await expect(button('Reprèn')).toBeVisible()
  await capture('paused')
  await page.getByRole('link', { name: 'Tots els contractes' }).click()
  await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(name) }).first()).toContainText('Sense generació durant la pausa')
  await capture('list')
})
