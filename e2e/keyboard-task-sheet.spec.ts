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

test('task sheet: open from Tasks with the keyboard, Esc and «back» close it, a shared link opens it', async ({ page }) => {
  const sheet = page.locator('dialog.task-sheet')
  await open(page, '/tasks')
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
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
