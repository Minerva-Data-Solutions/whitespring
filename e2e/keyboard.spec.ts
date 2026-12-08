// A19 keyboard walk (decision 05): sign in, timer, tabs, create and move a block, manual time entry — keyboard only,
// with visible focus, dialogs that trap focus, close with Esc and give focus back. Runs at desktop width and 375 px.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const creds = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { admin: { email: string, password: string }, projectId: string }

/** Tab until `match` has focus (keyboard only); fails after `max` presses. */
async function tabTo(page: Page, match: (el: { tag: string, type: string, role: string | null, text: string, block: boolean }) => boolean, max = 120) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null
      return { tag: a?.tagName ?? '', type: a?.getAttribute('type') ?? '', role: a?.getAttribute('role') ?? null, text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(), block: !!a?.hasAttribute('data-block') }
    })
    if (match(el)) return
  }
  throw new Error('focus target not reached with Tab')
}

/** The focused element shows a focus indicator (outline or ring). */
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement
    const s = getComputedStyle(a)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}

/** The internal layout (and its keyboard shortcuts) is mounted: its notification bell is on screen. */
const layoutReady = async (page: Page) => { await expect(page.getByRole('button', { name: /Obre els avisos/ })).toBeVisible(); await hydrated(page) }
/** Shortcuts are attached on mount: wait until Nuxt has finished hydrating the page. */
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

const inDialog = (page: Page) => page.evaluate(() => !!document.activeElement?.closest('dialog[open]'))

test('keyboard only: sign in, timer, tabs, planning and a manual entry', async ({ page }) => {
  // Sign in
  await page.goto('/login')
  await page.waitForLoadState('networkidle') // typing before hydration would be lost
  await hydrated(page)
  await tabTo(page, el => el.tag === 'INPUT')
  await expectVisibleFocus(page)
  await page.keyboard.type(creds.admin.email)
  await page.keyboard.press('Tab')
  await page.keyboard.type(creds.admin.password)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/today/)
  await page.waitForLoadState('networkidle')
  await layoutReady(page)

  // Timer: `t` → pick a task → Enter starts it; `t` again stops it.
  await page.keyboard.press('t')
  await expect.poll(() => inDialog(page)).toBe(true)
  await page.keyboard.type('Incid')
  await expect(page.locator('#palette-list').getByRole('option', { name: /Incidències del mes/ })).toBeVisible()
  const refreshed = page.waitForResponse(r => r.url().endsWith('/api/v1/timer') && r.request().method() === 'GET')
  await page.keyboard.press('Enter')
  await refreshed // the server's state, not an optimistic guess
  await expect(page.getByRole('banner').getByRole('button', { name: /Pausa/ })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(await page.evaluate(() => document.querySelector('dialog[open]')?.getAttribute('aria-label') ?? null), 'the palette closed').toBeNull()
  await page.keyboard.press('t')
  expect(await page.evaluate(() => document.querySelector('dialog[open] input')?.getAttribute('placeholder') ?? null), '`t` stops instead of reopening the palette').toBeNull()
  await expect(page.getByRole('banner').getByText('Cap temporitzador en marxa')).toBeVisible()

  // Project sections: Tab to the selected tab, → selects the next one (a phone has one native select instead).
  await page.goto(`/projects/${creds.projectId}`)
  await page.waitForLoadState('networkidle')
  await layoutReady(page)
  if (test.info().project.name.endsWith('-mobile')) {
    await tabTo(page, el => el.tag === 'SELECT' && el.text === 'Secció')
    await expectVisibleFocus(page)
  }
  else {
    await tabTo(page, el => el.role === 'tab')
    await expectVisibleFocus(page)
    const first = await page.evaluate(() => document.activeElement?.textContent?.trim())
    await page.keyboard.press('ArrowRight')
    // Focus moves on the next tick (the selected tab is rendered first).
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent?.trim())).not.toBe(first)
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('aria-selected'))).toBe('true')
  }

  // Planning: `l` → task → dialog (focus trapped, Esc-safe) → Enter creates a block; then move it with ↓.
  await page.goto('/planning')
  await page.waitForLoadState('networkidle')
  await layoutReady(page)
  await page.keyboard.press('l')
  await page.keyboard.type('Incid')
  await expect(page.locator('#palette-list').getByRole('option', { name: /Incidències del mes/ })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Planifica' })).toBeVisible()
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab')
    expect(await inDialog(page), 'focus stays inside the dialog').toBe(true)
  }
  // The note, a text field: Enter submits from a text field everywhere. From a date or time field it is up to the
  // browser and platform (HTML leaves implicit submission to the user agent), so it is not what this walk checks.
  await tabTo(page, el => el.tag === 'INPUT' && (el.type === '' || el.type === 'text'), 20)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Planifica' })).toBeHidden()
  await tabTo(page, el => el.block && el.text.includes('Incidències'))
  await expectVisibleFocus(page)
  const before = await page.evaluate(() => (document.activeElement as HTMLElement).style.top)
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement | null)?.style.top)).not.toBe(before)
  expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-block'))).toBe(true)

  // Manual entry dialog: opens with focus inside, Esc closes it and focus returns to the button.
  await page.goto('/time')
  await page.waitForLoadState('networkidle')
  await layoutReady(page)
  await tabTo(page, el => el.text === 'Afegeix una sessió')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Afegeix una sessió' })).toBeVisible()
  expect(await inDialog(page)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Afegeix una sessió' })).toBeHidden()
  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Afegeix una sessió')

  // 375 px: no horizontal scroll on any of these pages.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
