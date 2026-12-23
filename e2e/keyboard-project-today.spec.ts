// keyboard-first OR-7: a project's task list and Today's tasks with the keyboard only — the active row (J, one Tab stop),
// a letter with its picker, the toast and ⌘Z; a selection (X, X) changed in one go and undone; on Today, the task
// letters' undo and the timeline's own undo never undo two things with one ⌘Z, whichever came last. The project's
// «N bloquejada» link, subtasks under their parent and the due date read, then edited (ui-review ronda 1). Desktop only
// (keyboard flows); each test makes its own project and tasks.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

interface Task { id: string, title: string, status: string, priority: string, version: number }
const task = async (api: APIRequestContext, id: string) => (await (await api.get(`/api/v1/tasks/${id}`)).json()) as Task

/** A project of this test with tasks named «<tag> 1»…, with the given fields. */
async function fixture(api: APIRequestContext, n: number, fields: Record<string, unknown> = {}) {
  const tag = `Tecl${Date.now().toString(36)}`
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Projecte ${tag}`, status: 'active' } })).json() as { id: string, name: string }
  const ids: string[] = []
  for (let i = 1; i <= n; i++) {
    const r = await api.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `${tag} ${i}`, ...fields } })
    expect(r.status()).toBe(200)
    ids.push((await r.json() as { id: string }).id)
  }
  return { tag, project, ids }
}
const toast = (page: Page) => page.locator('.toast')
/** The action picker: its field is named by its heading, «Estat · <task>». */
const picker = (page: Page) => page.locator('dialog[open]').getByRole('combobox', { name: / · / })
async function pick(page: Page, letter: string, typed: string) {
  await page.keyboard.press(letter)
  await expect(picker(page)).toBeVisible()
  await page.keyboard.type(typed)
  await page.keyboard.press('Enter')
  await expect(picker(page)).toBeHidden()
}

/** axe on the page, or only on `within` (Today: the task list; the timeline's past blocks are a11y.spec's). */
async function audit(page: Page, within?: string) {
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
  const r = await (within ? axe.include(within) : axe).analyze()
  return r.violations.map(v => `${v.impact} ${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
}

test('project: J → S → «fet» with the toast and ⌘Z; X, X → P in one go and undone; Enter opens the sheet', async ({ page }) => {
  const { tag, project } = await fixture(page.request, 3)
  await page.goto(`/projects/${project.id}?tab=tasks`)
  await ready(page)
  const rows = page.locator('[data-row-id]')
  await expect(rows).toHaveCount(3)
  const ids = await rows.evaluateAll(els => els.map(r => (r as HTMLElement).dataset.rowId!))
  const row = (id: string) => page.locator(`[data-row-id="${id}"]`)
  await expect(page.getByRole('grid', { name: 'Tasques' })).toBeVisible()
  await blur(page)

  // From nowhere, J puts the active row on the first task, with the real focus; one Tab stop.
  await page.keyboard.press('j')
  await expect(row(ids[0]!)).toBeFocused()
  await page.keyboard.press('j')
  await page.keyboard.press('k')
  await expect(row(ids[0]!)).toBeFocused()
  await expect(row(ids[0]!)).toHaveAttribute('tabindex', '0')
  await expect(row(ids[1]!)).toHaveAttribute('tabindex', '-1')
  await expect(row(ids[1]!).getByRole('link', { name: `${tag} 2`, exact: true })).toHaveAttribute('tabindex', '-1')

  // S → «fet» → Enter: the task leaves the open list, the next row takes the focus, the toast offers to undo.
  await pick(page, 's', 'fet')
  await expect(toast(page).getByText('Estat: Fet')).toBeVisible()
  await expect(rows).toHaveCount(2)
  expect((await task(page.request, ids[0]!)).status).toBe('done')
  await expect(row(ids[1]!)).toBeFocused()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(toast(page).getByText(/^Desfet: Estat: Fet/)).toBeVisible()
  await expect(rows).toHaveCount(3)
  expect((await task(page.request, ids[0]!)).status).toBe('pending')

  // X on the first and the third, then P → «alta»: both in one go, the second untouched; ⌘Z puts them back.
  const before = (await task(page.request, ids[0]!)).priority
  await row(ids[1]!).focus()
  await page.keyboard.press('Home')
  await expect(row(ids[0]!)).toBeFocused()
  await page.keyboard.press('x')
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await page.keyboard.press('x')
  await expect(page.locator('[data-row-id][aria-selected="true"]')).toHaveCount(2)
  const bar = page.getByRole('group', { name: 'Accions sobre les tasques seleccionades' })
  await expect(bar).toContainText('2 tasques seleccionades')
  await expect(bar.getByRole('button', { name: 'Canvia la prioritat' })).toHaveAttribute('aria-keyshortcuts', 'P')
  expect(await audit(page)).toEqual([])
  await pick(page, 'p', 'alta')
  await expect(toast(page).getByText('2 tasques · Prioritat: Alta')).toBeVisible()
  expect((await task(page.request, ids[0]!)).priority).toBe('high')
  expect((await task(page.request, ids[2]!)).priority).toBe('high')
  expect((await task(page.request, ids[1]!)).priority).toBe(before)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(toast(page).getByText(/^Desfet: 2 tasques · Prioritat: Alta/)).toBeVisible()
  expect((await task(page.request, ids[0]!)).priority).toBe(before)
  expect((await task(page.request, ids[2]!)).priority).toBe(before)

  // Esc empties the selection; Enter opens the active row's sheet, Esc gives the row its focus back.
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-row-id][aria-selected="true"]')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(new RegExp(`task=${ids[2]}`))
  await expect(page).toHaveURL(/tab=tasks/)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', false)
  await expect(row(ids[2]!)).toBeFocused()
})

