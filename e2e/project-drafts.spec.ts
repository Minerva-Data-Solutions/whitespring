// ui-review projectes ronda 4: on the project page, cancelling «Vols descartar els canvis?» keeps the work — the same
// component, its text and its chosen file —; a conflict keeps what was typed; reopening what is being edited does not
// reset it; a failed link keeps the picker with a retry; a late answer never replaces the newer filter; and a session
// started on Monday just after midnight (local time) opens that Monday's week in Temps. Desktop and 375 px.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string }
const P = `/projects/${state.projectId}`
const mobile = () => test.info().project.name.endsWith('-mobile')
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
/** Ask for another view the way a person does: a section tab (wide) or the section select (phone). */
async function askView(page: Page, key: string, section: string) {
  if (mobile()) await page.getByRole('combobox', { name: 'Secció', exact: true }).selectOption(key)
  else await page.getByRole('tab', { name: new RegExp(`^${section}`) }).click()
}
/** The hours field of the budget editor in «Seguiment» (its label changes with the kind of contract). */
const HOURS = '[data-budget-hours]'
const discardDialog = (page: Page) => page.getByRole('dialog').filter({ hasText: 'Vols descartar els canvis?' })
/** Tags an element so a later check can tell whether it is still the same one (not a remounted copy). */
const tag = (page: Page, selector: string) => page.locator(selector).evaluate((el) => { (el as unknown as { __same?: boolean }).__same = true })
const same = (page: Page, selector: string) => page.locator(selector).evaluate(el => !!(el as unknown as { __same?: boolean }).__same)

test('a dirty view survives a cancelled change of view: same field, same text, same chosen file', async ({ page }) => {
  await open(page, `${P}?tab=tracking`)
  // v0.38.0: the remaining estimate left «Seguiment»; the budget editor is the form there.
  await page.getByRole('button', { name: 'Canvia el pressupost' }).click()
  await page.locator(HOURS).fill('47')
  await tag(page, HOURS)
  await askView(page, 'milestones', 'Fites')
  await expect(discardDialog(page)).toBeVisible()
  await discardDialog(page).getByRole('button', { name: 'Cancel·la', exact: true }).click()
  await expect(page).toHaveURL(/tab=tracking/)
  await expect(page.locator(HOURS)).toHaveValue('47')
  expect(await same(page, HOURS), 'the same input, not a new one').toBe(true)
  // Now discard on purpose, go to the deliverables and choose a file for a new version.
  await askView(page, 'deliverables', 'Client')
  await discardDialog(page).getByRole('button', { name: 'Descarta els canvis', exact: true }).click()
  if (!mobile()) await page.getByRole('tab', { name: 'Lliurables', exact: true }).click()
  await expect(page).toHaveURL(/tab=deliverables/)
  await page.getByRole('button', { name: 'Puja una versió' }).first().click()
  const file = page.locator('input[type=file][name=file]').first()
  await file.setInputFiles({ name: 'esborrany.txt', mimeType: 'text/plain', buffer: Buffer.from('versió de prova') })
  await tag(page, 'input[type=file][name=file]')
  await askView(page, 'milestones', 'Fites')
  await discardDialog(page).getByRole('button', { name: 'Cancel·la', exact: true }).click()
  await expect(page).toHaveURL(/tab=deliverables/)
  expect(await file.evaluate(el => (el as HTMLInputElement).files?.[0]?.name)).toBe('esborrany.txt')
  expect(await same(page, 'input[type=file][name=file]')).toBe(true)
})

