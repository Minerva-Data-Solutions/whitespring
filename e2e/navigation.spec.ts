// The menu and Settings as places to work from (ui-ux 03): what waits is counted by the API and shown on the menu, the
// menu shrinks to a rail without losing its names, a phone can always reach «sign out», and every Settings section has
// an address of its own. Runs as the admin at desktop width and at 375 px.
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await hydrated(page) }
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024
const menu = (page: Page) => page.getByRole('navigation', { name: 'Menú' })
/** Client-side navigation, so the page's requests go through the browser (and the simulated failures). */
const go = (page: Page, path: string) => page.evaluate(p => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(p), path)
const openSection = async (page: Page, name: string) => {
  const list = page.getByRole('navigation', { name: 'Seccions de configuració' })
  if (await list.isVisible()) await list.getByRole('link', { name }).click()
  else await page.getByRole('combobox', { name: 'Seccions de configuració' }).selectOption({ label: name })
  await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
}

test('the menu shows what waits, as counted by the API', async ({ page }) => {
  await page.route('**/api/v1/me/attention', r => r.fulfill({ json: { requests: 3, proposals: 120, conversations: 0 } }))
  await page.goto('/today')
  await ready(page)
  if (phone(page)) {
    await expect(page.getByRole('button', { name: /Més · 123 per atendre/ })).toBeVisible()
    await page.getByRole('button', { name: /Més/ }).click()
  }
  await expect(menu(page).getByRole('link', { name: 'Sol·licituds 3 per atendre' })).toBeVisible()
  await expect(menu(page).getByRole('link', { name: 'Propostes 120 per atendre' })).toBeVisible()
  await expect(menu(page).getByRole('link', { name: 'Converses', exact: true })).toBeVisible() // nothing waiting: no badge
})

test('without the counts the menu still works, and shows no numbers', async ({ page }) => {
  await page.route('**/api/v1/me/attention', r => r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }))
  await page.goto('/today')
  await ready(page)
  if (phone(page)) await page.getByRole('button', { name: 'Més', exact: true }).click()
  await menu(page).getByRole('link', { name: 'Sol·licituds', exact: true }).click()
  await expect(page).toHaveURL(/\/requests$/)
})

test('counts that can no longer be refreshed are taken away, not left looking current', async ({ page }) => {
  let fail = false
  await page.route('**/api/v1/me/attention', r => (fail ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fulfill({ json: { requests: 3, proposals: 0, conversations: 0 } })))
  await page.goto('/today')
  await ready(page)
  if (phone(page)) await expect(page.getByRole('button', { name: /Més · 3 per atendre/ })).toBeVisible()
  else await expect(menu(page).getByRole('link', { name: 'Sol·licituds 3 per atendre' })).toBeVisible()
  fail = true
  await go(page, '/tasks') // a change of page asks for the counts again
  if (phone(page)) await expect(page.getByRole('button', { name: 'Més', exact: true })).toBeVisible()
  else await expect(menu(page).getByRole('link', { name: 'Sol·licituds', exact: true })).toBeVisible()
})

test('the menu shrinks to a rail that keeps every name, and remembers it', async ({ page }) => {
  test.skip(phone(page), 'the rail is a wide-screen layout')
  await page.goto('/today')
  await ready(page)
  const side = page.locator('#nav-side')
  const wide = (await side.boundingBox())!.width
  await page.getByRole('button', { name: 'Redueix el menú' }).click()
  await expect(page.getByRole('button', { name: 'Amplia el menú' })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await side.boundingBox())!.width).toBeLessThan(wide / 2)
  // The rail names what the keyboard or the pointer is on, next to the icon; Esc dismisses it.
  const tip = page.locator('[data-rail-tip]')
  await menu(page).getByRole('link', { name: /^Tasques/ }).focus()
  await expect(tip).toHaveText('Tasques')
  await menu(page).getByRole('link', { name: /^Projectes/ }).hover()
  await expect(tip).toHaveText('Projectes')
  await tip.hover() // stays while the pointer is on it
  await expect(tip).toHaveText('Projectes')
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await page.getByRole('button', { name: 'Tanca la sessió' }).focus()
  await expect(tip).toHaveText('Tanca la sessió')
  await page.reload()
  await ready(page)
  await expect(page.getByRole('button', { name: 'Amplia el menú' })).toBeVisible()
  await menu(page).getByRole('link', { name: /^Projectes/ }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await page.getByRole('button', { name: 'Amplia el menú' }).click()
  await expect(page.getByRole('button', { name: 'Redueix el menú' })).toHaveAttribute('aria-pressed', 'false')
})

