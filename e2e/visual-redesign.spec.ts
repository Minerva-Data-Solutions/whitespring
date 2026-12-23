// The v0.38.0 views (product/specs/visual-redesign.md): «Seguiment» on a project, the projects timeline, the tasks'
// team view and Avui in two columns. Runs as the admin (finance) at 1280 px and at 390 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640
/** Nothing wider than the screen: a 390 px phone never scrolls sideways. */
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

async function webAcme(page: Page) {
  const items = await (await page.request.get('/api/v1/projects?q=Web%20Acme')).json() as { id: string, name: string }[]
  const p = items.find(x => x.name === 'Web Acme')
  expect(p).toBeTruthy()
  return p!.id
}

test('«Seguiment»: hours against the budget, the budget editor, and the old tab names land here', async ({ page }) => {
  const id = await webAcme(page)
  await page.goto(`/projects/${id}?tab=summary`)
  await ready(page)
  const tracking = page.locator('[data-tracking]')
  await expect(tracking).toBeVisible()
  await expect(tracking.getByRole('heading', { name: 'Hores', exact: true })).toBeVisible()
  await expect(tracking.getByRole('meter', { name: 'Hores' })).toBeVisible() // Web Acme has 40 h budgeted
  await expect(tracking.getByRole('heading', { name: 'Pressupost' })).toBeVisible()
  await tracking.getByRole('button', { name: 'Canvia el pressupost' }).click()
  const save = page.getByRole('button', { name: /^Desa/ })
  await expect(save).toBeVisible()
  await expect(save).toBeDisabled() // nothing changed yet
  await fits(page)
})

test('projects open on the timeline; «Llista» is remembered and every name is a link', async ({ page }) => {
  await page.goto('/projects')
  await ready(page)
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('projects.view')) localStorage.removeItem(k) })
  await page.reload()
  await ready(page)
  const timeline = page.locator('[data-timeline]')
  await expect(timeline).toBeVisible()
  await expect(page.getByRole('button', { name: 'Línia de temps' })).toHaveAttribute('aria-pressed', 'true')
  // Exact names: other specs add projects such as «Web Acme assistant».
  const webLink = page.getByRole('link', { name: 'Web Acme', exact: true })
  const row = timeline.locator('li[data-project]').filter({ has: webLink })
  await expect(row.locator(webLink)).toHaveAttribute('href', /\/projects\/[0-9a-f-]+/)
  await expect(row.getByRole('link', { name: 'Acme Fictícia' })).toHaveAttribute('href', /\/clients\/[0-9a-f-]+/)
  // Unfolding a row lists its open tasks without leaving the page.
  await row.getByRole('button', { name: /Web Acme/ }).first().click()
  await expect(row.locator('[id^="tl-tasks-"]')).toBeVisible()
  await fits(page)

  await page.getByRole('button', { name: 'Llista' }).click()
  await expect(timeline).toHaveCount(0)
  await page.reload()
  await ready(page)
  await expect(page.getByRole('button', { name: 'Llista' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Línia de temps' }).click()
})

test('tasks «Equip»: one row per person, «Per fer» and «En marxa»', async ({ page }) => {
  await page.goto('/tasks?view=team')
  await ready(page)
  const team = page.locator('[data-task-team]')
  await expect(team).toBeVisible()
  await expect(page.getByRole('button', { name: 'Equip', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(team.getByRole('region', { name: /Admin E2E/ })).toBeVisible()
  await fits(page)
})

test('Avui: tasks beside next steps on a desktop, one under the other on a phone; no half row at the edge', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  const pair = page.locator('.today-pair').first()
  const [a, b] = await pair.locator(':scope > *').all()
  const ba = (await a!.boundingBox())!
  const bb = (await b!.boundingBox())!
  if (phone(page)) expect(bb.y).toBeGreaterThanOrEqual(ba.y + ba.height - 1)
  else expect(Math.abs(bb.y - ba.y)).toBeLessThan(2)
  // «L'equip avui» starts folded on a phone.
  const team = page.locator('details:has(#h-team)')
  if (!await team.evaluate(d => (d as HTMLDetailsElement).open)) await page.locator('#h-team').click()
  await expect(team.getByRole('link', { name: 'Capacitat de l\'equip · Avui' })).toHaveAttribute('href', '/planning?view=capacity')
  // A row that does not fit whole above the footer is hidden, never a clickable sliver.
  const slivers = await page.evaluate(() => [...document.querySelectorAll('.today-ahead')].flatMap((zone) => {
    const z = zone.querySelector('.today-ahead-zone')!.getBoundingClientRect()
    const foot = zone.querySelector('.today-ahead-foot')?.getBoundingClientRect()
    const bottom = foot && foot.height ? foot.top : z.bottom
    return [...zone.querySelectorAll<HTMLElement>('[data-unit]')].filter((u) => {
      if (getComputedStyle(u).visibility === 'hidden') return false
      const r = u.getBoundingClientRect()
      return r.top < bottom && r.bottom > bottom + 1
    }).map(u => u.textContent?.trim())
  }))
  expect(slivers).toEqual([])
  await fits(page)
})
