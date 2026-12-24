// client-portal B22: preparing a portal starts with no milestone and no link ticked, and none of them would go out.
// Nothing is opened here: the other suites keep finding the project as it was seeded.
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const { unopenedProjectId } = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { unopenedProjectId: string }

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
