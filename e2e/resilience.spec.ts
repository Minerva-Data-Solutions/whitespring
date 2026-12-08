// Less favourable conditions that screenshots and axe do not show (ui-ux 01): a request that fails must say so and
// offer a retry — never pass for «nothing here» or «0 h» — a dialog must survive a failed save, and on a touch screen a
// finger on a planning block scrolls the page unless it is held first. The failures are simulated at the network.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string, threadId: string }

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
/** Fails `url` until the returned function is called; the page is then free to retry for real. */
async function failing(page: Page, url: string, method = 'GET') {
  const handler = (r: import('@playwright/test').Route) => (r.request().method() === method ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback())
  await page.route(url, handler)
  return () => page.unroute(url, handler)
}
/** Client-side navigation, so the page's requests go through the browser (and the simulated failures). */
const go = (page: Page, path: string) => page.evaluate(p => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(p), path)

test('a list that fails to load says so and recovers on retry', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  const restore = await failing(page, '**/api/v1/tasks/page?**') // the list reads a page at a time (ui-review B4)
  await go(page, '/tasks')
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  await expect(page.getByText('Cap tasca amb aquests filtres')).toHaveCount(0) // not «there is nothing»
  await restore()
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('grid', { name: 'Tasques' })).toBeVisible() // keyboard-first OR-4: the list is a grid
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('a failed weekly total is unknown, not «0 h»', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  await failing(page, '**/api/v1/time-entries/totals?**')
  await go(page, '/time')
  const summary = page.getByRole('region', { name: 'Resum de la setmana' })
  await expect(summary.getByRole('alert')).toBeVisible()
  await expect(summary.getByText(/0 h 00 min/)).toHaveCount(0)
})

test('planning says when busy time or the load could not be loaded', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  const restore = await failing(page, '**/api/v1/planned-blocks/busy?**')
  await failing(page, '**/api/v1/planning/load?**')
  await go(page, '/planning')
  await expect(page.getByText(/No s'ha pogut carregar l'ocupació del calendari connectat/)).toBeVisible()
  await expect(page.getByText('No s\'han pogut carregar les hores planificades per dia.')).toBeVisible()
  await restore()
  await page.getByRole('alert').filter({ hasText: 'ocupació' }).getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByText(/No s'ha pogut carregar l'ocupació del calendari connectat/)).toHaveCount(0)
})

