// «Coses ben fetes» (well-done, v0.49.0): written, received, hung and read; private notes that never leave the browser
// in clear, their key and the recovery code; the card of the day and Friday's recap. At 1280 px and at 360 px.
import { randomInt, randomUUID } from 'node:crypto'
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
  // From an address of their own: signing in is limited per address.
  const address = `10.${[1, 2, 3].map(() => randomInt(1, 255)).join('.')}`
  const context = await browser.newContext({ baseURL, viewport, extraHTTPHeaders: { ...extraHTTPHeaders, 'x-forwarded-for': address }, locale, timezoneId, storageState: { cookies: [], origins: [] } })
  const page = await context.newPage()
  expect((await page.request.post('/api/v1/invitations/accept', { data: { token, name, password: PASSWORD } })).ok()).toBe(true)
  await signIn(page, email, PASSWORD)
  const { id } = await (await page.request.get('/api/v1/me')).json() as { id: string }
  return { page, email, id }
}
/** The same person in another browser: it shares neither the session nor what the first one keeps. */
async function anotherBrowser(browser: Browser, email: string) {
  const { baseURL, viewport, locale, timezoneId } = test.info().project.use
  const page = await (await browser.newContext({ baseURL, viewport, locale, timezoneId, extraHTTPHeaders: { 'x-forwarded-for': `10.${[1, 2, 3].map(() => randomInt(1, 255)).join('.')}` }, storageState: { cookies: [], origins: [] } })).newPage()
  await signIn(page, email, PASSWORD)
  return page
}
/** The first private note of someone, from the section: answers with its recovery code. */
async function firstNote(page: Page, text: string) {
  await open(page, '/well-done')
  await page.getByRole('button', { name: 'Escriu-ne una' }).first().click()
  const form = page.getByRole('dialog', { name: 'Una cosa ben feta' })
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await form.getByLabel('La teva contrasenya').fill(PASSWORD)
  await form.getByRole('button', { name: 'Crea la clau' }).click()
  const code = (await form.locator('[data-recovery-code]').textContent())!.trim()
  await form.getByLabel('L\'he desat en un lloc segur').check()
  await form.getByRole('button', { name: 'Continua' }).click()
  await form.getByLabel('Què ha anat bé?').fill(text)
  await form.getByRole('button', { name: 'Desa la nota' }).click()
  await expect(page.getByText('Nota desada, xifrada')).toBeVisible()
  return code
}
async function signOut(page: Page) {
  const leave = page.getByRole('button', { name: 'Tanca la sessió' }).filter({ visible: true })
  if (!await leave.count()) await page.getByRole('button', { name: /^Més/ }).click()
  await leave.first().click()
  await expect(page).toHaveURL(/\/login/)
}
/** Whether this browser still has a key in its storage. */
const isKeyKept = (page: Page) => page.evaluate(async () => {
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
/** What the server keeps of someone's private notes. */
async function sealedNotes(page: Page): Promise<{ version: number, ciphertext: string }[]> {
  const vault = await (await page.request.get('/api/v1/me/private-vault')).text()
  return vault && vault !== 'null' ? (await page.request.get(`/api/v1/me/private-notes?vaultId=${JSON.parse(vault).id}`)).json() : []
}
async function editNote(page: Page, text: string) {
  await page.getByRole('button', { name: 'Edita' }).click()
  const form = page.getByRole('dialog', { name: 'Edita la nota' })
  await form.getByLabel('Què ha anat bé?').fill(text)
  await form.getByRole('button', { name: 'Desa' }).click()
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
  // Nothing exists until the code is saved; a wrong password is asked again there, with the same code.
  expect(await (await ana.request.get('/api/v1/me/private-vault')).text()).toMatch(/^(null)?$/)
  const code = (await form.locator('[data-recovery-code]').textContent())!.trim()
  await form.getByLabel('L\'he desat en un lloc segur').check()
  await form.getByRole('button', { name: 'Continua' }).click()
  await expect(form.getByRole('alert')).toBeVisible()
  await expect(form.locator('[data-recovery-code]')).toHaveText(code)
  await form.getByLabel('La teva contrasenya').fill(PASSWORD)
  await form.getByRole('button', { name: 'Continua' }).click()
  await form.getByLabel('Què ha anat bé?').fill(text)
  await form.getByRole('button', { name: 'Desa la nota' }).click()
  await expect(ana.getByText('Nota desada, xifrada')).toBeVisible()
  const saved = JSON.stringify(await sealedNotes(ana))
  expect(saved).toContain('ciphertext')
  for (const seen of [...sent, saved]) for (const secret of [text, code, code.replaceAll('-', '')]) expect(seen).not.toContain(secret)

  // Tied until asked, also after the page is loaded again, with no password.
  await open(ana, '/well-done')
  await expect(ana.getByText(text)).toHaveCount(0)
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(ana.getByText(text)).toBeFocused()
  await ana.getByRole('button', { name: 'Torna-la a lligar' }).click()
  await expect(ana.getByRole('button', { name: 'Deslliga-la' })).toBeFocused()
  expect(await ana.content()).not.toContain(code)

  // On my own tree too, but the team never hears of it.
  await open(ana, '/today')
  await expect(ana.getByRole('button', { name: /^Privada, només tu/ })).toBeAttached()
  expect(await (await page.request.get(`/api/v1/users/${id}/well-done`)).json()).toEqual([])

  // Signing out takes the key away; a browser without it asks for the password.
  expect(await isKeyKept(ana)).toBe(true)
  await signOut(ana)
  expect(await isKeyKept(ana)).toBe(false)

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
  await expect(ana.getByLabel('Codi de recuperació o contrasenya antiga')).toHaveAttribute('type', 'password')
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

test('signing out in one tab closes the notes in the others, and who signs in next finds nothing of them', async ({ page, browser }) => {
  const text = `Només meva ${randomUUID().slice(0, 4)}`
  const { page: ana } = await newcomer(page, browser, 'Aina E2E')
  await firstNote(ana, text)
  const other = await ana.context().newPage()
  await open(other, '/well-done')
  await other.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(other.getByText(text)).toBeVisible()
  await signOut(ana)
  await expect(other.getByText(text)).toHaveCount(0)
  // Not only the notes: the whole page goes, with whatever else of theirs it showed.
  await expect(other).toHaveURL(/\/login/)
  expect(await isKeyKept(ana)).toBe(false)

  const guest = await newcomer(page, browser, 'Biel E2E')
  await guest.page.context().close()
  await signIn(ana, guest.email, PASSWORD)
  await open(ana, '/well-done')
  await ana.getByRole('button', { name: 'Privades' }).click()
  await expect(ana.getByText('Prepara les notes privades')).toBeVisible()
  await expect(ana.getByText(text)).toHaveCount(0)
  await ana.context().close()
})

test('a confirmation left open in one tab never acts on what changed in another', async ({ page, browser }) => {
  const { page: ana, email, id } = await newcomer(page, browser, 'Carme E2E')
  const code = await firstNote(ana, 'Primera versió')
  const other = await ana.context().newPage()
  await open(other, '/well-done')
  await other.getByRole('button', { name: 'Elimina' }).click()
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await editNote(ana, 'Segona versió')
  await expect(ana.getByText('Segona versió')).toBeVisible()
  await other.getByRole('dialog', { name: 'Vols esborrar aquesta nota?' }).getByRole('button', { name: 'Elimina' }).click()
  await expect(other.getByText(/^Algú ho ha canviat mentrestant/)).toBeVisible()
  expect(await sealedNotes(ana)).toMatchObject([{ version: 2 }])

  // A new password closes them in both. One tab is about to start again; the other one gets them back with the code.
  const { token } = await (await page.request.post(`/api/v1/users/${id}/password-reset-link`)).json() as { token: string }
  const NEW = 'una-altra-contrasenya'
  await open(ana, `/reset/${token}`)
  await ana.getByLabel('Contrasenya nova').fill(NEW)
  await ana.getByLabel('Repeteix-la').fill(NEW)
  await ana.getByRole('button', { name: 'Desa i entra' }).click()
  await expect(ana).toHaveURL(/\/login/)
  // Before anyone signs in again: the session ended, and with it what the other tab showed and the key.
  await expect(other).toHaveURL(/\/login/)
  expect(await isKeyKept(ana)).toBe(false)
  await signIn(ana, email, NEW)
  for (const tab of [ana, other]) {
    await open(tab, '/well-done')
    await tab.getByRole('button', { name: 'He canviat la contrasenya' }).click()
    await tab.getByLabel('Contrasenya d\'ara').fill(NEW)
  }
  await other.getByRole('button', { name: 'No tinc cap de les dues coses' }).click()
  const sure = other.getByRole('dialog', { name: 'Vols començar de nou?' }).getByRole('button', { name: 'Esborra-les i comença de nou' })
  await expect(sure).toBeVisible()
  await ana.getByLabel('Codi de recuperació o contrasenya antiga').fill(code)
  await ana.getByRole('button', { name: 'Obre-les i actualitza-les' }).click()
  await expect(ana.getByRole('button', { name: 'Deslliga-la' })).toBeVisible()
  await sure.click()
  await expect(other.getByText(/^Algú ho ha canviat mentrestant/)).toBeVisible()
  expect(await sealedNotes(ana)).toHaveLength(1)
  await ana.context().close()
})

test('starting again deletes them once it is confirmed with the password', async ({ page, browser }) => {
  const { page: ana, id, email } = await newcomer(page, browser, 'Clara E2E')
  await firstNote(ana, 'La primera')
  const { token } = await (await page.request.post(`/api/v1/users/${id}/password-reset-link`)).json() as { token: string }
  const NEW = 'una-altra-contrasenya'
  expect((await ana.request.post('/api/v1/password-resets/complete', { data: { token, password: NEW } })).ok()).toBe(true)
  await ana.context().clearCookies()
  await signIn(ana, email, NEW)
  await open(ana, '/well-done')
  await ana.getByRole('button', { name: 'He canviat la contrasenya' }).click()
  await ana.getByRole('button', { name: 'No tinc cap de les dues coses' }).click()
  await expect(ana.getByText('Per esborrar-les, escriu aquí la contrasenya d\'ara.')).toBeVisible()
  await ana.getByLabel('Contrasenya d\'ara').fill(NEW)
  await ana.getByRole('button', { name: 'No tinc cap de les dues coses' }).click()
  await ana.getByRole('dialog', { name: 'Vols començar de nou?' }).getByRole('button', { name: 'Esborra-les i comença de nou' }).click()
  await ana.getByRole('button', { name: 'Privades' }).click()
  await expect(ana.getByText('Prepara les notes privades')).toBeVisible()
  expect(await sealedNotes(ana)).toEqual([])
  await ana.context().close()
})

test('a sign-out the server refuses says so, closes the notes and leaves nobody thinking they left', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Berta E2E')
  await firstNote(ana, 'La primera')
  await ana.route('**/api/auth/sign-out', route => route.fulfill({ status: 503, body: '{}' }))
  const leave = ana.getByRole('button', { name: 'Tanca la sessió' }).filter({ visible: true })
  if (!await leave.count()) await ana.getByRole('button', { name: /^Més/ }).click()
  await leave.first().click()
  await expect(ana.getByText('No s\'ha pogut tancar la sessió')).toBeVisible()
  await expect(ana).toHaveURL(/\/well-done/)
  expect(await isKeyKept(ana)).toBe(false)
  await ana.unroute('**/api/auth/sign-out')
  await open(ana, '/well-done')
  await signOut(ana)
  await ana.context().close()
})

test('a note edited in two tabs shows its last version, and one deleted leaves the editor of the other', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Emma E2E')
  await firstNote(ana, 'Versió u')
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  // The first tab saves, and its answer takes so long that the other one has already changed it again.
  let answer = () => {}
  const isAnswered = new Promise<void>((resolve) => { answer = resolve })
  await ana.route('**/api/v1/me/private-notes/*', async (route) => { const response = await route.fetch(); await isAnswered; await route.fulfill({ response }) }, { times: 1 })
  await editNote(ana, 'Versió dos')
  await expect.poll(async () => (await sealedNotes(ana))[0]!.version).toBe(2)
  const other = await ana.context().newPage()
  await open(other, '/well-done')
  await other.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(other.getByText('Versió dos')).toBeVisible()
  await editNote(other, 'Versió tres')
  await expect(ana.getByText('Versió tres')).toBeAttached()
  answer()
  await expect(ana.getByRole('dialog', { name: 'Edita la nota' })).toBeHidden()
  await expect(ana.getByText('Versió tres')).toBeVisible()
  await expect(ana.getByText('Versió dos')).toHaveCount(0)

  await ana.getByRole('button', { name: 'Edita' }).click()
  await other.getByRole('button', { name: 'Elimina' }).click()
  await other.getByRole('dialog', { name: 'Vols esborrar aquesta nota?' }).getByRole('button', { name: 'Elimina' }).click()
  await expect(ana.getByRole('dialog', { name: 'Edita la nota' })).toBeHidden()
  await expect(ana.getByText('Aquesta nota s\'ha esborrat en un altre lloc.')).toBeVisible()
  await expect(ana.getByText('Versió tres')).toHaveCount(0)
  await ana.context().close()
})

test('starting again in another browser while the notes are being read opens the new ones, never the old key with them', async ({ page, browser }) => {
  const { page: ana, email } = await newcomer(page, browser, 'Fina E2E'), elsewhere = await anotherBrowser(browser, email)
  await firstNote(ana, 'D\'abans')
  await ana.route(/\/me\/private-notes\?/, async (route) => {
    const known = await (await ana.request.get('/api/v1/me/private-vault')).json()
    expect((await ana.request.post('/api/v1/me/private-vault/restart', { data: { password: PASSWORD, known: { id: known.id, changedAt: known.changedAt } } })).ok()).toBe(true)
    await firstNote(elsewhere, 'De després')
    await route.continue()
  }, { times: 1 })
  await open(ana, '/well-done')
  await expect(ana.getByText('Les teves notes privades estan tancades')).toBeVisible({ timeout: 20_000 })
  await ana.getByLabel('La teva contrasenya').first().fill(PASSWORD)
  await ana.getByRole('button', { name: 'Obre-les' }).click()
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(ana.getByText('De després')).toBeVisible()
  await elsewhere.context().close()
  await ana.context().close()
})

test('a session ended from another browser leaves nothing readable on a screen left open', async ({ page, browser }) => {
  const text = `Només meva ${randomUUID().slice(0, 4)}`
  const { page: ana, id } = await newcomer(page, browser, 'Gal·la E2E')
  await firstNote(ana, text)
  await ana.getByRole('button', { name: 'Deslliga-la' }).click()
  await expect(ana.getByText(text)).toBeVisible()
  const { token } = await (await page.request.post(`/api/v1/users/${id}/password-reset-link`)).json() as { token: string }
  expect((await page.request.post('/api/v1/password-resets/complete', { data: { token, password: 'una-altra-contrasenya' } })).ok()).toBe(true)
  // Whatever the page asks next: here, the cards it has written.
  await ana.getByRole('button', { name: 'Escrites per tu' }).click()
  await expect(ana.getByText(text)).toHaveCount(0)
  expect(await isKeyKept(ana)).toBe(false)
  await ana.context().close()
})

test('a slow answer never closes the next text, nor shows a code nobody waits for any more', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Irene E2E')
  // How many times the password has been tried against the locked key: what the cancelled code was waiting for.
  await ana.addInitScript(() => {
    const counted = window as unknown as { opened: number }, decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
    counted.opened = 0
    crypto.subtle.decrypt = async (...args) => { const clear = await decrypt(...args); counted.opened++; return clear }
  })
  const opened = () => ana.evaluate(() => (window as unknown as { opened: number }).opened)
  await firstNote(ana, 'La primera')
  let answer = () => {}
  const isAnswered = new Promise<void>((resolve) => { answer = resolve })
  await ana.route('**/api/v1/me/private-notes', async (route) => { const response = await route.fetch(); await isAnswered; await route.fulfill({ response }) }, { times: 1 })
  const write = ana.getByRole('button', { name: 'Escriu-ne una' }).first(), form = ana.getByRole('dialog', { name: 'Una cosa ben feta' }), text = form.getByLabel('Què ha anat bé?')
  await write.click()
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await text.fill('La segona')
  await form.getByRole('button', { name: 'Desa la nota' }).click()
  await ana.keyboard.press('Escape')
  await expect(form).toBeHidden()
  await write.click()
  await text.fill('Una altra de nova')
  answer()
  await expect(ana.getByText('Nota desada, xifrada').first()).toBeVisible()
  await expect(text).toHaveValue('Una altra de nova')
  await ana.keyboard.press('Escape')

  await ana.getByRole('button', { name: 'Privades' }).click()
  await ana.getByRole('button', { name: 'Codi de recuperació nou' }).click()
  const renewing = ana.getByRole('dialog', { name: 'Codi de recuperació nou' })
  await renewing.getByLabel('La teva contrasenya').fill(PASSWORD)
  const before = await opened()
  await renewing.getByRole('button', { name: 'Crea un codi nou' }).evaluate((button: HTMLButtonElement) => { button.click(); button.closest('dialog')!.close() })
  await expect.poll(opened).toBeGreaterThan(before)
  await ana.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))) // whatever it shows is on the page by now
  await expect(ana.locator('[data-recovery-code]')).toHaveCount(0)
  await ana.context().close()
})

