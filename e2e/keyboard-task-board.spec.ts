// task-board OR-3: moving a card with «Mou…» (the one-click alternative to dragging): announced, the focus follows the
// card to its new column; a cancel can be undone; a stale version puts the card back. Desktop and 375 px.
import AxeBuilder from '@axe-core/playwright'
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

/** From a focused card, the arrows to the card titled `title` (down each column, then on to the next one). */
async function arrowTo(page: Page, title: string) {
  const focusedTitle = () => page.evaluate(() => document.activeElement?.closest('[data-card-id]')?.querySelector('a')?.textContent?.trim() ?? '')
  for (let i = 0; i < 30; i++) {
    if (await focusedTitle() === title) return
    const before = await page.evaluate(() => document.activeElement?.id)
    await page.keyboard.press('ArrowDown')
    if (await page.evaluate(() => document.activeElement?.id) === before) {
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Home')
    }
  }
  throw new Error(`card «${title}» not reached with the arrows`)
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
  // The cards are one Tab stop (keyboard-first OR-8): Tab reaches the board, the arrows the card, Tab its «Mou…».
  await tabTo(page, f => f.id.startsWith('board-card-'))
  await expectVisibleFocus(page)
  await arrowTo(page, title)
  await tabTo(page, f => f.text === `Mou… ${title}`, 8)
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

// keyboard-first OR-8 (decision 04): the board with arrows and letters. The cards are one Tab stop; ↑↓ within a column,
// ←→ between columns (same index or the nearest); S → «rev» → Enter moves the card to «En revisió», where it keeps the
// focus; the toast says it and ⌘Z puts it back; Enter opens the sheet. Desktop and 375 px (one column at a time: ←→
// switch the status shown). Its own project and tasks.
test('board, arrows and letters: S changes the status, the card keeps the focus, ⌘Z undoes it', async ({ page }) => {
  const api = page.request
  const tag = `Taul${Date.now().toString(36)}`
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Projecte ${tag}`, status: 'active' } })).json() as { id: string }
  const ids: string[] = []
  for (let i = 1; i <= 3; i++) ids.push((await (await api.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `${tag} ${i}` } })).json() as { id: string }).id)
  const read = async (id: string) => (await (await api.get(`/api/v1/tasks/${id}`)).json()) as { status: string, version: number }
  const third = await read(ids[2]!)
  expect((await api.patch(`/api/v1/tasks/${ids[2]}`, { data: { version: third.version, status: 'ready' } })).status()).toBe(200)

  await open(page, '/tasks?view=board')
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(tag)
  const pick = page.getByRole('combobox', { name: 'Estat que es mostra' })
  if (await pick.isVisible()) await pick.selectOption('pending')
  const card = (id: string) => page.locator(`[data-card-id="${id}"]`)
  const inColumn = (status: string, id: string) => page.locator(`.board section[data-column="${status}"] [data-card-id="${id}"]`)
  await expect(page.locator('.board section[data-column="pending"] [data-card-id]')).toHaveCount(2)
  // The filters (the checkbox, the search) each read the board again: wait for the last one before walking it.
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.board section[data-column="pending"] [data-card-id]')).toHaveCount(2)
  const pending = await page.locator('.board section[data-column="pending"] [data-card-id]').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.cardId!))
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

  // From nowhere, ↓ enters the board on the first card; ↓ walks the column, → goes to the next one with cards (the
  // nearest index), ← comes back.
  await page.keyboard.press('ArrowDown')
  await expect(card(pending[0]!)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(card(pending[1]!)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(inColumn('ready', ids[2]!)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(card(pending[0]!)).toBeFocused()
  await page.keyboard.press('End')
  await expect(card(pending[1]!)).toBeFocused()
  // One Tab stop: the active card has tabindex 0, the others -1, and the other cards' links leave the Tab order.
  await expect(card(pending[1]!)).toHaveAttribute('tabindex', '0')
  await expect(card(pending[0]!)).toHaveAttribute('tabindex', '-1')
  await expect(card(pending[0]!).getByRole('link').first()).toHaveAttribute('tabindex', '-1')
  await expect(page.locator('.board section[data-column="pending"] ul')).toHaveAttribute('aria-label', 'Pendent: 2 tasques')

  // S → «rev» → Enter: the card is in «En revisió» (a phone shows that column now), it keeps the focus, the toast says it.
  await page.keyboard.press('s')
  const picker = page.locator('dialog[open]').getByRole('combobox', { name: / · / })
  await expect(picker).toBeVisible()
  await page.keyboard.type('rev')
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await expect(inColumn('in_review', pending[1]!)).toBeFocused()
  await expect(page.locator('.toast').getByText('Estat: En revisió')).toBeVisible()
  expect((await read(pending[1]!)).status).toBe('in_review')
  expect(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze().then(r => r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`))).toEqual([])

  // ⌘Z (Ctrl+Z) while the toast is on screen: back to «Pendent», still focused.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.toast').getByText(/^Desfet: Estat: En revisió/)).toBeVisible()
  await expect(inColumn('pending', pending[1]!)).toBeFocused()
  expect((await read(pending[1]!)).status).toBe('pending')

  // Enter opens the active card's sheet; Esc closes it and the card has the focus again.
  await page.keyboard.press('Enter')
  const sheet = page.locator('dialog.task-sheet')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(new RegExp(`task=${pending[1]}`))
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveJSProperty('open', false)
  await expect(card(pending[1]!)).toBeFocused()
})