test('the block dialog stays open, with what was typed, when saving fails', async ({ page }) => {
  await page.goto('/planning')
  await ready(page)
  await page.getByRole('button', { name: 'Nou bloc', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nou bloc' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('combobox').first().selectOption({ index: 1 })
  await dialog.getByLabel('Inici').fill('20:00') // an evening slot: no overlap with the fixture's blocks
  await dialog.getByLabel('Nota').fill('No s\'ha de perdre')
  const restore = await failing(page, '**/api/v1/planned-blocks', 'POST')
  await dialog.getByRole('button', { name: 'Desa' }).click()
  // The error is shown and announced inside the dialog, not behind its backdrop.
  await expect(dialog.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Nota')).toHaveValue('No s\'ha de perdre')
  await restore()
  await dialog.getByRole('button', { name: 'Desa' }).click()
  await expect(dialog).toBeHidden()
})

test('editing a block: a failed save keeps the dialog; the block is unchanged', async ({ page }) => {
  await page.goto('/planning')
  await ready(page)
  const block = page.locator('[data-block]').filter({ hasText: 'Incidències del mes' }).first()
  await block.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Edita el bloc' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Nota').fill('Canvi que no es pot perdre')
  await failing(page, '**/api/v1/planned-blocks/*', 'PATCH')
  await dialog.getByRole('button', { name: 'Desa' }).click()
  await expect(page.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
  await expect(dialog).toBeVisible() // a failure is not a conflict: nothing was closed or thrown away
  await expect(dialog.getByLabel('Nota')).toHaveValue('Canvi que no es pot perdre')
})

test('the project form keeps what was typed when saving fails, and saves on retry', async ({ page }) => {
  await page.goto(`/projects/${state.projectId}`)
  await ready(page)
  await page.getByRole('tab', { name: 'Configuració', exact: true }).click()
  // The description is the block editor (block-editor OR-3): a contenteditable textbox.
  const description = page.locator('form', { has: page.getByLabel('Inici previst') }).getByRole('textbox', { name: 'Descripció' })
  await description.fill('Text escrit abans de la fallada')
  const restore = await failing(page, `**/api/v1/projects/${state.projectId}`, 'PATCH')
  await page.getByRole('button', { name: 'Desa les dades generals', exact: true }).click()
  await expect(page.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
  await expect(description).toHaveText('Text escrit abans de la fallada')
  await expect(page.getByRole('tab', { name: /^Configuració/ })).toContainText('hi ha canvis sense desar') // the tab says so too
  // Another card reloads the project meanwhile (here: a new milestone): the unsaved text is still there.
  await page.getByRole('tab', { name: 'Fites', exact: true }).click()
  await page.getByLabel('Nom de la fita').fill('Fita de resiliència')
  await page.getByRole('button', { name: 'Afegeix', exact: true }).click()
  await expect(page.getByText('Fita de resiliència')).toBeVisible()
  await page.getByRole('tab', { name: /^Configuració/ }).click()
  await expect(description).toHaveText('Text escrit abans de la fallada')
  await restore()
  await page.getByRole('button', { name: 'Desa les dades generals', exact: true }).click()
  await expect(page.getByRole('status').getByText('Desat')).toBeVisible()
  await page.reload()
  await ready(page)
  await page.getByRole('tab', { name: 'Configuració', exact: true }).click()
  await expect(description).toHaveText('Text escrit abans de la fallada')
})

test('a refused status change has no consequences: the timer is not offered to stop', async ({ page }) => {
  await page.goto('/tasks')
  await ready(page)
  const row = page.getByRole('row').filter({ hasText: 'Incidències del mes' })
  await row.getByRole('button', { name: /^Inicia:/ }).click()
  await expect(page.getByRole('banner').getByRole('button', { name: /Pausa/ })).toBeVisible()
  const restore = await failing(page, '**/api/v1/tasks/*', 'PATCH')
  await row.getByRole('combobox', { name: /^Estat:/ }).selectOption('done')
  await expect(page.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Atura' })).toBeHidden() // the task is not done: nothing to ask
  await expect(row.getByRole('combobox', { name: /^Estat:/ })).not.toHaveValue('done') // and the row says so again
  await restore()
  await page.getByRole('banner').getByRole('button', { name: /Pausa/ }).click()
  await expect(page.getByRole('banner').getByText('Cap temporitzador en marxa')).toBeVisible()
})

test('a conversation whose messages fail to load is not shown as empty', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  await failing(page, `**/api/v1/threads/${state.threadId}/messages`)
  await go(page, `/conversations/${state.threadId}`)
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  await expect(page.getByText('Encara no hi ha missatges.')).toHaveCount(0)
})

test('an empty «to review» filter is not an empty week', async ({ page }) => {
  await page.goto('/time')
  await ready(page)
  await page.getByRole('checkbox', { name: 'Només per revisar' }).check()
  await expect(page.getByText('Cap sessió per revisar aquesta setmana')).toBeVisible()
  await expect(page.getByText('Cap sessió aquesta setmana')).toHaveCount(0)
  await page.getByRole('button', { name: 'Mostra totes les sessions' }).click()
  await expect(page.getByRole('checkbox', { name: 'Només per revisar' })).not.toBeChecked()
})

test('a project that fails to load is a failed load, not «not found»', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  const restore = await failing(page, `**/api/v1/projects/${state.projectId}?**`) // with its health (`health=true`)
  await go(page, `/projects/${state.projectId}`)
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  await expect(page.getByText('No s\'ha trobat o no hi tens accés.')).toHaveCount(0)
  await restore()
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('tab', { name: 'Llista', exact: true })).toBeVisible()
})

test('an in-row status change shows it is being saved, then the server\'s answer', async ({ page }) => {
  await page.goto('/tasks')
  await ready(page)
  const select = page.getByRole('row').filter({ hasText: 'Incidències del mes' }).getByRole('combobox', { name: /^Estat:/ })
  const original = await select.inputValue()
  // A slow server: the request is held for a moment.
  const slow = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'PATCH') await new Promise(done => setTimeout(done, 700)); await r.fallback() }
  await page.route('**/api/v1/tasks/*', slow)
  await select.selectOption('in_review')
  await expect(select).toHaveAttribute('aria-busy', 'true') // it says it is working…
  await expect(select).toHaveValue('in_review') // …on what was asked
  await expect(select).toHaveAttribute('aria-busy', 'false')
  await expect(select).toHaveValue('in_review')
  await page.unroute('**/api/v1/tasks/*', slow)
  await select.selectOption(original) // leave the fixture as it was
  await expect(select).toHaveValue(original)
})