test('with the keyboard, what is done with a card leaves the focus on it, or on the next one', async ({ page, browser }) => {
  const bru = await newcomer(page, browser, 'Jan E2E')
  for (const body of ['Primera', 'Segona', 'Tercera']) {
    const { id } = await (await page.request.post('/api/v1/well-done', { data: { body, recipientId: bru.id } })).json() as { id: string }
    expect((await bru.page.request.put(`/api/v1/well-done/${id}/place`, { data: { place: 'mine', placedAt: null, version: 1 } })).ok()).toBe(true)
  }
  await open(bru.page, '/well-done')
  const card = (text: string) => bru.page.getByRole('article').filter({ hasText: text })
  await card('Segona').getByRole('button', { name: 'Penja-la a l\'arbre' }).press('Enter')
  await expect(card('Segona')).toBeFocused()
  await card('Segona').getByRole('button', { name: 'Treu-la' }).press('Enter')
  await bru.page.getByRole('dialog').getByRole('button', { name: 'Treu-la' }).press('Enter')
  await expect(card('Segona')).toHaveCount(0)
  await expect(card('Primera')).toBeFocused()
  await bru.page.context().close()
})

test('the tree is drawn when something changes, not while nothing does', async ({ page }) => {
  await page.addInitScript(() => {
    const counted = window as unknown as { pictures: number }
    counted.pictures = 0
    const { drawElements, drawArrays } = WebGLRenderingContext.prototype
    WebGLRenderingContext.prototype.drawElements = function (...args) { counted.pictures++; return drawElements.apply(this, args) }
    WebGLRenderingContext.prototype.drawArrays = function (...args) { counted.pictures++; return drawArrays.apply(this, args) }
  })
  const pictures = () => page.evaluate(() => (window as unknown as { pictures: number }).pictures)
  await open(page, '/today')
  await expect.poll(pictures).toBeGreaterThan(0)
  const isStill = async () => { const before = await pictures(); await page.waitForTimeout(2500); return await pictures() - before }
  await expect.poll(isStill, { timeout: 20_000 }).toBe(0)
  // Held still in the middle of a turn, too.
  const box = (await page.locator('.hung-tree canvas').boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 6 })
  await expect.poll(isStill, { timeout: 20_000 }).toBe(0)
  await page.mouse.up()
})

