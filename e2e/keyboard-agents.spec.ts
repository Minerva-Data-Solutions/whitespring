// A19 keyboard walk for v0.7.0 (agents-actius OR-5): open a proposal from the inbox, retouch its text and approve it;
// answer in a conversation and open the proposal attached to it — keyboard only, with visible focus. Runs at desktop
// width and at 375 px, each on its own pending proposal.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { threadId: string }

async function tabTo(page: Page, match: (el: { tag: string, text: string, label: string, value: string }) => boolean, max = 150) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const el = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null
      const field = a as HTMLTextAreaElement | null
      return { tag: a?.tagName ?? '', text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim(), label: field?.labels?.[0]?.textContent?.trim() ?? '', value: field?.value ?? '' }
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

test('keyboard only: retouch and approve a proposal, answer in a conversation', async ({ page }) => {
  // Inbox → first pending keyboard proposal.
  await page.goto('/proposals')
  await ready(page)
  await tabTo(page, el => el.tag === 'A' && el.text.startsWith('Teclat:'))
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/proposals\/[\w-]+$/)
  await ready(page)

  // Retouch the text the client will read, then approve.
  await tabTo(page, el => el.tag === 'TEXTAREA' && el.label === 'body' && el.value.includes('textos de la portada'))
  await expectVisibleFocus(page)
  await page.keyboard.press('End')
  await page.keyboard.type(' Gràcies!')
  await tabTo(page, el => el.text === 'Aprova i executa', 30)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.getByText(/^Aprovada per /)).toBeVisible()
  await expect(page.getByText(/ha canviat «body» al pas 1/)).toBeVisible()
  await noHorizontalScroll(page)

  // Conversation: open the attached proposal (summary) and write an answer.
  await page.goto(`/conversations/${state.threadId}`)
  await ready(page)
  await tabTo(page, el => el.tag === 'SUMMARY')
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.locator('details[open]')).toHaveCount(1)
  await tabTo(page, el => el.tag === 'TEXTAREA' && el.label === 'Missatge (Markdown)', 200)
  await expectVisibleFocus(page)
  await page.keyboard.type('Perfecte, la reviso ara.')
  await tabTo(page, el => el.text === 'Envia', 5)
  await page.keyboard.press('Enter')
  await expect(page.getByText('Perfecte, la reviso ara.').first()).toBeVisible()
  await noHorizontalScroll(page)
})
