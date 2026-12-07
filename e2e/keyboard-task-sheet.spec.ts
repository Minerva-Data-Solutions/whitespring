// block-editor OR-2: the task sheet, keyboard only. A task title is a link that opens the sheet at `?task=<id>`;
// the focus goes into it, Esc closes it and gives the focus back to the link; «back» closes it too; a shared link
// opens it straight away. Runs at desktop width and 375 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
async function tabToLink(page: Page, name: string, max = 250) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate(n => document.activeElement?.tagName === 'A' && document.activeElement.textContent?.trim() === n, name)) return
  }
  throw new Error(`link «${name}» not reached with Tab`)
}

async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const st = getComputedStyle(document.activeElement as HTMLElement)
    return (st.outlineStyle !== 'none' && Number.parseFloat(st.outlineWidth) > 0) || st.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}

test('task sheet: open from Tasks with the keyboard, Esc and «back» close it, a shared link opens it', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  await open(page, '/tasks')
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  // The list is one Tab stop (keyboard-first OR-4): only the first (or active) row's links are reached with Tab.
  await page.getByRole('searchbox').fill('Maqueta de la portada')
  await expect(page.getByRole('link', { name: 'Maqueta de la portada', exact: true })).toBeVisible()
  await tabToLink(page, 'Maqueta de la portada')
  await page.keyboard.press('Enter')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(/\?(.*&)?task=/)
  await expect(page.locator('#task-sheet-heading')).toBeFocused()
  await expect(sheet.getByLabel('Títol')).toHaveValue('Maqueta de la portada')
  await expect(sheet.getByRole('heading', { name: 'Temps' })).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(sheet).toHaveJSProperty('open', false)
  await expect(page).not.toHaveURL(/task=/)
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Maqueta de la portada')

  // «Back» closes it as well.
  await page.keyboard.press('Enter')
  await expect(sheet).toHaveJSProperty('open', true)
  await page.goBack()
  await expect(sheet).toHaveJSProperty('open', false)

  // A shared link opens it straight away; closing keeps you on the page.
  const href = await page.getByRole('link', { name: 'Maqueta de la portada', exact: true }).getAttribute('href')
  await open(page, href!)
  await expect(sheet).toHaveJSProperty('open', true)
  await sheet.getByRole('button', { name: 'Tanca la tasca' }).click()
  await expect(sheet).toHaveJSProperty('open', false)
  await expect(page).toHaveURL(/\/tasks$/)
})

