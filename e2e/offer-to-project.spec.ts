// offer-to-project (v0.37.0): an offer that sells a service, won with a start date and prepared on the chain screen
// (a date nudged and undone, then created), and another one won «prepare later» and prepared from its project. Desktop
// and 390 px; axe on the chain screen, nothing wider than the screen.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { openSection } from './project-sections'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([])
}
const startDate = () => { const d = new Date(Date.now() + 21 * 86_400_000); return d.toISOString().slice(0, 10) }

test('offer with a service → «Prepara el projecte» → project with its chain', async ({ page }) => {
  const run = test.info().project.name
  const api = page.request
  const tpl = await (await api.post('/api/v1/project-templates/example', { headers: { 'Idempotency-Key': `ex-${run}-${Date.now()}` } })).json() as { id: string, name: string }
  await api.put(`/api/v1/project-templates/${tpl.id}`, { data: { ...(await (await api.get(`/api/v1/project-templates/${tpl.id}`)).json()), name: `Formació ${run}` } })
  const client = await (await api.post('/api/v1/clients', { data: { name: `Escola ${run}` } })).json() as { id: string }

  await page.goto(`/clients/${client.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('button', { name: 'Nova oferta' }).click()
  const form = page.locator('#new-planned')
  await form.getByLabel('Nom', { exact: true }).fill(`Curs ${run}`)
  await form.getByRole('radio', { name: new RegExp(`Formació ${run}`) }).check()
  await form.getByRole('button', { name: 'Desa' }).click()
  await expect(page.locator('article', { hasText: `Curs ${run}` }).getByText(`Formació ${run}`)).toBeVisible()

  await page.getByRole('button', { name: `Guanyada: Curs ${run}` }).click()
  await page.getByLabel('Data d\'arrencada').fill(startDate())
  await page.getByRole('button', { name: 'Prepara el projecte' }).click()
  await expect(page).toHaveURL(/\/planned-projects\/[^/]+\/prepare/)
  await expect(page.getByRole('heading', { name: 'Prepara el projecte', level: 1 })).toBeVisible()
  await expect(page.getByText('Elaboració del temari').first()).toBeVisible()
  await hydrated(page)
  await noOverflow(page)
  await axe(page)

  // A date nudged by hand, then undone: both said in the live region.
  await page.getByRole('button', { name: 'Un dia després: «Validació de l\'índex»' }).click()
  await expect(page.getByRole('status').filter({ hasText: /«Validació de l'índex» passa al/ })).toBeAttached()
  await page.getByRole('button', { name: 'Desfés' }).first().click()
  await expect(page.getByRole('status').filter({ hasText: /Desfet:/ })).toBeAttached()

  await page.getByRole('button', { name: 'Crea el projecte' }).last().click()
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}/)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await openSection(page, 'chain', 'Fites', 'Cadena')
  await expect(page.getByRole('heading', { name: 'Ara toca' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cobraments' })).toBeVisible()
  await expect(page.getByText('Per programar').first()).toBeVisible()
  await noOverflow(page)
})

test('won «prepare later»: the project says so and is prepared from there', async ({ page }) => {
  const run = test.info().project.name
  const api = page.request
  const tpl = await (await api.post('/api/v1/project-templates/example', { headers: { 'Idempotency-Key': `ex2-${run}-${Date.now()}` } })).json() as { id: string }
  const client = await (await api.post('/api/v1/clients', { data: { name: `Acadèmia ${run}` } })).json() as { id: string }
  await api.post(`/api/v1/clients/${client.id}/planned-projects`, { headers: { 'Idempotency-Key': `o-${run}-${Date.now()}` }, data: { name: `Taller ${run}`, templateId: tpl.id } })

  await page.goto(`/clients/${client.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('button', { name: `Guanyada: Taller ${run}` }).click()
  await page.getByLabel('Data d\'arrencada').fill(startDate())
  await page.getByRole('button', { name: 'Guanya i prepara més tard' }).click()
  await page.getByRole('link', { name: 'Obre el projecte' }).click()
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}/)
  await expect(page.getByText('Guanyat sense preparar')).toBeVisible()
  await page.getByRole('link', { name: 'Prepara el projecte' }).first().click()
  await expect(page).toHaveURL(/\/projects\/[^/]+\/prepare/)
  await expect(page.getByText('Elaboració del temari').first()).toBeVisible()
  await hydrated(page)
  await page.getByRole('button', { name: 'Crea el projecte' }).last().click()
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}(\?|$)/)
  await expect(page.getByText('Guanyat sense preparar')).toHaveCount(0)
})