test('a conflict on «Dades generals» keeps what was typed until the server\'s version is chosen', async ({ page }) => {
  await open(page, `${P}?tab=settings`)
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Dades generals' }) })
  const name = form.getByLabel('Nom', { exact: true })
  const original = await name.inputValue()
  await name.fill(`${original} (conflicte)`)
  // Someone else changes the project meanwhile.
  const p = await (await page.request.get(`/api/v1${P}`)).json() as { version: number, startDate: string | null }
  expect((await page.request.patch(`/api/v1${P}`, { data: { version: p.version, startDate: '2026-01-05' } })).status()).toBe(200)
  await form.getByRole('button', { name: 'Desa les dades generals' }).click()
  await expect(form.getByRole('alert')).toContainText('Algú ha canviat el projecte')
  await expect(name).toHaveValue(`${original} (conflicte)`)
  await form.getByRole('button', { name: /^Carrega la versió del servidor/ }).click()
  await expect(name).toHaveValue(original)
  await expect(form.getByLabel('Inici previst')).toHaveValue('2026-01-05')
  const now = await (await page.request.get(`/api/v1${P}`)).json() as { version: number }
  await page.request.patch(`/api/v1${P}`, { data: { version: now.version, startDate: p.startDate } })
})

test('reopening the update being edited keeps the text', async ({ page }) => {
  const run = test.info().project.name
  const u = await (await page.request.post(`/api/v1${P}/updates`, { headers: { 'Idempotency-Key': `drafts-${run}-${Date.now()}` }, data: { title: `Esborrany ${run}`, body: 'Text desat' } })).json() as { id: string }
  await open(page, `${P}?tab=updates`)
  await page.locator(`#update-edit-${u.id}`).click()
  const body = page.getByLabel('Text', { exact: true })
  await body.fill('Text canviat i no desat')
  await page.locator(`#update-edit-${u.id}`).click()
  await expect(body).toHaveValue('Text canviat i no desat')
  await expect(page.locator('#update-title')).toBeFocused()
})

test('a link that fails keeps the picker and its choice, with a retry', async ({ page }) => {
  await open(page, `${P}?tab=clientDocs`)
  const opener = page.locator('[id^="link-btn-"]').first()
  const docId = (await opener.getAttribute('id'))!.replace('link-btn-', '')
  await opener.click()
  const picker = page.locator(`#link-${docId}`)
  const fail = async (r: import('@playwright/test').Route) => { if (r.request().method() === 'PUT') await r.fulfill({ status: 500, json: { statusMessage: 'boom' } }); else await r.fallback() }
  await page.route('**/api/v1/client-documents/*/tasks/*', fail)
  const taskId = await picker.locator('option').nth(1).getAttribute('value')
  await picker.selectOption(taskId!)
  const retry = page.getByRole('button', { name: 'Torna-ho a provar', exact: true })
  await expect(retry).toBeVisible()
  await expect(picker).toHaveValue(taskId!)
  await page.unroute('**/api/v1/client-documents/*/tasks/*', fail)
  await retry.click()
  await expect(picker).toBeHidden()
  await expect(page.locator(`#link-btn-${docId}`)).toBeFocused()
  await page.request.delete(`/api/v1/client-documents/${docId}/tasks/${taskId}`)
})

