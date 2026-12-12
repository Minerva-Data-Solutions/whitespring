// installable-app OR-3: with the app open and the network gone, a strip says «Sense connexió» and nothing typed is
// lost; when the server answers again the strip goes and the page reads its data again by itself — unless a dialog
// or an unsaved form is open, and then the person decides. A new build is announced, never loaded by itself. The
// installed app's icon carries the unread count. Team and portal, desktop and 375 px.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string }
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const strip = (page: Page) => page.locator('[data-connection]')
const offline = (page: Page) => strip(page).getByText('Sense connexió')
/** Requests the page makes from now on (path only). */
function requests(page: Page) {
  const seen: string[] = []
  page.on('request', r => seen.push(`${r.method()} ${new URL(r.url()).pathname}`))
  return seen
}

test.describe('team', () => {
  test.use({ storageState: 'e2e/.state/admin.json' })

  test('the network goes: the strip says so and what was typed stays; it comes back: the strip goes and the lists reload', async ({ page, context }) => {
    await open(page, '/today')
    const draft = page.locator('#quick-new')
    await draft.fill('Trucar al gestor')
    await expect(offline(page)).toHaveCount(0)

    await context.setOffline(true)
    await expect(strip(page)).toHaveAttribute('role', 'status')
    await expect(offline(page)).toBeVisible()
    await expect(strip(page).locator('svg')).toBeVisible() // an icon and words, not colour alone
    await expect(draft).toHaveValue('Trucar al gestor')
    // No button is disabled, and acting fails as it always does: nothing changes locally.
    await draft.press('Enter')
    await expect(page.getByText(/No s'ha pogut completar/).first()).toBeVisible()
    await expect(draft).toHaveValue('Trucar al gestor')
    await expect(offline(page)).toBeVisible()

    const seen = requests(page)
    await context.setOffline(false)
    await expect(offline(page)).toHaveCount(0)
    await expect.poll(() => seen).toContain('GET /api/v1/today') // the page's data, read again by itself
    await expect.poll(() => seen).toContain('GET /api/v1/timer') // the server's clock, read again
    await expect.poll(() => seen).toContain('GET /api/v1/me/attention')
    await expect(draft).toHaveValue('Trucar al gestor')
    await expect(strip(page).getByRole('button')).toHaveCount(0)
  })

  test('with a dialog open, coming back does not reload under it: the strip offers it', async ({ page, context }) => {
    await open(page, '/planning')
    await page.getByRole('button', { name: 'Nou bloc', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Nou bloc' })
    await dialog.getByLabel('Nota').fill('No s\'ha de perdre')

    await context.setOffline(true)
    // The strip is behind the dialog's backdrop: whoever is writing is told inside the dialog.
    await expect(dialog.getByText('Sense connexió')).toBeVisible()
    await expect(offline(page)).toBeVisible()

    const seen = requests(page)
    await context.setOffline(false)
    await expect(strip(page).getByText('Torna a haver-hi connexió')).toBeVisible()
    expect(seen.filter(r => r.startsWith('GET /api/v1/planned-blocks'))).toEqual([])
    await expect(dialog.getByLabel('Nota')).toHaveValue('No s\'ha de perdre')

    await dialog.getByRole('button', { name: 'Cancel·la' }).click()
    await strip(page).getByRole('button', { name: 'Actualitza les dades' }).click()
    await expect(strip(page).getByText('Torna a haver-hi connexió')).toHaveCount(0)
    await expect.poll(() => seen.some(r => r.startsWith('GET /api/v1/planned-blocks'))).toBe(true)
  })

  test('a request that fails at the network counts only if the server does not answer either', async ({ page }) => {
    await open(page, '/today')
    // One address blocked (an extension, a filter): the server is there, so nothing is said.
    await page.route('**/api/v1/me/notifications?**', r => r.abort('failed'))
    await page.getByRole('button', { name: 'Obre els avisos' }).click()
    await page.waitForTimeout(500)
    await expect(offline(page)).toHaveCount(0)
    // The server does not answer either (the browser still believes it is online): the strip appears…
    await page.route('**/health', r => r.abort('failed'))
    await page.getByRole('button', { name: 'Obre els avisos' }).click() // closes the list
    await page.getByRole('button', { name: 'Obre els avisos' }).click() // opens it: reads it again
    await expect(offline(page)).toBeVisible()
    // … and «Torna-ho a provar» asks at once instead of waiting for the next automatic try.
    await page.unroute('**/health')
    await page.unroute('**/api/v1/me/notifications?**')
    await page.getByRole('button', { name: 'Obre els avisos' }).click() // the open list covers the strip: close it
    await strip(page).getByRole('button', { name: 'Torna-ho a provar' }).click()
    await expect(offline(page)).toHaveCount(0)
  })

  test('a new version is announced; with unsaved edits the app knows about, reloading asks to discard them', async ({ page }) => {
    await open(page, `/projects/${state.projectId}?tab=tracking`)
    const banner = page.locator('[data-new-version]')
    await expect(banner).toHaveAttribute('role', 'status')
    await expect(banner.getByRole('button')).toHaveCount(0)
    // v0.38.0: the remaining estimate left «Seguiment»; the budget editor is the form there (an edit the app knows about).
    await page.getByRole('button', { name: 'Canvia el pressupost' }).click()
    await page.locator('[data-budget-hours]').fill('7')
    // What Nuxt does when the build id it polls has changed.
    await page.evaluate(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $nuxt: { callHook: (n: string, m: unknown) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$nuxt.callHook('app:manifest:update', { id: 'next' }))
    await expect(banner.getByText('Hi ha una versió nova')).toBeVisible()
    await expect(page.locator('[data-budget-hours]')).toHaveValue('7') // announced, not loaded

    await banner.getByRole('button', { name: 'Recarrega' }).click()
    const ask = page.getByRole('dialog').filter({ hasText: 'Vols descartar els canvis?' })
    await ask.getByRole('button', { name: 'Cancel·la', exact: true }).click()
    await expect(page.locator('[data-budget-hours]')).toHaveValue('7')

    await banner.getByRole('button', { name: 'Recarrega' }).click()
    const reloaded = page.waitForEvent('load')
    await ask.getByRole('button', { name: 'Descarta els canvis', exact: true }).click()
    await reloaded
    await hydrated(page)
    await expect(page.locator('[data-new-version]').getByRole('button')).toHaveCount(0)
  })

  test('«Recarrega» always asks first, also where the app cannot know about unsaved edits', async ({ page }) => {
    // Settings → General keeps no registry of unsaved forms: the app cannot tell, so it asks all the same.
    await open(page, '/settings?tab=general')
    const company = page.getByLabel('Empresa operadora')
    const saved = await company.inputValue()
    await company.fill('Text sense desar')
    await page.evaluate(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $nuxt: { callHook: (n: string, m: unknown) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$nuxt.callHook('app:manifest:update', { id: 'next' }))
    const banner = page.locator('[data-new-version]')
    await banner.getByRole('button', { name: 'Recarrega' }).click()
    const ask = page.getByRole('dialog').filter({ hasText: 'Vols recarregar la pàgina ara?' })
    await expect(ask.getByText('Si tens canvis sense desar en aquesta pàgina, es perdran.')).toBeVisible()
    await ask.getByRole('button', { name: 'Cancel·la', exact: true }).click()
    await expect(company).toHaveValue('Text sense desar') // nothing was reloaded

    await banner.getByRole('button', { name: 'Recarrega' }).click()
    const reloaded = page.waitForEvent('load')
    await ask.getByRole('button', { name: 'Recarrega', exact: true }).click()
    await reloaded
    await hydrated(page)
    await expect(page.getByLabel('Empresa operadora')).toHaveValue(saved)
  })

  test('the app icon carries the unread count and loses it when everything is read', async ({ page }) => {
    await page.addInitScript(() => {
      const calls: (number | null)[] = []
      Object.assign(window, { __badge: calls })
      Object.defineProperty(navigator, 'setAppBadge', { configurable: true, value: (n: number) => { calls.push(n); return Promise.resolve() } })
      Object.defineProperty(navigator, 'clearAppBadge', { configurable: true, value: () => { calls.push(null); return Promise.resolve() } })
    })
    const notice = { id: '00000000-0000-4000-8000-000000000001', kind: 'task_assigned', title: 'Wireframes', resourceType: 'task', resourceId: 'x', path: '/tasks', createdAt: new Date().toISOString() }
    let read = false
    await page.route('**/api/v1/me/notifications?**', r => r.fulfill({ json: [{ ...notice, readAt: read ? new Date().toISOString() : null }, { ...notice, id: notice.id.replace(/1$/, '2'), readAt: read ? new Date().toISOString() : null }] }))
    // The number is the server's total: five more unread notices are older than the page the list shows.
    await page.route('**/api/v1/me/notifications/unread-count', r => r.fulfill({ json: { unread: read ? 0 : 7 } }))
    await page.route('**/api/v1/me/notifications/read', r => { read = true; return r.fulfill({ json: { updated: 7 } }) })
    await open(page, '/today')
    await page.getByRole('button', { name: 'Obre els avisos' }).click() // reads the list and the count in the browser
    const badge = () => page.evaluate(() => (window as unknown as { __badge: (number | null)[] }).__badge.at(-1))
    await expect.poll(badge).toBe(7)
    await expect(page.getByRole('button', { name: 'Obre els avisos' })).toContainText('7')
    await page.getByRole('button', { name: 'Marca-ho tot com a llegit' }).click()
    await expect.poll(badge).toBe(null)
  })
})

test.describe('portal', () => {
  test.use({ storageState: 'e2e/.state/client.json' })

  test('a client sees the same strip, and it goes when the connection is back', async ({ page, context }) => {
    await open(page, '/portal')
    await context.setOffline(true)
    await expect(strip(page)).toHaveAttribute('role', 'status')
    await expect(offline(page)).toBeVisible()
    const seen = requests(page)
    await context.setOffline(false)
    await expect(offline(page)).toHaveCount(0)
    await expect.poll(() => seen.some(r => r.startsWith('GET /api/v1/portal'))).toBe(true)
  })
})
