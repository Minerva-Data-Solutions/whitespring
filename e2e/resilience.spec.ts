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
  const restore = await failing(page, '**/api/v1/tasks?**')
  await go(page, '/tasks')
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  await expect(page.getByText('Cap tasca amb aquests filtres')).toHaveCount(0) // not «there is nothing»
  await restore()
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('table')).toBeVisible()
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
  await expect(page.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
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
  await page.getByRole('tab', { name: 'Edita', exact: true }).click()
  const description = page.locator('form', { has: page.getByLabel('Inici previst') }).getByLabel('Descripció')
  await description.fill('Text escrit abans de la fallada')
  const restore = await failing(page, `**/api/v1/projects/${state.projectId}`, 'PATCH')
  await page.getByRole('button', { name: 'Desa', exact: true }).first().click()
  await expect(page.getByRole('status').getByText(/No s'ha pogut completar/)).toBeVisible()
  await expect(description).toHaveValue('Text escrit abans de la fallada')
  // Another card reloads the project meanwhile (here: a new milestone): the unsaved text is still there.
  await page.getByRole('tab', { name: 'Fites', exact: true }).click()
  await page.getByLabel('Nova fita').fill('Fita de resiliència')
  await page.getByRole('button', { name: 'Afegeix', exact: true }).click()
  await expect(page.getByText('Fita de resiliència')).toBeVisible()
  await page.getByRole('tab', { name: 'Edita', exact: true }).click()
  await expect(description).toHaveValue('Text escrit abans de la fallada')
  await restore()
  await page.getByRole('button', { name: 'Desa', exact: true }).first().click()
  await expect(page.getByRole('status').getByText('Desat')).toBeVisible()
  await page.reload()
  await ready(page)
  await page.getByRole('tab', { name: 'Edita', exact: true }).click()
  await expect(description).toHaveValue('Text escrit abans de la fallada')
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
  const restore = await failing(page, `**/api/v1/projects/${state.projectId}`)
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
