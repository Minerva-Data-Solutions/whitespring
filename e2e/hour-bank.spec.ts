// hour-bank OR-4/OR-6: an hour bank from the project page — terms on «Edita», the balance on «Hores» — and the same
// with the keyboard only. Desktop and 375 px, each with its own project (the same admin runs both).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

/** A project of this run turned into an hour bank (no terms yet), with a task of Mia and 2 h of hers this month. */
async function bankProject(api: APIRequestContext, name: string, hour: number) {
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const p = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name, status: 'active' } })).json() as { id: string, version: number }
  expect((await api.patch(`/api/v1/projects/${p.id}/billing`, { data: { version: p.version, contractType: 'hour_bank', incrementMinutes: 15 } })).status()).toBe(200)
  const mia = (await (await api.get('/api/v1/users')).json() as { id: string, name: string }[]).find(u => u.name === 'Mia E2E')!
  const task = await (await api.post(`/api/v1/projects/${p.id}/tasks`, { data: { title: `Consultes ${name}`, assigneeId: mia.id } })).json() as { id: string }
  // The first day of this month (never in the future): 2 h of Mia's, at an hour of this run's own.
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, hour))
  if (start.getTime() + 2 * 3_600_000 < now.getTime()) {
    expect((await api.post('/api/v1/time-entries', { data: { userId: mia.id, taskId: task.id, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(), reason: 'Prova' } })).status()).toBe(200)
  }
  return p.id
}

test('terms on «Edita», the balance on «Hores»', async ({ page }) => {
  const run = test.info().project.name
  const id = await bankProject(page.request, `Bossa ${run}`, run.endsWith('-mobile') ? 3 : 1)
  await page.goto(`/projects/${id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('tab', { name: 'Edita', exact: true }).click()
  const terms = page.locator('section', { has: page.getByRole('heading', { name: 'Condicions de la bossa' }) })
  await expect(terms).toContainText('Encara no hi ha condicions')
  await terms.getByLabel('Hores al mes').fill('10')
  await terms.getByLabel(/^Quota mensual/).fill('500')
  await terms.getByLabel('Motiu').fill('Contracte de manteniment')
  await terms.getByRole('button', { name: 'Desa les condicions' }).click()
  await expect(terms).toContainText('10 h 00 min al mes')
  await expect(terms).toContainText('Contracte de manteniment')

  await page.getByRole('tab', { name: 'Hores', exact: true }).click()
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Bossa d\'hores' }) })
  await expect(card).toContainText(/Queden (8|10) h 00 min aquest mes\./)
  await expect(card).toContainText('Quota')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

// OR-6 (A19): the terms form with the keyboard only and a visible focus.
test('keyboard only: fill the terms and save them', async ({ page }) => {
  const run = test.info().project.name
  const id = await bankProject(page.request, `Teclat bossa ${run}`, run.endsWith('-mobile') ? 17 : 14)
  const focusShown = async () => expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
  const label = () => page.evaluate(() => {
    const el = document.activeElement as HTMLInputElement | null
    return el?.labels?.[0]?.textContent?.trim() ?? el?.textContent?.trim() ?? ''
  })
  await page.goto(`/projects/${id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  for (let i = 0; i < 80 && !(await page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab')); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: 'Edita', exact: true })).toHaveAttribute('aria-selected', 'true')
  for (let i = 0; i < 150 && (await label()) !== 'Hores al mes'; i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.type('12')
  await page.keyboard.press('Tab')
  await page.keyboard.type('650')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Contracte')
  await page.keyboard.press('Enter')
  const terms = page.locator('section', { has: page.getByRole('heading', { name: 'Condicions de la bossa' }) })
  await expect(terms).toContainText('12 h 00 min al mes')
})
