// Accessibility and keyboard suite (us-diari OR-8, decision 05). Separate from vitest: a production build served
// against its own database (`whitespring_e2e`, recreated by e2e/seed.ts), one session per role.
// Run: `bun run test:e2e` (needs `bun run test:db:up` and, once, `bunx playwright install chromium`).
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'
import { generateVapidKeys } from './server/services/push/vapid'

// E2E_PORT / E2E_DB_NAME / E2E_DATABASE_URL: run a second checkout's suite alongside (same names in e2e/seed.ts).
const PORT = Number(process.env.E2E_PORT ?? 38400)
const DB = process.env.E2E_DATABASE_URL ?? `postgres://whitespring:whitespring@127.0.0.1:54329/${process.env.E2E_DB_NAME ?? 'whitespring_e2e'}`
// E2E_FAKE_MODEL_PORT: the local model of a second checkout's run.
const FAKE = Number(process.env.E2E_FAKE_MODEL_PORT ?? 38499)
// A second copy of the same build with PWA_WORKER=all (installable-app OR-4): only the `offline` projects use it, so
// no other project ever has a service worker between it and the network. E2E_WORKER_PORT (default: E2E_PORT + 1).
const WORKER_PORT = Number(process.env.E2E_WORKER_PORT ?? PORT + 1)
// A third copy with push notifications configured and the default PWA_WORKER (`push`), for the `push` projects only
// (installable-app OR-7): every other project keeps an installation without push. E2E_PUSH_PORT (default: E2E_PORT + 2).
// The VAPID pair is made for this run and never used again; nothing is ever sent to a push service: the queue is
// still (WHITESPRING_SCHEDULER=off) and the spec answers «Envia una prova» itself.
const PUSH_PORT = Number(process.env.E2E_PUSH_PORT ?? PORT + 2)
const VAPID = generateVapidKeys()

