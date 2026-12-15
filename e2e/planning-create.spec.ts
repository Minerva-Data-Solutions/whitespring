// planning-calendar OR-3: create a block by dragging over empty slots or with a click, through «Nou bloc» beside the
// draft. Esc leaves nothing; a task created whose block then fails stays chosen and the dialog says so; the focus ends on
// the new block. Desktop (week) and 375 px (one day), each at its own hours (the same person runs both).
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const noHorizontalScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

/** The screen point of a local time on the first day column shown, after scrolling the grid there. */
async function slotPoint(page: Page, minutes: number) {
  return page.evaluate((m) => {
    const scroller = document.querySelector<HTMLElement>('.plan [role=region]')!
    scroller.scrollTop = m - 120
    const col = [...document.querySelectorAll<HTMLElement>('.plan-day')].find(c => c.offsetParent)!
    // The slot must be on screen too (on a phone the page scrolls as well as the grid).
    window.scrollBy(0, col.getBoundingClientRect().top + m - innerHeight / 2)
    const r = col.getBoundingClientRect()
    return { x: r.left + 12, y: r.top + m + 2, date: col.dataset.date! }
  }, minutes)
}
/** My blocks starting on that day between those local times (other runs plan elsewhere). */
async function blockCount(page: Page, date: string, from: number, to: number) {
  const blocks = (await (await page.request.get(`/api/v1/planned-blocks?from=${new Date(Date.now() - 8 * 86_400_000).toISOString()}&to=${new Date(Date.now() + 8 * 86_400_000).toISOString()}`)).json()) as { startsAt: string }[]
  return blocks.filter((b) => {
    const local = new Date(b.startsAt).toLocaleString('sv-SE', { timeZone: 'Europe/Andorra' })
    const m = Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16))
    return local.slice(0, 10) === date && m >= from && m < to
  }).length
}

