// task-board OR-3: moving a card with «Mou…» (the one-click alternative to dragging): announced, the focus follows the
// card to its new column; a cancel can be undone; a stale version puts the card back. Desktop and 375 px.
import { expect, test, type Page } from '@playwright/test'

const hydrated = (page: Page) => page.waitForFunction(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } })?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await hydrated(page)
}
const column = (page: Page, name: string) => page.locator('.board section', { has: page.locator(`h2:has-text("${name}")`) })

test('board: move with «Mou…», undo a cancel, a stale move goes back', async ({ page }) => {
  const title = `Moure ${test.info().project.name}`
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  const card = page.locator('article', { has: page.getByRole('link', { name: title, exact: true }) })
  await expect(column(page, 'Pendent').getByRole('link', { name: title, exact: true })).toBeVisible()

  // «Mou…» → En curs, with the keyboard.
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'En curs', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('[role="status"]').filter({ hasText: `${title}: de Pendent a En curs.` })).toBeAttached()
  await expect(column(page, 'En curs').getByRole('link', { name: title, exact: true })).toBeVisible()
  await expect(card).toBeFocused()

  // Cancel it, then undo.
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).click()
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'Cancel·lada', exact: true }).click()
  await expect(page.getByText(`«${title}» cancel·lada.`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Desfés' }).click()
  await expect(column(page, 'En curs').getByRole('link', { name: title, exact: true })).toBeVisible()

  // Someone else moves it meanwhile: our move is refused (409) and the card shows where it really is.
  const id = await card.getAttribute('id').then(x => x!.replace('board-card-', ''))
  await page.evaluate(async (taskId) => {
    const t = await (await fetch(`/api/v1/tasks/${taskId}`)).json() as { version: number }
    await fetch(`/api/v1/tasks/${taskId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: t.version, status: 'in_review' }) })
  }, id)
  await page.getByRole('button', { name: `Mou… ${title}`, exact: true }).click()
  await page.getByRole('list', { name: `Mou «${title}» a`, exact: true }).getByRole('button', { name: 'Bloquejada', exact: true }).click()
  await expect(page.getByText(/Algú ho ha canviat mentrestant/)).toBeVisible()
  await expect(column(page, 'En revisió').getByRole('link', { name: title, exact: true })).toBeVisible()
})

test('board: drag a card to another column with the mouse (desktop)', async ({ page }) => {
  test.skip(test.info().project.name.endsWith('-mobile'), 'dragging is a mouse shortcut; on a phone the menu moves cards')
  const title = `Moure ${test.info().project.name}`
  await open(page, `/tasks?view=board`)
  await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck()
  await page.getByRole('searchbox').fill(title)
  const item = page.locator('.board li', { has: page.getByRole('link', { name: title, exact: true }) })
  await expect(item).toHaveAttribute('draggable', 'true')
  // Native HTML5 drag events, as the browser sends them (dragstart → dragover → drop → dragend) with one DataTransfer.
  const dataTransfer = await page.evaluateHandle(() => new DataTransfer())
  const target = column(page, 'Preparada')
  await item.dispatchEvent('dragstart', { dataTransfer })
  await target.dispatchEvent('dragover', { dataTransfer })
  await expect(target).toHaveClass(/outline-dashed/) // the column says where the card would go
  await target.dispatchEvent('drop', { dataTransfer })
  await item.dispatchEvent('dragend', { dataTransfer })
  await expect(column(page, 'Preparada').getByRole('link', { name: title, exact: true })).toBeVisible()
  await expect(page.locator('[role="status"]').filter({ hasText: `${title}: de En revisió a Preparada.` })).toBeAttached()
})