/** One copy of the production build on its own port; every copy shares the database, the files and a still scheduler. */
const appServer = (port: number, env: Record<string, string>, ready = '/health') => ({
  command: 'node .output/server/index.mjs',
  url: `http://127.0.0.1:${port}${ready}`,
  reuseExistingServer: false,
  timeout: 60_000,
  env: {
    DATABASE_URL: DB, PORT: String(port), HOST: '127.0.0.1', APP_URL: `http://127.0.0.1:${port}`, WHITESPRING_SCHEDULER: 'off',
    BETTER_AUTH_SECRET: 'e2e-only-secret-not-for-production-0123456789', FILES_DIR: '.data/e2e-files', NODE_ENV: 'production',
    // Invoice and quote PDFs (accounting OR-5): the stand-in Typst by default (same bytes for the same data, no install
    // needed); E2E_TYPST_BIN runs the suite with a real binary. e2e/seed.ts issues with the same one.
    TYPST_BIN: process.env.E2E_TYPST_BIN || resolve('tests/fixtures/fake-typst.mjs'),
    ...env,
  },
})
const matrix = [
  { name: 'desktop-light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' as const } },
  { name: 'desktop-dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' as const } },
  { name: 'mobile-light', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, colorScheme: 'light' as const } },
  { name: 'mobile-dark', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, colorScheme: 'dark' as const } },
]

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  timeout: 60_000,
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', locale: 'ca-ES', timezoneId: 'Europe/Andorra' },
  projects: [
    // Better Auth rate-limits sign-ins per client IP (x-forwarded-for, as behind the Dokploy proxy): one IP per project.
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.1' } } },
    ...matrix.map(p => ({ ...p, testMatch: /a11y\.spec\.ts/, dependencies: ['setup'] })),
    // Failed requests, a failed save and touch gestures on planning (ui-ux 01). Runs last-but-one on purpose: it moves a block.
    { name: 'resilience', testMatch: /resilience\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.10' } } },
    // The menu and Settings (ui-ux 03): badges from the API, the rail, the phone drawer and section addresses.
    { name: 'navigation', testMatch: /navigation\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.11' } } },
    { name: 'navigation-mobile', testMatch: /navigation\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.12' } } },
    { name: 'keyboard', testMatch: /\/keyboard\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.2' } } },
    { name: 'keyboard-mobile', testMatch: /\/keyboard\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.3' } } },
    { name: 'keyboard-client', testMatch: /keyboard-client\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.4' } } },
    { name: 'keyboard-agents', testMatch: /keyboard-agents\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.6' } } },
    { name: 'keyboard-agents-mobile', testMatch: /keyboard-agents\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.7' } } },
    { name: 'keyboard-calendar', testMatch: /keyboard-calendar\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.8' } } },
    { name: 'keyboard-calendar-mobile', testMatch: /keyboard-calendar\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.9' } } },
    { name: 'keyboard-automations', testMatch: /keyboard-automations\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.10' } } },
    { name: 'keyboard-automations-mobile', testMatch: /keyboard-automations\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.11' } } },
    { name: 'keyboard-pipeline', testMatch: /keyboard-pipeline\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.13' } } },
    { name: 'keyboard-pipeline-mobile', testMatch: /keyboard-pipeline\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.14' } } },
    { name: 'keyboard-goals', testMatch: /keyboard-goals\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.15' } } },
    { name: 'keyboard-goals-mobile', testMatch: /keyboard-goals\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.16' } } },
    { name: 'keyboard-task-sheet', testMatch: /keyboard-task-sheet\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.17' } } },
    { name: 'keyboard-task-sheet-mobile', testMatch: /keyboard-task-sheet\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.18' } } },
    { name: 'keyboard-task-board', testMatch: /keyboard-task-board\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.19' } } },
    { name: 'keyboard-task-board-mobile', testMatch: /keyboard-task-board\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.20' } } },
    // keyboard-first OR-6, OR-9: ⌘K acting on tasks, suggestions, the grouped help and «Dreceres d'una tecla».
    { name: 'keyboard-palette', testMatch: /keyboard-palette\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.80' } } },
    { name: 'keyboard-palette-mobile', testMatch: /keyboard-palette\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.81' } } },
    { name: 'shortcuts-page', testMatch: /shortcuts-page\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.94' } } },
    { name: 'shortcuts-page-mobile', testMatch: /shortcuts-page\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.95' } } },
    { name: 'keyboard-worked-time', testMatch: /keyboard-worked-time\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.21' } } },
    { name: 'keyboard-worked-time-mobile', testMatch: /keyboard-worked-time\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.22' } } },
    // Tasks and the task sheet with the keyboard (keyboard-first OR-4, OR-5): desktop only, the flows are keyboard flows.
    { name: 'keyboard-task-list', testMatch: /keyboard-task-list\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.84' } } },
    // A project's task list and Today's tasks with the keyboard (keyboard-first OR-7): desktop only, as above.
    { name: 'keyboard-project-today', testMatch: /keyboard-project-today\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.86' } } },
    { name: 'planning-create', testMatch: /planning-create\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.23' } } },
    { name: 'planning-create-mobile', testMatch: /planning-create\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.24' } } },
    { name: 'project-move', testMatch: /project-move\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.25' } } },
    { name: 'project-move-mobile', testMatch: /project-move\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.26' } } },
    { name: 'month-close', testMatch: /month-close\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.27' } } },
    { name: 'month-close-mobile', testMatch: /month-close\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.28' } } },
    { name: 'hour-bank', testMatch: /hour-bank\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.29' } } },
    { name: 'hour-bank-mobile', testMatch: /hour-bank\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.30' } } },
    { name: 'capacity', testMatch: /capacity\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.31' } } },
    { name: 'capacity-mobile', testMatch: /capacity\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.32' } } },
    // The assistant chat (agent-chat OR-4, OR-7), with the local rule-based model below.
    { name: 'assistant', testMatch: /assistant\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.33' } } },
    { name: 'assistant-mobile', testMatch: /assistant\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.34' } } },
    // Project templates (project-templates OR-6): save, preview and create with the keyboard only.
    { name: 'templates', testMatch: /templates\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.35' } } },
    { name: 'templates-mobile', testMatch: /templates\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.36' } } },
    // Accounting (accounting-invoicing OR-11): an invoice from draft to payment and a quote's billing plan, keyboard only.
    { name: 'accounting', testMatch: /accounting\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.37' } } },
    { name: 'accounting-mobile', testMatch: /accounting\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.38' } } },
    // Expenses (accounting-expenses OR-10): quick add with a receipt, tax lines, pay, confirm, review, export, closed period.
    { name: 'accounting-expenses', testMatch: /accounting-expenses\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.42' } } },
    { name: 'accounting-expenses-mobile', testMatch: /accounting-expenses\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.43' } } },
    // Assets (accounting-assets OR-10): convert an expense, revise the life, dispose of it and undo, the list's filters and
    // «Exporta», and «Nou actiu» from the command palette, keyboard only.
    { name: 'accounting-assets', testMatch: /accounting-assets\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.44' } } },
    { name: 'accounting-assets-mobile', testMatch: /accounting-assets\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.45' } } },
    // Accounting home and treasury (accounting-treasury OR-8): the menu group, the home's controls and figures against the
    // API, a chart's table, the filtered lists, an account's transfer, adjustment and export, the accounts form and the
    // sales registers, keyboard only.
    { name: 'accounting-treasury', testMatch: /accounting-treasury\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.46' } } },
    { name: 'accounting-treasury-mobile', testMatch: /accounting-treasury\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.47' } } },
    // Payrolls and dividends (payroll-dividends, v0.41.0): an employee and a partner, a payroll paid from the bank with the
    // server's calculation, a dividend paid with the card; balances and the home against the API, axe with each form open.
    { name: 'accounting-people', testMatch: /accounting-people\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.100' } } },
    { name: 'accounting-people-mobile', testMatch: /accounting-people\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.101' } } },
    // Project drafts (ui-review projectes ronda 4): cancelling «discard changes» keeps the work; failures keep a retry.
    { name: 'project-drafts', testMatch: /project-drafts\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.40' } } },
    { name: 'project-drafts-mobile', testMatch: /project-drafts\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.41' } } },
    // The installable app (installable-app OR-1, OR-2): manifest, icons, «Instal·la l'app» and the app icon in Settings.
    { name: 'installable', testMatch: /installable\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.50' } } },
    { name: 'installable-mobile', testMatch: /installable\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.51' } } },
    // The connection strip, the new-version notice and the app badge (installable-app OR-3).
    { name: 'connection', testMatch: /connection\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.60' } } },
    { name: 'connection-mobile', testMatch: /connection\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.61' } } },
    // The service worker and the «Sense connexió» page (installable-app OR-4), against the server that registers it everywhere.
    { name: 'offline', testMatch: /offline\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, baseURL: `http://127.0.0.1:${WORKER_PORT}`, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.62' } } },
    { name: 'offline-mobile', testMatch: /offline\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, baseURL: `http://127.0.0.1:${WORKER_PORT}`, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.63' } } },
    // Push notifications on this device (installable-app OR-7): the settings card, the per-kind switches and the worker's handlers.
    // `channel: 'chromium'` is the full browser in its new headless mode: the headless shell always says notifications are
    // denied, whatever is granted, so nothing could be shown.
    { name: 'push', testMatch: /push\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, baseURL: `http://127.0.0.1:${PUSH_PORT}`, channel: 'chromium', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.64' } } },
    { name: 'push-mobile', testMatch: /push\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, baseURL: `http://127.0.0.1:${PUSH_PORT}`, channel: 'chromium', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.65' } } },
    // The product's own site and the installation's address (v0.28.1): landing, redirects, axe in light and dark.
    { name: 'landing', testMatch: /landing\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.70' } } },
    { name: 'landing-mobile', testMatch: /landing\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.71' } } },
    { name: 'keyboard-client-mobile', testMatch: /keyboard-client\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.5' } } },
    // The preparation of a project's portal (client-portal OR-7, B22).
    { name: 'client-portal', testMatch: /\/client-portal\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.112' } } },
    { name: 'client-portal-mobile', testMatch: /\/client-portal\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.113' } } },
    // Themes (v0.34.0, themes OR-1, OR-3): pick one with the keyboard, served with it after a reload; the installation's default; own themes (editor, import, share, archive).
    { name: 'themes', testMatch: /themes\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.92' } } },
    { name: 'themes-mobile', testMatch: /themes\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.93' } } },
    // Project health (v0.30.0): the portfolio tab, the «Salut» card with its acknowledgement form, and the thresholds.
    { name: 'project-health', testMatch: /project-health\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.90' } } },
    { name: 'project-health-mobile', testMatch: /project-health\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.91' } } },
    // The bell (v0.36.3): opens without focus (a tap on an iPhone), closes outside and with Esc, the order selector and the
    // phone menu's «Avisos». 390 px: the phone the problem was reported on.
    // The team's trees (v0.44.0): species and visibility in Settings, «Equip» and the forest; also on a 320 px phone.
    { name: 'work-tree', testMatch: /work-tree\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.110' } } },
    { name: 'work-tree-mobile', testMatch: /work-tree\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 720 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.111' } } },
    // «Coses ben fetes» (v0.49.0): cards between two people, a project's, the strips on the trees, private notes with their
    // key and recovery, and Friday's recap. People of its own, so no other project loses its session.
    { name: 'well-done', testMatch: /well-done\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.114' } } },
    { name: 'well-done-mobile', testMatch: /well-done\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.115' } } },
    // The v0.38.0 views (visual-redesign): «Seguiment», the projects timeline, the tasks' team view and Avui in two columns.
    { name: 'visual-redesign', testMatch: /visual-redesign\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.98' } } },
    { name: 'visual-redesign-mobile', testMatch: /visual-redesign\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.99' } } },
    { name: 'notifications', testMatch: /notifications\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.96' } } },
    { name: 'notifications-mobile', testMatch: /notifications\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.97' } } },
    // offer-to-project (v0.37.0): an offer with a service, «Prepara el projecte», preparing later and the project's chain.
    { name: 'clients-redesign', testMatch: /clients-redesign\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.94' } } },
    { name: 'clients-redesign-mobile', testMatch: /clients-redesign\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.95' } } },
    { name: 'offer-to-project', testMatch: /offer-to-project\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.98' } } },
    { name: 'offer-to-project-mobile', testMatch: /offer-to-project\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, storageState: 'e2e/.state/admin.json', extraHTTPHeaders: { 'x-forwarded-for': '10.0.0.99' } } },
  ],
  webServer: [
    {
      // A rule-based OpenAI-compatible model on 127.0.0.1 for the assistant (agent-chat): no outbound request.
      command: 'bun e2e/fake-model.ts',
      url: `http://127.0.0.1:${FAKE}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: { FAKE_MODEL_PORT: String(FAKE) },
    },
    appServer(PORT, {
      // OAuth on for the consent page; the suite never asks for a real client document (no outbound request).
      MCP_OAUTH: 'on',
      // `site.test` plays the product's own site (v0.28.1): the landing at /, everything else sent to 127.0.0.1. The
      // tests reach it with `X-Forwarded-Host`, as a proxy would send it (e2e/landing.spec.ts).
      LANDING_HOSTS: 'site.test',
      // Calendar integration on (CalDAV only, no Google client); the fixture's credentials use this throwaway key.
      CALENDAR_ENCRYPTION_KEY: 'ZTJlLW9ubHktY2FsZW5kYXIta2V5LW5vdC1yZWFsLTA=',
      // The assistant talks to the local fake model (the admin still has to turn it on).
      AI_API_KEY: 'e2e-fake-key', AI_BASE_URL: `http://127.0.0.1:${FAKE}/v1`, AI_MODEL: 'fake-model', AI_ALLOW_PRIVATE_ADDRESS: 'on',
    }, '/api/v1/settings/public'),
    // With the service worker registered everywhere (the default, `push`, registers none).
    appServer(WORKER_PORT, { PWA_WORKER: 'all' }),
    // With push notifications configured (and the default PWA_WORKER).
    appServer(PUSH_PORT, { VAPID_PUBLIC_KEY: VAPID.publicKey, VAPID_PRIVATE_KEY: VAPID.privateKey }),
  ],
})
