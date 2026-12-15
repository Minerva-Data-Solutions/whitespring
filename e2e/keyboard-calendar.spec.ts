// A19 keyboard walk for v0.8.0 (calendari-real OR-5), desktop and 375 px: choose which calendars count as busy, plan
// a block on busy time and hear the warning (admin, connected); open the CalDAV form and get a clear error for a server
// that is not allowed (member, not connected). Keyboard only, visible focus. No provider is ever contacted.
import { expect, test, type Page } from '@playwright/test'

async function tabTo(page: Page, match: (el: { tag: string, text: string, label: string, type: string }) => boolean, max = 150) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLInputElement | null
      return { tag: a?.tagName ?? '', text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(), label: a?.labels?.[0]?.textContent?.trim() ?? '', type: a?.type ?? '' }
    })
    if (match(el)) return
  }
  throw new Error('focus target not reached with Tab')
}
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await expect(page.getByRole('button', { name: /Obre els avisos/ })).toBeVisible(); await hydrated(page) }
const noHorizontalScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test.describe('connected (admin)', () => {
  test.use({ storageState: 'e2e/.state/admin.json' })
  test('keyboard only: busy calendars and a warning when planning on busy time', async ({ page }) => {
    await page.goto('/settings?tab=calendar')
    await ready(page)
    await tabTo(page, el => el.type === 'checkbox' && el.label === 'Feina')
    await expectVisibleFocus(page)
    // Desktop and 375 px share the admin: compare with the state found, whatever the other run left.
    const box = page.getByRole('checkbox', { name: 'Feina' })
    const was = await box.isChecked()
    const saved = page.waitForResponse(r => r.url().endsWith('/api/v1/me/calendar/targets') && r.request().method() === 'PUT')
    await page.keyboard.press('Space')
    expect((await saved).status()).toBe(200)
    await expect(box).toBeChecked({ checked: !was })
    await page.reload()
    await ready(page)
    await expect(page.getByRole('checkbox', { name: 'Feina' })).toBeChecked({ checked: !was }) // saved on the server
    await noHorizontalScroll(page)

    // Plan "now" (the fixture has busy time around now): `l` → task → Enter → the warning is announced.
    await page.goto('/planning')
    await ready(page)
    await expect(page.getByText(/^Ocupat \d{2}:\d{2}/).first()).toBeVisible()
    await page.keyboard.press('l')
    await page.keyboard.type('Incid')
    await expect(page.locator('#palette-list').getByRole('option', { name: /Incidències del mes/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Planifica' })).toBeVisible()
    await tabTo(page, el => el.tag === 'INPUT', 20)
    await page.keyboard.press('Enter')
    // One toast for the new block, with the busy time in it (plan-due-tasks).
    await expect(page.getByRole('status').getByText(/Cau sobre una franja ocupada del calendari connectat\./)).toBeVisible()
    await noHorizontalScroll(page)
  })
})

test.describe('not connected (member)', () => {
  test.use({ storageState: 'e2e/.state/member.json' })
  test('keyboard only: the CalDAV form, with a clear error for a server that is not allowed', async ({ page }) => {
    await page.goto('/settings?tab=calendar')
    await ready(page)
    await tabTo(page, el => el.text === 'Connecta iCloud o CalDAV')
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
    await tabTo(page, el => el.label.startsWith('Servidor'), 10)
    await expectVisibleFocus(page)
    await page.keyboard.type('https://127.0.0.1') // private address: refused before any request
    await page.keyboard.press('Tab')
    await page.keyboard.type('mia@icloud.test')
    await page.keyboard.press('Tab')
    await page.keyboard.type('not-a-real-password')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').getByText(/Aquesta adreça de servidor no és vàlida/)).toBeVisible()
    await noHorizontalScroll(page)
  })
})
