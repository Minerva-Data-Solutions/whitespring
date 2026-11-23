// capacity OR-3/OR-4/OR-6: Planificació → «Capacitat» (states in words, a person's week day by day) and Configuració →
// Temps (one's own absence; the admin's holidays), and the view with the keyboard only. Desktop and 375 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

test('the capacity view: states in words, and a person\'s week day by day', async ({ page }) => {
  await page.goto('/planning')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await page.getByRole('button', { name: 'Capacitat', exact: true }).click()
  await expect(page).toHaveURL(/view=capacity/)
  const table = page.getByRole('table', { name: 'Capacitat de l\'equip' })
  await expect(table).toBeVisible()
  const mia = page.getByRole('button', { name: /^Mia E2E, Setmana del / })
  await expect(mia).toHaveCount(6)
  // Next week Mia is away two days: fewer hours available than a full week (38 h with her short Friday).
  await expect(mia.nth(1)).toHaveAccessibleName(/\/ 22 h 00 min$/)
  await mia.nth(1).click()
  await expect(page.getByRole('heading', { name: /^Mia E2E · Setmana del / })).toBeFocused()
  // Whole days away say so; the other days say what is left.
  const week = page.getByRole('region', { name: /^Mia E2E · Setmana del / })
  await expect(week.getByText('No disponible', { exact: true })).toHaveCount(2)
  await expect(week.getByText('8 h 00 min disponibles').first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

test('settings: one\'s own absence with a private note, and the admin\'s holidays', async ({ page }) => {
  const run = test.info().project.name
  await page.goto('/settings?tab=time')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const absences = page.getByRole('region', { name: 'Quan no hi soc' })
  const day = run.endsWith('-mobile') ? '2027-03-10' : '2027-03-03'
  await absences.getByLabel('Des del').fill(day)
  await absences.getByLabel('Fins al').fill(day)
  await absences.getByLabel('Nota (opcional)').fill(`Metge ${run}`)
  await absences.getByRole('button', { name: 'Afegeix' }).click()
  await expect(absences).toContainText(`Metge ${run}`)
  const holidays = page.getByRole('region', { name: 'Festius de l\'empresa' })
  await expect(holidays).toContainText('Festa major')
  // The admin picks Mia: her schedule's form shows the hours of the row it would replace (6 h on Fridays), and choosing a
  // date without a row of its own keeps what was typed.
  await page.getByLabel('Persona').selectOption({ label: 'Mia E2E' })
  const schedule = page.getByRole('region', { name: 'Jornada de Mia E2E' })
  const friday = schedule.getByRole('textbox', { name: /^Hores el dv/ })
  await expect(friday).toHaveValue('6')
  await friday.fill('5')
  await schedule.getByLabel('Des del').fill('2027-06-07')
  await expect(friday).toHaveValue('5')
  await schedule.getByLabel('Des del').fill('2026-01-01')
  await expect(friday).toHaveValue('6')
})

// OR-6 (A19): to a cell with the keyboard, open it, and the focus lands on the week's heading.
test('keyboard only: switch to «Capacitat» and open a week', async ({ page }) => {
  await page.goto('/planning')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  const focused = () => page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? (document.activeElement as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim())
  for (let i = 0; i < 80 && (await focused()) !== 'Capacitat'; i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/view=capacity/)
  for (let i = 0; i < 80 && !(await focused()).startsWith('Mia E2E, Setmana del'); i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: /^Mia E2E · Setmana del / })).toBeFocused()
})