test('quick add: two submits while the first is on its way create one task, and the next title is kept', async ({ page }) => {
  await page.goto(`/projects/${state.projectId}`)
  await ready(page)
  await page.getByRole('tab', { name: 'Llista', exact: true }).click()
  const slow = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'POST') await new Promise(done => setTimeout(done, 600)); await r.fallback() }
  await page.route(`**/api/v1/projects/${state.projectId}/tasks`, slow)
  const title = page.getByRole('textbox', { name: 'Nova tasca' })
  await title.fill('Tasca d\'un sol cop')
  await title.press('Enter')
  await title.press('Enter') // impatient second Enter
  await title.fill('La següent, escrita mentre desa')
  const list = page.getByRole('grid', { name: 'Tasques', exact: true }) // keyboard-first OR-7: the project list is a grid
  await expect(list.getByRole('link', { name: 'Tasca d\'un sol cop', exact: true })).toHaveCount(1)
  await page.waitForLoadState('networkidle')
  await expect(list.getByRole('link', { name: 'Tasca d\'un sol cop', exact: true })).toHaveCount(1)
  await expect(title).toHaveValue('La següent, escrita mentre desa')
})

test('a message being sent cannot be edited away', async ({ page }) => {
  await page.goto(`/conversations/${state.threadId}`)
  await ready(page)
  const slow = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'POST') await new Promise(done => setTimeout(done, 600)); await r.fallback() }
  await page.route(`**/api/v1/threads/${state.threadId}/messages`, slow)
  const box = page.getByLabel('Missatge (Markdown)')
  await box.fill('Missatge de prova de resiliència')
  await page.getByRole('button', { name: 'Envia', exact: true }).click()
  await expect(box).toHaveAttribute('readonly', '') // locked while it travels
  await expect(page.getByText('Missatge de prova de resiliència').last()).toBeVisible()
  await expect(box).toHaveValue('')
  await expect(box).not.toHaveAttribute('readonly', '')
})

test('a block that crosses midnight is drawn on both days', async ({ page }) => {
  await page.goto('/planning')
  await ready(page)
  await page.getByRole('button', { name: 'Nou bloc', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nou bloc' })
  await dialog.getByRole('combobox').first().selectOption({ index: 1 })
  // Tuesday of the week on screen, 23:00 for two hours: it ends on Wednesday at 01:00.
  const monday = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })
  const tuesday = new Date(`${monday}T12:00:00Z`); tuesday.setUTCDate(tuesday.getUTCDate() + 1)
  await dialog.getByLabel('Data', { exact: true }).fill(tuesday.toISOString().slice(0, 10))
  await dialog.getByLabel('Inici').fill('23:00')
  await dialog.getByLabel('Durada (minuts)').fill('120')
  await dialog.getByLabel('Nota').fill('Travessa la mitjanit')
  await dialog.getByRole('button', { name: 'Desa' }).click()
  await expect(dialog).toBeHidden()
  const rest = page.locator('[data-block-rest]')
  await expect(rest).toHaveCount(1) // Wednesday 00:00–01:00, the same block
  await expect(rest).toContainText('continua')
  const id = await rest.getAttribute('data-block-rest')
  await expect(page.locator(`[data-block="${id}"]`)).toHaveCount(1) // Tuesday 23:00–24:00
  await rest.click() // any piece opens the block
  await expect(page.getByRole('dialog', { name: 'Edita el bloc' }).getByLabel('Nota')).toHaveValue('Travessa la mitjanit')
})

