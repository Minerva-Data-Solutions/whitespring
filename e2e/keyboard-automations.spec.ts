// A19 keyboard walk for v0.9.0 (automatitzacions OR-7): create a rule from a template, dry-run it and enable it; add a
// webhook destination and read its secret — keyboard only, with visible focus. Runs at desktop width and at 375 px,
// each with its own names (both runs share the admin's data).
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { keyboardToSection } from './project-sections'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string }
interface Focused { tag: string, text: string, label: string, value: string, card: string }

async function tabTo(page: Page, match: (el: Focused) => boolean, max = 200) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null
      const field = a as HTMLInputElement | null
      const card = a?.closest('article')?.querySelector('h3')?.textContent?.trim() ?? ''
      return { tag: a?.tagName ?? '', text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(), label: field?.labels?.[0]?.textContent?.trim() ?? '', value: field?.value ?? '', card }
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
const ready = async (page: Page) => { await page.waitForLoadState('networkidle'); await expect(page.getByRole('button', { name: /Obre els avisos/ })).toBeVisible(); await hydrated(page) }
const noHorizontalScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test('keyboard only: a rule from a template, dry run and enable; a webhook destination and its secret', async ({ page }) => {
  const suffix = test.info().project.name.endsWith('mobile') ? '375' : 'escriptori'
  const name = `Teclat ${suffix}: bloquejades`

  // Project → Automatitzacions tab → «Nova regla».
  await page.goto(`/projects/${state.projectId}`)
  await ready(page)
  await keyboardToSection(page, 'automations', 'Automatitzacions')
  await expectVisibleFocus(page)
  await tabTo(page, el => el.text === 'Nova regla')
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')

  // Template by typing its first words on the closed select, then a name of our own, then save with Enter.
  await tabTo(page, el => el.tag === 'SELECT' && el.label.startsWith('Comença des d'))
  await expectVisibleFocus(page)
  await page.keyboard.type('Tasca bloquejada')
  await expect(page.getByLabel('Quan')).toHaveValue('task.status_changed')
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByLabel('Nom', { exact: true })).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Regla desada/)).toBeVisible()
  const card = page.locator('article', { has: page.getByRole('heading', { name }) })
  await expect(card.getByText('Desactivada')).toBeVisible()

  // Enable, then a dry run from «Més accions» — both from the rule's own card.
  await tabTo(page, el => el.text === 'Activa' && el.card === name, 40)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(card.getByText('Activa', { exact: true })).toBeVisible()
  await tabTo(page, el => el.text.startsWith('Més accions') && el.card === name, 200)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(card.getByRole('button', { name: 'Prova' })).toBeVisible()
  await tabTo(page, el => el.text === 'Prova' && el.card === name, 10)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(card.getByText(/Es compleix|No es compleix/)).toBeVisible()
  await noHorizontalScroll(page)

  // Settings → Webhooks: add a destination, the secret is shown once and dismissed.
  await page.goto('/settings?tab=webhooks')
  await ready(page)
  await tabTo(page, el => el.tag === 'INPUT' && el.label === 'Nom')
  await expectVisibleFocus(page)
  await page.keyboard.type(`Webhook ${suffix}`)
  await page.keyboard.press('Tab')
  await page.keyboard.type(`https://8.8.8.8/e2e-${suffix}`)
  await page.keyboard.press('Enter')
  const secret = page.getByLabel('Secret', { exact: true })
  await expect(secret).toHaveValue(/^whsec_/)
  await tabTo(page, el => el.text === 'Ja l\'he desat', 60) // the secret card sits above the form: Tab wraps through the header and menus
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(secret).toHaveCount(0)
  await expect(page.getByRole('heading', { name: `Webhook ${suffix}` })).toBeVisible()
  await noHorizontalScroll(page)
})
