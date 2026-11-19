// task-hours-by-day OR-4: «Afegeix temps fet» with the keyboard only, from the task sheet — a total spread over two
// days, a row that does not fit and its correction, save with Ctrl/⌘+Enter, the focus back on the button, and the
// sheet's hours up to date. Desktop and 375 px, each on its own task and its own days (the same person runs both).
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Andorra' })

test('add forgotten time with the keyboard only: spread, fix a row, save, focus back', async ({ page }) => {
  const title = `Temps ${test.info().project.name}`
  const mobile = test.info().project.name.endsWith('-mobile')
  const [first, second] = mobile ? [daysAgo(43), daysAgo(44)] : [daysAgo(36), daysAgo(37)]
  await page.goto('/tasks')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  await page.getByRole('searchbox').focus()
  await tabTo(page, f => f.text === title)
  await page.keyboard.press('Enter')
  await expect(page.locator('#task-sheet-heading')).toBeFocused()

  // Open the dialog from the sheet's «Temps».
  await tabTo(page, f => f.text === 'Afegeix temps fet', 120)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog', { name: `Afegeix temps fet: ${title}` })
  await expect(dlg).toBeVisible()

  // A total, a second day, «Reparteix».
  await tabTo(page, f => f.label === 'Total (opcional)')
  await expectVisibleFocus(page)
  await page.keyboard.type('3h')
  await tabTo(page, f => f.text === 'Afegeix un dia')
  await page.keyboard.press('Enter')
  await expect(page.locator(':focus')).toHaveAttribute('id', /^worked-duration-/) // the new row's duration
  await page.keyboard.press('Shift+Tab')
  // Chromium's segment order for a typed date does not follow the page locale: fill the focused field (as elsewhere).
  await fillFocused(page, second)
  await tabTo(page, f => f.text === 'Reparteix', 40)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await tabTo(page, f => f.type === 'date', 40)
  await fillFocused(page, first)
  await expect(dlg.getByText('Les 2 files estan a punt.')).toBeVisible()
  await expect(dlg.getByText(/^Anirà de \d\d:\d\d a \d\d:\d\d\.$/)).toHaveCount(2)

  // A start time that crosses midnight: the row says so and saving waits; clearing it fixes the row.
  await tabTo(page, f => f.label === 'Inici (opcional)')
  await fillFocused(page, '23:30')
  await expect(dlg.getByText('Passaria de mitjanit. Comença abans o posa-hi menys temps.')).toBeVisible()
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-describedby'))).toMatch(/^worked-note-/)
  await expect(dlg.getByRole('button', { name: 'Afegeix 3 h' })).toBeDisabled()
  await fillFocused(page, '')
  await expect(dlg.getByText('Les 2 files estan a punt.')).toBeVisible()

  // Ctrl/⌘+Enter saves; the focus goes back to the button, and the sheet shows the hours.
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(dlg).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Afegeix temps fet')
  await expect(page.locator('dialog.task-sheet').getByText('3 h registrades')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog.task-sheet')).toHaveJSProperty('open', false)
})

/** Fills the focused field (found by its id: a date or time field's inner parts can hold the focus). */
async function fillFocused(page: Page, value: string) {
  const id = await page.evaluate(() => document.activeElement?.id ?? '')
  expect(id, 'the focused field has an id').toMatch(/^worked-/)
  await page.locator(`#${id}`).fill(value)
}
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const st = getComputedStyle(document.activeElement as HTMLElement)
    return (st.outlineStyle !== 'none' && Number.parseFloat(st.outlineWidth) > 0) || st.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
/** Tab until the focus is on a match (the element already focused counts: a dialog focuses its first field). */
async function tabTo(page: Page, match: (el: { text: string, label: string, type: string }) => boolean, max = 60) {
  for (let i = 0; i <= max; i++) {
    if (i) await page.keyboard.press('Tab')
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement | null
      return {
        text: (el?.getAttribute('aria-label') ?? el?.textContent ?? '').trim().replace(/\s+/g, ' '),
        label: (el?.closest('label')?.querySelector('.label')?.textContent ?? '').trim(),
        type: el?.getAttribute('type') ?? '',
      }
    })
    if (match(f)) return
  }
  throw new Error('focus target not reached with Tab')
}
