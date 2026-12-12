// v0.38.0 Clients (product/specs/visual-redesign.md OR-11/OR-12, mockup clients/claude-final.html): the Kanban with its
// attention filters, completing a step on the card with «Desfés», «Mou a» from the keyboard (Lost asks first and Esc
// gives the focus back), the list, «Propers passos» by day, and the client record's tabs. Runs as the admin (finance) at
// 1280 px and at 390 px (the stage pager). `E2E_SHOTS=<dir>` also saves screenshots.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
const shot = async (page: Page, name: string) => {
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true })
}
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
}
const local = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Andorra' })

/** A client of this run with an overdue step, a later one and an open offer with an amount. */
async function seedClient(page: Page, name: string) {
  const api = page.request
  const c = await (await api.post('/api/v1/clients', { data: { name } })).json() as { id: string }
  const key = () => `${name}-${Date.now()}-${Math.random()}`
  await api.post(`/api/v1/clients/${c.id}/next-steps`, { headers: { 'Idempotency-Key': key() }, data: { title: `Respondre el correu ${name}`, dueDate: local(-3) } })
  await api.post(`/api/v1/clients/${c.id}/next-steps`, { headers: { 'Idempotency-Key': key() }, data: { title: `Enviar el calendari ${name}`, dueDate: local(9), dueTime: '12:30' } })
  await api.post(`/api/v1/clients/${c.id}/planned-projects`, { headers: { 'Idempotency-Key': key() }, data: { name: `Formació ${name}`, estimatedAmount: '6400.00' } })
  return c.id
}

test('Kanban: find it, complete the overdue step on the card and undo it; move it from the keyboard', async ({ page }) => {
  const name = `Forn ${test.info().project.name} ${Date.now() % 100000}`
  const id = await seedClient(page, name)
  await page.goto('/clients?view=kanban')
  await ready(page)
  await page.getByRole('searchbox', { name: 'Cerca clients' }).fill(name)
  const card = page.locator(`#card-${id}`)
  if (phone(page)) {
    // One stage at a time: the pager says which, and how many there are.
    await expect(page.getByRole('combobox', { name: 'Etapa que es mostra' })).toBeVisible()
    await fits(page)
  }
  await expect(card).toBeVisible()
  await expect(page.getByRole('button', { name: /Endarrerits\s*1/ })).toBeVisible()
  await expect(card.getByText('1 oferta')).toBeVisible()
  await shot(page, 'clients-kanban')
  await axe(page)

  // Complete the overdue step right on the card, then undo it from the toast.
  await card.getByRole('button', { name: new RegExp(`Respondre el correu ${name} · ${name}.*Completa$`) }).click()
  const dialog = page.getByRole('dialog', { name: 'Completa el pas' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel(/Com ha anat/).fill('Ja està respost.')
  await dialog.getByRole('button', { name: 'Marca\'l com a fet' }).click()
  await expect(card.getByText(`Enviar el calendari ${name}`)).toBeVisible()
  await page.getByRole('button', { name: 'Desfés' }).click()
  await expect(card.getByText(`Respondre el correu ${name}`)).toBeVisible()

  // «Mou a» from the keyboard; Lost asks its reason, and Esc gives the focus back to «Mou a».
  const mover = page.locator(`#move-${id}-button`)
  await mover.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitemradio', { name: 'Potencial' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitemradio', { name: 'En conversa' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: `${name}: de Potencial a En conversa.` }).first()).toBeAttached()
  // The card moves to its new column once the board is read again; the focus follows it there.
  await page.waitForLoadState('networkidle')
  await expect(mover).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('menuitemradio', { name: 'Perdut…' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: new RegExp(name) })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(mover).toBeFocused()
})

