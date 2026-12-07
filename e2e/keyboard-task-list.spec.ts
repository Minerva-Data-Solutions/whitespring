// keyboard-first OR-4, OR-5: Tasks and the task sheet with the keyboard only — the active row (J/K, one Tab stop), a
// letter with its picker, the toast and ⌘Z; a selection (X, Maj+↓, ⌘A, Esc) changed in one go, with one task someone
// else changed meanwhile; the sheet's letters and J/K along the list, Esc back on the last task seen; `c` → the new
// task's sheet, ready for letters. Desktop only (keyboard flows); each test makes its own project and tasks.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

interface Task { id: string, title: string, status: string, priority: string, assigneeId: string | null, version: number }

/** A project of this test with `n` pending tasks named «<tag> 1»…; their titles all contain the tag (the list's search). */
async function fixture(api: APIRequestContext, n: number) {
  const tag = `Tecl${Date.now().toString(36)}`
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Projecte ${tag}`, status: 'active' } })).json() as { id: string, name: string }
  for (let i = 1; i <= n; i++) expect((await api.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `${tag} ${i}` } })).status()).toBe(200)
  return { tag, project }
}
const task = async (api: APIRequestContext, id: string) => (await (await api.get(`/api/v1/tasks/${id}`)).json()) as Task

/** Tasks filtered to this test's tasks, the focus on nothing (the page's body). Returns the rows' ids in order. */
async function openList(page: Page, tag: string, n: number) {
  await page.goto('/tasks')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(tag)
  await expect(page.locator('tr[data-row-id]')).toHaveCount(n)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  return page.locator('tr[data-row-id]').evaluateAll(rows => rows.map(r => (r as HTMLElement).dataset.rowId!))
}
const row = (page: Page, id: string) => page.locator(`tr[data-row-id="${id}"]`)
const toast = (page: Page) => page.locator('.toast')
/** The action picker: its field is named by its heading, «Estat · <task>». */
const picker = (page: Page) => page.locator('dialog[open]').getByRole('combobox', { name: / · / })

async function audit(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  return r.violations.map(v => `${v.impact} ${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
}

test('Tasks: J to the row, S → «rev» → Enter, the toast and ⌘Z; one Tab stop; Enter opens the sheet', async ({ page }) => {
  const { tag } = await fixture(page.request, 3)
  const ids = await openList(page, tag, 3)

  // From nowhere, J puts the active row on the first one, with the real focus; K stays at the top, J moves on.
  await page.keyboard.press('j')
  await expect(row(page, ids[0]!)).toBeFocused()
  await page.keyboard.press('j')
  await expect(row(page, ids[1]!)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, ids[2]!)).toBeFocused()
  await page.keyboard.press('k')
  await expect(row(page, ids[1]!)).toBeFocused()
  await expect(row(page, ids[1]!)).toHaveAttribute('tabindex', '0')
  await expect(row(page, ids[0]!)).toHaveAttribute('tabindex', '-1')
  // The other rows' links leave the Tab order; the active row's stay.
  await expect(row(page, ids[0]!).getByRole('link', { name: `${tag} 1`, exact: true })).toHaveAttribute('tabindex', '-1')
  await expect(row(page, ids[1]!).getByRole('link', { name: `${tag} 2`, exact: true })).not.toHaveAttribute('tabindex', '-1')

  // S → the status picker → «rev» → Enter: the row says it, the toast too, the server has it.
  await page.keyboard.press('s')
  await expect(picker(page)).toBeVisible()
  await page.keyboard.type('rev')
  await page.keyboard.press('Enter')
  await expect(picker(page)).toBeHidden()
  await expect(row(page, ids[1]!).getByRole('combobox', { name: /^Estat:/ })).toHaveValue('in_review')
  await expect(toast(page).getByText('Estat: En revisió')).toBeVisible()
  await expect(toast(page).getByRole('button', { name: 'Desfés' })).toHaveAttribute('aria-keyshortcuts', /(Meta|Control)\+Z/)
  expect((await task(page.request, ids[1]!)).status).toBe('in_review')
  await expect(row(page, ids[1]!)).toBeFocused()

  // ⌘Z (Ctrl+Z) undoes it while the toast is on screen.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(toast(page).getByText(/^Desfet: Estat: En revisió/)).toBeVisible()
  await expect(row(page, ids[1]!).getByRole('combobox', { name: /^Estat:/ })).toHaveValue('pending')
  expect((await task(page.request, ids[1]!)).status).toBe('pending')

  // The `?` help on Tasks: one row per shortcut, the list's live keys included (no duplicates with the help's own rows).
  await page.keyboard.press('Shift+?')
  const help = page.getByRole('dialog', { name: 'Dreceres de teclat' })
  await expect(help).toBeVisible()
  for (const name of ['Mou la fila activa', 'Primera o última fila', 'Obre la tasca de la fila activa', 'Marca o desmarca la fila activa', 'Estén la selecció', 'Selecciona tota la llista', 'Canvia l\'estat', 'Al full d\'una tasca']) {
    await expect(help.getByRole('row', { name: new RegExp(name) })).toHaveCount(1)
  }
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()

  // Enter opens the active row's sheet; Esc closes it and the row has the focus again.
  await row(page, ids[1]!).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(new RegExp(`task=${ids[1]}`))
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', false)
  await expect(row(page, ids[1]!)).toBeFocused()
})

