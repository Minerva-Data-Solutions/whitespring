// The bell (v0.36.3, product/specs/notifications-mobile-order.md). Safari on iOS and macOS does not focus a button that
// is tapped or clicked, and the bell's list used to show only while the button had focus: here a tap is a click event
// with no focus (`dispatchEvent`), which is what Safari does. Runs as the admin at 1280 px and at 390 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024
const bell = (page: Page) => page.getByRole('button', { name: /Obre els avisos/ })
const panel = (page: Page) => page.locator('[data-notice-panel]')
/** A tap as Safari does it: the click, and the button never takes focus. */
const tap = async (page: Page) => { await bell(page).dispatchEvent('click'); await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()) }
interface Notice { id: string, readAt: string | null }

test.beforeEach(async ({ page }) => {
  await page.goto('/today')
  await ready(page)
})

test('a tap that does not focus the bell still opens the list, inside the screen', async ({ page }) => {
  await tap(page)
  await expect(panel(page)).toBeVisible()
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true')
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY') // no focus anywhere: still open
  await expect(panel(page).getByText('Avisos', { exact: true })).toBeVisible()

  const box = (await panel(page).boundingBox())!
  const size = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(size.width)
  // Under the bell on a desktop; under the whole header on a phone.
  const above = (await (phone(page) ? page.locator('header').first() : bell(page)).boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(above.y + above.height - 1)
  if (phone(page)) {
    // A sheet the width of the screen less its margins, ending above the tab bar.
    expect(Math.round(box.width)).toBe(size.width - 32)
    const bar = (await page.getByRole('navigation', { name: 'Seccions principals' }).boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
  }
})

test('a tap outside closes it, and one tap opens it again', async ({ page }) => {
  await tap(page)
  await expect(panel(page)).toBeVisible()
  // Outside: the page's margin on a phone (the sheet covers the rest), the page's title on a desktop.
  if (phone(page)) await page.touchscreen.tap(6, 420)
  else await page.locator('main h1').first().click()
  await expect(panel(page)).toBeHidden()
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'false')
  await tap(page)
  await expect(panel(page)).toBeVisible()
})

test('Esc closes it and gives focus back to the bell; Tab out of it closes it too', async ({ page }) => {
  await bell(page).focus()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(panel(page).locator(':focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(bell(page)).toBeFocused()
  // Focus leaving the bell and its list with the keyboard closes it.
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(panel(page)).toBeHidden()
})

test('«No llegits primer»: unread first, the read ones under «Ja llegits», remembered after a reload', async ({ page }) => {
  // At least one read notice among the newest: the most recent one is marked read.
  const recent = await (await page.request.get('/api/v1/me/notifications?limit=30')).json() as Notice[]
  expect(recent.length).toBeGreaterThan(1)
  if (!recent.some(n => n.readAt)) await page.request.post('/api/v1/me/notifications/read', { data: { ids: [recent[0]!.id] } })
  const want = await (await page.request.get('/api/v1/me/notifications?limit=30&order=unread_first')).json() as Notice[]
  const unread = want.filter(n => !n.readAt).length
  test.skip(!unread, 'the seed left nothing unread for the admin')

  await tap(page)
  await expect(panel(page).getByRole('button', { name: 'Recents' })).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page).getByRole('list')).toHaveCount(1) // newest first: one list, no separator
  const asked = page.waitForRequest(r => r.url().includes('/api/v1/me/notifications?') && r.url().includes('order=unread_first'))
  await panel(page).getByRole('button', { name: 'No llegits primer' }).click()
  await asked
  await expect(panel(page).getByRole('button', { name: 'No llegits primer' })).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page).locator('[data-notice-group="unread"] > li')).toHaveCount(unread)
  await expect(panel(page).getByRole('list', { name: 'Ja llegits' }).getByRole('listitem')).toHaveCount(want.length - unread)
  // Every row above «Ja llegits» says it is unread; none under it does.
  await expect(panel(page).locator('[data-notice-group="unread"] [aria-label="sense llegir"]')).toHaveCount(unread)
  await expect(panel(page).locator('[data-notice-group="read"] [aria-label="sense llegir"]')).toHaveCount(0)

  await page.reload()
  await ready(page)
  await tap(page)
  await expect(panel(page).getByRole('button', { name: 'No llegits primer' })).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(page).getByRole('list', { name: 'Ja llegits' })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Recents' }).click()
  await expect(panel(page).getByRole('list', { name: 'Ja llegits' })).toBeHidden()
})