test('Llista and Propers passos: the same client, its step by day, completing from the list of steps', async ({ page }) => {
  const name = `Celler ${test.info().project.name} ${Date.now() % 100000}`
  const id = await seedClient(page, name)
  await page.goto('/clients?view=list')
  await ready(page)
  await page.getByRole('searchbox', { name: 'Cerca clients' }).fill(name)
  await expect(page.locator(`#row-${id}`)).toBeVisible()
  await expect(page.locator(`#row-${id}`).getByText('6.400,00 €')).toBeVisible()
  if (phone(page)) await fits(page)
  await shot(page, 'clients-list')
  await axe(page)

  await page.getByRole('tab', { name: /Propers passos/ }).click()
  const overdue = page.getByRole('region', { name: /^Endarrerits/ })
  await expect(overdue.getByText(`Respondre el correu ${name}`)).toBeVisible()
  await expect(overdue.getByText('Fa 3 dies').first()).toBeVisible()
  if (phone(page)) await fits(page)
  await shot(page, 'clients-steps')
  await axe(page)
  await page.getByRole('button', { name: `Completa…: Respondre el correu ${name} · ${name}` }).click()
  await page.getByRole('dialog', { name: 'Completa el pas' }).getByRole('button', { name: 'Marca\'l com a fet' }).click()
  await expect(page.getByRole('region', { name: /^Endarrerits/ }).getByText(`Respondre el correu ${name}`)).toHaveCount(0)
  await expect(page.getByText(`Enviar el calendari ${name}`).first()).toBeVisible()
})

test('Fitxa: header with the next step and the stage path; offers, steps and «Activitat» with «Desfés»; the other tabs', async ({ page }) => {
  const name = `Forn ${test.info().project.name} ${Date.now() % 100000}`
  const id = await seedClient(page, name)
  await page.request.post(`/api/v1/clients/${id}/contacts`, { data: { name: 'Pere Vila', role: 'Gerent', phone: '600 123 456' } })
  await page.goto(`/clients/${id}`)
  await ready(page)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await expect(page.getByText('Pere Vila')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Etapa: Potencial' })).toBeVisible()
  await expect(page.getByText(`Respondre el correu ${name}`).first()).toBeVisible()
  await expect(page.getByRole('article', { name: `Formació ${name}` }).getByText('6.400,00 €')).toBeVisible()
  if (phone(page)) await fits(page)
  await shot(page, 'client-record')
  await axe(page)

  // Complete the next step from the header: the later one becomes the next; «Activitat» says so, and «Desfés» reverts it.
  await page.getByRole('button', { name: `Completa…: Respondre el correu ${name}` }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Completa el pas' })
  await dialog.getByLabel(/Com ha anat/).fill('Respost per telèfon.')
  await dialog.getByRole('button', { name: 'Marca\'l com a fet' }).click()
  await expect(page.getByRole('button', { name: `Completa…: Enviar el calendari ${name}` }).first()).toBeVisible()
  const feed = page.getByRole('region', { name: /^Seguiment/ }).or(page.locator('section[aria-labelledby="h-act"]'))
  await expect(feed.getByText(`Pas fet: Respondre el correu ${name}`)).toBeVisible()
  await expect(feed.getByText('Respost per telèfon.')).toBeVisible()
  await feed.getByRole('button', { name: new RegExp(`^Desfés: Pas fet: Respondre el correu ${name}`) }).click()
  await expect(page.getByRole('button', { name: `Completa…: Respondre el correu ${name}` }).first()).toBeVisible()

  // «Canvia l'etapa» from the header: the path follows.
  await page.getByRole('button', { name: `Canvia l'etapa de ${name}` }).click()
  await page.getByRole('menuitemradio', { name: 'En conversa' }).click()
  await expect(page.getByRole('list', { name: 'Etapa: En conversa' })).toBeVisible()

  for (const tab of ['Projectes', 'Facturació', 'Dades']) {
    await page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click()
    await expect(page.getByRole('tabpanel')).toBeVisible()
    if (phone(page)) await fits(page)
    await axe(page)
  }
  await shot(page, 'client-record-data')
})
