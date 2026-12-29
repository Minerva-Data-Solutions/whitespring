// «Coses ben fetes» (well-done, v0.49.0): written, received, hung and read; private notes that never leave the browser
// in clear, their key and the recovery code; the card of the day and Friday's recap. At 1280 px and at 360 px.
import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'

const PASSWORD = 'una-contrasenya-llarga'
const ready = async (page: Page) => {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
}
const open = async (page: Page, path: string) => { await page.goto(path); await ready(page) }
/** Client-side navigation, so a request can be answered by the test. */
const go = (page: Page, path: string) => page.evaluate(to => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (to: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(to), path)

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Correu', { exact: true }).fill(email)
  await page.getByLabel('Contrasenya', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entra', exact: true }).click()
  await expect(page).toHaveURL(/\/today/)
  await ready(page)
}
/** Someone new of the team, signed in with the form in a browser of their own. */
async function newcomer(admin: Page, browser: Browser, name: string) {
  const email = `${randomUUID().slice(0, 8)}@e2e.test`
  const { token } = await (await admin.request.post('/api/v1/invitations', { data: { email, role: 'member' } })).json()
  const { baseURL, viewport, extraHTTPHeaders, locale, timezoneId } = test.info().project.use
  const context = await browser.newContext({ baseURL, viewport, extraHTTPHeaders, locale, timezoneId, storageState: { cookies: [], origins: [] } })
  const page = await context.newPage()
  expect((await page.request.post('/api/v1/invitations/accept', { data: { token, name, password: PASSWORD } })).ok()).toBe(true)
  await signIn(page, email, PASSWORD)
  const { id } = await (await page.request.get('/api/v1/me')).json() as { id: string }
  return { page, email, id }
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

test('a card goes from one person to another, who reads it, hangs it with the keyboard, and the team finds it on their tree', async ({ page, browser }) => {
  const name = `Bru ${randomUUID().slice(0, 4)}`, bru = await newcomer(page, browser, name)
  await open(page, '/well-done')
  await page.getByRole('button', { name: 'Escriu-ne una' }).first().click()
  const form = page.getByRole('dialog', { name: 'Una cosa ben feta' })
  await form.getByRole('button', { name: 'Envia-la' }).click()
  await expect(form.getByText('Tria per a qui és.')).toBeVisible()
  await expect(form.getByLabel('Persona')).toBeFocused()
  await form.getByLabel('Persona').selectOption({ label: name })
  await form.getByLabel('Què ha anat bé?').fill('Has deixat el servidor com nou')
  await form.getByRole('button', { name: 'Envia-la' }).click()
  await expect(page.getByText(`Enviada a ${name}`)).toBeVisible()
  await page.getByRole('button', { name: 'Escrites per tu' }).click()
  await expect(page.getByRole('article').filter({ hasText: name })).toContainText('Lliurada')

  await open(bru.page, '/well-done')
  await noSideScroll(bru.page)
  const card = bru.page.getByRole('article').filter({ hasText: 'com nou' })
  await expect(card).toContainText('De Admin E2E')
  await card.getByRole('button', { name: 'Penja-la a l\'arbre' }).focus()
  await bru.page.keyboard.press('Enter')
  await expect(bru.page.getByText('Ja penja de l\'arbre')).toBeVisible()
  await expect(bru.page.getByRole('heading', { name: 'La teva col·lecció' })).toBeFocused()

  await open(bru.page, '/today')
  const strip = bru.page.getByRole('button', { name: /^Rebuda, De Admin E2E/ })
  await strip.focus()
  await bru.page.keyboard.press('Enter')
  const opened = bru.page.getByRole('dialog', { name: 'Coses ben fetes' })
  await expect(opened).toContainText('Has deixat el servidor com nou')
  await bru.page.keyboard.press('Escape')
  await expect(strip).toBeFocused()

  await open(page, '/tasks?view=team')
  await page.getByRole('button', { name: 'El bosc de l\'equip' }).click()
  await page.getByRole('dialog', { name: 'El bosc de l\'equip' }).getByRole('button', { name: `Obre l'arbre de ${name}` }).click()
  const tree = page.getByRole('dialog', { name: `L'arbre de ${name}` })
  await tree.getByRole('button', { name: /^Rebuda, De Admin E2E/ }).click()
  await expect(page.getByRole('dialog', { name: 'Coses ben fetes' })).toContainText('com nou')
  await bru.page.context().close()
})

test('a card about a project is on its page, and anyone there takes it to their tree', async ({ page }) => {
  const text = `Entrega rodona ${randomUUID().slice(0, 4)}`
  const [project] = await (await page.request.get('/api/v1/projects')).json() as { id: string }[]
  await open(page, `/projects/${project!.id}?tab=wellDone`)
  await noSideScroll(page)
  await page.getByRole('button', { name: 'Escriu-ne una' }).click()
  await page.getByLabel('Què ha anat bé?').fill(text)
  await page.getByRole('button', { name: 'Publica-la al projecte' }).click()
  const card = page.getByRole('article').filter({ hasText: text })
  await card.getByRole('button', { name: 'Penja-la a l\'arbre' }).click()
  await expect(card).toContainText('Penjada a l\'arbre')
  await card.getByRole('button', { name: 'Retira-la' }).click()
  await page.getByRole('dialog', { name: 'Vols retirar aquesta carta?' }).getByRole('button', { name: 'Retira-la' }).click()
  await expect(card).toHaveCount(0)
})

test('a private note never travels in clear, opens by itself with the password and closes on signing out; a new password needs the code', async ({ page, browser }) => {
  const text = `Avui he sabut dir que no ${randomUUID().slice(0, 4)}`
  const { page: ana, email, id } = await newcomer(page, browser, 'Anna E2E')
  const sent: string[] = []
  ana.on('request', (request) => { sent.push(`${request.url()} ${request.postData() ?? ''}`) })

  await open(ana, '/well-done')
  await ana.getByRole('button', { name: 'Escriu-ne una' }).first().click()
  const form = ana.getByRole('dialog', { name: 'Una cosa ben feta' })
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await form.getByLabel('La teva contrasenya').fill('no-és-aquesta')
  await form.getByRole('button', { name: 'Crea la clau' }).click()
  await expect(form.getByRole('alert')).toBeVisible()
  await form.getByLabel('La teva contrasenya').fill(PASSWORD)
  await form.getByRole('button', { name: 'Crea la clau' }).click()
  const code = (await form.locator('[data-recovery-code]').textContent())!.trim()
  await form.getByLabel('L\'he desat en un lloc segur').check()
  await form.getByRole('button', { name: 'Continua' }).click()
  await form.getByLabel('Què ha anat bé?').fill(text)
  await form.getByRole('button', { name: 'Desa la nota' }).click()
  await expect(ana.getByText('Nota desada, xifrada')).toBeVisible()
  const saved = await (await ana.request.get('/api/v1/me/private-notes')).text()
  expect(saved).toContain('ciphertext')
  for (const seen of [...sent, saved]) for (const secret of [text, code, code.replaceAll('-', '')]) expect(seen).not.toContain(secret)

  // Tied until asked, also after the page is loaded again, with no password.
  await open(ana, '/well-done')
  await expect(ana.getByText(text)).toHaveCount(0)
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(ana.getByText(text)).toBeVisible()
  expect(await ana.content()).not.toContain(code)

  // On my own tree too, but the team never hears of it.
  await open(ana, '/today')
  await expect(ana.getByRole('button', { name: /^Privada, només tu/ })).toBeAttached()
  expect(await (await page.request.get(`/api/v1/users/${id}/well-done`)).json()).toEqual([])

  // Signing out takes the key away; a browser without it asks for the password.
  const isKeyKept = () => ana.evaluate(async () => {
    const names = (await indexedDB.databases()).map(({ name }) => name!)
    const counts = await Promise.all(names.map(name => new Promise<number>((resolve) => {
      const request = indexedDB.open(name)
      request.onsuccess = () => {
        const db = request.result, stores = [...db.objectStoreNames]
        if (!stores.length) { db.close(); resolve(0); return }
        const count = db.transaction(stores[0]!).objectStore(stores[0]!).count()
        count.onsuccess = () => { db.close(); resolve(count.result) }
      }
    })))
    return counts.some(Boolean)
  })
  expect(await isKeyKept()).toBe(true)
  const leave = ana.getByRole('button', { name: 'Tanca la sessió' }).filter({ visible: true })
  if (!await leave.count()) await ana.getByRole('button', { name: /^Més/ }).click()
  await leave.first().click()
  await expect(ana).toHaveURL(/\/login/)
  expect(await isKeyKept()).toBe(false)

  // A new password: the notes stay closed until the code opens them, and a wrong code changes nothing.
  const { token } = await (await page.request.post(`/api/v1/users/${id}/password-reset-link`)).json() as { token: string }
  await open(ana, `/reset/${token}`)
  await expect(ana.getByText('codi de recuperació')).toBeVisible()
  const NEW = 'una-altra-contrasenya'
  await ana.getByLabel('Contrasenya nova').fill(NEW)
  await ana.getByLabel('Repeteix-la').fill(NEW)
  await ana.getByRole('button', { name: 'Desa i entra' }).click()
  await expect(ana).toHaveURL(/\/login/)
  await signIn(ana, email, NEW)
  await open(ana, '/well-done')
  await expect(ana.getByText('Les teves notes privades estan tancades')).toBeVisible()
  await ana.getByRole('button', { name: 'He canviat la contrasenya' }).click()
  await ana.getByLabel('Codi de recuperació o contrasenya antiga').fill('AAAA-BBBB')
  await ana.getByLabel('Contrasenya d\'ara').fill(NEW)
  await ana.getByRole('button', { name: 'Obre-les i actualitza-les' }).click()
  await expect(ana.getByText(/^No s'obren amb això/)).toBeVisible()
  await ana.getByLabel('Codi de recuperació o contrasenya antiga').fill(code.toLowerCase())
  await ana.getByRole('button', { name: 'Obre-les i actualitza-les' }).click()
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(ana.getByText(text)).toBeVisible()
  await ana.context().close()
})

test('Today shows one from a while ago, and on Fridays the week, until it is closed', async ({ page }) => {
  const day = await (await page.request.get('/api/v1/today')).json()
  expect(day.wellDone.daily.card.body).toBeTruthy()
  await open(page, '/today')
  await expect(page.getByRole('region', { name: 'Una cosa ben feta, d\'abans' })).toContainText(day.wellDone.daily.card.body)
  await noSideScroll(page)

  // Whatever day it is, the browser is told that it is Friday; closing it is the real thing.
  const [waiting] = await (await page.request.get('/api/v1/well-done?box=pending')).json()
  let isClosed = false
  await page.route('**/api/v1/today', async (route) => {
    const answer = await (await route.fetch()).json()
    await route.fulfill({ json: { ...answer, wellDone: { ...answer.wellDone, week: isClosed ? null : { cards: [waiting] } } } })
  })
  await page.route('**/api/v1/well-done/week/close', async (route) => { isClosed = true; await route.continue() })
  await open(page, '/tasks')
  await go(page, '/today')
  const week = page.getByRole('region', { name: 'Coses ben fetes d\'aquesta setmana' })
  await expect(week).toContainText(waiting.body)
  await week.getByRole('button', { name: 'Escriu-ne una per a tu' }).click()
  await expect(page.getByRole('radio', { name: 'Per a mi' })).toBeChecked()
  await page.keyboard.press('Escape')
  await week.getByRole('button', { name: 'Tanca el repàs d\'aquesta setmana' }).click()
  await expect(week).toHaveCount(0)
  await expect(page.locator('#h-daily')).toBeFocused()
})

test('Settings hides it from Today, and the section stays', async ({ page }) => {
  await open(page, '/settings?tab=time')
  const shows = page.getByRole('switch', { name: 'Mostra les coses ben fetes a Avui' })
  await shows.uncheck()
  await expect(page.getByText('ja no es mostren a Avui')).toBeVisible()
  try {
    await open(page, '/today')
    await expect(page.getByRole('region', { name: 'Una cosa ben feta, d\'abans' })).toHaveCount(0)
    await page.keyboard.press('g')
    await page.keyboard.press('b')
    await expect(page).toHaveURL(/\/well-done/)
  }
  finally { await page.request.patch('/api/v1/me/preferences', { data: { showWellDone: true } }) }
})
