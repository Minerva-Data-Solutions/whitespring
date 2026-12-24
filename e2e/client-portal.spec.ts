// client-portal B22: preparing a portal starts with no milestone and no link ticked, and none of them would go out.
// B34: on a phone the focus is never under the bars stuck to the bottom.
// J10: a draft changed elsewhere during a review is not published unread.
// Nothing is opened or published here: the other suites keep finding the projects as they were seeded.
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const { projectId, unopenedProjectId } = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string, unopenedProjectId: string }

test('preparing a portal starts with no milestone or link ticked', async ({ page }) => {
  await page.goto(`/projects/${unopenedProjectId}?tab=portal`)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Prepara el portal d\'aquest projecte' })).toBeVisible()
  for (const name of [/Posada a punt/, /Primera revisió/, /El vostre web/]) await expect(page.getByRole('checkbox', { name })).not.toBeChecked()

  await page.getByRole('button', { name: 'Revisa i obre\'l' }).click()
  const dialog = page.getByRole('dialog', { name: 'Revisa i obre\'l' })
  await expect(dialog.getByRole('button', { name: 'Obre el portal' })).toBeVisible()
  await expect(dialog.getByText(/Posada a punt|El vostre web/)).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Encara no' }).click()
  await expect(dialog).toBeHidden()
})

test('a draft changed elsewhere during a review loses its tick and is named; the reader\'s own change does not', async ({ page }) => {
  await page.goto(`/projects/${projectId}?tab=portal`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Revisa i publica' }).click()
  const dialog = page.getByRole('dialog', { name: 'Revisa i publica' })
  const tick = dialog.getByRole('checkbox')
  await expect(tick).toBeChecked()

  const updates = `/api/v1/projects/${projectId}/updates`
  const draft = (await (await page.request.get(updates)).json() as { id: string, version: number, body: string, status: string }[]).find(u => u.status === 'draft')!
  expect((await page.request.patch(`/api/v1/updates/${draft.id}`, { data: { version: draft.version, body: `${draft.body} Ja hi són tots.` } })).ok()).toBe(true)
  await dialog.getByRole('button', { name: 'Publica 1 canvi' }).click()
  await expect(dialog.getByRole('alert')).toContainText('No s\'ha publicat res')
  await expect(dialog.getByText('Ha canviat mentre ho revisaves')).toBeVisible()
  await expect(dialog.getByText('Ja hi són tots.')).toBeVisible()
  await expect(tick).not.toBeChecked()

  await tick.check()
  await expect(dialog.getByText('Ha canviat mentre ho revisaves')).toHaveCount(0)
  await dialog.getByRole('button', { name: /^Edita/ }).click()
  await page.getByRole('dialog').getByRole('textbox').last().fill(draft.body)
  await page.getByRole('button', { name: 'Desa l\'esborrany' }).click()
  await expect(dialog.getByText('Ja hi són tots.')).toHaveCount(0)
  await expect(tick).toBeChecked()
})

test('tabbing through the Portal tab on a phone never leaves the focus under a bar', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 640, 'the publication bar only sticks on a phone')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(`/projects/${projectId}?tab=portal`)
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: 'Revisa i publica' })).toBeVisible()
    const covered: string[] = []
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      // What answers at the focused control's top and bottom must be the control itself.
      const hidden = await page.evaluate(() => {
        const el = document.activeElement!
        const box = el.getBoundingClientRect()
        if (el === document.body || box.height < 4) return null
        const x = box.left + box.width / 2
        const seen = [box.top + 3, box.bottom - 3].every((y) => {
          const hit = document.elementFromPoint(x, y)
          return !!hit && (el.contains(hit) || hit.contains(el))
        })
        return seen ? null : el.textContent?.trim() || el.tagName
      })
      if (hidden) covered.push(hidden)
    }
    expect(covered, `under a bar at ${width} px`).toEqual([])
  }
})
