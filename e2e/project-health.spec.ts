// Project health (v0.30.0, OR-2, OR-3, OR-6): the «Cartera» tab with its filters in the address, the «Salut» card on
// the Summary with the acknowledgement form (focus back on close) and its withdrawal, and the thresholds in Settings.
// Desktop and 375 px, each with its own project (the same admin runs both).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const civil = (d: Date) => d.toISOString().slice(0, 10)

/** A project of this run at risk: a milestone due four days ago with an open task. */
async function atRisk(api: APIRequestContext, name: string) {
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const p = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name, status: 'active' } })).json() as { id: string }
  const m = await (await api.post(`/api/v1/projects/${p.id}/milestones`, { data: { title: `Disseny ${name}`, dueDate: civil(new Date(Date.now() - 4 * 86_400_000)) } })).json() as { id: string }
  expect((await api.post(`/api/v1/projects/${p.id}/tasks`, { data: { title: `Esbossos ${name}`, milestoneId: m.id } })).ok()).toBe(true)
  return p.id
}

test('«Cartera»: worst first, filters kept in the address', async ({ page }) => {
  const name = `Salut ${test.info().project.name}`
  const id = await atRisk(page.request, name)
  await page.goto('/projects?tab=portfolio')
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Cartera' })).toHaveAttribute('aria-selected', 'true')
  const row = page.locator(`tr[data-project="${id}"]`)
  await expect(row).toContainText(name)
  await expect(row).toContainText('Avís')
  await expect(row).toContainText('Fites vençudes')
  await page.getByRole('combobox', { name: 'Estat' }).selectOption('at_risk,off_track')
  await expect(page).toHaveURL(/level=at_risk%2Coff_track|level=at_risk,off_track/)
  await expect(row).toBeVisible()
  await page.getByRole('combobox', { name: 'Responsable' }).selectOption('me')
  await expect(page).toHaveURL(/owner=me/)
  await expect(row).toBeVisible()
  await page.getByRole('combobox', { name: 'Estat' }).selectOption('on_track')
  await expect(row).toHaveCount(0)
  // The address keeps the filters on reload.
  await page.reload()
  await hydrated(page)
  await expect(page.getByRole('combobox', { name: 'Estat' })).toHaveValue('on_track')
  await expect(page.getByRole('combobox', { name: 'Responsable' })).toHaveValue('me')
})

test('«Salut» card: acknowledge with a reason (focus back on close), then withdraw', async ({ page }) => {
  const name = `Targeta ${test.info().project.name}`
  const id = await atRisk(page.request, name)
  await page.goto(`/projects/${id}?tab=summary`)
  await hydrated(page)
  const card = page.locator('[data-health-card]')
  await expect(card.getByRole('heading', { name: 'Salut' })).toBeVisible()
  await expect(card).toContainText('Avís')
  await expect(card.locator('[data-signal="milestone_overdue"]')).toContainText(`Disseny ${name}`)

  const trigger = card.getByRole('button', { name: 'Ho sé: «Fites vençudes»' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Ho sé: «Fites vençudes»' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Nota (opcional)')).toBeFocused()
  await expect(dialog.getByLabel('No compta fins al')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()

  await page.keyboard.press('Enter')
  await dialog.getByLabel('Nota (opcional)').fill('El client ens ha demanat esperar')
  await dialog.getByRole('button', { name: 'Reconeix' }).click()
  await expect(dialog).toBeHidden()
  const acked = card.locator('[data-signal="milestone_overdue"]')
  await expect(acked).toContainText('El client ens ha demanat esperar')
  await expect(card).toContainText('Va bé')

  await card.getByRole('button', { name: 'Retira el reconeixement de «Fites vençudes»' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Retira' }).click()
  await expect(card).toContainText('Avís')
  await expect(card.getByRole('button', { name: 'Ho sé: «Fites vençudes»' })).toBeVisible()
})

test('thresholds in Settings: change one, then restore the defaults', async ({ page }) => {
  // One run changes the installation's thresholds; the other would race it.
  test.skip(test.info().project.name.endsWith('-mobile'), 'installation-wide setting: the desktop run covers it')
  await page.goto('/settings?tab=health')
  await hydrated(page)
  await expect(page.getByRole('heading', { name: 'Salut dels projectes' })).toBeVisible()
  const form = page.locator('[data-health-settings]')
  const field = form.getByLabel('Dies sense activitat')
  await field.fill('10')
  await form.getByRole('button', { name: 'Desa' }).click()
  await expect.poll(async () => (await (await page.request.get('/api/v1/settings')).json() as { healthThresholds: { inactiveDays: number } }).healthThresholds.inactiveDays).toBe(10)
  await form.getByRole('button', { name: 'Restaura els valors per defecte' }).click()
  await expect(field).toHaveValue('14')
  expect((await (await page.request.get('/api/v1/settings')).json() as { healthThresholds: { inactiveDays: number } }).healthThresholds.inactiveDays).toBe(14)
})
