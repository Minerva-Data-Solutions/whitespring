// project-templates OR-6 (A19): templates with the keyboard only and a visible focus — save a project as a template
// from its «Edita» tab, then create a project from a template with day 0, a person for a role and the server's preview.
// Desktop and 375 px; each run uses its own names (the same admin runs both).
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { templateId: string }
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const focusText = (page: Page) => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
const focusLabel = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null
  return el?.closest('label')?.querySelector('span')?.textContent?.trim() ?? el?.getAttribute('aria-label') ?? ''
})
async function focusShown(page: Page) {
  expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
}
/** Tab forward until `done` (at most `max` presses). */
async function tabTo(page: Page, done: () => Promise<boolean>, max = 150) {
  for (let i = 0; i < max && !(await done()); i++) await page.keyboard.press('Tab')
  expect(await done()).toBe(true)
}

test('keyboard only: save a project as a template', async ({ page }) => {
  const run = test.info().project.name
  const api = page.request
  const team = (await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]).find(a => a.name === 'Equip')!
  const mia = (await (await api.get('/api/v1/users')).json() as { id: string, name: string }[]).find(u => u.name === 'Mia E2E')!
  const project = await (await api.post('/api/v1/projects', { data: { areaId: team.id, name: `Origen ${run}` } })).json() as { id: string }
  await api.post(`/api/v1/projects/${project.id}/tasks`, { data: { title: 'Esbós', assigneeId: mia.id } })

  await page.goto(`/projects/${project.id}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  // To the project's tabs, then End: «Edita» is the last one.
  await tabTo(page, () => page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab'), 80)
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: 'Edita', exact: true })).toHaveAttribute('aria-selected', 'true')
  await tabTo(page, async () => (await focusText(page)) === 'Desa com a plantilla')
  await focusShown(page)
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog', { name: 'Desar com a plantilla' })
  const name = dlg.getByRole('textbox', { name: 'Nom' })
  await expect(name).toBeFocused()
  // Esc closes it and the focus goes back to the button.
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  expect(await focusText(page)).toBe('Desa com a plantilla')

  await page.keyboard.press('Enter')
  await expect(name).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(`Plantilla ${run}`)
  // Descripcions, pressupost, automatitzacions, then Mia's role (her name by default).
  await tabTo(page, async () => (await focusLabel(page)) === 'Mia E2E', 10)
  await focusShown(page)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Disseny')
  await tabTo(page, async () => (await focusText(page)) === 'Desa la plantilla', 5)
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/projects\/templates\//)
  await expect(page.getByRole('heading', { level: 1, name: `Plantilla ${run}` })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Nom del rol 1' })).toHaveValue('Disseny')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

test('keyboard only: create a project from a template, with its preview', async ({ page }) => {
  const run = test.info().project.name
  await page.goto(`/projects?template=${state.templateId}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const form = page.locator('#new-project')
  await expect(form.getByRole('combobox', { name: /^Plantilla/ })).toHaveValue(state.templateId)

  await tabTo(page, async () => (await focusLabel(page)) === 'Nom')
  await focusShown(page)
  await page.keyboard.type(`Des de plantilla ${run}`)
  await page.keyboard.press('Tab') // Àrea: a closed native select picks by typing
  await page.keyboard.type('Est')
  await expect.poll(() => form.getByRole('combobox', { name: 'Àrea', exact: true }).evaluate(s => (s as HTMLSelectElement).selectedOptions[0]?.text)).toBe('Estudi')
  await tabTo(page, async () => (await focusLabel(page)) === "Data d'inici", 5)
  await focusShown(page)
  // A native date field's segments depend on the platform's date format: the focused field gets the value directly.
  await page.locator(':focus').fill('2027-02-01')
  await tabTo(page, async () => (await focusLabel(page)) === 'Disseny', 5)
  await page.keyboard.type('Mia')
  await tabTo(page, async () => (await focusText(page)) === 'Vista prèvia', 5)
  await focusShown(page)
  await page.keyboard.press('Enter')
  const preview = page.getByRole('region', { name: 'Què es crearà' })
  await expect(preview).toContainText('Wireframes — dl., 8 de febr. · Mia E2E')
  await expect(preview).toContainText('Ningú fa de «Desenvolupament»')

  await tabTo(page, async () => (await focusText(page)) === 'Crea')
  await focusShown(page)
  await page.keyboard.press('Enter')
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: `Des de plantilla ${run}` })).toBeVisible()
  const id = page.url().split('/').pop()!
  const tasks = await (await page.request.get(`/api/v1/tasks?projectId=${id}`)).json() as { title: string, dueDate: string | null, assigneeName: string | null }[]
  expect(tasks.find(x => x.title === 'Wireframes')).toMatchObject({ dueDate: '2027-02-08', assigneeName: 'Mia E2E' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
