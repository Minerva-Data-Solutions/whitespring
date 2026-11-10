import { readFileSync } from 'node:fs'
import { expect, test as setup } from '@playwright/test'

const creds = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as Record<'admin' | 'member' | 'client', { email: string, password: string }>

for (const role of ['admin', 'member', 'client'] as const) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Correu', { exact: true }).fill(creds[role].email)
    await page.getByLabel('Contrasenya', { exact: true }).fill(creds[role].password)
    await page.getByRole('button', { name: 'Entra', exact: true }).click()
    await expect(page).toHaveURL(role === 'client' ? /\/portal/ : /\/(today|$)/)
    await page.context().storageState({ path: `e2e/.state/${role}.json` })
  })
}