test('project: «N bloquejada» opens the list filtered (in the address, a removable chip); subtasks under their parent; the due date is read, then edited', async ({ page }) => {
  const { tag, project, ids } = await fixture(page.request, 2)
  const sub = await (await page.request.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `${tag} sub`, parentId: ids[0] } })).json() as { id: string }
  const blocked = await task(page.request, ids[1]!)
  expect((await page.request.patch(`/api/v1/tasks/${ids[1]}`, { data: { version: blocked.version, status: 'blocked' } })).status()).toBe(200)
  await page.goto(`/projects/${project.id}?tab=tracking`)
  await ready(page)

  // The summary's badge is a link: the task list with only the blocked ones, the focus on the first.
  await page.getByRole('link', { name: /^1 bloquejada/ }).click()
  await expect(page).toHaveURL(/[?&]tab=tasks(&|$)/)
  await expect(page).toHaveURL(/[?&]status=blocked(&|$)/)
  const rows = page.locator('[data-row-id]')
  await expect(rows).toHaveCount(1)
  await expect(page.locator(`[data-row-id="${ids[1]}"]`)).toBeFocused()
  await page.getByRole('button', { name: 'Treu el filtre Estat: Bloquejada' }).click()
  await expect(page).not.toHaveURL(/status=/)
  await expect(rows).toHaveCount(3)

  // The subtask goes right after its parent and says whose it is.
  const order = await rows.evaluateAll(els => els.map(r => (r as HTMLElement).dataset.rowId!))
  expect(order.indexOf(sub.id)).toBe(order.indexOf(ids[0]!) + 1)
  await expect(page.getByRole('link', { name: `${tag} sub, subtasca de ${tag} 1`, exact: true })).toBeVisible()
  expect(await audit(page)).toEqual([])

  // The due date reads as a button; Enter opens the date field (a picked day is saved at once), F2 too, Esc cancels.
  const due = page.getByRole('button', { name: new RegExp(`^Venciment: ${tag} 1: Sense data`) })
  await due.focus()
  await page.keyboard.press('Enter')
  const field = page.locator(`input[type="date"][aria-label="Venciment: ${tag} 1"]`)
  await expect(field).toBeFocused()
  await field.fill('2031-01-15')
  await expect.poll(async () => (await page.request.get(`/api/v1/tasks/${ids[0]}`).then(r => r.json()) as { dueDate: string | null }).dueDate).toBe('2031-01-15')
  const said = page.getByRole('button', { name: new RegExp(`^Venciment: ${tag} 1: .*2031`) })
  await expect(said).toBeFocused()
  // The cell ignores F2 until its own save has settled (the API can answer the poll first).
  await expect(said).not.toHaveAttribute('aria-busy', 'true')
  await page.keyboard.press('F2')
  await expect(field).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(said).toBeFocused()
  expect((await page.request.get(`/api/v1/tasks/${ids[0]}`).then(r => r.json()) as { dueDate: string | null }).dueDate).toBe('2031-01-15')
})

