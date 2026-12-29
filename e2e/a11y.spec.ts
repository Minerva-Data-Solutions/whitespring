// A19 matrix (decision 05): every view × desktop / 375 px × light / dark, zero serious or critical axe violations
// (WCAG 2.0/2.1/2.2 A and AA + best practices). Moderate/minor findings must be listed in EXCEPTIONS with a reason.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { accountingClientId: string, creditNoteId: string, plannedQuoteId: string, draftInvoiceId: string, issuedInvoiceId: string, quoteId: string, templateId: string, assistantThreadId: string, bankProjectId: string, healthProjectId: string, projectId: string, finishedProjectId: string, deliverableId: string, pendingInvite: string, requestId: string, proposalId: string, threadId: string, ruleProposalId: string, clientId: string, goalId: string, itemsGoalId: string, lastMonday: string, sheetTaskId: string, reviewTaskId: string }
/** Seeded expenses (accounting-expenses OR-10), some keyed per project (`toConfirm:a11y`). */
const ids = state as unknown as Record<string, string>
type Role = 'admin' | 'member' | 'client' | null
/**
 * `before`: runs before the page is opened (what the browser pretends to be, answers the test gives to the API).
 * `spa`: reached by in-app navigation from «Avui», so the view's own requests are made by the browser (and `before`
 * can answer them) instead of by the server while it renders.
 */
interface View { name: string, role: Role, path: string, tab?: string, open?: string, then?: string, mock?: Record<string, unknown>, mockFetch?: { url: string, json: unknown }, before?: (page: Page) => Promise<void>, spa?: boolean, act?: (page: Page) => Promise<void> }