test('Tasks: X, X → A → «mia»: assigned in one go and undone; with one changed meanwhile it says which', async ({ page }) => {
  const { tag } = await fixture(page.request, 4)
  const ids = await openList(page, tag, 4)
  const mia = (await (await page.request.get('/api/v1/users')).json() as { id: string, name: string }[]).find(u => u.name === 'Mia E2E')!

  // ⌘A selects every visible row, Esc empties the selection; Maj+↓ extends it.
  await page.keyboard.press('j')
  await page.keyboard.press('ControlOrMeta+a')
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(4)
  await expect(page.getByRole('group', { name: 'Accions sobre les tasques seleccionades' })).toContainText('4 tasques seleccionades')
  await page.keyboard.press('Escape')
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(0)
  await page.keyboard.press('Shift+ArrowDown')
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(2)
  await page.keyboard.press('Shift+ArrowUp')
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(1)
  await page.keyboard.press('Escape')

  // X on the first and the third, then A → «mia» → Enter.
  await page.keyboard.press('Home')
  await page.keyboard.press('x')
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await page.keyboard.press('x')
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(2)
  const bar = page.getByRole('group', { name: 'Accions sobre les tasques seleccionades' })
  await expect(bar.getByRole('button', { name: 'Assigna-la a…' })).toHaveAttribute('aria-keyshortcuts', 'A')
  expect(await audit(page)).toEqual([])
  await page.keyboard.press('a')
  await expect(picker(page)).toBeVisible()
  await page.keyboard.type('mia')
  await page.keyboard.press('Enter')
  await expect(toast(page).getByText('2 tasques assignades a Mia E2E')).toBeVisible()
  await expect(row(page, ids[0]!)).toContainText('Mia E2E')
  await expect(row(page, ids[2]!)).toContainText('Mia E2E')
  expect((await task(page.request, ids[0]!)).assigneeId).toBe(mia.id)
  expect((await task(page.request, ids[1]!)).assigneeId).toBeNull()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(toast(page).getByText(/^Desfet: 2 tasques assignades a Mia E2E/)).toBeVisible()
  expect((await task(page.request, ids[0]!)).assigneeId).toBeNull()
  expect((await task(page.request, ids[2]!)).assigneeId).toBeNull()

  // The same two again, but someone changes the third first: one applies, the toast names the other.
  await expect(page.locator('tr[aria-selected="true"]')).toHaveCount(2)
  const third = await task(page.request, ids[2]!)
  expect((await page.request.patch(`/api/v1/tasks/${ids[2]}`, { data: { version: third.version, priority: 'high' } })).status()).toBe(200)
  await row(page, ids[2]!).focus()
  await page.keyboard.press('a')
  await expect(picker(page)).toBeVisible()
  await page.keyboard.type('mia')
  await page.keyboard.press('Enter')
  await expect(toast(page).getByText(`1 de 2 · Persona: Mia E2E. L'ha canviada algú: ${tag} 3.`)).toBeVisible()
  expect((await task(page.request, ids[0]!)).assigneeId).toBe(mia.id)
  expect((await task(page.request, ids[2]!)).assigneeId).toBeNull()
})