// block-editor OR-3: every block of the «/» menu survives a round trip, opening without editing saves nothing, and a
// block inserted with the keyboard is saved as Markdown.
test('block editor: Markdown round trip, «/» menu and Alt+Shift+↑ with the keyboard', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  await open(page, '/tasks')
  const api = (path: string, init?: { method: string, body: unknown }) => page.evaluate(async ({ path, init }) => {
    const r = await fetch(path, init ? { method: init.method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body) } : undefined)
    return r.json()
  }, { path, init })
  const [task] = await api('/api/v1/tasks?q=Textos%20legals') as { id: string }[]
  const source = [
    '# Títol', '## Subtítol', '### Petit', 'Paràgraf amb **negreta**, _cursiva_, ~~ratllat~~ i [enllaç](https://example.com).',
    '- un\n- dos', '1. primer\n2. segon', '- [ ] pendent\n- [x] fet', '> cita', '```\ncodi\n```', '---',
    '| a | b |\n| - | - |\n| 1 | 2 |',
  ].join('\n\n')
  const before = await api(`/api/v1/tasks/${task!.id}`) as { version: number }
  const saved = await api(`/api/v1/tasks/${task!.id}`, { method: 'PATCH', body: { version: before.version, description: source } }) as { version: number }

  await open(page, `/tasks?task=${task!.id}`)
  const doc = sheet.locator('.be-doc')
  await expect(doc.locator('h1')).toHaveText('Títol')
  for (const sel of ['h2', 'h3', 'strong', 'em', 'del, s', 'a[href="https://example.com"]', 'ul li', 'ol li', 'li[data-item-type="task"][data-checked="true"]', 'blockquote', 'pre', 'hr', 'table'])
    await expect(doc.locator(sel).first(), sel).toBeAttached()
  // Opening and leaving without a change saves nothing.
  await doc.focus()
  await page.keyboard.press('Escape')
  await expect(sheet.getByRole('button', { name: 'Opcions del bloc' })).toBeFocused()
  await page.keyboard.press('Tab')
  expect(((await api(`/api/v1/tasks/${task!.id}`)) as { version: number }).version).toBe(saved.version)

  // «/» menu with the keyboard: a quote at the start, moved up to the top, saved with Ctrl+S.
  await doc.locator('h1').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/cit')
  await expect(doc).toHaveAttribute('aria-activedescendant', /.+/)
  await expect(sheet.getByRole('option', { name: 'Cita', selected: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Nota inicial')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(sheet.locator('.be-wrap [role="status"]')).toHaveText(/Bloc mogut amunt\. És el 1 de \d+\./)
  await page.keyboard.press('ControlOrMeta+s')
  await expect.poll(async () => ((await api(`/api/v1/tasks/${task!.id}`)) as { description: string }).description).toMatch(/^> Nota inicial\n\n# Títol\n/)
  const after = await api(`/api/v1/tasks/${task!.id}`) as { description: string, descriptionHtml: string }
  for (const part of ['- [ ] pendent', '- [x] fet', '~~ratllat~~', '| a | b |', '1. primer', '---']) expect(after.description).toContain(part)
  expect(after.descriptionHtml).toContain('type="checkbox" checked disabled')

  // «/ Ask an agent» with the keyboard: the dialog takes the focus, the request is sent, the focus comes back.
  await doc.locator('h1').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('/agent')
  await expect(sheet.getByRole('option', { name: 'Demana a un agent', selected: true })).toBeVisible()
  await page.keyboard.press('Enter')
  const ask = page.getByRole('dialog', { name: /Demana a un agent/ })
  await expect(ask.getByLabel('Agent')).toBeFocused()
  await expectVisibleFocus(page)
  await page.keyboard.press('Tab')
  await page.keyboard.type('Revisa els passos')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(ask.getByRole('button', { name: 'Envia' })).toBeFocused()
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(sheet.getByText(/Enviat a Ajudant E2E\./)).toBeVisible()
  await expect(doc).toBeFocused()
})

// block-editor OR-4: an agent's suggestion reviewed with the keyboard — accept one change, reject another — and saved.
test('a suggestion from an agent: review change by change with the keyboard, then saved', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  const title = `Guia d'estil ${test.info().project.name}`
  await open(page, '/tasks')
  const [task] = await page.evaluate(async q => (await fetch(`/api/v1/tasks?q=${encodeURIComponent(q)}`)).json(), title) as { id: string }[]
  await open(page, `/tasks?task=${task!.id}`)
  await expect(sheet.getByText('Ajudant E2E suggereix canvis a la descripció')).toBeVisible()
  await expect(sheet.getByText('He afegit la tipografia')).toBeVisible()
  await sheet.getByRole('button', { name: 'Revisa: Ajudant E2E' }).focus()
  await page.keyboard.press('Enter')
  const changes = sheet.getByRole('region', { name: 'Canvis suggerits' })
  await expect(changes.getByRole('listitem')).not.toHaveCount(0)
  const n = await changes.getByRole('listitem').count()
  // Accept the first change, reject every other one, all with the keyboard.
  await changes.getByRole('button', { name: 'Accepta el canvi 1' }).focus()
  await page.keyboard.press('Enter')
  for (let i = 2; i <= n; i++) {
    await changes.getByRole('button', { name: `Rebutja el canvi ${i}` }).focus()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByText('Descripció desada amb els canvis acceptats.')).toBeVisible()
  const saved = await page.evaluate(async id => (await fetch(`/api/v1/tasks/${id}`)).json(), task!.id) as { description: string, openSuggestions: number }
  expect(saved.openSuggestions).toBe(0)
  expect(saved.description).toContain('tipografia') // the accepted change
  expect(saved.description).toContain('- Gris') // a rejected removal keeps the text
})

// ui-review tasques ronda 1: a description that cannot be saved is never lost. Every PATCH fails here (nothing reaches
// the server): the draft stays in the editor with the focus, «Torna-ho a provar» / «Descarta els canvis» are offered,
// and closing asks first. An estimate that is not a duration is said in the field, not dropped.
test('task sheet: a failed save keeps the description, closing asks, a wrong estimate is said', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  await page.route('**/api/v1/tasks/*', route => (route.request().method() === 'PATCH' ? route.abort('internetdisconnected') : route.continue()))
  await open(page, '/tasks')
  const [task] = await page.evaluate(async () => (await fetch('/api/v1/tasks?q=Maqueta%20de%20la%20portada')).json()) as { id: string }[]
  await open(page, `/tasks?task=${task!.id}`)
  await expect(page.locator('#task-sheet-heading')).toBeFocused()
  await expect(sheet.getByLabel('Títol')).toHaveValue('Maqueta de la portada')

  // No description yet: one line that opens the editor with the focus in it.
  const doc = sheet.locator('.be-doc')
  await expect(doc).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Afegeix una descripció' }).click()
  await expect(doc).toBeFocused()
  await page.keyboard.type('Esborrany que no es pot perdre')
  await page.keyboard.press('ControlOrMeta+s')
  const problem = sheet.getByRole('alert').filter({ hasText: "No s'ha pogut desar la descripció" })
  await expect(problem).toBeVisible()
  await expect(problem.getByRole('button', { name: 'Torna-ho a provar' })).toBeVisible()
  await expect(problem.getByRole('button', { name: 'Descarta els canvis' })).toBeVisible()
  await expect(doc).toBeFocused()

  // Closing asks; «Cancel·la» stays on the task with the text and the focus in the editor.
  await sheet.getByRole('button', { name: 'Tanca la tasca' }).click()
  const ask = page.getByRole('dialog', { name: "La descripció no s'ha desat" })
  await expect(ask).toBeVisible()
  await ask.getByRole('button', { name: 'Cancel·la' }).click()
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(page).toHaveURL(/task=/)
  await expect(doc).toContainText('Esborrany que no es pot perdre')
  await expect(doc).toBeFocused()

  // The estimate is in hours; something that is not a duration is said and not saved.
  await sheet.getByText('Més propietats').click()
  const estimate = sheet.getByLabel('Estimació (hores)')
  await estimate.fill('molt')
  await estimate.press('Enter')
  await expect(estimate).toHaveAttribute('aria-invalid', 'true')
  await expect(sheet.getByText('No és una durada.', { exact: false })).toBeVisible()

  // Discarding on close lets it go.
  await sheet.getByRole('button', { name: 'Tanca la tasca' }).click()
  await page.getByRole('dialog', { name: "La descripció no s'ha desat" }).getByRole('button', { name: 'Descarta els canvis' }).click()
  await expect(sheet).toHaveJSProperty('open', false)
  await expect(page).not.toHaveURL(/task=/)
})