test('on a phone the open menu ends above the tab bar: the account and «sign out» can be reached', async ({ page }) => {
  test.skip(!phone(page), 'the drawer is the phone layout')
  await page.goto('/today')
  await ready(page)
  const more = page.getByRole('button', { name: /^Més/ })
  await more.click()
  const out = page.getByRole('button', { name: 'Tanca la sessió' })
  await expect(out).toBeVisible()
  const bar = (await page.getByRole('navigation', { name: 'Seccions principals' }).boundingBox())!
  const box = (await out.boundingBox())!
  expect(box.y + box.height, 'sign out sits above the tab bar').toBeLessThanOrEqual(bar.y)
  // The same button closes the menu, and says so.
  const close = page.getByRole('button', { name: 'Tanca', exact: true })
  await expect(close).toHaveAttribute('aria-expanded', 'true')
  await close.click()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
})

test('on a phone the open menu takes the keyboard: focus goes in, the page under it is out of reach, Esc gives focus back', async ({ page }) => {
  test.skip(!phone(page), 'the drawer is the phone layout')
  await page.goto('/today')
  await ready(page)
  const more = page.getByRole('button', { name: /^Més/ })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(menu(page).getByRole('link', { name: 'Avui', exact: true })).toBeFocused() // the page you are on
  await expect(page.locator('.drawer-content')).toHaveAttribute('inert', '')
  await page.keyboard.press('Tab')
  await expect(menu(page).getByRole('link', { name: 'Objectius', exact: true })).toBeFocused() // next in the daily group (v0.11.0)
  await page.keyboard.press('Escape')
  await expect(more).toBeFocused()
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.drawer-content')).not.toHaveAttribute('inert')
})

test('every Settings section has its own address, and «back» returns to the one before', async ({ page }) => {
  await page.goto('/settings?tab=integrations')
  await ready(page)
  await expect(page.getByRole('heading', { level: 2, name: 'Integracions' })).toBeVisible()
  await expect(page).toHaveTitle(/Integracions · Configuració/)
  if (phone(page)) await page.getByRole('combobox', { name: 'Seccions de configuració' }).selectOption({ label: 'Persones' })
  else await page.getByRole('navigation', { name: 'Seccions de configuració' }).getByRole('link', { name: 'Persones' }).click()
  await expect(page).toHaveURL(/tab=people/)
  await expect(page.getByRole('heading', { level: 2, name: 'Persones' })).toBeVisible()
  if (!phone(page)) await expect(page.getByRole('navigation', { name: 'Seccions de configuració' }).getByRole('link', { name: 'Persones' })).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(page.getByRole('heading', { level: 2, name: 'Integracions' })).toBeVisible()
  // A section that does not exist falls back to one that does, instead of an empty page.
  await page.goto('/settings?tab=nope')
  await ready(page)
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
})

test('taking someone\'s access away is asked first, and «cancel» changes nothing', async ({ page }) => {
  let patched = 0
  await page.route('**/api/v1/users/*', (r) => { if (r.request().method() === 'PATCH') patched++; return r.fallback() })
  await page.goto('/settings?tab=people')
  await ready(page)
  await page.getByRole('button', { name: 'Desactiva: Mia E2E' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Vols desactivar Mia E2E?')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel·la' }).click()
  await expect(dialog).toBeHidden()
  expect(patched).toBe(0)
  await expect(page.getByRole('button', { name: 'Desactiva: Mia E2E' })).toBeVisible()
})