test('project: «Selecciona» shows a box per row in the order shown (subtask after its parent), «Acaba» leaves; the health in the header opens «Resum»', async ({ page }) => {
  const { tag, project, ids } = await fixture(page.request, 2)
  const sub = await (await page.request.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `${tag} sub`, parentId: ids[0] } })).json() as { id: string }
  await page.goto(`/projects/${project.id}?tab=tasks`)
  await ready(page)
  const boxes = page.getByRole('checkbox', { name: /^Selecciona «/ })
  await expect(boxes).toHaveCount(0)

  await page.getByRole('button', { name: 'Selecciona', exact: true }).click()
  await expect(boxes).toHaveCount(3)
  const names = await boxes.evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  expect(names).toEqual([`Selecciona «${tag} 1»`, `Selecciona «${tag} sub»`, `Selecciona «${tag} 2»`])
  await page.getByRole('checkbox', { name: `Selecciona «${tag} sub»` }).check()
  await page.getByRole('checkbox', { name: `Selecciona «${tag} 2»` }).check()
  await expect(page.getByRole('group', { name: /selecci/i }).getByText('2 tasques seleccionades')).toBeVisible()
  await expect(page.locator(`[data-row-id="${sub.id}"]`)).toHaveAttribute('aria-selected', 'true')
  expect(await audit(page)).toEqual([])
  await page.getByRole('button', { name: 'Acaba', exact: true }).click()
  await expect(boxes).toHaveCount(0)
  await expect(page.locator('[data-row-id][aria-selected="true"]')).toHaveCount(0)

  // The header says «Va bé» beside the status (visual-redesign 03: «Avís» / «En risc» would be the band below).
  await expect(page.locator('header .health-on_track, header .health-not_evaluable, [data-health-band]').first()).toBeVisible()
})

