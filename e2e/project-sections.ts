// The project page's navigation (ui-review projectes ronda 1): six sections as tabs on a wide screen, with the views of
// the current section as a second row of tabs (Tasques: a small Llista / Tauler segment opening its toolbar row, still
// the next Tab stop); on a phone, one select («Secció») whose value is the view (`?tab=`).
import { expect, type Page } from '@playwright/test'

const sectionSelect = (page: Page) => page.getByRole('combobox', { name: 'Secció', exact: true })
const focused = (page: Page) => page.evaluate(() => ({
  role: document.activeElement?.getAttribute('role') ?? '',
  label: document.activeElement?.getAttribute('aria-label') ?? '',
  text: document.activeElement?.textContent?.trim() ?? '',
  list: document.activeElement?.closest('[role="tablist"]')?.getAttribute('aria-label') ?? '',
}))

/** One key on a tablist, then wait until the focused tab is the selected one (focus moves on the next tick). */
async function step(page: Page, key: string) {
  const before = (await focused(page)).text
  await page.keyboard.press(key)
  await expect.poll(async () => {
    const f = await focused(page)
    const selected = await page.evaluate(() => document.activeElement?.getAttribute('aria-selected'))
    return (key === 'Home' || f.text !== before) && selected === 'true'
  }).toBe(true)
}

/** `isVisible()` does not wait: until the project has loaded, neither the select nor the tabs are there yet. */
const navigationReady = (page: Page) =>
  expect(sectionSelect(page).or(page.getByRole('tablist', { name: 'Seccions del projecte' })).filter({ visible: true }).first()).toBeVisible()

/** Opens a view with the pointer: `section` and `view` are the visible names of the tabs (`view` when the section has several). */
export async function openSection(page: Page, key: string, section: string, view?: string) {
  await navigationReady(page)
  if (await sectionSelect(page).isVisible()) await sectionSelect(page).selectOption(key)
  else {
    await page.getByRole('tab', { name: new RegExp(`^${section}`) }).click()
    if (view) await page.getByRole('tab', { name: view, exact: true }).click()
  }
  await expect(page).toHaveURL(new RegExp(`[?&]tab=${key}(&|$)`))
}

/** The same with the keyboard only, from the top of the page: Tab to the section tabs (arrows), then to the view tabs. */
export async function keyboardToSection(page: Page, key: string, section: string, view?: string) {
  await navigationReady(page)
  if (await sectionSelect(page).isVisible()) {
    for (let i = 0; i < 80 && (await focused(page)).label !== 'Secció'; i++) await page.keyboard.press('Tab')
    await sectionSelect(page).selectOption(key) // a closed native select, focused: picked without the pointer
  }
  else {
    for (let i = 0; i < 80 && (await focused(page)).list !== 'Seccions del projecte'; i++) await page.keyboard.press('Tab')
    await step(page, 'Home')
    for (let i = 0; i < 8 && !(await focused(page)).text.startsWith(section); i++) await step(page, 'ArrowRight')
    if (view) {
      await page.keyboard.press('Tab')
      await step(page, 'Home')
      for (let i = 0; i < 8 && (await focused(page)).text !== view; i++) await step(page, 'ArrowRight')
    }
  }
  await expect(page).toHaveURL(new RegExp(`[?&]tab=${key}(&|$)`))
}
