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
  for (let i = 0; i < 40 && !(await page.evaluate(() => document.activeElement?.textContent?.includes('Revisar l\'entrega'))); i++) await page.keyboard.press('Shift+Tab')
  await expect(page.locator(':focus')).toContainText('Revisar l\'entrega')
  await focusShown()
  await page.keyboard.press('Enter')
  await expect(page.locator('#task-sheet-heading')).toBeFocused()
  await expect(page.locator('#task-sheet-heading')).toContainText('Revisar l\'entrega')
  await noHorizontalScroll(page)
})
