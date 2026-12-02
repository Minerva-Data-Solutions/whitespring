// A19 keyboard walk for the quick list and goals (quick-list-goals OR-6): add an item with Enter, reorder it with Alt+↑,
// move it to tomorrow with «Mou…», mark it done; create a counter goal and add 1 — keyboard only, with visible focus.
// Runs at desktop width and 375 px on the same fixture, so titles carry the project's name.
import { expect, test, type Page } from '@playwright/test'

interface Focused { tag: string, type: string | null, text: string, label: string, id: string }
async function focused(page: Page): Promise<Focused> {
  return page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null
    return { tag: a?.tagName ?? '', type: a?.getAttribute('type') ?? null, id: a?.id ?? '', text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().replace(/\s+/g, ' '), label: (a?.closest('label')?.textContent ?? '').trim().replace(/\s+/g, ' ') }
  })
}
async function tabTo(page: Page, match: (el: Focused) => boolean, max = 250) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (match(await focused(page))) return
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
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const live = (page: Page, text: string | RegExp) => expect(page.locator('section[aria-labelledby="h-quick"] [role="status"]')).toHaveText(text)

test('quick list and goals, keyboard only: add, reorder, move to tomorrow, done; a counter goal +1', async ({ page }) => {
  const title = `Pagar la quota ${test.info().project.name}`
  await open(page, '/today')
  await tabTo(page, el => el.id === 'quick-new')
  await expectVisibleFocus(page)
  await page.keyboard.type(title)
  await page.keyboard.press('Enter')
  await live(page, `«${title}» afegit: Avui.`)

  // Reorder: Alt+↑ on its checkbox moves it one place up and keeps the focus there.
  await tabTo(page, el => el.text === `Marca com a fet: ${title}`)
  await expectVisibleFocus(page)
  await page.keyboard.press('Alt+ArrowUp')
  await live(page, new RegExp(`«${title}» ara és el \\d+ de \\d+\\.`))
  await expect.poll(() => focused(page).then(f => f.text)).toBe(`Marca com a fet: ${title}`)

  // «Accions» → Demà: announced, the day unfolds and the focus stays on the item.
  await tabTo(page, el => el.text === `Accions: ${title}`, 10)
  await page.keyboard.press('Enter')
  await tabTo(page, el => el.text === 'Demà', 6)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await live(page, /mogut: /)
  await expect.poll(() => focused(page).then(f => f.text)).toBe(`Marca com a fet: ${title}`)

  // Done with Space: struck through, announced, focus on «undo».
  await page.keyboard.press('Space')
  await live(page, `«${title}» fet.`)
  await expect.poll(() => focused(page).then(f => f.text)).toBe(`Desfés: ${title}`)

  // A counter goal: «Nou objectiu», title and target, save, then +1.
  const goal = `Tres visites ${test.info().project.name}`
  await open(page, '/goals')
  await tabTo(page, el => el.text.includes('Nou objectiu'))
  await page.keyboard.press('Enter')
  await tabTo(page, el => el.label.startsWith('Què'), 20)
  await page.keyboard.type(goal)
  await tabTo(page, el => el.label.startsWith('Meta'), 10)
  await page.keyboard.type('3')
  await tabTo(page, el => el.text === 'Desa', 10)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: goal })).toBeVisible()
  await hydrated(page)
  await tabTo(page, el => el.text === `Suma 1 a ${goal}`)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').filter({ hasText: 'Ara: 1.' })).toBeAttached()
  await expect(page.getByText('1 / 3')).toBeVisible()
})
