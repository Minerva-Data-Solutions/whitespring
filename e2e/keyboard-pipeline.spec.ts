// A19 keyboard walk for the light CRM (clients-pipeline OR-6, visual-redesign OR-11): move a client from the list's stage menu, log a meeting with its next
// step, and mark the step done with a note — keyboard only, with visible focus. Runs at desktop width and 375 px.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { fusteriaId: string }
const STAGES: Record<string, string> = { prospect: 'Potencial', talking: 'En conversa', proposal_sent: 'Proposta enviada', active: 'Client actiu', on_hold: 'En pausa', lost: 'Perdut' }

interface Focused { tag: string, type: string | null, text: string, label: string }
async function focused(page: Page): Promise<Focused> {
  return page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null
    return { tag: a?.tagName ?? '', type: a?.getAttribute('type') ?? null, text: (a?.getAttribute('aria-label') ?? a?.textContent ?? '').trim().replace(/\s+/g, ' '), label: (a?.closest('label')?.textContent ?? '').trim().replace(/\s+/g, ' ') }
  })
}
async function tabTo(page: Page, match: (el: Focused) => boolean, max = 250) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (match(await focused(page))) return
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
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}

test('pipeline, keyboard only: move a client, log a meeting with a next step, mark it done', async ({ page }) => {
  // The desktop and phone runs share the fixture: move Fusteria one stage on from wherever it is.
  const now = (await (await page.request.get(`/api/v1/clients/${state.fusteriaId}`)).json()) as { stage: string }
  const from = STAGES[now.stage]!
  const to = now.stage === 'talking' ? 'Proposta enviada' : 'En conversa'

  // The list (every stage at once, at any width): the stage button is «Mou a», a menu the arrows walk.
  await open(page, '/clients?view=list')
  await tabTo(page, el => el.text === `${from}: canvia l'etapa de Fusteria Prova`)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  for (let i = 0; i < 8 && (await focused(page)).text !== to; i++) await page.keyboard.press('ArrowDown')
  expect((await focused(page)).text).toBe(to)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: `Fusteria Prova: de ${from} a ${to}.` }).first()).toBeAttached()
  await expect.poll(() => page.evaluate(() => document.activeElement?.id ?? '')).toBe(`move-${state.fusteriaId}-button`)

  // A meeting with «and now what?»: the next step is due the day after tomorrow.
  const title = `Enviar pressupost ${test.info().project.name} ${Date.now() % 100000}`
  const due = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Andorra' })
  await open(page, `/clients/${state.fusteriaId}`)
  await tabTo(page, el => el.text === 'Reunió')
  await page.keyboard.press('Enter')
  await tabTo(page, el => el.label.startsWith('Assumpte'), 20)
  await page.keyboard.type('Visita al taller')
  await tabTo(page, el => el.tag === 'TEXTAREA', 20)
  await page.keyboard.type('Volen **mobles a mida** per a la botiga.')
  await tabTo(page, el => el.label.startsWith('Què cal fer'), 20)
  await page.keyboard.type(title)
  await tabTo(page, el => el.type === 'date', 5)
  // The segment order Chromium uses for a typed date does not follow the page locale, so typing digits gave a wrong (or
  // empty) date depending on the day: fill the focused field with the ISO value and check it took.
  await page.locator(':focus').fill(due)
  await expect(page.locator(':focus')).toHaveValue(due)
  await tabTo(page, el => el.text === 'Desa', 20)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  const timeline = page.locator('section', { has: page.getByRole('heading', { name: 'Seguiment' }) })
  // «Activitat» shows the latest entry: the meeting (its time is to the minute) may sit under the stage move just made.
  const more = timeline.getByRole('button', { name: /^Mostra'n/ })
  const meeting = timeline.getByRole('heading', { name: 'Reunió: Visita al taller' }).first()
  // Wait for the feed to reload after saving (before it, there is neither): then open the rest if the meeting is in it.
  await expect(more.or(meeting).first()).toBeVisible()
  if (await more.isVisible()) await more.click()
  await expect(meeting).toBeVisible()
  // The new step is the record's next one (header) or one of «Passos següents».
  await expect(page.getByText(title).first()).toBeVisible()

  // Done, with a note that goes to the timeline.
  await page.locator('body').focus()
  await tabTo(page, el => el.text === `Completa…: ${title}`)
  await expectVisibleFocus(page)
  await page.keyboard.press('Enter')
  // The form takes the focus on its first field.
  await expect.poll(async () => { const f = await focused(page); return f.tag === 'TEXTAREA' && f.label.startsWith('Com ha anat') }).toBe(true)
  await page.keyboard.type('Enviat per correu.')
  await tabTo(page, el => el.text === 'Marca\'l com a fet', 20)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: `Completa…: ${title}` })).toHaveCount(0)
  // «Activitat» leads with what just happened: the step done, with its note.
  await expect(timeline.getByText(`Pas fet: ${title}`).first()).toBeVisible()
  await expect(timeline.getByText('Enviat per correu.').first()).toBeVisible()
})