test('leaving before saving the recovery code leaves neither the code nor the password behind', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Gemma E2E')
  await open(ana, '/well-done')
  const write = ana.getByRole('button', { name: 'Escriu-ne una' }).first(), form = ana.getByRole('dialog', { name: 'Una cosa ben feta' })
  await write.click()
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await form.getByLabel('La teva contrasenya').fill(PASSWORD)
  await form.getByRole('button', { name: 'Crea la clau' }).click()
  await expect(form.locator('[data-recovery-code]')).toBeVisible()
  await ana.keyboard.press('Escape')
  await expect(ana.locator('[data-recovery-code]')).toHaveCount(0)
  await write.click()
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await expect(form.getByLabel('La teva contrasenya')).toHaveValue('')
  await ana.context().close()
})

test('a browser that refuses to store anything still signs out', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Diana E2E')
  await ana.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('denied', 'SecurityError') } }) })
  await open(ana, '/tasks')
  await signOut(ana)
  expect((await ana.request.get('/api/v1/me')).status()).toBe(401)
  await ana.context().close()
})

test('what is written for oneself does not come along when the card becomes one to send', async ({ page, browser }) => {
  const { page: ana } = await newcomer(page, browser, 'Dolors E2E')
  await firstNote(ana, 'Una altra cosa')
  await ana.getByRole('button', { name: 'Escriu-ne una' }).first().click()
  const form = ana.getByRole('dialog', { name: 'Una cosa ben feta' }), text = form.getByLabel('Què ha anat bé?')
  await text.fill('Per a l\'equip')
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await expect(text).toHaveValue('Per a l\'equip')
  await text.fill('Això només m\'ho dic a mi')
  await form.getByRole('radio', { name: 'Per a un projecte' }).check()
  await expect(text).toHaveValue('Per a l\'equip')
  await form.getByRole('radio', { name: 'Per a mi' }).check()
  await expect(text).toHaveValue('Això només m\'ho dic a mi')
  await ana.context().close()
})