test('on a phone, «Avisos» in «Més» closes the menu and opens the list', async ({ page }) => {
  test.skip(!phone(page), 'the menu is always in view on a desktop')
  const { unread } = await (await page.request.get('/api/v1/me/notifications/unread-count')).json() as { unread: number }
  const more = page.getByRole('button', { name: /^Més/ })
  await more.click()
  const entry = page.locator('#nav-side').getByRole('button', { name: unread ? `Avisos ${unread} sense llegir` : 'Avisos', exact: true })
  await expect(entry).toBeVisible()
  await entry.dispatchEvent('click') // a tap, again with no focus
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(panel(page)).toBeVisible()
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(panel(page).locator(':focus')).toHaveCount(1) // focus went into the list, not lost under the closed menu
})

test('✓ marks one notice read without opening it; on a phone a swipe left does the same (v0.38.0)', async ({ page }) => {
  const list = await (await page.request.get('/api/v1/me/notifications?limit=30')).json() as Notice[]
  const unread = list.filter(n => !n.readAt)
  test.skip(unread.length < 2, 'the seed left fewer than two unread notices for the admin')
  const [first, second] = unread as [Notice, Notice]
  const row = (id: string) => panel(page).locator(`li:has([data-notice="${id}"])`)

  await tap(page)
  const marked = page.waitForResponse(r => r.url().endsWith('/api/v1/me/notifications/read') && r.ok())
  await row(first.id).getByRole('button', { name: /^Marca com a llegit:/ }).click()
  await marked
  await expect(row(first.id).getByRole('button', { name: /^Marca com a llegit:/ })).toHaveCount(0)
  await expect(row(first.id).locator('[aria-label="sense llegir"]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/today/) // it did not open the notice
  await expect(row(first.id).locator('[data-notice]')).toBeFocused()

  if (!phone(page)) return
  const box = (await row(second.id).boundingBox())!
  const y = box.y + box.height / 2
  const at = (x: number) => ({ pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: y, bubbles: true })
  const target = row(second.id).locator('[data-notice]')
  const swiped = page.waitForResponse(r => r.url().endsWith('/api/v1/me/notifications/read') && r.ok())
  await target.dispatchEvent('pointerdown', at(box.x + box.width - 20))
  await target.dispatchEvent('pointermove', at(box.x + box.width - 60))
  await target.dispatchEvent('pointermove', at(box.x + box.width - 130))
  await target.dispatchEvent('pointerup', at(box.x + box.width - 130))
  await swiped
  await expect(row(second.id).locator('[aria-label="sense llegir"]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/today/)
})

test('«No llegits primer»: a notice marked read leaves in place, and the focus stays among the unread (v0.46.0)', async ({ page }) => {
  const list = await (await page.request.get('/api/v1/me/notifications?limit=30&order=unread_first')).json() as Notice[]
  const unread = list.filter(n => !n.readAt)
  test.skip(unread.length < 2, 'the seed left fewer than two unread notices for the admin')
  const [first, second] = unread as [Notice, Notice]
  await tap(page)
  await panel(page).getByRole('button', { name: 'No llegits primer' }).click()
  const waiting = panel(page).locator('[data-notice-group="unread"] > li')
  await expect(waiting).toHaveCount(unread.length)
  await waiting.locator(`[data-mark="${first.id}"]`).focus()
  await page.keyboard.press('Enter')
  // Before the server has said anything: the focus is on the next one's ✓, and the list has not scrolled.
  await expect(waiting.locator(`[data-mark="${second.id}"]`)).toBeFocused()
  expect(await panel(page).locator('.overflow-y-auto').evaluate(el => el.scrollTop)).toBe(0)
  await expect(waiting).toHaveCount(unread.length - 1)
  await expect(panel(page).locator(`[data-notice-group="read"] [data-notice="${first.id}"]`)).toHaveCount(1)
})