test('a late answer never replaces the newer filter: «Sense valorar» slow, then «Totes»', async ({ page }) => {
  await open(page, `${P}?tab=tracking&sessions=open`)
  const sessions = page.locator('#project-sessions')
  await expect(sessions.locator('ul.rows li').first()).toBeVisible()
  const slow = async (r: import('@playwright/test').Route) => { await new Promise(done => setTimeout(done, 1500)); await r.fallback() }
  const unvalued = (url: URL) => url.pathname.endsWith('/time-entries') && url.searchParams.get('unvalued') === 'true'
  await page.route(unvalued, slow)
  await sessions.getByRole('button', { name: 'Sense valorar', exact: true }).click()
  await sessions.getByRole('button', { name: 'Totes', exact: true }).click()
  await page.waitForTimeout(2200) // the slow, older answer has arrived by now
  const all = await (await page.request.get(`/api/v1${P}/time-entries`)).json() as unknown[]
  await expect(sessions.getByRole('button', { name: 'Totes', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(sessions.locator('ul.rows li')).toHaveCount(all.length)
  await expect(page).toHaveURL(/sessions=open/)
  await page.unroute(unvalued, slow)
})

test('a session on Monday at 00:30 (local) opens Monday\'s week in Temps', async ({ page }) => {
  const monday = mobile() ? '2026-11-09' : '2026-11-16'
  const { timezone } = await (await page.request.get('/api/v1/settings')).json() as { timezone: string }
  // The UTC instant of «monday 00:30» in the installation's time zone (it is still Sunday in UTC east of Greenwich).
  const local = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d)
  let start = new Date(`${monday}T00:30:00Z`)
  for (let h = -14; h <= 14; h++) {
    const c = new Date(Date.UTC(Number(monday.slice(0, 4)), Number(monday.slice(5, 7)) - 1, Number(monday.slice(8, 10)), 0, 30) - h * 3_600_000)
    if (local(c) === `${monday} 00:30`) { start = c; break }
  }
  const tasks = await (await page.request.get(`/api/v1/tasks?projectId=${state.projectId}`)).json() as { id: string }[]
  const created = await page.request.post('/api/v1/time-entries', { data: { taskId: tasks[0]!.id, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + 20 * 60_000).toISOString() } })
  expect(created.status()).toBe(200)
  const entry = await created.json() as { id: string }
  await open(page, `${P}?tab=tracking&sessions=open`)
  await expect(page.locator(`#project-sessions a[href*="week=${monday}"]`).first()).toBeVisible()
  await page.request.delete(`/api/v1/time-entries/${entry.id}`)
})

// ui-review projectes ronda 5.
test('a conflict on the budget keeps what was typed and takes the server\'s version for the next save', async ({ page }) => {
  await open(page, `${P}?tab=tracking`)
  await page.getByRole('button', { name: 'Canvia el pressupost' }).click()
  const field = page.locator(HOURS)
  const before = await field.inputValue()
  await field.fill('41')
  await page.locator('[data-tracking] form textarea').fill('Conflicte de prova')
  // Someone else changes the project meanwhile.
  const p = await (await page.request.get(`/api/v1${P}`)).json() as { version: number, name: string }
  expect((await page.request.patch(`/api/v1${P}`, { data: { version: p.version, name: p.name } })).status()).toBe(200)
  await page.locator('[data-tracking] form').getByRole('button', { name: /^Desa/ }).click()
  await expect(page.getByRole('status').getByText(/^Algú ha canviat el projecte mentrestant/)).toBeVisible()
  await expect(field).toHaveValue('41')
  // The editor now holds the new version: cancelling leaves the budget as it was.
  await page.locator('[data-tracking] form').getByRole('button', { name: 'Cancel·la', exact: true }).click()
  const t = await (await page.request.get(`/api/v1${P}/tracking`)).json() as { budget: { budgetMinutes: number | null } | null }
  expect(String(Math.round((t.budget?.budgetMinutes ?? 0) / 60))).toBe(before.replace(/,.*/, '') || '0')
})

test('«back» to an address without a sessions filter puts the filter back to «Totes»', async ({ page }) => {
  await open(page, `${P}?tab=tracking`)
  await page.goto(`${P}?tab=tracking&sessions=unvalued`)
  await page.waitForLoadState('networkidle')
  const sessions = page.locator('#project-sessions')
  await expect(sessions.getByRole('button', { name: 'Sense valorar', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(location.pathname + '?tab=tracking'))
  await expect(sessions.getByRole('button', { name: 'Totes', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('cancelling a new template gives the focus back to «Nova plantilla»', async ({ page }) => {
  await open(page, '/projects?tab=templates')
  await page.locator('#new-template-open').click()
  await expect(page.locator('#new-template-name')).toBeFocused()
  await page.locator('#new-template').getByRole('button', { name: 'Cancel·la', exact: true }).click()
  await expect(page.locator('#new-template-open')).toBeFocused()
})