test('an amount typed with a comma, as amounts are shown, is accepted', async ({ page }) => {
  await page.goto(`/projects/${state.projectId}?tab=budget`)
  await ready(page)
  await expect(page.getByRole('tab', { name: 'Seguiment', exact: true })).toHaveAttribute('aria-selected', 'true') // ?tab= opens the section…
  await expect(page.getByRole('tab', { name: 'Pressupost i contracte', exact: true })).toHaveAttribute('aria-selected', 'true') // …and the view
  const costs = page.locator('section', { has: page.getByRole('heading', { name: 'Costos directes' }) })
  await costs.getByLabel('Descripció').fill('Llicència de tipografia')
  await costs.getByLabel(/^Import/).fill('12,50')
  await costs.getByRole('button', { name: 'Afegeix', exact: true }).click()
  await expect(costs.getByText('12,50 €')).toBeVisible()
})

test('a search that fails says so and shows no leftover results', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  await page.keyboard.press('ControlOrMeta+k')
  const list = page.locator('#palette-list')
  await page.keyboard.type('Incid')
  await expect(list.getByRole('option', { name: /Incidències del mes/ })).toBeVisible()
  await failing(page, '**/api/v1/search?**')
  await page.keyboard.type('è')
  await expect(list.getByText('La cerca ha fallat.')).toBeVisible()
  await expect(list.getByRole('option', { name: /Incidències del mes/ })).toHaveCount(0)
})

test('any form is sent once: a double click on «Afegeix» adds one direct cost', async ({ page }) => {
  await page.goto(`/projects/${state.projectId}?tab=budget`)
  await ready(page)
  const slow = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'POST') await new Promise(done => setTimeout(done, 600)); await r.fallback() }
  await page.route('**/api/v1/projects/*/direct-costs', slow)
  const costs = page.locator('section', { has: page.getByRole('heading', { name: 'Costos directes' }) })
  await costs.getByLabel('Descripció').fill('Cost d\'un sol cop')
  await costs.getByLabel(/^Import/).fill('10')
  await costs.getByRole('button', { name: 'Afegeix', exact: true }).dblclick()
  await expect(costs.locator('form')).toHaveAttribute('aria-busy', 'true') // locked while it travels
  await expect(costs.getByText('Cost d\'un sol cop')).toHaveCount(1)
  await page.waitForLoadState('networkidle')
  await expect(costs.getByText('Cost d\'un sol cop')).toHaveCount(1)
  await expect(costs.locator('form')).not.toHaveAttribute('aria-busy', 'true')
})

test('a planning block opens with Space as well as with Enter', async ({ page }) => {
  await page.goto('/planning')
  await ready(page)
  const block = page.locator('[data-block]').filter({ hasText: 'Incidències del mes' }).first()
  await block.focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('dialog', { name: 'Edita el bloc' })).toBeVisible()
})

test('a form being sent stays reachable, says so, and an old answer does not close a reopened dialog', async ({ page }) => {
  await page.goto('/time')
  await ready(page)
  const slow = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'POST') await new Promise(done => setTimeout(done, 900)); await r.fallback() }
  await page.route('**/api/v1/time-entries', slow)
  await page.getByRole('button', { name: 'Afegeix una sessió' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Afegeix una sessió' })
  await dialog.getByRole('combobox').first().selectOption({ index: 1 })
  await dialog.getByLabel('Inici', { exact: true }).fill('06:00')
  await dialog.getByLabel('Final', { exact: true }).fill('06:30')
  await dialog.getByLabel('Notes').fill('Sessió lenta')
  await dialog.getByRole('button', { name: 'Desa' }).click()
  const form = dialog.locator('form').first()
  await expect(form).toHaveAttribute('aria-busy', 'true')
  expect(await form.evaluate(el => (el as HTMLElement).inert), 'the form is not removed from the accessibility tree').toBe(false)
  await expect(dialog.getByLabel('Notes')).toHaveAttribute('readonly', '') // typed text is locked, not lost
  // Announced outside the form but inside the open dialog: everything outside a modal dialog is inert.
  await expect(dialog.getByRole('status').getByText('S\'està enviant…')).toBeAttached()
  // Choices cannot change by keyboard either while it travels: the answer will match what is on screen.
  const task = dialog.getByRole('combobox').first()
  const chosen = await task.inputValue()
  await task.focus()
  await page.keyboard.press('ArrowDown')
  expect(await task.inputValue()).toBe(chosen)
  // …nor by clicking a checkbox's label, which would activate it just the same.
  const billable = dialog.getByRole('checkbox', { name: 'Facturable' })
  const was = await billable.isChecked()
  await dialog.getByText('Facturable', { exact: true }).click()
  expect(await billable.isChecked()).toBe(was)
  await expect(dialog.getByRole('button', { name: 'Cancel·la' })).toBeEnabled()
  // Esc and reopen while the first answer is still on its way: that answer must not close this opening.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Afegeix una sessió' }).first().click()
  await expect(dialog).toBeVisible()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(300)
  await expect(dialog).toBeVisible()
  await expect(form).not.toHaveAttribute('aria-busy', 'true')
})