test('a notice opens its card wherever it is, and says so when it is gone', async ({ page, browser }) => {
  const bru = await newcomer(page, browser, 'Edu E2E')
  const send = async (body: string) => (await (await page.request.post('/api/v1/well-done', { data: { body, recipientId: bru.id } })).json()) as { id: string }
  const oldest = await send('La més antiga')
  for (let i = 0; i < 50; i++) await send(`Carta ${i}`)
  await open(bru.page, `/well-done?card=${oldest.id}`)
  const opened = bru.page.getByRole('dialog', { name: 'Coses ben fetes' })
  await expect(opened).toContainText('La més antiga')
  await expect(opened.getByRole('button', { name: 'Tanca' }).first()).toBeFocused()
  await bru.page.keyboard.press('Escape')
  // The last one on screen is withdrawn before asking for more: the list starts over and goes on from there.
  const [last] = (await (await bru.page.request.get('/api/v1/well-done?box=pending&limit=50')).json() as { id: string }[]).slice(-1)
  expect((await page.request.post(`/api/v1/well-done/${last!.id}/withdraw`, { data: { version: 1 } })).ok()).toBe(true)
  await bru.page.getByRole('button', { name: 'Mostra\'n més' }).click()
  await expect(bru.page.getByText('La llista ha canviat')).toBeVisible()
  await expect(bru.page.getByRole('article').filter({ hasText: 'La més antiga' })).toBeVisible()
  await page.request.post(`/api/v1/well-done/${oldest.id}/withdraw`, { data: { version: 1 } })
  await open(bru.page, `/well-done?card=${oldest.id}`)
  await expect(bru.page.getByText('Aquesta carta ja no hi és')).toBeVisible()
  await bru.page.context().close()
})

