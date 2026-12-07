// project-area OR-2: «Mou a una altra àrea…» on the project's «Configuració» — the server's preview (who loses access, what
// of theirs is cleaned up), the move, and a destination the dialog refuses with the reason. Desktop and 375 px, each on
// its own area and project (the same admin runs both).
import { expect, test, type Page } from '@playwright/test'
import { keyboardToSection, openSection } from './project-sections'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

test('move a project: preview, clean-up, and a destination that is refused with the reason', async ({ page }) => {
  const run = test.info().project.name
  const api = page.request
  const areas = await (await api.get('/api/v1/areas')).json() as { id: string, name: string, kind: string }[]
  const team = areas.find(a => a.name === 'Equip')!
  const area = await (await api.post('/api/v1/areas', { data: { name: `Disseny ${run}`, visibility: 'members' } })).json() as { id: string }
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Moure ${run}` } })).json() as { id: string }
  const mia = (await (await api.get('/api/v1/users')).json() as { id: string, name: string }[]).find(u => u.name === 'Mia E2E')!
  const task = await (await api.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: `Feina de la Mia ${run}`, assigneeId: mia.id } })).json() as { id: string }
  const h0 = run.endsWith('-mobile') ? 40 : 30 // each run its own hour: Mia's sessions never overlap
  const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
  expect((await api.post('/api/v1/time-entries', { data: { userId: mia.id, taskId: task.id, startedAt: at(h0), endedAt: at(h0 - 1), reason: 'Prova' } })).status()).toBe(200)

  await page.goto(`/projects/${project.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await openSection(page, 'settings', 'Configuració')
  await page.getByRole('button', { name: 'Mou a una altra àrea…' }).click()
  const dlg = page.getByRole('dialog', { name: 'Mou el projecte a una altra àrea' })
  await expect(dlg.getByRole('combobox', { name: 'Àrea de destí' })).toBeFocused()

  // A personal area: Mia's hours refuse it, and the dialog says why.
  await dlg.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: 'Personal (només tu)' })
  await expect(dlg.getByRole('alert')).toContainText('Hi ha hores registrades per altres persones')
  await expect(dlg.getByRole('button', { name: 'Mou el projecte' })).toBeDisabled()

  // A closed area: Mia loses it and her open task is unassigned.
  await dlg.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: `Disseny ${run}` })
  await expect(dlg).toContainText('Mia E2E: 1 tasca quedarà sense assignar')
  await expect(dlg.getByRole('alert')).toHaveCount(0)
  await dlg.getByRole('button', { name: 'Mou el projecte' }).click()
  await expect(dlg).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: `Projecte mogut a Disseny ${run}.` })).toBeVisible()
  await expect(page.locator(':focus')).toHaveText('Mou a una altra àrea…')
  const moved = await (await api.get(`/api/v1/projects/${project.id}`)).json() as { areaId: string }
  expect(moved.areaId).toBe(area.id)
  expect(((await (await api.get(`/api/v1/tasks/${task.id}`)).json()) as { assigneeId: string | null }).assigneeId).toBeNull()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

// OR-3 (A19): the same with the keyboard only and a visible focus — the «Edita» tab, «Mou a una altra àrea…», the
// destination by typing its name, Esc back to the button, then the move and the focus back on the button.
test('keyboard only: open the dialog, Esc back, choose the area, move', async ({ page }) => {
  const run = test.info().project.name
  const api = page.request
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Teclat ${run}` } })).json() as { id: string }
  const focusShown = async () => expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
  const focusText = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
  await page.goto(`/projects/${project.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  // To the project's sections (tabs, or the select on a phone), then «Configuració».
  await keyboardToSection(page, 'settings', 'Configuració')
  for (let i = 0; i < 120 && (await focusText()) !== 'Mou a una altra àrea…'; i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog', { name: 'Mou el projecte a una altra àrea' })
  const select = dlg.getByRole('combobox', { name: 'Àrea de destí' })
  await expect(select).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  expect(await focusText()).toBe('Mou a una altra àrea…')

  await page.keyboard.press('Enter')
  await expect(select).toBeFocused()
  await focusShown()
  await page.keyboard.type('Est') // a closed native select picks by typing (arrows open it on macOS)
  await expect.poll(() => select.evaluate(s => (s as HTMLSelectElement).selectedOptions[0]?.text)).toBe('Estudi')
  await expect(dlg).toContainText('Mia E2E: no té res seu per netejar') // Equip is open to all; Estudi is not
  await page.keyboard.press('Tab') // Cancel·la
  await page.keyboard.press('Tab') // Mou el projecte
  expect(await focusText()).toBe('Mou el projecte')
  await focusShown()
  await page.keyboard.press('Enter')
  await expect(dlg).toBeHidden()
  await expect(page.getByRole('status').filter({ hasText: 'Projecte mogut a Estudi.' })).toBeVisible()
  expect(await focusText()).toBe('Mou a una altra àrea…')
  await focusShown()
})


// Regression (2026-12-04): arrows pressed quickly on the project's sections cancel the navigation still under way; the
// cancelled one used to send the focus back to the view on screen, so the focused tab and the selected one drifted apart.
test('the section tabs keep focus and selection together when the arrows are pressed quickly', async ({ page }) => {
  test.skip(test.info().project.name.endsWith('-mobile'), 'a phone has the section select, not the tabs')
  const api = page.request
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Fletxes ${test.info().project.name}` } })).json() as { id: string }
  await page.goto(`/projects/${project.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const tabs = page.getByRole('tablist', { name: 'Seccions del projecte' })
  await tabs.getByRole('tab', { selected: true }).focus()
  await page.keyboard.press('Home')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight') // no waiting between them
  await expect(page).toHaveURL(/[?&]tab=automations(&|$)/)
  await expect(tabs.getByRole('tab', { name: 'Automatitzacions' })).toBeFocused()
  await expect(tabs.getByRole('tab', { name: 'Automatitzacions' })).toHaveAttribute('aria-selected', 'true')
})