test('drag or click on empty slots, pick or create the task, and the focus lands on the new block', async ({ page }) => {
  const mobile = test.info().project.name.endsWith('-mobile')
  const base = mobile ? 21 * 60 : 18 * 60
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const day = (await slotPoint(page, base)).date
  const count = () => blockCount(page, day, base, base + 240)
  const before = await count()
  const quick = page.getByRole('dialog', { name: 'Nou bloc' })

  // Drag from base to base + 1 h 30 (slots of 15 min): a dashed draft, then «Nou bloc» with the time.
  let p = await slotPoint(page, base)
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(p.x, p.y + 40, { steps: 4 })
  await page.mouse.move(p.x, p.y + 80, { steps: 4 })
  await expect(page.locator('.plan-draft')).toBeVisible()
  await page.mouse.up()
  await expect(quick).toBeVisible()
  await expect(quick).toContainText(`${hhmm(base)}–${hhmm(base + 90)} · 1 h 30 min`)
  await expect(quick.getByRole('combobox', { name: 'Cerca una tasca' })).toBeFocused()
  // Esc: nothing is left behind.
  await page.keyboard.press('Escape')
  await expect(quick).toHaveCount(0)
  await expect(page.locator('.plan-draft')).toHaveCount(0)
  expect(await count()).toBe(before)

  // Drag again, find a task, Enter saves: the new block has the focus.
  p = await slotPoint(page, base)
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(p.x, p.y + 50, { steps: 5 })
  await page.mouse.up()
  await expect(quick).toBeVisible()
  await page.keyboard.type('Incid')
  await expect(quick.getByRole('option', { name: /Incidències del mes/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(quick).toHaveCount(0)
  await expect(page.locator(':focus')).toHaveAttribute('data-block', /.+/)
  await expect(page.locator(':focus')).toContainText('Incidències del mes')
  await expect(page.locator(':focus')).toContainText(`${hhmm(base)}–${hhmm(base + 60)}`)
  expect(await count()).toBe(before + 1)

  // A click is one hour. Create a task; the first block request fails: the task exists, stays chosen, and «Desa» retries.
  let failed = false
  await page.route('**/api/v1/planned-blocks', async (route) => {
    if (route.request().method() === 'POST' && !failed) { failed = true; return route.fulfill({ status: 500, json: { statusCode: 500, message: 'down' } }) }
    return route.continue()
  })
  p = await slotPoint(page, base + 90)
  await page.mouse.click(p.x, p.y)
  await expect(quick).toContainText(`${hhmm(base + 90)}–${hhmm(base + 150)} · 1 h`)
  const title = `Creada ${test.info().project.name}`
  await page.keyboard.type(title)
  await expect(quick.getByRole('option', { name: `+ Crea la tasca «${title}»…` })).toBeVisible()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(quick.getByRole('combobox', { name: 'Projecte' })).toBeFocused()
  await quick.getByRole('combobox', { name: 'Projecte' }).selectOption({ label: 'Web Acme' })
  await quick.getByRole('button', { name: 'Crea i desa' }).click()
  await expect(quick).toContainText(`S'ha creat la tasca «${title}», però el bloc no s'ha desat.`)
  await expect(quick.getByRole('option', { name: new RegExp(title) })).toHaveAttribute('aria-selected', 'true')
  await expect(quick.getByRole('option', { name: /Crea la tasca/ })).toHaveCount(0) // not offered twice
  expect(await count()).toBe(before + 1)
  await noHorizontalScroll(page)
  await quick.getByRole('button', { name: 'Desa', exact: true }).click()
  await expect(quick).toHaveCount(0)
  await expect(page.locator(':focus')).toContainText(title)
  expect(await count()).toBe(before + 2)
})

function hhmm(m: number) { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

async function tabToSlots(page: Page) {
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(() => document.activeElement?.getAttribute('role') === 'listbox' && document.activeElement.getAttribute('aria-label')?.startsWith('Franges'))) return
  }
  throw new Error('the slot cursor was not reached with Tab')
}
const slotName = (page: Page) => page.evaluate(() => document.getElementById(document.activeElement!.getAttribute('aria-activedescendant')!)?.textContent ?? '')

// OR-4: the same, keyboard only, through the slot cursor; the new block keeps its own keys.
test('keyboard only: slot cursor, longer, Enter, Esc back, create, move the new block', async ({ page }) => {
  const mobile = test.info().project.name.endsWith('-mobile')
  const target = mobile ? 16 * 60 + 30 : 15 * 60
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const week = await page.locator('.plan-day').first().getAttribute('data-date')
  await tabToSlots(page)
  const shown = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== 'none' && getComputedStyle(document.activeElement!).opacity === '1')
  expect(shown, 'the slot cursor is seen while focused').toBe(true)
  // Walk to the target time (the cursor opens at the workday start).
  const [, h, m] = /, (\d\d):(\d\d)–/.exec(await slotName(page))!
  const steps = (target - (Number(h) * 60 + Number(m))) / 15
  for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'ArrowDown' : 'ArrowUp')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown')
  expect(await slotName(page)).toContain(`${hhmm(target)}–${hhmm(target + 60)}`)
  if (!mobile) {
    // ← → move the cursor, not the week.
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowRight')
    expect(await page.locator('.plan-day').first().getAttribute('data-date')).toBe(week)
  }
  const quick = page.getByRole('dialog', { name: 'Nou bloc' })
  await page.keyboard.press('Enter')
  await expect(quick).toContainText(`${hhmm(target)}–${hhmm(target + 60)} · 1 h`)
  await expect(quick.getByRole('combobox', { name: 'Cerca una tasca' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(quick).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('listbox')
  expect(await slotName(page)).toContain(`${hhmm(target)}–${hhmm(target + 60)}`)

  await page.keyboard.press('Enter')
  await page.keyboard.type('Incid')
  await expect(quick.getByRole('option', { name: /Incidències del mes/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(quick).toHaveCount(0)
  const block = page.locator(':focus')
  await expect(block).toHaveAttribute('data-block', /.+/)
  await expect(block).toContainText(`${hhmm(target)}–${hhmm(target + 60)}`)
  await page.keyboard.press('ArrowDown') // the block's own keys: 15 minutes later
  await expect(page.locator(':focus')).toContainText(`${hhmm(target + 15)}–${hhmm(target + 75)}`)
  await noHorizontalScroll(page)
})

// OR-5 (A19): the whole walk with the keyboard and a visible focus — the day view (desktop; a phone shows one day
// already), the slot cursor, create, move the new block, and open a task sheet from a due date.
test('keyboard walk: day view, slot cursor, create, move it, open a due task', async ({ page }) => {
  const mobile = test.info().project.name.endsWith('-mobile')
  const target = mobile ? 13 * 60 + 30 : 12 * 60
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const focusShown = async () => expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
  if (!mobile) {
    for (let i = 0; i < 80 && !(await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Dia')); i++) await page.keyboard.press('Tab')
    await focusShown()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/view=day/)
    await expect(page.getByRole('button', { name: 'Dia', exact: true })).toHaveAttribute('aria-pressed', 'true')
  }
  await tabToSlots(page)
  await focusShown()
  const [, h, m] = /, (\d\d):(\d\d)–/.exec(await slotName(page))!
  const steps = (target - (Number(h) * 60 + Number(m))) / 15
  for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'ArrowDown' : 'ArrowUp')
  await page.keyboard.press('Enter')
  const quick = page.getByRole('dialog', { name: 'Nou bloc' })
  await expect(quick.getByRole('combobox', { name: 'Cerca una tasca' })).toBeFocused()
  await focusShown()
  await page.keyboard.type('Incid')
  await expect(quick.getByRole('option', { name: /Incidències del mes/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.locator(':focus')).toContainText(`${hhmm(target)}–${hhmm(target + 60)}`)
  await focusShown()
  // Each key is saved before the next one counts (the move is drawn at once; wait for the server and the reload).
  const reloaded = page.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/api/v1/planning/load'))
  await page.keyboard.press('ArrowDown')
  await reloaded
  await expect(page.locator(':focus')).toContainText(`${hhmm(target + 15)}–${hhmm(target + 75)}`)
  await page.waitForTimeout(300)
  // The resize is saved and the day reloaded, which puts the focus back on the block: wait for it before moving on.
  const resized = page.waitForResponse(r => r.request().method() === 'GET' && r.url().includes('/api/v1/planning/load'))
  await page.keyboard.press('Shift+ArrowDown')
  await resized
  await expect(page.locator(':focus')).toContainText(`${hhmm(target + 15)}–${hhmm(target + 90)}`)
  // Back up to today's due date and open its task sheet.
  // The due chip itself (since v0.40.0 a block of the same task may be planned too).
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.classList.contains('plan-due') && document.activeElement.textContent?.includes('Revisar l\'entrega'))); i++) await page.keyboard.press('Shift+Tab')
  await expect(page.locator(':focus')).toContainText('Revisar l\'entrega')
  await focusShown()
  await page.keyboard.press('Enter')
  await expect(page.locator('#task-sheet-heading')).toBeFocused()
  await expect(page.locator('#task-sheet-heading')).toContainText('Revisar l\'entrega')
  await noHorizontalScroll(page)
})

// v0.40.0 (plan-due-tasks): a due task of «Vencen» dragged onto the hours is a one-hour block there at once; its due
// date stays (the chip stays and says the time). Esc and dropping outside make nothing; a click still opens the task.
/** Scrolls the hours so `minutes` is 120 px under their top and the due row is on screen; the point of that slot today. */
async function dueDropPoint(page: Page, minutes: number) {
  return page.evaluate((m) => {
    const scroller = document.querySelector<HTMLElement>('.plan [role=region]')!
    scroller.scrollTop = m - 120
    document.querySelector('.plan-due-drag')!.scrollIntoView({ block: 'start' })
    window.scrollBy(0, -8)
    const today = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Andorra' }).slice(0, 10)
    const r = document.querySelector<HTMLElement>(`.plan-day[data-date="${today}"]`)!.getBoundingClientRect()
    return { x: r.left + 12, y: r.top + m + 2, date: today }
  }, minutes)
}
const dueChip = (page: Page) => page.locator('.plan-due-drag:visible').filter({ hasText: 'Revisar l\'entrega' }).first()

test('drag a due task onto the hours: a one-hour block at once, the due date stays; Esc or outside make nothing', async ({ page }) => {
  const mobile = test.info().project.name.endsWith('-mobile')
  const at = mobile ? 8 * 60 : 7 * 60
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const chip = dueChip(page)
  await expect(chip).toBeVisible()
  // An earlier test may have planned this task earlier today already: that block stays the first.
  const mark = chip.locator('.plan-due-meta .num')
  const earlier = (await mark.count()) ? await mark.textContent() : null
  let p = await dueDropPoint(page, at)
  const count = () => blockCount(page, p.date, at, at + 60)
  const before = await count()
  const press = async () => {
    const c = (await chip.boundingBox())!
    await page.mouse.move(c.x + 20, c.y + c.height / 2)
    await page.mouse.down()
  }

  // Esc while dragging: the draft goes and nothing is made.
  await press()
  await page.mouse.move(p.x, p.y, { steps: 6 })
  await expect(page.locator('.plan-draft')).toContainText(`${hhmm(at)}–${hhmm(at + 60)}`)
  await expect(page.locator('.plan-due-ghost')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.plan-draft')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.locator('#task-sheet-heading')).toHaveCount(0)
  // Released outside the hours (back on «Vencen»): nothing either, and the task does not open.
  await press()
  await page.mouse.move(p.x, p.y, { steps: 4 })
  const c = (await chip.boundingBox())!
  await page.mouse.move(c.x + 30, c.y - 4, { steps: 4 })
  await expect(page.locator('.plan-draft')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.locator('#task-sheet-heading')).toHaveCount(0)
  expect(await count()).toBe(before)

  // Dropped on the slot: one hour from there, with the focus; the chip stays (still due today) and says the time.
  p = await dueDropPoint(page, at)
  await press()
  await page.mouse.move(p.x, p.y, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator(':focus')).toHaveAttribute('data-block', /.+/)
  await expect(page.locator(':focus')).toContainText('Revisar l\'entrega')
  await expect(page.locator(':focus')).toContainText(`${hhmm(at)}–${hhmm(at + 60)}`)
  expect(await count()).toBe(before + 1)
  await expect(page.locator('#task-sheet-heading')).toHaveCount(0)
  // The chip says the time of the task's first block, and its tooltip what that time is.
  const first = earlier && /^\d\d:\d\d$/.test(earlier) && earlier < hhmm(at) ? earlier : hhmm(at)
  await expect(mark).toHaveText(first)
  await expect(chip).toHaveAttribute('title', new RegExp(`planificada a les ${first}`))

  // A click on the chip still opens the task.
  await dueChip(page).click()
  await expect(page.locator('#task-sheet-heading')).toContainText('Revisar l\'entrega')
  await noHorizontalScroll(page)
})

test.describe('touch', () => {
  test.use({ hasTouch: true })

  test('a finger on a due task scrolls; held first, it is dragged onto the hours', async ({ page }) => {
    test.skip(!test.info().project.name.endsWith('-mobile'), 'a phone')
    const at = 6 * 60
    await page.goto('/planning')
    await page.waitForLoadState('networkidle')
    await hydrated(page)
    await expect(dueChip(page)).toBeVisible()
    const p = await dueDropPoint(page, at)
    const before = await blockCount(page, p.date, at, at + 60)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const c = (await dueChip(page).boundingBox())!
    const from = { x: c.x + 20, y: c.y + c.height / 2 }

    // A quick swipe up: the page scrolls, no drag, no block.
    const scrolled = await page.evaluate(() => scrollY)
    await touch('touchStart', from.x, from.y)
    for (let i = 1; i <= 4; i++) await touch('touchMove', from.x, from.y - i * 20)
    await touch('touchEnd', from.x, from.y - 80)
    await page.waitForTimeout(300)
    await expect(page.locator('.plan-due-ghost')).toHaveCount(0)
    expect(await page.evaluate(() => scrollY), 'the finger scrolled the page').toBeGreaterThan(scrolled)
    // Until the page stops gliding: while it glides, the browser gives a new touch to the scroll, as it does to a person's.
    await page.waitForFunction(() => new Promise(r => { const y = scrollY; setTimeout(() => r(scrollY === y), 250) }))

    // Held, then dragged onto the slot: the block is made.
    const q = await dueDropPoint(page, at)
    const d = (await dueChip(page).boundingBox())!
    await touch('touchStart', d.x + 20, d.y + d.height / 2)
    await page.waitForTimeout(500)
    for (let i = 1; i <= 6; i++) await touch('touchMove', d.x + 20 + (q.x - d.x - 20) * i / 6, d.y + d.height / 2 + (q.y - d.y - d.height / 2) * i / 6)
    await touch('touchEnd', q.x, q.y)
    await expect.poll(() => blockCount(page, q.date, at, at + 60)).toBe(before + 1)
  })
})

// OR-2: without dragging. «Planifica» beside a due task opens the dialog with the task, its day and a free hour.
test('keyboard: «Planifica» beside a due task opens the dialog with the task, today and a free hour', async ({ page }) => {
  const mobile = test.info().project.name.endsWith('-mobile')
  const at = mobile ? 5 * 60 + 30 : 5 * 60
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const label = 'Planifica: Revisar l\'entrega'
  for (let i = 0; i < 120 && !(await page.evaluate(n => document.activeElement?.getAttribute('aria-label') === n && !!(document.activeElement as HTMLElement).offsetParent, label)); i++) await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toHaveAttribute('aria-label', label)
  const box = (await page.locator(':focus').boundingBox())!
  expect(Math.min(box.width, box.height), 'a target of 24 px').toBeGreaterThanOrEqual(24)
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Planifica' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading')).toContainText('Revisar l\'entrega')
  const today = await page.evaluate(() => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Andorra' }).slice(0, 10))
  await expect(dialog.getByLabel('Data')).toHaveValue(today)
  await expect(dialog.getByLabel('Durada (minuts)')).toHaveValue('60')
  await expect(dialog.getByLabel('Inici')).toHaveValue(/^\d\d:(00|15|30|45)$/)
  const before = await blockCount(page, today, at, at + 60)
  await dialog.getByLabel('Inici').fill(hhmm(at))
  await dialog.getByRole('button', { name: 'Planifica', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => blockCount(page, today, at, at + 60)).toBe(before + 1)
  // The new block gets the focus, as a dropped one does.
  await expect(page.locator(':focus')).toHaveAttribute('data-block', /.+/)
  await expect(page.locator(':focus')).toContainText(`${hhmm(at)}–${hhmm(at + 60)}`)
})

// Judgement 01: another day keeps the due date (and the chip says the day), the hours scroll by themselves near the
// bottom of what can be seen, and a block planned with «Planifica» gets the focus.
test('dropped on another day: the due date stays and the chip says the day; the hours scroll near their bottom edge', async ({ page }) => {
  test.skip(test.info().project.name.endsWith('-mobile'), 'the week: one column on a phone')
  // A task of its own, due today with no block yet: its first block will be the one dropped here.
  await page.goto('/planning?view=week')
  const seen = (await (await page.request.get(`/api/v1/tasks/${new URL((await dueChip(page).getAttribute('href'))!, 'http://x').searchParams.get('task')}`)).json()) as { projectId: string, assigneeId: string, dueDate: string }
  const title = `Preparar la retrospectiva ${test.info().project.name}`
  expect((await page.request.post(`/api/v1/projects/${seen.projectId}/tasks`, { data: { title, assigneeId: seen.assigneeId, dueDate: seen.dueDate } })).ok()).toBe(true)
  await page.reload()
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const chip = page.locator('.plan-due-drag:visible').filter({ hasText: title }).first()
  const href = (await chip.getAttribute('href'))!
  const taskId = new URL(href, 'http://x').searchParams.get('task')!
  const due = ((await (await page.request.get(`/api/v1/tasks/${taskId}`)).json()) as { dueDate: string }).dueDate
  // Another day of this week than the due one (the day after, or before on a Sunday).
  const other = await page.evaluate((d) => {
    const cols = [...document.querySelectorAll<HTMLElement>('.plan-day')].map(c => c.dataset.date!)
    const i = cols.indexOf(d)
    return cols[i < 6 ? i + 1 : i - 1]!
  }, due)
  const at = 20 * 60 + 45
  const p = await page.evaluate(({ m, date }) => {
    const scroller = document.querySelector<HTMLElement>('.plan [role=region]')!
    scroller.scrollTop = m - 120
    document.querySelector('.plan-due-drag')!.scrollIntoView({ block: 'start' })
    window.scrollBy(0, -8)
    const r = document.querySelector<HTMLElement>(`.plan-day[data-date="${date}"]`)!.getBoundingClientRect()
    return { x: r.left + 12, y: r.top + m + 2 }
  }, { m: at, date: other })
  const c = (await chip.boundingBox())!
  await page.mouse.move(c.x + 20, c.y + c.height / 2)
  await page.mouse.down()
  await page.mouse.move(p.x, p.y, { steps: 8 })
  await expect(page.locator('.plan-due-ghost')).toContainText(`${hhmm(at)}–${hhmm(at + 60)}`)
  await page.mouse.up()
  await expect(page.locator(':focus')).toContainText(`${hhmm(at)}–${hhmm(at + 60)}`)
  expect(((await (await page.request.get(`/api/v1/tasks/${taskId}`)).json()) as { dueDate: string }).dueDate).toBe(due)
  // The chip is still under its due day and says the day and the time of its block, all inside the chip.
  const weekday = await page.evaluate(d => new Intl.DateTimeFormat('ca', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)), other)
  await expect(chip.locator('.plan-due-meta .num')).toHaveText(`${weekday} ${hhmm(at)}`)
  expect(await chip.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return [...el.querySelectorAll('.plan-due-meta > *')].every((x) => {
      const r = x.getBoundingClientRect()
      return r.width === 0 || (r.left >= box.left - 0.5 && r.right <= box.right + 0.5)
    })
  }), 'the mark stays inside the chip').toBe(true)

  // Near the bottom of the hours that can be seen, without scrolling anything first: they scroll by themselves.
  await page.goto('/planning?view=week')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const scroller = page.locator('.plan [role=region]')
  const top = await scroller.evaluate(el => el.scrollTop)
  const edge = await scroller.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: Math.min(r.bottom, innerHeight) - 10 }
  })
  const d = (await dueChip(page).boundingBox())!
  await page.mouse.move(d.x + 20, d.y + d.height / 2)
  await page.mouse.down()
  await page.mouse.move(edge.x, edge.y - 150, { steps: 6 }) // well inside first
  await page.mouse.move(edge.x, edge.y, { steps: 4 })
  await expect.poll(() => scroller.evaluate(el => el.scrollTop), { timeout: 3000 }).toBeGreaterThan(top + 30)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('#task-sheet-heading')).toHaveCount(0)
})
