// task-board OR-3: moving a card with «Mou…» (the one-click alternative to dragging): announced, the focus follows the
// card to its new column; a cancel can be undone; a stale version puts the card back. Desktop and 375 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const column = (page: Page, name: string) => page.locator('.board section', { has: page.locator(`h2:has-text("${name}")`) })
const STATUS: Record<string, string> = { 'Pendent': 'pending', 'Preparada': 'ready', 'En curs': 'in_progress', 'Bloquejada': 'blocked', 'En revisió': 'in_review', 'Feta': 'done', 'Cancel·lada': 'cancelled' }
/** On a phone the board shows one status at a time (task-board 04): pick it in the status select first. */
async function show(page: Page, name: string) {
  const pick = page.getByRole('combobox', { name: 'Estat que es mostra' })
  if (await pick.isVisible()) await pick.selectOption(STATUS[name]!)
  return column(page, name)
}

test('board: move with «Mou…», undo a cancel, a stale move goes back', async ({ page }) => {
  const title = `Moure ${test.info().project.name}`
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  const card = page.locator('article', { has: page.getByRole('link', { name: title, exact: true }) })
  await expect((await show(page, 'Pendent')).getByRole('link', { name: title, exact: true })).toBeVisible()

  // «Mou…» → En curs, with the keyboard.
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'En curs', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').filter({ hasText: `${title}: de Pendent a En curs.` })).toBeAttached()
  await expect(column(page, 'En curs').getByRole('link', { name: title, exact: true })).toBeVisible() // a phone follows the card
  await expect(card).toBeFocused()

  // Cancel it, then undo.
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).click()
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'Cancel·lada', exact: true }).click()
  await expect(page.getByText(`«${title}» cancel·lada.`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Desfés' }).click()
  await expect((await show(page, 'En curs')).getByRole('link', { name: title, exact: true })).toBeVisible()

  // Someone else moves it meanwhile: our move is refused (409) and the card shows where it really is.
  const id = await card.getAttribute('id').then(x => x!.replace('board-card-', ''))
  await page.evaluate(async (taskId) => {
    const t = await (await fetch(`/api/v1/tasks/${taskId}`)).json() as { version: number }
    await fetch(`/api/v1/tasks/${taskId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: t.version, status: 'in_review' }) })
  }, id)
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).click()
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'Bloquejada', exact: true }).click()
  await expect(page.getByText(/Algú ho ha canviat mentrestant/)).toBeVisible()
  await expect((await show(page, 'En revisió')).getByRole('link', { name: title, exact: true })).toBeVisible()
})

test('board: drag a card to another column with the mouse (desktop)', async ({ page }) => {
  test.skip(test.info().project.name.endsWith('-mobile'), 'dragging is a mouse shortcut; on a phone the menu moves cards')
  const title = `Moure ${test.info().project.name}`
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  const item = page.locator('.board li', { has: page.getByRole('link', { name: title, exact: true }) })
  await expect(item).toHaveAttribute('draggable', 'true')
  // Native HTML5 drag events, as the browser sends them (dragstart → dragover → drop → dragend) with one DataTransfer.
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
  const target = column(page, 'Preparada')
  await item.dispatchEvent('dragstart', { dataTransfer })
  await target.dispatchEvent('dragover', { dataTransfer })
  await expect(target).toHaveClass(/outline-dashed/) // the column says where the card would go
  await target.dispatchEvent('drop', { dataTransfer })
  await item.dispatchEvent('dragend', { dataTransfer })
  await expect(column(page, 'Preparada').getByRole('link', { name: title, exact: true })).toBeVisible()
  await expect(page.locator('[role="status"]').filter({ hasText: `${title}: de En revisió a Preparada.` })).toBeAttached()
})

// task-board 04 (revised): readable column buttons on a wide board that does not fit, and on a phone one status at a
// time with a select (status and count) and «previous»/«next».
test('columns: a column button scrolls the board there and focuses it; phone: the status select and previous/next', async ({ page }) => {
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  if (test.info().project.name.endsWith('-mobile')) {
    await expect(page.getByRole('navigation', { name: 'Columnes del tauler' })).toHaveCount(0)
    const pick = page.getByRole('combobox', { name: 'Estat que es mostra' })
    await pick.selectOption('pending')
    await page.getByRole('button', { name: 'Estat següent' }).click()
    await expect(pick).toHaveValue('ready')
    await expect(page.locator('.board section')).toHaveCount(1)
    await expect(page.locator('.board section h2')).toContainText('Preparada')
    await page.getByRole('button', { name: 'Estat anterior' }).click()
    await expect(pick).toHaveValue('pending')
    return
  }
  const nav = page.getByRole('navigation', { name: 'Columnes del tauler' })
  await expect(nav).toBeVisible()
  const board = page.locator('.board')
  await nav.getByRole('button', { name: /^Ves a En revisió \d+:/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#board-col-in_review')).toBeFocused()
  await expect.poll(() => board.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)
  // Every column name is at least 12 px.
  expect(await nav.evaluate(el => Math.min(...[...el.querySelectorAll('button')].map(b => Number.parseFloat(getComputedStyle(b).fontSize))))).toBeGreaterThanOrEqual(12)
})

async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const st = getComputedStyle(document.activeElement as HTMLElement)
    return (st.outlineStyle !== 'none' && Number.parseFloat(st.outlineWidth) > 0) || st.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
async function tabTo(page: Page, match: (el: { text: string, id: string }) => boolean, max = 80) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const f = await page.evaluate(() => ({ text: (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().replace(/\s+/g, ' '), id: document.activeElement?.id ?? '' }))
    if (match(f)) return
  }
  throw new Error('focus target not reached with Tab')
}

// task-board OR-5: the whole walk with the keyboard only — move with «Mou…», reach the column (its button on a wide
// screen, the status select on a phone), open the task sheet and close it, with visible focus.
test('board, keyboard only: move a card, reach its column, open and close the task', async ({ page }) => {
  const title = `Moure ${test.info().project.name}`
  const mobile = test.info().project.name.endsWith('-mobile')
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  await page.getByRole('searchbox').focus()
  if (mobile) {
    // A phone shows one status: «Estat següent» walks the statuses until the card's column is in view.
    await tabTo(page, f => f.text === 'Estat següent')
    for (let i = 0; i < 7 && !(await page.getByRole('link', { name: title, exact: true }).count()); i++) await page.keyboard.press('Enter')
  }
  await tabTo(page, f => f.text === `Mou… ${title}`)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await tabTo(page, f => f.text === 'Bloquejada', 8)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').filter({ hasText: new RegExp(`${title}: de .+ a Bloquejada\\.`) })).toBeAttached()
  const card = page.locator('article', { has: page.getByRole('link', { name: title, exact: true }) })
  await expect(card).toBeFocused()

  if (!mobile) {
    // The column button «Ves a…» (above the board: back with Shift+Tab), then into the column.
    for (let i = 0; i < 80 && !/^Ves a Bloquejada \d+:/.test(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')); i++) await page.keyboard.press('Shift+Tab')
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await expect(page.locator('#board-col-blocked')).toBeFocused()
  }
  await tabTo(page, f => f.text === title)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  const sheet = page.locator('dialog.task-sheet')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(page.locator('#task-sheet-heading')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveJSProperty('open', false)
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent?.trim())).toBe(title)
})
