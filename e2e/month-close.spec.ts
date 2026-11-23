// month-close OR-4/OR-6: Economia → «Tancament» for last month — review a client, set the month's fixed amount, close
// it, export, mark it sent, undo it and reopen it; the member sees the closed session locked, without amounts; and the
// same with the keyboard only. Desktop and 375 px, each with its own client (the same admin runs both).
import { readFileSync } from 'node:fs'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { prevMonth: string }
const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)

/** A client of this run with last month's work: 2 h of support at 50 €/h (Mia) and a 3,000 € fixed-price project. */
async function client(api: APIRequestContext, name: string, hour: number) {
  const areas = await (await api.get('/api/v1/areas')).json() as { id: string, name: string }[]
  const team = areas.find(a => a.name === 'Equip')!
  const c = await (await api.post('/api/v1/clients', { data: { name } })).json() as { id: string }
  const support = await (await api.post('/api/v1/projects', { data: { areaId: team.id, clientId: c.id, name: `Suport ${name}`, status: 'active', contractType: 'hourly', billingIncrementMinutes: 15 } })).json() as { id: string }
  expect((await api.post(`/api/v1/projects/${support.id}/hourly-rates`, { data: { hourlyAmount: '50.00', validFrom: `${state.prevMonth}-01` } })).status()).toBe(200)
  await api.post('/api/v1/projects', { data: { areaId: team.id, clientId: c.id, name: `Web ${name}`, status: 'active', agreedAmount: '3000.00' } })
  const users = await (await api.get('/api/v1/users')).json() as { id: string, name: string }[]
  const mia = users.find(u => u.name === 'Mia E2E')!
  const task = await (await api.post(`/api/v1/projects/${support.id}/tasks`, { data: { title: `Consultes ${name}`, assigneeId: mia.id } })).json() as { id: string }
  const start = new Date(`${state.prevMonth}-20T${String(hour).padStart(2, '0')}:00:00Z`)
  const res = await api.post('/api/v1/time-entries', { data: { userId: mia.id, taskId: task.id, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + 2 * 3_600_000).toISOString(), reason: 'Prova' } })
  expect(res.status()).toBe(200)
  return { id: c.id, entryId: ((await res.json()) as { id: string }).id }
}