test('«Settings» from the menu lands on a named section, and back / forward walk the sections seen', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  if (phone(page)) await page.getByRole('button', { name: /^Més/ }).click()
  // The company's «Configuració» (Comptabilitat has one of its own since v0.29.0).
  await menu(page).getByRole('group', { name: 'Empresa' }).getByRole('link', { name: 'Configuració' }).click()
  await expect(page).toHaveURL(/\/settings\?tab=notifications$/) // completed in place: no extra history entry
  await expect(page.getByRole('heading', { level: 2, name: 'Avisos', exact: true })).toBeVisible()
  await openSection(page, 'Persones')
  await openSection(page, 'Integracions')
  await page.goBack()
  await expect(page.getByRole('heading', { level: 2, name: 'Persones', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 2, name: 'Avisos', exact: true })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { level: 2, name: 'Persones', exact: true })).toBeVisible()
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/\/today$/)
})

test('a Settings list that fails to load says so and recovers — it never passes for «nothing configured»', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  let fail = true
  await page.route('**/api/v1/integrations', r => (fail ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback()))
  await page.route('**/api/v1/users?**', r => (fail ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback()))
  // Past the moment in which Today's own reading of the team counts as current (utils/read-memory.ts): it is asked again.
  await page.waitForTimeout(3100)
  await go(page, '/settings?tab=integrations')
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  await expect(page.getByText('No configurat')).toHaveCount(0)
  // Not knowing whether there is e-mail is not «there is none».
  await openSection(page, 'Avisos')
  await expect(page.getByText('Tasca assignada')).toBeVisible()
  await expect(page.getByText(/no té correu configurat/)).toHaveCount(0)
  await openSection(page, 'Persones')
  await expect(page.getByRole('alert').getByText('No s\'han pogut carregar les dades')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('button', { name: 'Desactiva: Mia E2E' })).toBeVisible()
  await openSection(page, 'Integracions')
  await page.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByText('Correu (SMTP)')).toBeVisible()
})

test('a switch shows what was asked while it is saved, takes no second change, and ends on what the server says', async ({ page }) => {
  let puts = 0
  let refuse = false
  await page.route('**/api/v1/me/notification-preferences/*', async (r) => {
    if (r.request().method() !== 'PUT') return r.fallback()
    puts++
    await new Promise(done => setTimeout(done, 900))
    return refuse ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback()
  })
  await page.goto('/settings?tab=notifications')
  await ready(page)
  const toggle = page.getByRole('checkbox', { name: 'Tasca assignada' })
  const before = await toggle.isChecked()
  await toggle.focus()
  await page.keyboard.press('Space')
  await expect(toggle).toHaveAttribute('aria-busy', 'true')
  expect(await toggle.isChecked()).toBe(!before) // what was asked, not the old value
  await page.keyboard.press('Space') // a second change while the first is on its way is not taken
  expect(await toggle.isChecked()).toBe(!before)
  await expect(toggle).toHaveAttribute('aria-busy', 'false')
  expect(puts).toBe(1)
  expect(await toggle.isChecked()).toBe(!before)
  await expect(page.getByRole('status').filter({ hasText: 'Desat' })).toHaveCount(1)
  // Refused by the server: back to the value the server holds, and it says why.
  refuse = true
  await page.keyboard.press('Space')
  await expect(toggle).toHaveAttribute('aria-busy', 'true')
  await expect(toggle).toHaveAttribute('aria-busy', 'false')
  expect(await toggle.isChecked()).toBe(!before)
  await expect(page.locator('.toast .alert')).toBeVisible()
  // Leave it as it was.
  refuse = false
  await page.keyboard.press('Space')
  await expect(toggle).toHaveAttribute('aria-busy', 'true')
  await expect(toggle).toHaveAttribute('aria-busy', 'false')
  expect(await toggle.isChecked()).toBe(before)
})