test.describe('client portal', () => {
  test.use({ storageState: 'e2e/.state/client.json' })

  test('deliverables that fail to load are not «no deliverables yet»', async ({ page }) => {
    await page.goto('/portal')
    await ready(page)
    await failing(page, `**/api/v1/portal/projects/${state.projectId}/deliverables`)
    await go(page, `/portal/projects/${state.projectId}`)
    const section = page.locator('section', { has: page.getByRole('heading', { name: 'Lliurables' }) })
    await expect(section.getByRole('alert')).toBeVisible()
    await expect(section.getByText('Torna-ho a provar')).toBeVisible()
  })
})

test.describe('touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

  test('a finger on a block scrolls; holding it first moves it; a tap opens it', async ({ page }) => {
    await page.goto('/planning')
    await ready(page)
    // The fixture's block is on Monday; the phone view shows one day.
    await page.getByRole('group', { name: 'Dia de la setmana' }).getByRole('button').first().click()
    const block = page.locator('[data-block]').filter({ hasText: 'Incidències del mes' }).first()
    await expect(block).toBeVisible()
    await block.scrollIntoViewIfNeeded()
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const top = () => block.evaluate(el => (el as HTMLElement).style.top)
    const centre = async () => { const b = (await block.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + Math.min(b.height / 2, 30) } }

    const scroller = page.locator('.plan .overflow-y-auto')
    const scrolled = () => scroller.evaluate(el => el.scrollTop)

    // 1. Swipe up over the block: the calendar scrolls, the block does not move and no dialog opens.
    const before = await top()
    const scrollBefore = await scrolled()
    let p = await centre()
    await touch('touchStart', p.x, p.y)
    for (let i = 1; i <= 6; i++) await touch('touchMove', p.x, p.y - i * 15)
    await touch('touchEnd', p.x, p.y - 90)
    await page.waitForTimeout(400)
    expect(await top()).toBe(before)
    expect(await scrolled(), 'the finger scrolled the calendar').toBeGreaterThan(scrollBefore)
    await expect(page.getByRole('dialog', { name: 'Edita el bloc' })).toBeHidden()

    // 2. Hold, then drag down one hour (48 px): the block moves.
    await block.scrollIntoViewIfNeeded()
    p = await centre()
    await touch('touchStart', p.x, p.y)
    await page.waitForTimeout(500)
    for (let i = 1; i <= 4; i++) await touch('touchMove', p.x, p.y + i * 12)
    await touch('touchEnd', p.x, p.y + 48)
    await expect.poll(top).not.toBe(before)
    // …and the move is stored: after a reload the block is where it was dropped.
    await page.waitForLoadState('networkidle')
    const moved = await top()
    await page.reload()
    await ready(page)
    await page.getByRole('group', { name: 'Dia de la setmana' }).getByRole('button').first().click()
    await expect(block).toBeVisible()
    expect(await top()).toBe(moved)

    // 3. Tap: the block opens for editing.
    await block.scrollIntoViewIfNeeded()
    p = await centre()
    await touch('touchStart', p.x, p.y)
    await touch('touchEnd', p.x, p.y)
    await expect(page.getByRole('dialog', { name: 'Edita el bloc' })).toBeVisible()
  })
})