test('sheet: T starts the timer, J/K walk the list, Esc leaves the last task seen active', async ({ page }) => {
  // No timer left running by an earlier run (T would ask to switch).
  await page.request.post('/api/v1/timer/stop', { headers: { 'Idempotency-Key': `kf-${Date.now()}` } })
  const { tag } = await fixture(page.request, 3)
  const ids = await openList(page, tag, 3)
  const sheet = page.locator('dialog.task-sheet')
  const heading = page.locator('#task-sheet-heading')

  await page.keyboard.press('j')
  await page.keyboard.press('Enter')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(heading).toBeFocused()
  await expect(heading).toHaveText(`${tag} 1`)

  // A letter on the open task: T starts its timer, T again stops it.
  await page.keyboard.press('t')
  await expect(sheet.getByRole('button', { name: `Pausa: ${tag} 1` })).toBeVisible()
  await page.keyboard.press('t')
  await expect(sheet.getByRole('button', { name: `Inicia: ${tag} 1` })).toBeVisible()

  // P on the sheet: the field shows it.
  await page.keyboard.press('p')
  await expect(picker(page)).toBeVisible()
  await page.keyboard.type('alta')
  await page.keyboard.press('Enter')
  await expect(sheet.getByRole('combobox', { name: 'Prioritat', exact: true })).toHaveValue('high')
  await expect(heading).toBeFocused()

  // J and ↓ go along the list in the same sheet; K back.
  await page.keyboard.press('j')
  await expect(page).toHaveURL(new RegExp(`task=${ids[1]}`))
  await expect(heading).toHaveText(`${tag} 2`)
  await expect(heading).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(heading).toHaveText(`${tag} 3`)
  await page.keyboard.press('j') // the end of the list: nothing
  await expect(heading).toHaveText(`${tag} 3`)
  await page.keyboard.press('k')
  await expect(heading).toHaveText(`${tag} 2`)
  await expect(page).toHaveURL(new RegExp(`task=${ids[1]}`))

  // Esc: closed, and the list's active row is the last task seen.
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveJSProperty('open', false)
  await expect(page).not.toHaveURL(/task=/)
  await expect(row(page, ids[1]!)).toBeFocused()
  expect((await task(page.request, ids[0]!)).priority).toBe('high')
})

test('c: the new task opens in its sheet, ready for letters', async ({ page }) => {
  const { tag, project } = await fixture(page.request, 0)
  await page.goto('/tasks')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.keyboard.press('c')
  const palette = page.locator('dialog[open]').getByRole('combobox')
  await expect(palette).toBeFocused()
  await page.keyboard.type(project.name)
  await expect(page.locator('dialog[open] [role="option"]', { hasText: project.name })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type(`${tag} nova`)
  await page.keyboard.press('Enter')

  const sheet = page.locator('dialog.task-sheet')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(/\/tasks\?(.*&)?task=/)
  const heading = page.locator('#task-sheet-heading')
  await expect(heading).toHaveText(`${tag} nova`)
  await expect(heading).toBeFocused()
  await page.keyboard.press('i') // assign it to me, no picker
  await expect(toast(page).getByText('Persona: Admin E2E')).toBeVisible()
  await expect(sheet.getByRole('combobox', { name: 'Responsable', exact: true })).toHaveValue(/.+/)
  expect(await audit(page)).toEqual([])
})