test('a card of mine opened from its link can be edited there', async ({ page, browser }) => {
  const bru = await newcomer(page, browser, 'Hug E2E')
  const { id } = await (await page.request.post('/api/v1/well-done', { data: { body: 'Amb una falta', recipientId: bru.id } })).json() as { id: string }
  await bru.page.context().close()
  await open(page, `/well-done?card=${id}`)
  await page.getByRole('dialog', { name: 'Coses ben fetes' }).getByRole('button', { name: 'Edita' }).click()
  const form = page.getByRole('dialog', { name: 'Edita' }).filter({ visible: true })
  await form.getByLabel('Què ha anat bé?').fill('Sense cap falta')
  await form.getByRole('button', { name: 'Desa' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Desat' }).first()).toBeVisible()
  expect(await (await page.request.get(`/api/v1/well-done/${id}`)).json()).toMatchObject({ body: 'Sense cap falta', version: 2 })
})

test('a browser that cannot draw the tree lists what hangs from it', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) { return kind === 'webgl' ? null : original.call(this, kind, ...rest) } as typeof HTMLCanvasElement.prototype.getContext
  })
  await open(page, '/today')
  await expect(page.getByText('fletxes per girar-lo')).toHaveCount(0)
  await page.getByRole('button', { name: /^Rebuda, De Mia/ }).first().click()
  await expect(page.getByRole('dialog', { name: 'Coses ben fetes' })).toContainText('Vas explicar al client')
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