test('Settings fits the room it has: no section overflows or squeezes a field, with the menu wide or as a rail', async ({ page }) => {
  test.skip(phone(page), 'sets its own widths')
  test.setTimeout(240_000)
  const tabs = ['general', 'areas', 'people', 'entities', 'rates', 'notifications', 'time', 'calendar', 'import', 'api', 'agents', 'integrations']
  for (const [width, rail] of [[375, false], [768, false], [1024, false], [1024, true], [1280, false], [1280, true]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/today')
    await page.evaluate(v => localStorage.setItem('ws:nav.collapsed', JSON.stringify(v)), rail)
    for (const tab of tabs) {
      await page.goto(`/settings?tab=${tab}`)
      await ready(page)
      const found = await page.evaluate(() => {
        const main = document.querySelector('#main')!
        const narrow = [...main.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[type=text], input[type=email], input[type=url], input:not([type]), textarea')]
          .filter(el => !el.hasAttribute('pattern') && el.getClientRects().length > 0 && el.getBoundingClientRect().width < 150)
          .map(el => `${el.closest('label')?.textContent?.trim().slice(0, 30) ?? el.name}: ${Math.round(el.getBoundingClientRect().width)}px`)
        const clipped = [...main.querySelectorAll<HTMLElement>('.card')].filter(el => el.scrollWidth > el.clientWidth + 1).length
        return { overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth), narrow, clipped }
      })
      expect(found, `${tab} at ${width}px${rail ? ' (rail)' : ''}`).toEqual({ overflow: 0, narrow: [], clipped: 0 })
    }
  }
})

test('two busy calendars changed in a row are both kept: the changes go one after the other', async ({ page }) => {
  const sent: unknown[] = []
  await page.route('**/api/v1/me/calendar/targets', async (r) => {
    if (r.request().method() !== 'PUT') return r.fallback()
    sent.push(r.request().postDataJSON())
    await new Promise(done => setTimeout(done, 700))
    return r.fallback()
  })
  await page.goto('/settings?tab=calendar')
  await ready(page)
  const home = page.getByRole('checkbox', { name: 'Casa' })
  const work = page.getByRole('checkbox', { name: 'Feina' })
  const before = { home: await home.isChecked(), work: await work.isChecked() }
  await home.focus()
  await page.keyboard.press('Space')
  await work.focus()
  await page.keyboard.press('Space') // while the first is still on its way
  await expect(page.locator('[data-asked-state]').filter({ hasText: 'S\'està desant…' })).toBeVisible()
  await expect(page.locator('[data-asked-state]').filter({ hasText: 'Desat' })).toBeVisible()
  await expect(home).toHaveAttribute('aria-busy', 'false')
  await expect(work).toHaveAttribute('aria-busy', 'false')
  expect(sent).toHaveLength(2)
  await page.reload()
  await ready(page)
  await expect(page.getByRole('checkbox', { name: 'Casa' })).toBeChecked({ checked: !before.home })
  await expect(page.getByRole('checkbox', { name: 'Feina' })).toBeChecked({ checked: !before.work })
  // Leave the fixture as it was.
  await page.getByRole('checkbox', { name: 'Casa' }).click()
  await expect(page.getByRole('checkbox', { name: 'Casa' })).toHaveAttribute('aria-busy', 'false')
  await page.getByRole('checkbox', { name: 'Feina' }).click()
  await expect(page.getByRole('checkbox', { name: 'Feina' })).toHaveAttribute('aria-busy', 'false')
  await page.reload()
  await ready(page)
  await expect(page.getByRole('checkbox', { name: 'Casa' })).toBeChecked({ checked: before.home })
  await expect(page.getByRole('checkbox', { name: 'Feina' })).toBeChecked({ checked: before.work })
})

test('access lists that fail to load say so and offer a retry — never «there is none»', async ({ page }) => {
  await page.goto('/today')
  await ready(page)
  let fail = true
  const broken = (r: import('@playwright/test').Route) => (fail && r.request().method() === 'GET' ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback())
  for (const url of ['**/api/v1/me/calendar', '**/api/v1/calendar-connections', '**/api/v1/agents', '**/api/v1/me/tokens', '**/api/v1/me/oauth-grants']) await page.route(url, broken)
  const failed = page.getByRole('alert').filter({ hasText: 'No s\'han pogut carregar les dades' })
  await go(page, '/settings?tab=calendar')
  await expect(failed).toHaveCount(1)
  await expect(page.getByText(/no té activada la connexió amb calendaris/)).toHaveCount(0)
  await openSection(page, 'Persones')
  await expect(failed).toHaveCount(1)
  await expect(page.getByText('Ningú no ha connectat cap calendari.')).toHaveCount(0)
  await openSection(page, 'Agents')
  await expect(failed).toHaveCount(1)
  await expect(page.getByText('Encara no hi ha cap agent.')).toHaveCount(0)
  await openSection(page, 'Accés per API')
  await expect(failed).toHaveCount(2) // my tokens and my connected assistants
  await expect(page.getByText('Encara no hi ha cap token.')).toHaveCount(0)
  await expect(page.getByText('No has connectat cap assistent.')).toHaveCount(0)
  fail = false
  await failed.first().getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(failed).toHaveCount(1)
  await failed.first().getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(failed).toHaveCount(0)
  await openSection(page, 'Agents') // opened again, it loads again
  await expect(failed).toHaveCount(0)
  await expect(page.getByText('Ajudant E2E').first()).toBeVisible()
})

test('an area\'s visibility says «saving» and «saved» next to the control, and goes back when the server refuses', async ({ page }) => {
  let refuse = false
  await page.route('**/api/v1/areas/*', async (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback()
    await new Promise(done => setTimeout(done, 700))
    return refuse ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback()
  })
  await page.goto('/settings?tab=areas')
  await ready(page)
  const select = page.getByRole('combobox', { name: 'Visibilitat: Equip' })
  const state = page.locator('[data-asked-state]')
  const before = await select.inputValue()
  const other = before === 'members' ? 'all_internal' : 'members'
  await select.selectOption(other)
  await expect(state).toHaveText('S\'està desant…')
  await expect(select).toHaveAttribute('aria-busy', 'true')
  await expect(select).toHaveValue(other) // what was asked while it is on its way
  await expect(state).toHaveText('Desat')
  await expect(select).toHaveValue(other)
  refuse = true
  await select.selectOption(before)
  await expect(state).toHaveText('S\'està desant…')
  await expect(page.locator('.toast .alert')).toBeVisible()
  await expect(select).toHaveValue(other) // refused: the value the server holds
  await expect(state).toHaveCount(0)
  refuse = false
  await select.selectOption(before)
  await expect(state).toHaveText('Desat')
  await expect(select).toHaveValue(before)
})

// today-cockpit (v0.31.0): a block of today moves with the keyboard, says so, and comes back with ⌘Z / Ctrl+Z; on a phone
// the same block has «Mou» in the day's list, which opens the dialog.
test('Today: a block moves by keyboard and undo puts it back; a phone moves it from the list', async ({ page }) => {
  const tasks = await (await page.request.get('/api/v1/tasks', { params: { q: 'Incidències del mes' } })).json() as { id: string, title: string }[]
  const task = tasks.find(x => x.title === 'Incidències del mes')!
  // A short block a little after now (quarter hours), so it can move later today whatever the hour.
  const q = 15 * 60_000
  const start = Math.ceil((Date.now() + 30 * 60_000) / q) * q
  const tz = 'Europe/Andorra'
  const day = (t: number) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(t))
  test.skip(day(start + 2 * q) !== day(Date.now()), 'too close to midnight for a block today')
  const res = await page.request.post('/api/v1/planned-blocks', { data: { taskId: task.id, startsAt: new Date(start).toISOString(), endsAt: new Date(start + q).toISOString() } })
  const block = await res.json() as { id: string }
  const hm = (t: number) => new Intl.DateTimeFormat('ca', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t))
  try {
    await page.goto('/today')
    await ready(page)
    if (phone(page)) {
      await page.locator(`[data-move="${block.id}"]`).click()
      const dlg = page.getByRole('dialog', { name: 'Mou Incidències del mes' })
      await expect(dlg).toBeVisible()
      await expect(dlg.getByText(/^Quedarà Avui/)).toBeVisible()
      await dlg.getByRole('button', { name: 'Cancel·la' }).click()
      await expect(page.locator(`[data-move="${block.id}"]`)).toBeFocused()
      return
    }
    const el = page.locator(`[data-bid="${block.id}"]`)
    await expect(el).toHaveAttribute('aria-label', new RegExp(`${hm(start)}–${hm(start + q)}`))
    await el.focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('#today-undo')).toContainText(`ara és ${hm(start + q)}–${hm(start + 2 * q)}`)
    await expect(el).toBeFocused()
    await expect(el).toHaveAttribute('aria-label', new RegExp(`${hm(start + q)}–${hm(start + 2 * q)}`))
    await page.keyboard.press('ControlOrMeta+z')
    await expect(el).toHaveAttribute('aria-label', new RegExp(`${hm(start)}–${hm(start + q)}`))
    await expect(page.locator('#today-undo')).toHaveCount(0)
  }
  finally { await page.request.delete(`/api/v1/planned-blocks/${block.id}`) }
})

