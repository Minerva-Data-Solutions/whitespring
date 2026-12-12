// agent-chat OR-4 and OR-7: from a client page, ask the assistant for a project with a budget, watch it being created
// live and confirm the budget on the card; the same with the keyboard only. A local rule-based model answers
// (e2e/fake-model.ts, started by playwright.config.ts): nothing leaves the machine. Desktop and 375 px.
import { expect, request as pwRequest, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

test.beforeAll(async ({ baseURL }) => {
  // The admin turns it on (the settings UI is covered in settings.spec): idempotent across projects.
  const api = await pwRequest.newContext({ baseURL, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.40' } })
  const s = await (await api.get('/api/v1/assistant/settings')).json() as { version: number, enabled: boolean }
  if (!s.enabled) expect((await api.put('/api/v1/assistant/settings', { data: { version: s.version, enabled: true, acceptNotice: true } })).ok()).toBe(true)
  await api.dispose()
})

async function openOnAcme(page: Page) {
  // The list: on a phone the Kanban shows one stage at a time (v0.38.0), and Acme may be in another one.
  await page.goto('/clients?view=list')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('link', { name: 'Acme Fictícia' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Acme Fictícia' })).toBeVisible()
  await hydrated(page)
}

async function acceptNoticeIfShown(page: Page) {
  // The header button opens the large modal («Assistent»); Ctrl/⌘ + J the quick bar («Pregunta ràpida»): same dialog.
  const panel = page.getByRole('dialog', { name: /^(Assistent|Pregunta ràpida)$/ })
  const accept = panel.getByRole('button', { name: 'Entesos, comencem' })
  await expect(panel.getByRole('textbox', { name: 'Què vols que faci l\'assistent?' }).or(accept)).toBeVisible()
  if (await accept.isVisible()) await accept.click()
  return panel
}

test('from a client page: the project is created live and the budget waits on a card until I confirm it', async ({ page }) => {
  const name = `Web Acme ${test.info().project.name}`
  await openOnAcme(page)
  await page.getByRole('button', { name: /^Assistent/ }).first().click()
  const panel = await acceptNoticeIfShown(page)
  await expect(panel.getByText('Aquest client', { exact: true })).toBeVisible() // the page is the context
  const box = panel.getByRole('textbox', { name: 'Què vols que faci l\'assistent?' })
  await box.fill(`crea'm el projecte ${name} amb un pressupost de 4.500 €`)
  await box.press('Enter')
  await expect(panel.getByText('Crear un projecte: fet')).toBeVisible()
  const card = panel.getByText('Proposta per confirmar: Revisar el pressupost')
  await expect(card).toBeVisible()
  await expect(panel.getByText(`El pressupost de 4500 € queda pendent`, { exact: false })).toBeVisible()
  await expect(panel.getByText('Acme Fictícia', { exact: true })).toBeVisible() // once the thread exists, by name
  await panel.getByRole('button', { name: 'Confirma' }).click()
  await expect(panel.getByText('Confirmada', { exact: true })).toBeVisible()
  await expect(panel.getByText('Revisar el pressupost: fet')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  // The thread is in the history, only for me.
  await panel.getByRole('button', { name: 'Tanca l\'assistent' }).click()
  await page.goto('/assistant')
  await expect(page.getByRole('button', { name: new RegExp(`^crea'm el projecte ${name}`) })).toBeVisible()
})

test('keyboard only: the quick bar asks, confirms, opens into the large modal and closes; the focus goes back', async ({ page }) => {
  const name = `Teclat ${test.info().project.name}`
  await openOnAcme(page)
  await page.keyboard.press('Control+j')
  const panel = await acceptNoticeIfShown(page)
  const box = panel.getByRole('textbox', { name: 'Què vols que faci l\'assistent?' })
  await expect(box).toBeFocused()
  await page.keyboard.type(`crea'm el projecte ${name} amb un pressupost de 1.200 €`)
  await page.keyboard.press('Enter')
  await expect(panel.getByText('Proposta per confirmar: Revisar el pressupost')).toBeVisible()
  await expect(box).toBeFocused()
  // Shift+Tab back to the card's buttons.
  const confirm = panel.getByRole('button', { name: 'Confirma' })
  for (let i = 0; i < 12 && !(await confirm.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('Shift+Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel.getByText('Confirmada', { exact: true })).toBeVisible()
  // «Open the conversation»: the same thread in the large modal, listed on the side (desktop).
  const widen = panel.getByRole('button', { name: 'Obre la conversa' })
  for (let i = 0; i < 20 && !(await widen.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(widen).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Assistent', exact: true })).toBeVisible()
  await expect(box).toBeFocused()
  await expect(panel.getByText('Confirmada', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  // Ctrl/⌘ + J again: a new, empty conversation, with the last one a click away.
  await page.keyboard.press('Control+j')
  await expect(box).toBeFocused()
  await expect(panel.getByText('Confirmada', { exact: true })).toBeHidden()
  await expect(panel.getByRole('button', { name: /^Continua «/ })).toBeVisible()
  await page.keyboard.press('Control+j')
  await expect(panel).toBeHidden()
})

test('a pasted transcript becomes a list to review: untick one, apply the rest', async ({ page }) => {
  await openOnAcme(page)
  await page.getByRole('button', { name: /^Assistent/ }).first().click()
  const panel = await acceptNoticeIfShown(page)
  await panel.getByRole('button', { name: 'Enganxa una transcripció' }).click()
  const box = panel.getByRole('textbox', { name: 'Transcripció o notes' })
  await expect(box).toBeFocused()
  await box.fill(`Maria: Ens ha agradat molt la reunió d'avui sobre el web.\nMia: Us passarem la proposta revisada la setmana que ve.\nMia: He de trucar a la Maria dijous ${test.info().project.name}.`)
  await panel.getByRole('button', { name: 'Treu els canvis' }).click()
  const list = panel.getByRole('region', { name: 'Canvis trets de la transcripció' })
  await expect(list).toBeVisible()
  const stage = list.getByRole('checkbox', { name: /^Etapa:/ })
  await expect(stage).toBeChecked()
  await stage.uncheck()
  await expect(stage).not.toBeChecked()
  await list.getByRole('button', { name: /^Aplica els seleccionats \(2\)/ }).click()
  await expect(list.getByText('Fet', { exact: true })).toHaveCount(2)
  await expect(list.getByText('No aplicat', { exact: true })).toHaveCount(1)
})