// ui-review tasques ronda 3: someone else changed the description while it was being edited. Nothing reaches the server
// (every write is intercepted; «someone else» is a changed copy of the task). The conflict waits for a decision: leaving
// the editor, closing, J and «back» save nothing (the last three ask); their version can be read; «Desa la meva
// igualment» saves on top of their version, explicitly.
test('task sheet: a description changed by someone else meanwhile waits for a decision', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  await open(page, '/tasks')
  const [task] = await page.evaluate(async () => (await fetch('/api/v1/tasks?q=Maqueta%20de%20la%20portada')).json()) as { id: string }[]
  const real = await page.evaluate(async id => (await fetch(`/api/v1/tasks/${id}`)).json(), task!.id) as Record<string, unknown> & { version: number }
  let server: (Record<string, unknown> & { version: number }) | null = null // the task once «someone else» wrote
  const patches: { version: number, description?: string | null }[] = []
  const stale = { status: 409, json: { error: true, statusCode: 409, statusMessage: 'stale', data: { code: 'stale' } } }
  await page.route(`**/api/v1/tasks/${task!.id}`, async (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as { version: number, description?: string | null }
      patches.push(body)
      if (!server) {
        server = { ...real, description: 'Text de la Mia', descriptionHtml: '<p>Text de la Mia</p>\n', version: real.version + 1 }
        return route.fulfill(stale)
      }
      if (body.version !== server.version) return route.fulfill(stale)
      server = { ...server, ...body, descriptionHtml: `<p>${body.description}</p>\n`, version: server.version + 1 }
      return route.fulfill({ json: server })
    }
    return server ? route.fulfill({ json: server }) : route.continue()
  })
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('link', { name: 'Maqueta de la portada', exact: true }).click()
  await expect(sheet).toHaveJSProperty('open', true)
  const url = page.url()

  await sheet.getByRole('button', { name: 'Afegeix una descripció' }).click()
  const doc = sheet.locator('.be-doc')
  await expect(doc).toBeFocused()
  await page.keyboard.type('El meu text')
  await page.keyboard.press('ControlOrMeta+s')
  await expect(sheet.getByRole('alert').filter({ hasText: "Algú ha canviat la descripció mentre l'editaves." })).toBeVisible()
  expect(patches).toHaveLength(1)

  // Leaving the editor saves nothing.
  await page.locator('#task-sheet-heading').focus()
  await page.waitForTimeout(500)
  expect(patches).toHaveLength(1)

  // Closing, J and «back» ask, and «Cancel·la» stays with the draft; nothing is saved.
  const ask = page.getByRole('dialog', { name: "La descripció no s'ha desat" })
  for (const leave of [
    () => sheet.getByRole('button', { name: 'Tanca la tasca' }).click(),
    async () => { await page.locator('#task-sheet-heading').focus(); await page.keyboard.press('j') },
    () => page.goBack(),
  ]) {
    await leave()
    await expect(ask).toContainText("Algú ha canviat la descripció mentre l'editaves")
    await ask.getByRole('button', { name: 'Cancel·la' }).click()
    await expect(sheet).toHaveJSProperty('open', true)
    await expect(page).toHaveURL(url)
    await expect(doc).toContainText('El meu text')
  }
  expect(patches).toHaveLength(1)

  // Their version, readable on the sheet.
  await sheet.getByText('Mostra la seva versió').click()
  await expect(sheet.getByRole('region', { name: 'La seva versió de la descripció' })).toContainText('Text de la Mia')

  // «Desa la meva igualment»: on top of their version, said in the write.
  await sheet.getByRole('button', { name: 'Desa la meva igualment' }).click()
  await expect(sheet.getByRole('button', { name: 'Desa la meva igualment' })).toHaveCount(0)
  expect(patches).toHaveLength(2)
  expect(patches[1]).toMatchObject({ version: real.version + 1, description: 'El meu text' })

  // Nothing pending: closing does not ask.
  await sheet.getByRole('button', { name: 'Tanca la tasca' }).click()
  await expect(sheet).toHaveJSProperty('open', false)
  expect(patches).toHaveLength(2)
})
