// A19 keyboard walk for a client user (portal-client OR-6): approve a version, open a request, attach a file —
// keyboard only, with visible focus. Runs at desktop width and 375 px. Choosing the file itself goes through the OS
// dialog, which Playwright replaces with setInputFiles; reaching the field and sending it are keyboard.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const creds = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { client: { email: string, password: string }, projectId: string, approveId: string }

async function tabTo(page: Page, match: (el: { tag: string, type: string | null, text: string }) => boolean, max = 150) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null
      return { tag: a?.tagName ?? '', type: a?.getAttribute('type') ?? null, text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim() }
    })
    if (match(el)) return
  }
  throw new Error('focus target not reached with Tab')
}
async function expectVisibleFocus(page: Page) {
  const shown = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  })
  expect(shown, 'focused element has a visible focus indicator').toBe(true)
}
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

test('client, keyboard only: approve a version, open a request, attach a file', async ({ page }) => {
  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await tabTo(page, el => el.tag === 'INPUT')
  await page.keyboard.type(creds.client.email)
  await page.keyboard.press('Tab')
  await page.keyboard.type(creds.client.password)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/portal/)

  await page.goto(`/portal/projects/${creds.projectId}/files/${creds.approveId}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  // A second run over the same seeded data finds it approved already: then there is nothing to press.
  if (await page.getByRole('button', { name: /^Aprova la v/ }).isVisible()) {
    await tabTo(page, el => el.text.startsWith('Aprova la v'))
    await expectVisibleFocus(page)
    await page.keyboard.press('Enter')
  }
  await expect(page.getByRole('heading', { name: /^Has aprovat/ })).toBeVisible()

  // From the project's home, «Escriu-nos» opens the form of a new message.
  await page.goto(`/portal/projects/${creds.projectId}`)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await tabTo(page, el => el.text === 'Escriu-nos')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/conversations/)
  await tabTo(page, el => el.tag === 'INPUT' && el.type === 'radio')
  await page.keyboard.press('ArrowRight') // radio group: question → change
  await tabTo(page, el => el.tag === 'INPUT' && el.type !== 'radio')
  await page.keyboard.type('Canviar el color del botó')
  await page.keyboard.press('Tab')
  await page.keyboard.type('El blau es veu poc.')
  await tabTo(page, el => el.text === 'Envia la sol·licitud', 10)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/portal\/requests\//)
  await expect(page.getByRole('heading', { name: 'Canviar el color del botó' })).toBeVisible()
  await hydrated(page)

  // Attach a file to the new request: the field is reachable by keyboard and the upload is sent by keyboard.
  await tabTo(page, el => el.tag === 'INPUT' && el.type === 'file')
  await expectVisibleFocus(page)
  await page.locator('input[type=file]').setInputFiles({ name: 'captura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% kb\n') })
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: 'captura.pdf' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})
