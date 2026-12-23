// The team's trees (work-tree, v0.44.0): my species and who sees it in Settings, and everyone's in «Equip» and the
// forest. Runs as the admin at 1280 px and at 320 px.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ready = async (page: Page) => {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
}
/** Something is drawn on the canvas, not only a blank rectangle. */
const isDrawn = (canvas: HTMLCanvasElement) => {
  const context = canvas.width ? canvas.getContext('2d') : null
  return !!context?.getImageData(0, 0, canvas.width, canvas.height).data.some(value => value > 0)
}
const preferences = async (page: Page) => await (await page.request.get('/api/v1/me')).json() as { treeSpecies: string, shareWorkTree: boolean }

test.afterEach(async ({ page }) => {
  await page.request.patch('/api/v1/me/preferences', { data: { treeSpecies: 'oak', shareWorkTree: true } })
})

test('Settings: the arrows choose my species, and hiding my tree says what the team sees', async ({ page }) => {
  await page.goto('/settings?tab=time')
  await ready(page)
  const card = page.getByRole('region', { name: 'L\'arbre de la feina' })
  await expect(card.getByRole('radio')).toHaveCount(5)
  await expect.poll(() => card.locator('canvas').first().evaluate(isDrawn)).toBe(true)
  await card.getByRole('radio', { name: 'Alzina' }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(card.getByRole('radio', { name: 'Avet' })).toBeChecked()
  await expect(card.getByRole('radio', { name: 'Avet' })).toBeFocused()
  await expect.poll(async () => (await preferences(page)).treeSpecies).toBe('fir')
  await card.getByRole('switch', { name: 'Mostra el meu arbre a l\'equip' }).click()
  await expect(card).toContainText('L\'equip no veu el teu arbre ni el teu nivell.')
  await expect.poll(async () => (await preferences(page)).shareWorkTree).toBe(false)
})

test('«Equip» and the forest: each person\'s tree and level, never the hours; mine goes away when I hide it', async ({ page }) => {
  await page.goto('/tasks?view=team')
  await ready(page)
  const mine = page.locator('[data-task-team]').getByRole('region', { name: /Admin E2E/ })
  await expect(mine).toContainText(/Nivell \d+ · /)
  await expect.poll(() => mine.locator('canvas').evaluate(isDrawn)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

  const open = page.getByRole('button', { name: 'El bosc de l\'equip' })
  await open.click()
  const forest = page.getByRole('dialog', { name: 'El bosc de l\'equip' })
  await expect(forest.getByRole('listitem').filter({ hasText: 'Admin E2E (tu)' })).toBeVisible()
  await expect.poll(() => forest.locator('canvas').first().evaluate(isDrawn)).toBe(true)
  await expect(forest).not.toContainText(/\d h\b/)
  const { violations } = await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map(v => `${v.impact} ${v.id}`)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()

  await page.request.patch('/api/v1/me/preferences', { data: { shareWorkTree: false } })
  await page.reload()
  await ready(page)
  await expect(mine).toBeVisible()
  await expect(mine).not.toContainText('Nivell')
  await expect(mine.locator('canvas')).toHaveCount(0)
})