test('Tasks opened from Today show the set they came with, and the filter can be taken away', async ({ page }) => {
  await page.goto('/tasks?mine=1&dueFrom=2020-01-01&dueBefore=2020-01-02')
  await ready(page)
  const chip = page.getByRole('button', { name: /^Treu el filtre: Vencen del / })
  await expect(chip).toBeVisible()
  await chip.click()
  await expect(page).not.toHaveURL(/dueFrom/)
  // A search left here last time never hides part of the set Today announces.
  await page.getByRole('searchbox').fill('cap tasca es diu així')
  await page.goto('/tasks?involved=me&status=blocked')
  await ready(page)
  await expect(page.getByRole('button', { name: 'Treu el filtre: Meves o dels meus projectes' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Textos legals', exact: true }).first()).toBeVisible()
})

test('Today: a quick capture sends once, locked while it is out, and a failed load is said with a retry', async ({ page }) => {
  // Today fails to load: the page says so with a retry, never an empty day. Client-side navigation, so the request goes
  // through the browser (the server render would not be intercepted).
  await page.goto('/tasks')
  await ready(page)
  let fail = true
  await page.route('**/api/v1/today', r => (fail ? r.fulfill({ status: 500, json: { statusCode: 500, data: { code: 'generic' } } }) : r.fallback()))
  await go(page, '/today')
  await expect(page).toHaveURL(/\/today$/)
  const failed = page.getByRole('alert').filter({ hasText: 'No s\'han pogut carregar les dades' })
  await expect(failed).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ara', exact: true })).toHaveCount(0)
  fail = false
  await failed.getByRole('button', { name: 'Torna-ho a provar' }).click()
  await expect(page.getByRole('heading', { name: 'Ara', exact: true })).toBeVisible()
  // A slow add: the box is read-only meanwhile and a second Enter adds nothing.
  let posts = 0
  await page.route('**/api/v1/quick-items', async (r) => {
    if (r.request().method() === 'POST') { posts++; await new Promise(done => setTimeout(done, 800)) }
    await r.fallback()
  })
  const box = page.locator('#quick-new')
  const title = `Un sol cop ${test.info().project.name}`
  await box.fill(title)
  await box.press('Enter')
  await expect(box).toHaveAttribute('readonly', '')
  await box.press('Enter')
  await expect(box).toHaveValue('')
  expect(posts).toBe(1)
  await expect(page.getByText(title, { exact: true })).toHaveCount(1)
})

test('Settings says which Whitespring version the installation runs', async ({ page }) => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
  await page.goto('/settings')
  await expect(page.locator('[data-app-version]')).toHaveText(`Whitespring v${version}`)
})