// OAuth consent with a valid request: the page's data call is answered by the test (no client document is fetched),
// so the view is reached by client-side navigation from another page.
const CONSENT_QS = new URLSearchParams({ response_type: 'code', client_id: 'https://claude.ai/oauth/claude-code-client-metadata', redirect_uri: 'http://127.0.0.1:53682/callback', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', resource: 'http://127.0.0.1:38400/mcp', scope: 'read write', state: 's' }).toString()

const P = `/projects/${state.projectId}`
const VIEWS: View[] = [
  { name: 'login', role: null, path: '/login' },
  { name: 'forgot', role: null, path: '/forgot' },
  { name: 'invite', role: null, path: `/invite/${state.pendingInvite}` },
  { name: 'legal', role: null, path: '/legal' },
  { name: 'today', role: 'admin', path: '/today' },
  { name: 'clients', role: 'admin', path: '/clients' },
  { name: 'projects', role: 'admin', path: '/projects' },
  // Every view of the project page by its address (`?tab=`): on a phone the sections are a select, not tabs.
  ...['tasks', 'board', 'milestones', 'portal', 'summary', 'finance', 'budget', 'settings'].map(tab => ({ name: `project-${tab}`, role: 'admin' as Role, path: `${P}?tab=${tab}` })),
  // ui-review ronda 1: the list filtered from the address (a chip), and a due date being edited in its row.
  { name: 'project-tasks-filtered', role: 'admin', path: `${P}?tab=tasks&status=all&q=a` },
  // ui-review C ronda 3: the project list's selection mode (a box per row).
  { name: 'project-tasks-select', role: 'admin', path: `${P}?tab=tasks`, act: async (page) => { await page.getByRole('button', { name: 'Selecciona', exact: true }).click(); await page.getByRole('checkbox', { name: /^Selecciona «/ }).first().check() } },
  { name: 'project-tasks-due-edit', role: 'admin', path: `${P}?tab=tasks`, act: async (page) => { await page.getByRole('button', { name: /^Venciment: / }).first().focus(); await page.keyboard.press('F2'); await page.locator('[role="grid"] input[type="date"]').waitFor() } },
  // The in-app confirmation dialog (useConfirm), opened from a milestone's «Elimina la fita» (inside its edit form).
  { name: 'milestone-edit', role: 'admin', path: `${P}?tab=milestones`, open: '~Edita: Primera versió' },
  { name: 'confirm-dialog', role: 'admin', path: `${P}?tab=milestones`, open: '~Edita: Primera versió', then: 'Elimina la fita' },
  { name: 'tasks', role: 'admin', path: '/tasks' },
  // ui-review B: the list's selection mode (a box per row) and the «Nova tasca» dialog.
  { name: 'tasks-select', role: 'admin', path: '/tasks?view=list', act: async (page) => { await page.getByRole('checkbox', { name: 'Assignades a mi' }).uncheck(); await page.getByRole('button', { name: 'Selecciona', exact: true }).click(); await page.getByRole('checkbox', { name: /^Selecciona «/ }).first().check() } },
  // ui-review B ronda 3: the filters with a priority chosen (on a phone, behind «Filtres», opened).
  { name: 'tasks-filters', role: 'admin', path: '/tasks?view=list', act: async (page) => { const toggle = page.getByRole('button', { name: /^Filtres/ }); if (await toggle.isVisible()) await toggle.click(); await page.getByRole('combobox', { name: 'Prioritat', exact: true }).selectOption('high,urgent') } },
  { name: 'tasks-new', role: 'admin', path: '/tasks', act: async (page) => { await page.getByRole('button', { name: 'Nova tasca', exact: true }).click(); await page.getByRole('dialog', { name: 'Nova tasca' }).waitFor() } },
  { name: 'requests', role: 'admin', path: '/requests' },
  { name: 'request-detail', role: 'admin', path: `/requests/${state.requestId}` },
  { name: 'planning', role: 'admin', path: '/planning' },
  { name: 'planning-dialog', role: 'admin', path: '/planning', open: 'Nou bloc' },
  // v0.15.0 calendar: the day view, and «Nou bloc» opened from the slot cursor on today's overlapping blocks (warning).
  // The week view above has the due row, the sessions strip, the «!» and the line for now (seed).
  { name: 'planning-day', role: 'admin', path: '/planning?view=day' },
  // v0.16.0 «Mou a una altra àrea…»: the preview with clean-up (Web Acme to Estudi: Mia loses it) and a refused one
  // (to the personal area: the open portal and Mia's hours).
  { name: 'project-move', role: 'admin', path: `${P}?tab=settings`, open: 'Mou a una altra àrea…', act: async (page) => {
    await page.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: 'Estudi' })
    await page.getByRole('dialog').getByText(/^Mia E2E:/).waitFor()
  } },
  { name: 'project-move-blocked', role: 'admin', path: `${P}?tab=settings`, open: 'Mou a una altra àrea…', act: async (page) => {
    await page.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: 'Personal (només tu)' })
    await page.getByRole('dialog').getByRole('alert').waitFor()
  } },
  // v0.17.0 month close (last month): the list, a draft (Beta: hours, a fixed-price project, a cost), its «Tanca el mes»
  // confirmation, a closed one (Gamma) and its «Marca com a enviat» dialog.
  // v0.18.0 hour bank: the card on «Seguiment» (admin and member) and its terms on «Configuració» (v0.38.0).
  // v0.30.0 project health: the portfolio (admin and member), the «Salut» card of a project at risk, its acknowledgement
  // form, and the thresholds in Settings.
  { name: 'projects-portfolio', role: 'admin', path: '/projects?tab=portfolio' },
  { name: 'projects-portfolio-member', role: 'member', path: '/projects?tab=portfolio&level=at_risk,off_track' },
  { name: 'project-health-card', role: 'admin', path: `/projects/${state.healthProjectId}?tab=tracking` },
  { name: 'project-health-ack', role: 'admin', path: `/projects/${state.healthProjectId}?tab=tracking`, open: 'Ho sé: «Fites vençudes»' },
  { name: 'settings-health', role: 'admin', path: '/settings?tab=health' },
  // v0.38.0 visual redesign: «Seguiment» with the budget editor open, the tasks' team view and the projects list
  // (the timeline, as `projects` above, is the default view).
  { name: 'project-tracking-budget', role: 'admin', path: `${P}?tab=tracking`, open: 'Canvia el pressupost' },
  { name: 'tasks-team', role: 'admin', path: '/tasks?view=team' },
  // v0.34.0 themes OR-3: the theme editor (a new theme, with the server's contrast report) and an import read before
  // editing (the theme read, its ignored keys and the sample).
  { name: 'theme-editor', role: 'admin', path: '/settings?tab=appearance', open: 'Nou tema', act: async (page) => {
    await page.locator('dialog[data-theme-editor] [data-contrast-report]').waitFor()
  } },
  { name: 'theme-import', role: 'admin', path: '/settings?tab=appearance', open: 'Importar JSON', act: async (page) => {
    await page.getByLabel('Enganxa el tema').fill('@plugin "daisyui/theme" { name: "a11y"; --color-base-200: #f4f1ea; --color-primary: #35506b; --radius-box: 1rem; }')
    await page.getByRole('button', { name: 'Llegeix', exact: true }).click()
    await page.locator('dialog[data-theme-editor] [data-ignored-keys]').waitFor()
  } },
  { name: 'hour-bank-card', role: 'admin', path: `/projects/${state.bankProjectId}?tab=tracking` },
  { name: 'hour-bank-card-member', role: 'member', path: `/projects/${state.bankProjectId}?tab=tracking` },
  { name: 'hour-bank-terms', role: 'admin', path: `/projects/${state.bankProjectId}?tab=settings` },
  { name: 'project-sessions', role: 'admin', path: `${P}?tab=tracking&sessions=open` },
  // v0.19.0 capacity: the view (admin and member) and one person's week in detail.
  { name: 'capacity', role: 'admin', path: '/planning?view=capacity' },
  { name: 'capacity-member', role: 'member', path: '/planning?view=capacity' },
  { name: 'capacity-week', role: 'admin', path: '/planning?view=capacity', act: async (page) => {
    await page.getByRole('button', { name: /^Mia E2E, Setmana del / }).nth(1).click()
    await page.getByRole('heading', { name: /^Mia E2E · Setmana del / }).waitFor()
  } },
  { name: 'month-close', role: 'admin', path: '/finance?tab=close' },
  { name: 'month-close-draft', role: 'admin', path: '/finance?tab=close', act: async (page) => {
    await page.getByRole('button', { name: 'Revisa: Beta Serveis · Sense societat · EUR' }).click()
    await page.getByRole('heading', { name: 'Beta Serveis · Sense societat · EUR' }).waitFor()
  } },
  { name: 'month-close-confirm', role: 'admin', path: '/finance?tab=close', act: async (page) => {
    await page.getByRole('button', { name: 'Revisa: Beta Serveis · Sense societat · EUR' }).click()
    await page.getByRole('button', { name: 'Tanca el mes' }).click()
    await page.getByRole('dialog', { name: /^Tancar .* per a Beta Serveis$/ }).waitFor()
  } },
  { name: 'month-close-closed', role: 'admin', path: '/finance?tab=close', act: async (page) => {
    await page.getByRole('button', { name: 'Revisa: Gamma Fictícia · Sense societat · EUR' }).click()
    await page.getByRole('link', { name: 'Exporta CSV (conceptes)' }).waitFor()
  } },
  { name: 'month-close-sent', role: 'admin', path: '/finance?tab=close', act: async (page) => {
    await page.getByRole('button', { name: 'Revisa: Gamma Fictícia · Sense societat · EUR' }).click()
    await page.getByRole('button', { name: 'Marca com a enviat' }).click()
    await page.getByRole('dialog', { name: 'La factura ja s\'ha fet' }).waitFor()
  } },
  { name: 'planning-quick', role: 'admin', path: '/planning?view=week', act: async (page) => {
    await page.locator('.plan-cursor').focus()
    const name = await page.evaluate(() => document.getElementById(document.activeElement!.getAttribute('aria-activedescendant')!)?.textContent ?? '')
    const [, h, m] = /, (\d\d):(\d\d)–/.exec(name)!
    const steps = (13 * 60 + 30 - (Number(h) * 60 + Number(m))) / 15
    for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'ArrowDown' : 'ArrowUp')
    await page.keyboard.press('Enter')
    await page.getByRole('dialog', { name: 'Nou bloc' }).getByText(/Se solapa amb un altre bloc/).waitFor()
    await page.getByRole('dialog', { name: 'Nou bloc' }).getByRole('option', { name: /Revisar l'entrega/ }).waitFor()
  } },
  { name: 'time', role: 'admin', path: '/time' },
  { name: 'finance', role: 'admin', path: '/finance' },
  // Settings sections are pages of their own (`?tab=`), reached from the section list (or the menu on a phone).
  ...['general', 'areas', 'people', 'entities', 'rates', 'notifications', 'time', 'appearance', 'keyboard', 'import', 'api', 'agents', 'integrations'].map(tab => ({ name: `settings-${tab}`, role: 'admin' as Role, path: `/settings?tab=${tab}` })),
  // v0.49.0 well-done: the section (one waiting, some hung), writing one, a project's own and someone's tree.
  { name: 'well-done', role: 'admin', path: '/well-done' },
  { name: 'well-done-write', role: 'admin', path: '/well-done', open: 'Escriu-ne una', act: async (page) => { await page.getByRole('radio', { name: 'Per a mi' }).check(); await page.getByText('Prepara les notes privades').waitFor() } },
  { name: 'project-well-done', role: 'admin', path: `${P}?tab=wellDone` },
  { name: 'well-done-strip', role: 'admin', path: '/today', act: async (page) => { await page.locator('.hung').first().click(); await page.getByRole('dialog', { name: 'Coses ben fetes' }).waitFor() } },
  { name: 'today-member', role: 'member', path: '/today' },
  { name: 'palette', role: 'member', path: '/today', open: 'keyboard:ControlOrMeta+k' },
  { name: 'shortcuts-help', role: 'member', path: '/today', open: 'keyboard:Shift+?' },
  { name: 'shortcuts-page', role: 'member', path: '/shortcuts' },
  { name: 'shortcuts-page-key', role: 'member', path: '/shortcuts', open: 'S: estat' },
  { name: 'proposals', role: 'admin', path: '/proposals' },
  { name: 'proposal-detail', role: 'admin', path: `/proposals/${state.proposalId}` },
  { name: 'proposal-reject', role: 'admin', path: `/proposals/${state.proposalId}`, open: 'Rebutja' },
  { name: 'conversations', role: 'admin', path: '/conversations' },
  { name: 'conversations-new', role: 'admin', path: '/conversations', open: 'Nova conversa' },
  { name: 'conversation', role: 'admin', path: `/conversations/${state.threadId}` },
  { name: 'conversation-proposal', role: 'admin', path: `/conversations/${state.threadId}`, open: 'summary:Proposta' },
  { name: 'oauth-consent', role: 'admin', path: `/oauth/consent?${CONSENT_QS}`, mock: { clientName: 'Claude Code', clientId: 'https://claude.ai/oauth/claude-code-client-metadata', clientHost: 'claude.ai', redirectHost: '127.0.0.1:53682', loopback: true, requestedScope: 'write' } },
  { name: 'oauth-consent-invalid', role: 'admin', path: '/oauth/consent?client_id=http%3A%2F%2Fnot-https.example%2Fmeta' },
  { name: 'calendar-connected', role: 'admin', path: '/settings?tab=calendar' },
  { name: 'calendar-disconnected', role: 'member', path: '/settings?tab=calendar' },
  { name: 'calendar-caldav-form', role: 'member', path: '/settings?tab=calendar', open: 'Connecta iCloud o CalDAV' },
  { name: 'calendar-reauth', role: 'admin', path: '/settings?tab=calendar', mockFetch: { url: '**/api/v1/me/calendar', json: { available: { google: false, caldav: true }, connection: { provider: 'caldav', serverUrl: 'https://caldav.example.test', username: 'admin@e2e.test', calendarId: null, calendarReady: false, calendars: [{ url: 'https://caldav.example.test/h/a/', name: 'Casa' }], busyCalendars: null, status: 'reauth', lastErrorCode: 'calendar_auth_failed', lastSyncedAt: null, createdAt: '2026-11-11T08:00:00.000Z' } } } },
  // v0.9.0 automatitzacions: rules of a project (enabled with a run, paused), the editor, the dry run, the log, the
  // installation rules, webhook destinations and an agent's rule proposal.
  { name: 'project-Automatitzacions', role: 'admin', path: `${P}?tab=automations` },
  { name: 'automation-editor', role: 'admin', path: `${P}?tab=automations`, open: 'Nova regla' },
  { name: 'automation-edit', role: 'admin', path: `${P}?tab=automations`, open: 'Edita' },
  // Dry run and log live under «Més accions» of each rule (here: the enabled one).
  { name: 'automation-test', role: 'admin', path: `${P}?tab=automations`, act: async (page) => { const rule = page.locator('article').filter({ has: page.getByRole('button', { name: 'Desactiva', exact: true }) }).first(); await rule.locator('summary').click(); await rule.getByRole('button', { name: 'Prova', exact: true }).click() } },
  { name: 'automation-runs', role: 'admin', path: `${P}?tab=automations`, act: async (page) => { const rule = page.locator('article').filter({ has: page.getByRole('button', { name: 'Desactiva', exact: true }) }).first(); await rule.locator('summary').click(); await rule.getByRole('button', { name: 'Registre', exact: true }).click() } },
  { name: 'automation-paused-review', role: 'admin', path: `${P}?tab=automations`, open: "Revisa l'error" },
  { name: 'settings-automations', role: 'admin', path: '/settings?tab=automations' },
  // v0.21.0 assistant: the admin's switch, limits and usage; my own section; the history with a card; the side panel.
  { name: 'settings-assistant-admin', role: 'admin', path: '/settings?tab=integrations' },
  { name: 'settings-assistant-mine', role: 'member', path: '/settings?tab=assistant' },
  { name: 'assistant-page', role: 'admin', path: `/assistant?thread=${state.assistantThreadId}`, act: async (page) => {
    await page.getByRole('group', { name: /^Confirma-ho abans que es faci/ }).waitFor()
  } },
  { name: 'assistant-change-set', role: 'admin', path: `/assistant?thread=${state.assistantThreadId}`, act: async (page) => {
    await page.getByRole('region', { name: 'Canvis trets de la transcripció' }).waitFor()
  } },
  { name: 'assistant-transcript-form', role: 'admin', path: `/assistant?thread=${state.assistantThreadId}`, act: async (page) => {
    await page.getByRole('button', { name: 'Enganxa una transcripció' }).click()
    await page.getByRole('textbox', { name: 'Transcripció o notes' }).waitFor()
  } },
  { name: 'assistant-panel', role: 'admin', path: '/today', act: async (page) => {
    await page.getByRole('button', { name: /^Assistent/ }).first().click()
    const panel = page.getByRole('dialog', { name: 'Assistent' })
    // The conversations: on the side on a desktop, in a menu on a phone.
    const menu = panel.locator('summary[aria-label="Converses"]')
    if (await menu.isVisible()) await menu.click()
    await panel.getByRole('button', { name: /^Pressupost de Web Acme/ }).filter({ visible: true }).first().click()
    await panel.getByRole('group', { name: /^Confirma-ho abans que es faci/ }).waitFor()
  } },
  // assistant-modal: the quick bar (Ctrl/⌘ + J) with «Continue the last one».
  { name: 'assistant-quick', role: 'admin', path: '/today', act: async (page) => {
    await page.keyboard.press('Control+j')
    await page.getByRole('dialog', { name: 'Pregunta ràpida' }).getByRole('button', { name: /^Continua «/ }).waitFor()
  } },
  { name: 'assistant-panel-notice', role: 'member', path: '/today', act: async (page) => {
    await page.getByRole('button', { name: /^Assistent/ }).first().click()
    await page.getByRole('dialog', { name: 'Assistent' }).getByRole('button', { name: 'Entesos, comencem' }).waitFor()
  } },
  { name: 'settings-webhooks', role: 'admin', path: '/settings?tab=webhooks' },
  { name: 'settings-webhooks-log', role: 'admin', path: '/settings?tab=webhooks', open: 'Registre' },
  { name: 'proposal-rule', role: 'admin', path: `/proposals/${state.ruleProposalId}` },
  // v0.10.0 clients i pipeline: the board with amounts (admin) and without (member), the list, the team's next steps,
  // the lost dialog, the client record with its timeline and every form on it.
  { name: 'clients-member', role: 'member', path: '/clients?view=kanban' },
  { name: 'clients-more', role: 'admin', path: '/clients?view=kanban', open: 'Més' },
  { name: 'clients-list', role: 'admin', path: '/clients?view=list' },
  { name: 'clients-steps', role: 'admin', path: '/clients?view=steps' },
  { name: 'clients-lost-dialog', role: 'admin', path: '/clients?view=list', open: "~canvia l'etapa de Fusteria Prova", act: async (page) => {
    await page.getByRole('menuitemradio', { name: 'Perdut…' }).click()
    await page.getByRole('dialog', { name: /Fusteria Prova/ }).waitFor()
  } },
  { name: 'client-record', role: 'admin', path: `/clients/${state.clientId}` },
  { name: 'client-record-member', role: 'member', path: `/clients/${state.clientId}` },
  { name: 'client-activity-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Reunió' },
  // v0.38.0 (visual-redesign OR-12): the record's other tabs and the header's stage menu.
  { name: 'client-record-projects', role: 'admin', path: `/clients/${state.clientId}?tab=projects` },
  { name: 'client-record-billing', role: 'admin', path: `/clients/${state.clientId}?tab=billing` },
  { name: 'client-record-data', role: 'admin', path: `/clients/${state.clientId}?tab=data` },
  // client-portal OR-7: the client's «Portal» tab and its access dialogs.
  { name: 'client-record-portal', role: 'admin', path: `/clients/${state.clientId}?tab=portal` },
  { name: 'client-record-portal-member', role: 'member', path: `/clients/${state.clientId}?tab=portal` },
  { name: 'client-portal-invite', role: 'admin', path: `/clients/${state.clientId}?tab=portal`, open: 'Convida algú' },
  { name: 'client-portal-person', role: 'admin', path: `/clients/${state.clientId}?tab=portal`, open: 'Gestiona l\'accés: Carla Client' },
  { name: 'client-record-stage', role: 'admin', path: `/clients/${state.clientId}`, open: '~Canvia l\'etapa' },
  { name: 'client-record-feed', role: 'admin', path: `/clients/${state.clientId}`, act: async (page) => { const more = page.getByRole('button', { name: /^Mostra'n/ }); if (await more.count()) await more.click() } },
  { name: 'client-step-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Planifica' },
  { name: 'client-step-done', role: 'admin', path: `/clients/${state.clientId}`, open: '~Completa…: Trucar per la factura' },
  { name: 'client-planned-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Nova oferta' },
  { name: 'client-planned-win', role: 'admin', path: `/clients/${state.clientId}`, open: '~Guanyada: Botiga' },
  { name: 'client-planned-lose', role: 'admin', path: `/clients/${state.clientId}`, open: '~Perduda: Botiga' },
  // v0.11.0 llista ràpida i objectius: Today with the goals strip and the list (decide, carried, done, repetition), every
  // form and menu of an item, the Done history, the Goals page (week, month, new, a past period's summary) and goals.
  { name: 'quick-more', role: 'admin', path: '/today', open: 'Afegeix amb detalls…' },
  { name: 'quick-edit', role: 'admin', path: '/today', open: 'Accions: Revisar els correus', then: 'Edita' },
  { name: 'quick-edit-series', role: 'admin', path: '/today', open: 'Accions: Mirar la bústia compartida', act: async (page) => { await page.getByRole('button', { name: 'Edita', exact: true }).first().click(); await page.getByRole('button', { name: 'Converteix en tasca', exact: true }).first().click() } },
  { name: 'quick-move', role: 'admin', path: '/today', open: 'Accions: Trucar al gestor' },
  { name: 'quick-decide', role: 'admin', path: '/today', open: 'Reprograma: Actualitzar la intranet' },
  { name: 'quick-done', role: 'admin', path: '/quick-list/done' },
  { name: 'goals', role: 'admin', path: '/goals' },
  { name: 'goals-month', role: 'admin', path: '/goals', open: 'Mes' },
  { name: 'goals-new', role: 'admin', path: '/goals', open: 'Nou objectiu' },
  { name: 'goals-past', role: 'admin', path: `/goals?period=week&start=${state.lastMonday}` },
  { name: 'goals-member', role: 'member', path: '/goals' },
  { name: 'goal-counter', role: 'admin', path: `/goals/${state.goalId}` },
  { name: 'goal-counter-edit', role: 'admin', path: `/goals/${state.goalId}`, open: 'Edita' },
  { name: 'goal-items', role: 'admin', path: `/goals/${state.itemsGoalId}` },
  { name: 'goal-items-member', role: 'member', path: `/goals/${state.itemsGoalId}` },
  { name: 'portal', role: 'client', path: '/portal' },
  { name: 'portal-project', role: 'client', path: `/portal/projects/${state.projectId}` },
  // client-portal OR-4: a finished project, the files and conversations of one, and what the team puts on the client's home.
  { name: 'portal-finished', role: 'client', path: `/portal/projects/${state.finishedProjectId}` },
  { name: 'portal-files', role: 'client', path: `/portal/projects/${state.projectId}/files` },
  { name: 'portal-conversations', role: 'client', path: `/portal/projects/${state.projectId}/conversations` },
  // client-portal OR-7: preparing a first opening, its review, who sees a portal, and a paused one.
  { name: 'project-portal-setup', role: 'admin', path: `/projects/${state.unopenedProjectId}?tab=portal`, act: previewAtEnd },
  { name: 'project-portal-open', role: 'admin', path: `/projects/${state.unopenedProjectId}?tab=portal`, open: 'Revisa i obre\'l', act: previewAtEnd },
  { name: 'project-portal-access', role: 'admin', path: `${P}?tab=portal`, open: 'Qui hi entra' },
  { name: 'project-portal-paused', role: 'admin', path: `/projects/${state.pausedProjectId}?tab=portal` },
  { name: 'project-portal-milestones', role: 'admin', path: `${P}?tab=portal`, open: 'Fita' },
  { name: 'project-portal-link', role: 'admin', path: `${P}?tab=portal`, open: 'Enllaç fix' },
  { name: 'project-portal-contact', role: 'admin', path: `${P}?tab=portal`, open: 'Contacte' },
  { name: 'portal-review', role: 'client', path: `/portal/projects/${state.projectId}/files/${state.deliverableId}` },
  { name: 'portal-change-request', role: 'client', path: `/portal/projects/${state.projectId}/files/${state.deliverableId}`, open: 'Vull canvis' },
  // client-portal OR-3: the dialogs that answer an ask, and on the team side a new ask and a response.
  { name: 'portal-ask-photos', role: 'client', path: `/portal/projects/${state.projectId}`, open: '~Tria fotos' },
  { name: 'portal-ask-files', role: 'client', path: `/portal/projects/${state.projectId}`, open: '~Tria fitxers' },
  { name: 'portal-ask-text', role: 'client', path: `/portal/projects/${state.projectId}`, open: '~Escriu-ho' },
  { name: 'portal-ask-sent', role: 'client', path: `/portal/projects/${state.projectId}/files`, open: '~Mira : Fotos' },
  // client-portal OR-5: a file the client brought, sending more, a closed conversation and «Escriu-nos».
  { name: 'portal-document', role: 'client', path: `/portal/projects/${state.projectId}/files`, open: '~Mira : briefing' },
  { name: 'portal-upload', role: 'client', path: `/portal/projects/${state.projectId}/files`, open: 'Envia fitxers' },
  { name: 'portal-conversation-closed', role: 'client', path: `/portal/projects/${state.projectId}/conversations?c=client_request:${state.closedRequestId}` },
  { name: 'project-ask-new', role: 'admin', path: `${P}?tab=portal`, open: '~Petició' },
  { name: 'project-ask-response', role: 'admin', path: `${P}?tab=portal`, open: '~Mira les fotos' },
  // client-portal OR-6: answering a client's file, and reviewing what is prepared.
  { name: 'project-portal-review', role: 'admin', path: `${P}?tab=portal`, open: 'Revisa i publica' },
  { name: 'portal-write', role: 'client', path: `/portal/projects/${state.projectId}/conversations`, open: 'Escriu-nos' },
  { name: 'portal-request', role: 'client', path: `/portal/requests/${state.requestId}` },
  { name: 'portal-notifications', role: 'client', path: '/portal/notifications' },
  // v0.12.0 block-editor: the task sheet, the block editor's «/» menu, block menu, shortcuts, «ask an agent» and a review.
  { name: 'task-sheet', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: sheetReady },
  { name: 'editor-slash', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/') ; await page.getByRole('listbox', { name: 'Blocs' }).waitFor() } },
  { name: 'editor-block-menu', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.press('Escape'); await page.keyboard.press('Enter'); await page.getByRole('menu', { name: 'Opcions del bloc' }).waitFor() } },
  { name: 'editor-shortcuts', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/dreceres'); await page.keyboard.press('Enter'); await page.getByRole('dialog', { name: 'Dreceres' }).waitFor() } },
  { name: 'editor-ask-agent', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/agent'); await page.keyboard.press('Enter'); await page.getByRole('dialog', { name: /Demana a un agent/ }).waitFor() } },
  { name: 'editor-review', role: 'admin', path: `/tasks?task=${state.reviewTaskId}`, act: async (page) => { await sheetReady(page); await page.getByRole('button', { name: 'Revisa: Ajudant E2E' }).click(); await page.getByRole('region', { name: 'Canvis suggerits' }).waitFor() } },
  // v0.13.0 task-board: the board on Tasks, «Mou…» open, a folded column opened, and the column buttons (wide) / the
  // status select (phone).
  { name: 'board-tasks', role: 'admin', path: '/tasks?view=board', act: boardReady },
  { name: 'board-move-menu', role: 'admin', path: `${P}?tab=board`, act: async (page) => { await boardReady(page); await page.getByRole('button', { name: /^Mou… / }).first().click(); await page.getByRole('list', { name: /^Mou «/ }).first().waitFor() } },
  { name: 'board-open-done', role: 'admin', path: '/tasks?view=board', act: async (page) => { await boardReady(page); const open = page.getByRole('button', { name: /^Feta \d+ en 2 setmanes: desplega/ }); if (await open.count()) await open.click(); const pick = page.getByRole('combobox', { name: 'Estat que es mostra' }); if (await pick.count()) await pick.selectOption('done') } },
  { name: 'board-column-jump', role: 'admin', path: `${P}?tab=board`, act: async (page) => { await boardReady(page); const go = page.getByRole('button', { name: /^Ves a En revisió/ }); if (await go.count()) await go.click(); else await page.getByRole('combobox', { name: 'Estat que es mostra' }).selectOption('in_review') } },
  // v0.14.0 task-hours-by-day: «Afegeix temps fet» empty (Time), with rows spread and placed (task sheet), and with
  // a row that does not fit and a total that does not add up.
  { name: 'worked-empty', role: 'admin', path: '/time', open: 'Afegeix temps fet', act: workedOpen },
  { name: 'worked-preview', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => {
    await sheetReady(page)
    await page.getByRole('button', { name: 'Afegeix temps fet', exact: true }).click()
    const dlg = await workedOpen(page)
    // Both rows on past days: the first row starts as today, where 1 h 30 only fits once the day is that old
    // (the view failed when the suite ran shortly after midnight).
    await dlg.getByLabel('Dia', { exact: true }).first().fill(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Andorra' }).format(Date.now() - 86_400_000))
    await dlg.getByLabel('Total (opcional)').fill('3h')
    await dlg.getByRole('button', { name: 'Afegeix un dia', exact: true }).click()
    await dlg.getByRole('button', { name: 'Reparteix', exact: true }).click()
    await dlg.getByText('Les 2 files estan a punt.').waitFor()
  } },
  { name: 'worked-errors', role: 'admin', path: '/time', open: 'Afegeix temps fet', act: async (page) => {
    const dlg = await workedOpen(page)
    await dlg.getByLabel('Tasca').selectOption({ index: 1 })
    await dlg.getByLabel('Total (opcional)').fill('5h')
    await dlg.getByLabel('Durada').fill('2h')
    await dlg.getByLabel('Inici (opcional)').fill('23:30')
    await dlg.getByRole('button', { name: 'Afegeix un dia', exact: true }).click()
    await dlg.getByLabel('Durada').nth(1).fill('1h')
    await dlg.getByText('Passaria de mitjanit. Comença abans o posa-hi menys temps.').waitFor()
    await dlg.getByText('Una fila no hi cap: revisa-la.').waitFor()
  } },
  { name: 'portal-bell', role: 'client', path: '/portal', open: '~Obre els avisos' },
  // v0.36.3: the team's bell open (a sheet on a phone), and with «No llegits primer» and its «Ja llegits» list.
  { name: 'team-bell', role: 'admin', path: '/today', open: '~Obre els avisos' },
  { name: 'team-bell-unread-first', role: 'admin', path: '/today', open: '~Obre els avisos', act: async (page) => { await page.getByRole('button', { name: 'No llegits primer' }).click(); await page.locator('[data-notice-group="unread"]').waitFor() } },
  { name: 'portal-bell-unread-first', role: 'client', path: '/portal', open: '~Obre els avisos', act: async (page) => { await page.getByRole('button', { name: 'No llegits primer' }).click(); await expect(page.getByRole('button', { name: 'No llegits primer' })).toHaveAttribute('aria-pressed', 'true') } },
  // v0.23.0 project templates: the tab, a template's page (editable and read-only), the save dialog, and the picker with
  // its preview in the new-project form and the win form.
  { name: 'templates', role: 'admin', path: '/projects?tab=templates' },
  { name: 'template-new', role: 'admin', path: '/projects?tab=templates', open: 'Nova plantilla' },
  { name: 'template-page', role: 'admin', path: `/projects/templates/${state.templateId}`, act: async (page) => { await page.locator('summary', { hasText: 'Més detalls' }).first().click() } },
  { name: 'template-page-member', role: 'member', path: `/projects/templates/${state.templateId}` },
  { name: 'template-unshare', role: 'admin', path: `/projects/templates/${state.templateId}`, open: 'Deixa de compartir' },
  { name: 'project-save-template', role: 'admin', path: `${P}?tab=settings`, open: 'Desa com a plantilla' },
  { name: 'project-new-template', role: 'admin', path: `/projects?template=${state.templateId}`, act: templatePreview },
  { name: 'client-planned-win-template', role: 'admin', path: `/clients/${state.clientId}`, open: '~Guanyada: Botiga', act: async (page) => {
    await page.getByRole('combobox', { name: 'Plantilla (opcional)' }).selectOption({ label: 'Web corporativa' })
    await templatePreview(page)
  } },
  // v0.26.0 accounting-invoicing: the tabs (Vendes and Configuració since v0.29.0), an invoice draft and its «Emet» confirmation, an issued invoice with a
  // payment and its dialogs (payment, «Rectifica» for the whole invoice and for some lines, «Envia»), a sent quote with a billing plan (editing it, accepting it)
  // and the client's «Pressupostos i factures».
  ...['Factures', 'Factures recurrents', 'Pressupostos', 'Catàleg'].map(tab => ({ name: `accounting-${tab}`, role: 'admin' as Role, path: '/accounting/sales', tab })),
  { name: 'accounting-recurring-create', role: 'admin', path: '/accounting/sales?tab=recurring', open: 'Nou contracte', act: async (page) => {
    await page.getByLabel('Concepte', { exact: true }).fill('Manteniment')
    await page.getByLabel(/Quota neta/).fill('150')
    const client = page.getByRole('combobox', { name: 'Client' })
    await client.fill('Client Ex')
    await page.getByRole('option', { name: 'Client Exemple' }).click()
    await expect(page.getByRole('button', { name: 'Crea el contracte' })).toBeEnabled()
  } },
  { name: 'accounting-Configuració', role: 'admin', path: '/accounting/settings' },
  // The lists' «Nova factura» form with the client combobox open, «Filtres» open with its client combobox, and the
  // forms that open on demand in the catalogue and the settings.
  { name: 'accounting-new-invoice', role: 'admin', path: '/accounting/sales', tab: 'Factures', open: 'Nova factura', act: async (page) => {
    await page.getByRole('combobox', { name: 'Client' }).pressSequentially('Client')
    await page.getByRole('option', { name: 'Client Exemple' }).waitFor()
  } },
  { name: 'accounting-quote-filters', role: 'admin', path: '/accounting/sales', tab: 'Pressupostos', act: async (page) => {
    await page.getByRole('button', { name: /^Filtres/ }).click()
    await page.getByRole('combobox', { name: 'Client' }).click()
    await page.getByRole('option', { name: 'Tots els clients' }).waitFor()
  } },
  { name: 'accounting-catalog-form', role: 'admin', path: '/accounting/sales', tab: 'Catàleg', open: 'Nou article' },
  { name: 'accounting-config-forms', role: 'admin', path: '/accounting/settings', act: async (page) => {
    for (const name of ['Afegeix un compte', 'Afegeix un impost', 'Afegeix un motiu']) await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('textbox', { name: 'Text legal' }).waitFor()
  } },
  { name: 'invoice-draft', role: 'admin', path: `/accounting/invoices/${state.draftInvoiceId}` },
  { name: 'invoice-issue-confirm', role: 'admin', path: `/accounting/invoices/${state.draftInvoiceId}`, open: 'Emet', act: async (page) => { await page.getByRole('dialog', { name: /^Vols emetre-la amb el número / }).waitFor() } },
  { name: 'invoice-issued', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}` },
  { name: 'invoice-payment', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}`, open: 'Registra un cobrament', act: async (page) => { await page.getByRole('dialog', { name: /^Registra un cobrament de / }).waitFor() } },
  { name: 'invoice-rectify', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}`, open: 'Rectifica', act: async (page) => { await page.getByRole('dialog', { name: /^Rectificar la factura / }).waitFor() } },
  { name: 'invoice-rectify-lines', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}`, open: 'Rectifica', act: async (page) => {
    const d = page.getByRole('dialog', { name: /^Rectificar la factura / })
    await d.getByRole('radio', { name: /Només algunes línies/ }).check()
    await d.getByRole('checkbox').first().check()
    await d.getByRole('textbox', { name: /^Redueix la base en/ }).fill('10')
    await d.getByText('Es redueix en').waitFor()
  } },
  { name: 'invoice-send', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}`, open: 'Envia', act: async (page) => { await page.getByRole('dialog', { name: /^Envia / }).getByRole('button', { name: 'Marca com a enviada' }).waitFor() } },
  { name: 'quote-sent', role: 'admin', path: `/accounting/quotes/${state.quoteId}` },
  { name: 'quote-plan-edit', role: 'admin', path: `/accounting/quotes/${state.quoteId}`, open: 'Edita el pla', act: async (page) => { await page.getByText(/^Assignat /).waitFor() } },
  { name: 'quote-accept', role: 'admin', path: `/accounting/quotes/${state.quoteId}`, open: 'Marca com a acceptat', act: async (page) => { await page.getByRole('dialog', { name: /^Accepta / }).waitFor() } },
  { name: 'quote-more-actions', role: 'admin', path: `/accounting/quotes/${state.quoteId}`, open: 'Més accions', act: async (page) => { await page.getByRole('button', { name: 'Marca com a rebutjat' }).waitFor() } },
  { name: 'invoice-draft-other', role: 'admin', path: `/accounting/invoices/${state.draftInvoiceId}`, open: 'summary:Altres dades', act: async (page) => { await page.getByRole('combobox', { name: 'Compte bancari del document' }).waitFor() } },
  { name: 'credit-note-draft', role: 'admin', path: `/accounting/invoices/${state.creditNoteId}` },
  { name: 'quote-draft', role: 'admin', path: `/accounting/quotes/${state.plannedQuoteId}`, act: async (page) => { await page.getByRole('region', { name: 'Línies proposades' }).waitFor() } },
  { name: 'month-close-invoice', role: 'admin', path: '/finance?tab=close', act: async (page) => {
    await page.getByRole('button', { name: 'Revisa: Client Exemple · Exemple Serveis · EUR' }).click()
    await page.getByRole('button', { name: 'Crea l\'esborrany de factura' }).waitFor()
  } },
  { name: 'client-accounting', role: 'admin', path: `/clients/${state.accountingClientId}?tab=billing`, act: async (page) => { await page.getByRole('heading', { name: 'Pressupostos i factures' }).waitFor() } },
  // Sending a sent quote again (PDF first, then «Registra el reenviament»), the share dialog with a link made, and the
  // conflict panel of a draft someone else saved meanwhile.
  { name: 'quote-resend', role: 'admin', path: `/accounting/quotes/${state.quoteId}`, open: 'Més accions', act: async (page) => {
    await page.getByRole('button', { name: 'Torna a enviar' }).click()
    await page.getByRole('dialog', { name: /^Torna a enviar el pressupost / }).getByRole('button', { name: 'Registra el reenviament' }).waitFor()
  } },
  { name: 'invoice-share', role: 'admin', path: `/accounting/invoices/${state.issuedInvoiceId}`, open: 'Comparteix un enllaç', act: async (page) => {
    const d = page.getByRole('dialog', { name: /^Comparteix / })
    await d.getByRole('button', { name: 'Crea l\'enllaç' }).click()
    await d.getByRole('button', { name: 'Copia l\'enllaç' }).waitFor()
  } },
  { name: 'invoice-conflict', role: 'admin', path: '/accounting', act: async (page) => {
    const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, notes: 'Nota inicial', lines: [{ description: 'Línia', quantity: '1', unitPrice: '100' }] } })
    const draft = await made.json() as { id: string, version: number }
    await page.goto(`/accounting/invoices/${draft.id}`)
    await page.waitForLoadState('networkidle')
    await page.locator('summary', { hasText: 'Altres dades' }).click()
    await page.getByRole('textbox', { name: /^Notes del document/ }).fill('Nota meva')
    await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, notes: 'Nota seva' } })
    await page.getByRole('button', { name: 'Desa', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Notes del document' }).waitFor()
    // Its buttons mid-screen, not under the phone's sticky save bar.
    await page.getByRole('button', { name: 'Desa amb aquesta tria' }).evaluate(el => el.scrollIntoView({ block: 'center' }))
  } },
  // UI/UX round 3: a conflict on the lines with «Compara les línies» open and «Revisa el conflicte» in the bar; the
  // current version that could not be read (with «Torna-ho a provar»); and a billing plan changed meanwhile, with
  // «Revisa els canvis» open.
  { name: 'invoice-conflict-lines', role: 'admin', path: '/accounting', act: async (page) => {
    const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, notes: 'Nota inicial', lines: [{ description: 'Disseny', quantity: '2', unitPrice: '100' }] } })
    const draft = await made.json() as { id: string, version: number, lines: { id: string }[] }
    await page.goto(`/accounting/invoices/${draft.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('textbox', { name: 'Concepte' }).fill('Disseny web')
    await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, lines: [{ id: draft.lines[0]!.id, description: 'Disseny de marca', quantity: '2', unitPrice: '100' }, { description: 'Hosting', quantity: '1', unitPrice: '20' }] } })
    await page.getByRole('button', { name: 'Desa', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Línies' }).waitFor()
    await page.locator('summary', { hasText: 'Compara les línies' }).click()
    await page.getByText('Diferent: concepte').waitFor()
  } },
  // UI/UX round 4: lines reordered on both sides (same content): positions in both versions and «Ordre diferent».
  { name: 'invoice-conflict-order', role: 'admin', path: '/accounting', act: async (page) => {
    const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, lines: ['Alfa', 'Beta', 'Gamma'].map(description => ({ description, quantity: '1', unitPrice: '100' })) } })
    const draft = await made.json() as { id: string, version: number, lines: { id: string, description: string, taxRateId: string | null, taxExemptionId: string | null }[] }
    await page.goto(`/accounting/invoices/${draft.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Puja la línia 2' }).click()
    const [a, b, c] = draft.lines
    await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, lines: [a, c, b].map(l => ({ id: l!.id, description: l!.description, quantity: '1', unitPrice: '100', taxRateId: l!.taxRateId, taxExemptionId: l!.taxExemptionId })) } })
    await page.getByRole('button', { name: 'Desa', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Línies' }).waitFor()
    await page.locator('summary', { hasText: 'Compara les línies' }).click()
    await page.getByText('Ordre diferent', { exact: true }).first().waitFor()
  } },
  { name: 'invoice-conflict-unread', role: 'admin', path: '/accounting', act: async (page) => {
    const made = await page.request.post('/api/v1/invoices', { data: { clientId: state.accountingClientId, notes: 'Nota inicial', lines: [{ description: 'Línia', quantity: '1', unitPrice: '100' }] } })
    const draft = await made.json() as { id: string, version: number }
    await page.goto(`/accounting/invoices/${draft.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('textbox', { name: 'Concepte' }).fill('Línia meva')
    await page.request.patch(`/api/v1/invoices/${draft.id}`, { data: { version: draft.version, notes: 'Nota seva' } })
    await page.route(`**/api/v1/invoices/${draft.id}`, route => (route.request().method() === 'GET' ? route.abort('failed') : route.continue()))
    await page.getByRole('button', { name: 'Desa', exact: true }).click()
    await page.getByRole('button', { name: 'Torna-ho a provar' }).waitFor()
  } },
  { name: 'quote-plan-conflict', role: 'admin', path: '/accounting', act: async (page) => {
    const res = await page.request.post('/api/v1/quotes', { data: { clientId: state.accountingClientId, lines: [{ description: 'Obra', quantity: '1', unitPrice: '1000.00' }] } })
    let quote = await res.json() as { id: string, version: number, billingPlan: { milestones: { id: string }[] } }
    quote = await (await page.request.put(`/api/v1/quotes/${quote.id}/billing-plan`, { data: { version: quote.version, milestones: [{ label: 'Inici', percent: '50' }, { label: 'Final', percent: '50' }] } })).json()
    await page.goto(`/accounting/quotes/${quote.id}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: 'Edita el pla' }).click()
    await page.getByRole('textbox', { name: 'Fita 1' }).fill('Arrencada')
    const [a, b] = quote.billingPlan.milestones
    await page.request.put(`/api/v1/quotes/${quote.id}/billing-plan`, { data: { version: quote.version, milestones: [{ id: a!.id, label: 'Inici', percent: '40' }, { id: b!.id, label: 'Final', percent: '60' }] } })
    await page.getByRole('region', { name: 'Facturació' }).getByRole('button', { name: 'Desa', exact: true }).click()
    await page.locator('summary', { hasText: 'Revisa els canvis' }).click()
    await page.getByText('Desat ara').waitFor()
  } },
  // v0.27.0 accounting-expenses (OR-10): the three new tabs (and their forms), the list's filters with the project
  // combobox open, «Exporta» and «Per categoria» open; an expense overdue with a receipt and a project, its pay dialog,
  // and one archived, in the closed period, to confirm and to review; the short form, and with its tax lines and
  // «Altres dades» open; the settings' «Categories», «Retencions» and «Període tancat» forms.
  ...['Despeses', 'Proveïdors', 'Recurrents'].map(tab => ({ name: `accounting-${tab}`, role: 'admin' as Role, path: '/accounting/expenses', tab })),
  { name: 'expenses-filters', role: 'admin', path: '/accounting/expenses', tab: 'Despeses', act: async (page) => {
    await page.getByRole('button', { name: /^Filtres/ }).click()
    await page.getByRole('combobox', { name: 'Projecte' }).click()
    await page.getByRole('option', { name: 'Qualsevol projecte' }).waitFor()
  } },
  { name: 'expenses-exports', role: 'admin', path: '/accounting/expenses', tab: 'Despeses', open: 'summary:Exporta', act: async (page) => { await page.getByRole('link', { name: 'Llibre de factures rebudes (CSV)' }).waitFor() } },
  { name: 'expenses-by-category', role: 'admin', path: '/accounting/expenses', tab: 'Despeses', open: 'summary:Per categoria', act: async (page) => { await page.getByRole('table').first().waitFor() } },
  { name: 'accounting-supplier-form', role: 'admin', path: '/accounting/expenses', tab: 'Proveïdors', open: 'Nou proveïdor' },
  { name: 'accounting-recurring-form', role: 'admin', path: '/accounting/expenses', tab: 'Recurrents', open: 'Nova recurrent' },
  { name: 'accounting-expense-config-forms', role: 'admin', path: '/accounting/settings', act: async (page) => {
    for (const name of ['Afegeix una retenció', 'Afegeix una categoria']) await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('heading', { name: 'Període tancat', exact: true }).first().waitFor()
  } },
  { name: 'expense-page', role: 'admin', path: `/accounting/expenses/${ids.expenseId}`, act: async (page) => { await page.getByRole('link', { name: 'Baixa tiquet-paper.png' }).waitFor() } },
  { name: 'expense-pay', role: 'admin', path: `/accounting/expenses/${ids.expenseId}`, open: 'Marca com a pagada', act: async (page) => { await page.getByRole('dialog', { name: /^Marca com a pagada: / }).waitFor() } },
  { name: 'expense-archived', role: 'admin', path: `/accounting/expenses/${ids.archivedExpenseId}` },
  { name: 'expense-locked', role: 'admin', path: `/accounting/expenses/${ids['locked:a11y']}` },
  { name: 'expense-to-confirm', role: 'admin', path: `/accounting/expenses/${ids['toConfirm:a11y']}` },
  { name: 'expense-to-review', role: 'admin', path: `/accounting/expenses/${ids['toReview:a11y']}` },
  { name: 'expense-new', role: 'admin', path: '/accounting/expenses/new' },
  { name: 'expense-new-lines', role: 'admin', path: '/accounting/expenses/new', act: async (page) => {
    await page.getByRole('combobox', { name: 'Categoria' }).selectOption({ label: 'Altres' })
    await page.getByRole('textbox', { name: 'Total (EUR)' }).fill('100')
    await page.getByRole('checkbox', { name: /^Desglossa l'impost/ }).check()
    await page.getByRole('button', { name: 'Afegeix una línia' }).click()
    await page.getByRole('group', { name: 'Línia 2', exact: true }).getByRole('textbox', { name: 'Base', exact: true }).fill('50')
    await page.locator('summary', { hasText: 'Altres dades' }).click()
    await page.getByRole('region', { name: 'Totals' }).getByText(/^Total$/).waitFor()
  } },
  // v0.28.0 accounting-assets (OR-10): the «Actius» tab, its filters with the person combobox open and «Exporta» open; a
  // new asset with the server's preview; an asset with a file and every year of its schedule open, its revise and
  // dispose dialogs; one sold (the disposal card), one in use before Whitespring and one fully depreciated; the convert
  // dialog with two rows on a suggested expense; the settings' asset categories form and «Amortització»; and the expense
  // summary with its investments and the period's depreciation.
  { name: 'accounting-Actius', role: 'admin', path: '/accounting/expenses', tab: 'Actius' },
  { name: 'assets-filters', role: 'admin', path: '/accounting/expenses', tab: 'Actius', act: async (page) => {
    await page.getByRole('button', { name: /^Filtres/ }).click()
    await page.getByRole('combobox', { name: 'Persona que el té' }).click()
    await page.getByRole('option', { name: 'Qualsevol persona' }).waitFor()
  } },
  { name: 'assets-exports', role: 'admin', path: '/accounting/expenses', tab: 'Actius', open: 'summary:Exporta', act: async (page) => { await page.getByRole('link', { name: /^Registre de \d{4} \(CSV\)$/ }).waitFor() } },
  { name: 'asset-new-preview', role: 'admin', path: '/accounting/assets/new', act: async (page) => {
    await page.getByRole('textbox', { name: 'Nom' }).fill('Impressora a11y')
    await page.getByRole('combobox', { name: 'Categoria' }).selectOption({ label: 'Equips informàtics' })
    await page.getByRole('textbox', { name: 'Cost (EUR)' }).fill('960')
    await page.getByRole('region', { name: 'Amortització', exact: true }).getByText('20,00 €').waitFor()
  } },
  { name: 'asset-page', role: 'admin', path: `/accounting/assets/${ids.assetId}`, act: async (page) => {
    await page.getByRole('link', { name: 'Baixa garantia.png' }).waitFor()
    await page.getByRole('region', { name: 'Quadre d\'amortització' }).locator('details').evaluateAll(years => years.forEach((d) => { (d as HTMLDetailsElement).open = true }))
  } },
  { name: 'asset-revise', role: 'admin', path: `/accounting/assets/${ids.assetId}`, open: 'Revisa la vida útil', act: async (page) => { await page.getByRole('dialog', { name: 'Revisa la vida útil o el valor residual' }).waitFor() } },
  { name: 'asset-dispose', role: 'admin', path: `/accounting/assets/${ids.assetId}`, open: 'Dona de baixa', act: async (page) => { await page.getByRole('dialog', { name: /^Dona de baixa A-\d{4}/ }).getByRole('combobox', { name: 'Factura de venda' }).waitFor() } },
  { name: 'asset-disposed', role: 'admin', path: `/accounting/assets/${ids.disposedAssetId}`, act: async (page) => { await page.getByText(/^Benefici de |^Pèrdua de /).waitFor() } },
  { name: 'asset-opening', role: 'admin', path: `/accounting/assets/${ids.openingAssetId}` },
  { name: 'asset-depreciated', role: 'admin', path: `/accounting/assets/${ids.depreciatedAssetId}` },
  { name: 'expense-convert', role: 'admin', path: `/accounting/expenses/${ids['convert:a11y']}`, open: 'Converteix en actiu', act: async (page) => {
    const dialog = page.getByRole('dialog', { name: 'Converteix en actius' })
    await dialog.getByRole('button', { name: 'Afegeix un actiu' }).click()
    await dialog.getByRole('group', { name: 'Actiu 2', exact: true }).waitFor()
  } },
  { name: 'accounting-asset-config-forms', role: 'admin', path: '/accounting/settings', act: async (page) => {
    await page.getByRole('button', { name: 'Afegeix una categoria d\'actiu', exact: true }).click()
    await page.getByRole('heading', { name: 'Nova categoria d\'actiu' }).waitFor()
    await page.getByRole('heading', { name: 'Amortització', exact: true }).waitFor()
  } },
  { name: 'expenses-by-category-assets', role: 'admin', path: '/accounting/expenses', tab: 'Despeses', open: 'summary:Per categoria', act: async (page) => {
    await page.getByText('Inversions', { exact: true }).waitFor()
    // The category table stays with the note about what became assets (code judge round 2).
    await page.getByRole('region', { name: 'Per categoria', exact: true }).getByRole('table').waitFor()
    await page.getByRole('region', { name: 'Amortització del període' }).waitFor()
  } },
  // v0.29.0 accounting-treasury (OR-8): the home by «Facturat», by «Cobrat i pagat», in dollars (expenses do not apply)
  // and with every chart's table and every breakdown by days overdue open; a company with nothing yet and a failed load (both answered by the test, reached client-side);
  // an account with its movements and its transfer and adjustment dialogs; Configuració › Comptes editing a cash box;
  // Vendes with «Exporta» open; and the two lists a figure opens, with their filters open.
  { name: 'accounting-home', role: 'admin', path: '/accounting', act: homeDrawn },
  { name: 'accounting-home-cash', role: 'admin', path: '/accounting?basis=cash', act: homeDrawn },
  // v0.41.0 payroll-dividends: Personal i socis with each tab, the payroll form with the server's calculation (CASS, net
  // and cost) and the dividend form with its net; the payroll settings are in «accounting-Configuració».
  ...['Nòmines', 'Dividends', 'Empleats', 'Socis'].map(tab => ({ name: `accounting-people-${tab}`, role: 'admin' as Role, path: '/accounting/people', tab })),
  { name: 'payroll-form', role: 'admin', path: '/accounting/people', tab: 'Nòmines', open: 'Nova nòmina', act: async (page) => {
    await page.getByRole('combobox', { name: 'Empleat' }).selectOption({ label: 'Empleada de Prova' })
    await page.getByRole('textbox', { name: 'Brut', exact: true }).fill('1850')
    await page.getByRole('checkbox', { name: 'Ja s\'ha pagat' }).check()
    await page.locator('#payroll-form dl').getByText('Cost per a l\'empresa').waitFor()
  } },
  { name: 'distribution-form', role: 'admin', path: '/accounting/people', tab: 'Dividends', open: 'Nou dividend', act: async (page) => {
    await page.getByRole('textbox', { name: 'Brut', exact: true }).fill('810')
    await page.locator('#distribution-form').getByText('Net pagat').waitFor()
  } },
  { name: 'employee-form', role: 'admin', path: '/accounting/people', tab: 'Empleats', open: 'Nou empleat' },
  { name: 'partner-form', role: 'admin', path: '/accounting/people', tab: 'Socis', open: 'Nou soci' },
  { name: 'accounting-home-usd', role: 'admin', path: '/accounting?currency=USD', act: async (page) => {
    // Expenses are only in euros: no result, said in words (and one line says there is nothing in dollars in the period).
    await page.getByText('Resultat no disponible: les despeses es registren en EUR.').first().waitFor()
  } },
  { name: 'accounting-home-data', role: 'admin', path: '/accounting', act: async (page) => {
    await homeDrawn(page)
    const show = page.getByRole('button', { name: /^Mostra la taula mensual/ })
    while (await show.count()) await show.first().click()
    // Every account, not only the first three (UI review round 4).
    const accounts = page.getByRole('region', { name: /^Comptes/ }).getByRole('button', { name: /^Mostra'n \d+ més$/ })
    if (await accounts.count()) await accounts.click()
    // The breakdowns by days overdue are folded under «Vençut ▾» (v0.35.0): open them.
    const folded = page.getByRole('button', { name: /^Vençut — /, expanded: false })
    while (await folded.count()) await folded.first().click()
    await page.getByRole('region', { name: 'Dades: Flux de caixa' }).getByRole('table').waitFor()
  } },
  { name: 'accounting-home-empty', role: 'admin', path: '/accounting', spa: true, before: async (page) => {
    await page.route('**/api/v1/accounting/dashboard**', async (r) => {
      const d = await (await r.fetch()).json() as Record<string, unknown>
      const none = (o: unknown) => ({ ...(o as Record<string, unknown>), count: 0 })
      // The server says a company never recorded anything (`firstSteps`, code review round 5).
      r.fulfill({ json: { ...d, hasActivity: false, firstSteps: true, receivables: none(d.receivables), payables: none(d.payables), accounts: [], latest: { invoices: [], expenses: [], payments: [] } } })
    })
  }, act: async (page) => { await page.getByRole('heading', { name: 'Encara no hi ha moviments a Exemple Serveis' }).waitFor() } },
  { name: 'accounting-home-error', role: 'admin', path: '/accounting', spa: true, before: async (page) => {
    await page.route('**/api/v1/accounting/dashboard**', r => r.fulfill({ status: 500, json: { statusCode: 500, message: 'Internal Server Error' } }))
  }, act: async (page) => { await page.getByRole('button', { name: 'Torna-ho a provar' }).waitFor() } },
  { name: 'account-page', role: 'admin', path: `/accounting/accounts/${ids.mainAccountId}`, act: async (page) => { await page.getByRole('region', { name: /^Moviments de Compte principal del / }).waitFor() } },
  { name: 'account-transfer', role: 'admin', path: `/accounting/accounts/${ids.mainAccountId}`, open: 'Transferència', act: async (page) => {
    await page.getByRole('dialog', { name: 'Transferència des de Compte principal' }).getByRole('combobox', { name: 'Al compte' }).and(page.locator(':enabled')).waitFor()
  } },
  { name: 'account-adjustment', role: 'admin', path: `/accounting/accounts/${ids.mainAccountId}`, open: 'Ajust', act: async (page) => { await page.getByRole('dialog', { name: 'Ajust de Compte principal' }).waitFor() } },
  { name: 'accounting-accounts-edit', role: 'admin', path: '/accounting/settings', act: async (page) => {
    await page.getByRole('button', { name: 'Edita Caixa de l\'oficina', exact: true }).click()
    await page.getByRole('heading', { name: 'Edita Caixa de l\'oficina' }).waitFor()
  } },
  { name: 'accounting-sales-exports', role: 'admin', path: '/accounting/sales', tab: 'Factures', open: 'summary:Exporta', act: async (page) => { await page.getByRole('link', { name: 'Registre de cobraments (CSV)' }).waitFor() } },
  { name: 'accounting-sales-overdue', role: 'admin', path: '/accounting/sales?tab=invoices&paymentStatus=overdue', act: async (page) => { await page.getByRole('group', { name: 'Filtres' }).waitFor() } },
  { name: 'accounting-expenses-overdue', role: 'admin', path: '/accounting/expenses?tab=expenses&payment=overdue', act: async (page) => { await page.getByRole('group', { name: 'Filtres' }).waitFor() } },
  // v0.25.0 installable app (OR-8): «Instal·la l'app» as this browser offers it, as an iPhone needs it and from the
  // portal; a chosen app icon before it is saved and one that is refused; the «Sense connexió» strip (team and
  // portal) and the new-version notice; the page served without network; and push on this device in the states the
  // e2e installation (no push keys) cannot reach by itself, with the API answered here. «On» needs a real device
  // registration: it is audited in push.spec.ts. Settings → Avisos without push is `settings-notifications`, above.
  { name: 'install-dialog', role: 'admin', path: '/today', act: openInstall },
  { name: 'install-dialog-iphone', role: 'admin', path: '/today', before: pretendIphone, act: openInstall },
  { name: 'install-dialog-portal', role: 'client', path: '/portal/notifications', open: 'Instal·la l\'app' },
  { name: 'app-icon-preview', role: 'admin', path: '/settings?tab=general', act: async (page) => {
    await page.getByRole('region', { name: 'Icona de l\'app' }).getByLabel('Imatge quadrada').setInputFiles('public/icons/maskable-512.png')
    await page.getByText('Vista prèvia: encara no s\'ha desat.').waitFor()
  } },
  { name: 'app-icon-refused', role: 'admin', path: '/settings?tab=general', act: async (page) => {
    const card = page.getByRole('region', { name: 'Icona de l\'app' })
    await card.getByLabel('Imatge quadrada').setInputFiles('public/icons/icon-192.png')
    await card.getByRole('alert').waitFor()
  } },
  { name: 'connection-offline', role: 'admin', path: '/today', act: goOffline },
  { name: 'connection-offline-portal', role: 'client', path: '/portal', act: goOffline },
  { name: 'new-version', role: 'admin', path: '/today', act: async (page) => {
    // What Nuxt does when the build id it polls has changed.
    await page.evaluate(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $nuxt: { callHook: (n: string, m: unknown) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$nuxt.callHook('app:manifest:update', { id: 'next', timestamp: Date.now() }))
    await page.locator('[data-new-version]').getByRole('button', { name: 'Recarrega' }).waitFor()
  } },
  { name: 'new-version-ask', role: 'admin', path: '/today', act: async (page) => {
    // What Nuxt does when the build id it polls has changed.
    await page.evaluate(() => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $nuxt: { callHook: (n: string, m: unknown) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$nuxt.callHook('app:manifest:update', { id: 'next', timestamp: Date.now() }))
    await page.locator('[data-new-version]').getByRole('button', { name: 'Recarrega' }).click()
    await page.getByRole('dialog').filter({ hasText: 'Vols recarregar la pàgina ara?' }).waitFor()
  } },
  { name: 'offline-page', role: null, path: '/offline' },
  { name: 'push-devices', role: 'admin', path: '/settings?tab=notifications', spa: true, before: page => pushAnswers(page, 'default'), act: async (page) => {
    await page.locator('[data-push-state="off"]').waitFor()
    await page.getByRole('button', { name: 'Envia una prova a Safari · iPhone' }).click()
    await page.locator('[data-push]').getByText(/^El servei de notificacions ha acceptat la prova/).waitFor()
  } },
  { name: 'push-blocked', role: 'member', path: '/settings?tab=notifications', spa: true, before: page => pushAnswers(page, 'denied'), act: async (page) => { await page.locator('[data-push-state="denied"]').waitFor() } },
  { name: 'push-iphone-tab', role: 'member', path: '/settings?tab=notifications', spa: true, before: async (page) => {
    await pushAnswers(page, 'default')
    await pretendIphone(page)
    await page.addInitScript(() => { delete (window as unknown as { PushManager?: unknown }).PushManager })
  }, act: async (page) => { await page.locator('[data-push-state="ios_install"]').waitFor() } },
]

/** The accounting home with its figures and its charts drawn (the drawings come in their own chunk). */
async function homeDrawn(page: Page) {
  await page.getByRole('region', { name: 'Flux de caixa', exact: true }).waitFor()
  await page.locator('.chart-plot svg').first().waitFor()
}

/** «Instal·la l'app» lives at the foot of the menu; on a phone the menu is behind «Més». */
async function openInstall(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) < 1024) await page.getByRole('button', { name: /^Més/ }).click()
  await page.getByRole('button', { name: 'Instal·la l\'app', exact: true }).click()
  await page.getByRole('dialog', { name: 'Instal·la l\'app' }).waitFor()
}
async function pretendIphone(page: Page) {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' }))
}
/** The network goes with the app open: the strip says so (axe runs in the page and needs no network). */
async function goOffline(page: Page) {
  await page.context().setOffline(true)
  await page.locator('[data-connection]').getByText('Sense connexió').waitFor()
}
/**
 * An installation that sends push, with two devices of mine, answered by the test (the e2e server has no push keys);
 * `permission` is what the browser says about notifications for this address (the headless shell always says denied).
 */
async function pushAnswers(page: Page, permission: 'default' | 'denied') {
  await page.addInitScript((p) => Object.defineProperty(Notification, 'permission', { get: () => p }), permission)
  await page.route('**/api/v1/push/config', r => r.fulfill({ json: { enabled: true, publicKey: 'BA1Hxzyi1RUM1b5wjxsn7nGxAszw2u61m164i3MrAIxHF6YK5h4SDYic-dRuU_RCPCfA5aq9ojSwk5Y2EmClBPs' } }))
  await page.route('**/api/v1/me/push-subscriptions', r => r.fulfill({ json: [
    { id: '7d0c3a52-6c0e-4e0e-9a43-1f2d3c4b5a60', label: 'Safari · iPhone', createdAt: '2026-11-28T09:00:00.000Z', lastSuccessAt: '2026-12-01T17:20:00.000Z', current: false },
    { id: '7d0c3a52-6c0e-4e0e-9a43-1f2d3c4b5a61', label: null, createdAt: '2026-12-01T10:00:00.000Z', lastSuccessAt: null, current: false },
  ] }))
  await page.route('**/api/v1/me/push-subscriptions/*/test', r => r.fulfill({ json: { status: 'sent', code: null } }))
}

/** Day 0 and a person for «Disseny», then the server's preview. */
async function templatePreview(page: Page) {
  const area = page.locator('#new-project').getByRole('combobox', { name: 'Àrea', exact: true })
  if (await area.count()) await area.selectOption({ label: 'Estudi' })
  await page.getByLabel("Data d'inici").fill('2027-02-01')
  await page.getByRole('combobox', { name: 'Disseny' }).selectOption({ label: 'Mia E2E' })
  await page.getByRole('button', { name: 'Vista prèvia', exact: true }).click()
  await page.getByRole('heading', { name: 'Què es crearà' }).waitFor()
}

async function workedOpen(page: Page) {
  const dlg = page.getByRole('dialog', { name: /^Afegeix temps fet/ })
  await dlg.waitFor()
  return dlg
}

/** The preview's own bottom bar covers whatever is at its fold: looked at from the end, where nothing is under it. */
async function previewAtEnd(page: Page) {
  const frame = page.frameLocator('iframe')
  await frame.locator('.team-draft-mark').waitFor()
  await frame.locator('html').evaluate(e => e.ownerDocument.defaultView!.scrollTo(0, e.scrollHeight))
}
async function boardReady(page: Page) {
  await page.locator('.board').waitFor()
}
/** The sheet is there with its description: the editor, or «Afegeix una descripció» when there is none. */
async function sheetReady(page: Page) {
  await page.locator('dialog.task-sheet .be-doc, dialog.task-sheet .sheet-add-desc').first().waitFor()
}
/** The cursor at the end of the description, in a new empty paragraph (where «/» opens the menu). */
async function editorAtEnd(page: Page) {
  await sheetReady(page)
  const add = page.locator('dialog.task-sheet .sheet-add-desc')
  if (await add.count()) await add.click()
  const doc = page.locator('dialog.task-sheet .be-doc')
  await doc.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
}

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
      if (v.before) await v.before(page)
      if (v.spa) {
        await page.goto('/today')
        await page.waitForLoadState('networkidle')
        await page.evaluate(p => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(p), v.path)
        await page.locator('h1').first().waitFor()
      }
      else if (v.mockFetch) {
        // A state the fixture cannot hold at the same time (e.g. "reconnect"): answered by the test, reached client-side.
        await page.route(v.mockFetch.url, r => r.fulfill({ json: v.mockFetch!.json }))
        await page.goto('/today')
        await page.waitForLoadState('networkidle')
        await page.evaluate(p => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(p), v.path)
        await page.getByRole('heading', { name: 'El meu calendari' }).waitFor()
      }
      else if (v.mock) {
        await page.route('**/oauth/request?**', r => r.fulfill({ json: v.mock }))
        await page.goto('/today')
        await page.waitForLoadState('networkidle')
        await page.evaluate(p => (document.querySelector('#__nuxt') as unknown as { __vue_app__: { config: { globalProperties: { $router: { push: (x: string) => Promise<void> } } } } }).__vue_app__.config.globalProperties.$router.push(p), v.path)
        await page.getByRole('button', { name: 'Permet', exact: true }).waitFor()
      }
      else await page.goto(v.path)
      await page.waitForLoadState('networkidle')
      if (v.tab) await page.getByRole('tab', { name: v.tab, exact: true }).click()
      if (v.open?.startsWith('keyboard:')) await page.keyboard.press(v.open.slice(9))
      else if (v.open?.startsWith('summary:')) await page.locator('summary', { hasText: v.open.slice(8) }).first().click()
      else if (v.open?.startsWith('~')) await page.getByRole('button', { name: v.open.slice(1) }).first().click()
      else if (v.open) await page.getByRole('button', { name: v.open, exact: true }).first().click()
      if (v.then) await page.getByRole('button', { name: v.then, exact: true }).first().click()
      if (v.act) await v.act(page)
      await page.waitForTimeout(300)
      expect(await audit(page)).toEqual([])
      // 375 px: no horizontal page scroll (wide tables scroll inside their own container).
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
    })
  })
}

// v0.34.0 themes: Today, Tasks, a project and Settings › Aparença under each preset other than «Automàtic» (that one is
// every view above), with the admin's preference set through the API and given back after each view. A chosen theme
// does not follow the system, so the light projects only.
const THEMED = [['today', '/today'], ['tasks', '/tasks'], ['project', `${P}?tab=tasks`], ['settings', '/settings?tab=appearance']] as const
for (const theme of ['whitespring-light', 'whitespring-dark', 'dracula', 'nord', 'solarized-light']) {
  test.describe(() => {
    test.use({ storageState: 'e2e/.state/admin.json' })
    test.afterEach(async ({ page }) => {
      expect((await page.request.patch('/api/v1/me/preferences', { data: { theme: null } })).ok()).toBe(true)
    })
    for (const [name, path] of THEMED) {
      test(`theme ${theme} ${name}`, async ({ page }) => {
        test.skip(test.info().project.name.endsWith('-dark'), 'a chosen theme does not follow the system')
        expect((await page.request.patch('/api/v1/me/preferences', { data: { theme } })).ok()).toBe(true)
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await page.waitForTimeout(300)
        expect(await audit(page)).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      })
    }
  })
}
