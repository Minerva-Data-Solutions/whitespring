// A19 matrix (decision 05): every view × desktop / 375 px × light / dark, zero serious or critical axe violations
// (WCAG 2.0/2.1/2.2 A and AA + best practices). Moderate/minor findings must be listed in EXCEPTIONS with a reason.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { projectId: string, pendingInvite: string, requestId: string }
type Role = 'admin' | 'member' | 'client' | null
interface View { name: string, role: Role, path: string, tab?: string, open?: string }

const P = `/projects/${state.projectId}`
const VIEWS: View[] = [
  { name: 'login', role: null, path: '/login' },
  { name: 'forgot', role: null, path: '/forgot' },
  { name: 'invite', role: null, path: `/invite/${state.pendingInvite}` },
  { name: 'legal', role: null, path: '/legal' },
  { name: 'today', role: 'admin', path: '/today' },
  { name: 'clients', role: 'admin', path: '/clients' },
  { name: 'projects', role: 'admin', path: '/projects' },
  ...['Llista', 'Tauler', 'Fites', 'Actualitzacions', 'Lliurables', 'Sol·licituds', 'Documents del client', 'Hores', 'Economia', 'Edita'].map(tab => ({ name: `project-${tab}`, role: 'admin' as Role, path: P, tab })),
  { name: 'tasks', role: 'admin', path: '/tasks' },
  { name: 'requests', role: 'admin', path: '/requests' },
  { name: 'request-detail', role: 'admin', path: `/requests/${state.requestId}` },
  { name: 'planning', role: 'admin', path: '/planning' },
  { name: 'planning-dialog', role: 'admin', path: '/planning', open: 'Nou bloc' },
  { name: 'time', role: 'admin', path: '/time' },
  { name: 'finance', role: 'admin', path: '/finance' },
  ...['General', 'Persones', 'Avisos', 'Importació', 'API'].map(tab => ({ name: `settings-${tab}`, role: 'admin' as Role, path: '/settings', tab })),
  { name: 'today-member', role: 'member', path: '/today' },
  { name: 'palette', role: 'member', path: '/today', open: 'keyboard:ControlOrMeta+k' },
  { name: 'shortcuts-help', role: 'member', path: '/today', open: 'keyboard:Shift+?' },
  { name: 'portal', role: 'client', path: '/portal' },
  { name: 'portal-project', role: 'client', path: `/portal/projects/${state.projectId}` },
  { name: 'portal-change-request', role: 'client', path: `/portal/projects/${state.projectId}`, open: 'Demana canvis' },
  { name: 'portal-new-request', role: 'client', path: `/portal/projects/${state.projectId}`, open: 'Nova sol·licitud' },
  { name: 'portal-request', role: 'client', path: `/portal/requests/${state.requestId}` },
  { name: 'portal-notifications', role: 'client', path: '/portal/notifications' },
  { name: 'portal-bell', role: 'client', path: '/portal', open: '~Obre els avisos' },
]

/** Accepted moderate/minor rules, each with a reason. Serious and critical are never accepted. */
const EXCEPTIONS: Record<string, string> = {}

async function audit(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  // Contrast that axe cannot decide (gradients, overlaps): logged for the manual review that A19 asks for.
  const unsure = r.incomplete.filter(i => i.id === 'color-contrast').flatMap(i => i.nodes.map(n => ({ target: n.target.join(' '), why: n.any[0]?.message ?? '' })))
  if (unsure.length) { mkdirSync('test-results', { recursive: true }); appendFileSync('test-results/a11y-contrast-incomplete.jsonl', `${JSON.stringify({ view: test.info().title, project: test.info().project.name, unsure })}\n`) }
  const blocking = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical' || !EXCEPTIONS[v.id])
  return blocking.map(v => `${v.impact} ${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)
}

for (const v of VIEWS) {
  test.describe(() => {
    if (v.role) test.use({ storageState: `e2e/.state/${v.role}.json` })
    test(v.name, async ({ page }) => {
      await page.goto(v.path)
      await page.waitForLoadState('networkidle')
      if (v.tab) await page.getByRole('tab', { name: v.tab, exact: true }).click()
      if (v.open?.startsWith('keyboard:')) await page.keyboard.press(v.open.slice(9))
      else if (v.open?.startsWith('~')) await page.getByRole('button', { name: v.open.slice(1) }).first().click()
      else if (v.open) await page.getByRole('button', { name: v.open, exact: true }).first().click()
      await page.waitForTimeout(300)
      expect(await audit(page)).toEqual([])
      // 375 px: no horizontal page scroll (wide tables scroll inside their own container).
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    })
  })
}