test('review a month, set the fixed amount, close, export, send, undo and reopen', async ({ page }) => {
  const run = test.info().project.name
  const name = `Delta ${run}`
  const c = await client(page.request, name, run.endsWith('-mobile') ? 13 : 9)
  await page.goto('/finance?tab=close')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  await expect(page.getByRole('tab', { name: 'Tancament' })).toHaveAttribute('aria-selected', 'true')
  // The month's table (its caption names it); the row whose client cell is exactly this run's client.
  const row = page.getByRole('table', { name: /^Tancament · / }).getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  await expect(row).toContainText('100,00 €')
  await expect(row).toContainText('Esborrany')
  await row.getByRole('button', { name: /^Revisa:/ }).click()
  const heading = page.getByRole('heading', { name: `${name} · Sense societat · EUR` })
  await expect(heading).toBeFocused()

  // The fixed-price project: agreed 3,000, nothing sent yet; this month 1,000 with a reason.
  await page.getByRole('textbox', { name: `Aquest mes: Web ${name}` }).fill('1000')
  await page.getByRole('textbox', { name: `Motiu: Web ${name}` }).fill('Primer terç')
  await page.getByRole('button', { name: 'Desa', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Import del mes desat.' })).toBeVisible()
  await expect(page.getByText('1.100,00 €').first()).toBeVisible()

  // Close it: the server's summary in the confirmation, then «Tancat».
  await page.getByRole('button', { name: 'Tanca el mes' }).click()
  const confirm = page.getByRole('dialog', { name: new RegExp(`^Tancar .* per a ${name}$`) })
  await expect(confirm).toContainText('1.100,00 €')
  await confirm.getByRole('button', { name: 'Tanca el mes' }).click()
  await expect(page.getByRole('status').filter({ hasText: `Mes tancat per a ${name}.` })).toBeVisible()
  await expect(row).toContainText('Tancat')

  // The member's session is now locked, without amounts.
  const entry = await (await page.request.get(`/api/v1/time-entries?userId=${(await (await page.request.get('/api/v1/users')).json() as { id: string, name: string }[]).find(u => u.name === 'Mia E2E')!.id}&from=${state.prevMonth}-01T00:00:00Z&to=${state.prevMonth}-28T00:00:00Z`)).json() as { id: string, locked: boolean }[]
  expect(entry.find(e => e.id === c.entryId)?.locked).toBe(true)
  expect((await page.request.delete(`/api/v1/time-entries/${c.entryId}?reason=Prova`)).status()).toBe(409)

  // Export: the CSV of concepts.
  const href = await page.getByRole('link', { name: 'Exporta CSV (conceptes)' }).getAttribute('href')
  const csv = await (await page.request.get(href!)).text()
  expect(csv).toContain(`Suport ${name},hours,,1,2.00,50.00,100.00`)
  expect(csv).toContain(`Web ${name},fixed,Primer terç,,,,1000.00`)

  // Sent, with the accounting software's reference; then undone; then reopened with a reason.
  await page.getByRole('button', { name: 'Marca com a enviat' }).click()
  const sent = page.getByRole('dialog', { name: 'La factura ja s\'ha fet' })
  await sent.getByRole('textbox', { name: 'Referència de la factura' }).fill('FAC-2026-77')
  await sent.getByRole('button', { name: 'Marca com a enviat' }).click()
  await expect(page.getByText('Factura FAC-2026-77')).toBeVisible()
  await expect(row).toContainText('Enviat')
  await page.getByRole('button', { name: 'Desfés «enviat»' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Desfés «enviat»' }).click()
  await expect(row).toContainText('Tancat')
  await page.getByRole('button', { name: 'Reobre', exact: true }).click()
  const reopen = page.getByRole('dialog', { name: new RegExp(`^Reobrir .* per a ${name}$`) })
  await reopen.getByRole('textbox').fill('Faltava una sessió')
  await reopen.getByRole('button', { name: 'Reobre' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Mes reobert.' })).toBeVisible()
  await expect(row).toContainText('Esborrany')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
})

// OR-6 (A19): the same with the keyboard only and a visible focus — the «Tancament» tab, a client, «Tanca el mes»,
// the confirmation, and «Reobre» with its reason.
test('keyboard only: open a client, close the month, reopen it', async ({ page }) => {
  const run = test.info().project.name
  const name = `Teclat ${run}`
  await client(page.request, name, run.endsWith('-mobile') ? 17 : 15)
  const focusShown = async () => expect(await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement as HTMLElement)
    return (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
  }), 'visible focus').toBe(true)
  const focused = () => page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim())
  await page.goto('/finance')
  await page.waitForLoadState('networkidle')
  await hydrated(page)
  for (let i = 0; i < 80 && !(await page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab')); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: 'Tancament' })).toHaveAttribute('aria-selected', 'true')
  await page.waitForLoadState('networkidle')
  for (let i = 0; i < 120 && !(await focused()).startsWith(`Revisa: ${name}`); i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: `${name} · Sense societat · EUR` })).toBeFocused()
  for (let i = 0; i < 40 && (await focused()) !== 'Tanca el mes'; i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('dialog', { name: new RegExp(`^Tancar .* per a ${name}$`) })
  await expect(confirm).toBeVisible()
  await page.keyboard.press('Escape') // no: nothing closes
  await expect(confirm).toBeHidden()
  expect(await focused()).toBe('Tanca el mes')
  await page.keyboard.press('Enter')
  await expect(confirm).toBeVisible()
  for (let i = 0; i < 5 && !(await confirm.getByRole('button', { name: 'Tanca el mes' }).evaluate(b => b === document.activeElement)); i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: `Mes tancat per a ${name}.` })).toBeVisible()
  await expect(page.getByRole('heading', { name: `${name} · Sense societat · EUR` })).toBeFocused() // the pressed button is gone
  for (let i = 0; i < 40 && (await focused()) !== 'Reobre'; i++) await page.keyboard.press('Tab')
  await focusShown()
  await page.keyboard.press('Enter')
  const reopen = page.getByRole('dialog', { name: new RegExp(`^Reobrir .* per a ${name}$`) })
  await expect(reopen).toBeVisible()
  await page.keyboard.type('Revisió')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Mes reobert.' })).toBeVisible()
})