test('Today: J → S on the task list; with a timeline move, one ⌘Z undoes only the last of the two', async ({ page }) => {
  const tz = 'Europe/Andorra'
  const day = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(t))
  // A short block a little after now (quarter hours), so it can move later today whatever the hour.
  const q = 15 * 60_000
  const start = Math.ceil((Date.now() + 30 * 60_000) / q) * q
  test.skip(day(start + 3 * q) !== day(Date.now()), 'too close to midnight for a block today')
  const me = await (await page.request.get('/api/v1/me')).json() as { id: string }
  const { ids } = await fixture(page.request, 2, { assigneeId: me.id, dueDate: day(Date.now()) })
  const [a, b] = ids as [string, string]
  const block = await (await page.request.post('/api/v1/planned-blocks', { data: { taskId: b, startsAt: new Date(start).toISOString(), endsAt: new Date(start + q).toISOString() } })).json() as { id: string }
  const hm = (t: number) => new Intl.DateTimeFormat('ca', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t))
  const at = (from: number) => new RegExp(`${hm(from)}–${hm(from + q)}`)
  try {
    await page.goto('/today')
    await ready(page)
    const row = page.locator(`[data-row-id="${a}"]`)
    await expect(row).toBeVisible()
    await blur(page)

    // J enters the list from nowhere; J again until this test's task is the active row.
    await page.keyboard.press('j')
    for (let i = 0; i < 60 && !(await row.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('j')
    await expect(row).toBeFocused()
    await expect(row).toHaveAttribute('tabindex', '0')

    // S → «rev»: the toast, the server, and ⌘Z undoes it (the timeline has nothing to undo).
    await pick(page, 's', 'rev')
    await expect(toast(page).getByText('Estat: En revisió')).toBeVisible()
    expect((await task(page.request, a)).status).toBe('in_review')
    await expect(row).toBeFocused()
    expect(await audit(page, 'section[aria-labelledby="h-tasks"]')).toEqual([])
    await page.keyboard.press('ControlOrMeta+z')
    await expect(toast(page).getByText(/^Desfet: Estat: En revisió/)).toBeVisible()
    expect((await task(page.request, a)).status).toBe('pending')

    // A task change, then a block moved on the timeline: ⌘Z undoes the move only; the task stays as it is.
    await row.focus()
    await pick(page, 's', 'rev')
    // The first change's toast may still be there: the server says when the second one is done.
    await expect.poll(async () => (await task(page.request, a)).status).toBe('in_review')
    const el = page.locator(`[data-bid="${block.id}"]`)
    await expect(el).toHaveAttribute('aria-label', at(start))
    await el.focus()
    await page.keyboard.press('ArrowRight')
    await expect(el).toHaveAttribute('aria-label', at(start + q))
    await expect(toast(page).getByRole('button', { name: 'Desfés' })).toHaveCount(0) // the move is the last change now
    await page.keyboard.press('ControlOrMeta+z')
    await expect(el).toHaveAttribute('aria-label', at(start))
    await expect(page.locator('#today-undo')).toHaveCount(0)
    expect((await task(page.request, a)).status).toBe('in_review')

    // The other way round: a move, then a task change. ⌘Z undoes the task change only; the next ⌘Z, the move.
    await el.focus()
    await page.keyboard.press('ArrowRight')
    await expect(el).toHaveAttribute('aria-label', at(start + q))
    await row.focus()
    await pick(page, 's', 'pend')
    await expect(toast(page).getByText('Estat: Pendent')).toBeVisible()
    expect((await task(page.request, a)).status).toBe('pending')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(toast(page).getByText(/^Desfet: Estat: Pendent/)).toBeVisible()
    expect((await task(page.request, a)).status).toBe('in_review')
    await expect(el).toHaveAttribute('aria-label', at(start + q))
    await page.keyboard.press('ControlOrMeta+z')
    await expect(el).toHaveAttribute('aria-label', at(start))
    expect((await task(page.request, a)).status).toBe('in_review')

    // A selection on Today: X on both tasks of this test (walking with J/K between them), P → «urgent» in one go.
    const order = await page.locator('[data-row-id]').evaluateAll(els => els.map(r => (r as HTMLElement).dataset.rowId!))
    const rowB = page.locator(`[data-row-id="${b}"]`)
    await row.focus()
    await page.keyboard.press('x')
    const steps = order.indexOf(b) - order.indexOf(a)
    for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'j' : 'k')
    await expect(rowB).toBeFocused()
    await page.keyboard.press('x')
    await expect(page.locator('[data-row-id][aria-selected="true"]')).toHaveCount(2)
    await expect(page.getByRole('group', { name: 'Accions sobre les tasques seleccionades' })).toContainText('2 tasques seleccionades')
    await pick(page, 'p', 'urg')
    await expect(toast(page).getByText('2 tasques · Prioritat: Urgent')).toBeVisible()
    expect((await task(page.request, a)).priority).toBe('urgent')
    expect((await task(page.request, b)).priority).toBe('urgent')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(toast(page).getByText(/^Desfet: 2 tasques · Prioritat: Urgent/)).toBeVisible()
    expect((await task(page.request, a)).priority).not.toBe('urgent')
    expect((await task(page.request, b)).priority).not.toBe('urgent')
  }
  finally {
    await page.request.delete(`/api/v1/planned-blocks/${block.id}`)
    // Off Today for the next run.
    const items = await Promise.all(ids.map(async id => ({ id, version: (await task(page.request, id)).version })))
    await page.request.patch('/api/v1/tasks', { data: { items, set: { status: 'done' } }, headers: { 'Idempotency-Key': `kf7-${Date.now()}` } })
  }
})

// v0.43.0: «Ara» shows only the work tree; its numbers and my hours of today are one tap or «Detall» away. A drag
// only turns the tree, and closing the detail gives the focus back.
test('the work tree in «Ara»: a drag turns it, a tap or «Detall» opens its numbers', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  const tree = page.locator('.today-tree canvas')
  await expect(tree).toBeVisible()
  await expect(page.locator('#today-now').getByText('treballades a l\'empresa')).toBeHidden() // only in the detail
  const detail = page.getByRole('dialog', { name: 'L\'arbre de la feina' })
  const box = (await tree.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()
  await expect(detail).toBeHidden()
  await tree.click()
  await expect(detail).toBeVisible()
  await expect(detail).toContainText('treballades a l\'empresa')
  await expect(detail).toContainText('Registrat')
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  const more = page.getByRole('button', { name: 'Detall de l\'arbre i de les hores d\'avui' })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(detail).toBeVisible()
  const r = await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(r.violations.map(v => `${v.impact} ${v.id}`)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
})
