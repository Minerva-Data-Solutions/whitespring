// A19 matrix (decision 05): every view × desktop / 375 px × light / dark, zero serious or critical axe violations
// (WCAG 2.0/2.1/2.2 A and AA + best practices). Moderate/minor findings must be listed in EXCEPTIONS with a reason.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const state = JSON.parse(readFileSync('e2e/.state/creds.json', 'utf8')) as { accountingClientId: string, creditNoteId: string, plannedQuoteId: string, draftInvoiceId: string, issuedInvoiceId: string, quoteId: string, templateId: string, assistantThreadId: string, bankProjectId: string, projectId: string, pendingInvite: string, requestId: string, proposalId: string, threadId: string, ruleProposalId: string, clientId: string, goalId: string, itemsGoalId: string, lastMonday: string, sheetTaskId: string, reviewTaskId: string }
type Role = 'admin' | 'member' | 'client' | null
interface View { name: string, role: Role, path: string, tab?: string, open?: string, then?: string, mock?: Record<string, unknown>, mockFetch?: { url: string, json: unknown }, act?: (page: Page) => Promise<void> }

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
  ...['Llista', 'Tauler', 'Fites', 'Actualitzacions', 'Lliurables', 'Sol·licituds', 'Documents del client', 'Hores', 'Economia', 'Edita'].map(tab => ({ name: `project-${tab}`, role: 'admin' as Role, path: P, tab })),
  // The in-app confirmation dialog (useConfirm), opened from a milestone's delete button.
  { name: 'confirm-dialog', role: 'admin', path: P, tab: 'Fites', open: '~Elimina: Primera versió' },
  { name: 'tasks', role: 'admin', path: '/tasks' },
  { name: 'requests', role: 'admin', path: '/requests' },
  { name: 'request-detail', role: 'admin', path: `/requests/${state.requestId}` },
  { name: 'planning', role: 'admin', path: '/planning' },
  { name: 'planning-dialog', role: 'admin', path: '/planning', open: 'Nou bloc' },
  // v0.15.0 calendar: the day view, and «Nou bloc» opened from the slot cursor on today's overlapping blocks (warning).
  // The week view above has the due row, the sessions strip, the «!» and the line for now (seed).
  { name: 'planning-day', role: 'admin', path: '/planning?view=day' },
  // v0.16.0 «Mou a una altra àrea…»: the preview with clean-up (Web Acme to Estudi: Mia loses it) and a refused one
  // (to the personal area: the open portal and Mia's hours).
  { name: 'project-move', role: 'admin', path: P, tab: 'Edita', open: 'Mou a una altra àrea…', act: async (page) => {
    await page.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: 'Estudi' })
    await page.getByRole('dialog').getByText(/^Mia E2E:/).waitFor()
  } },
  { name: 'project-move-blocked', role: 'admin', path: P, tab: 'Edita', open: 'Mou a una altra àrea…', act: async (page) => {
    await page.getByRole('combobox', { name: 'Àrea de destí' }).selectOption({ label: 'Personal (només tu)' })
    await page.getByRole('dialog').getByRole('alert').waitFor()
  } },
  // v0.17.0 month close (last month): the list, a draft (Beta: hours, a fixed-price project, a cost), its «Tanca el mes»
  // confirmation, a closed one (Gamma) and its «Marca com a enviat» dialog.
  // v0.18.0 hour bank: the card on «Hores» (admin and member) and its terms on «Edita».
  { name: 'hour-bank-card', role: 'admin', path: `/projects/${state.bankProjectId}`, tab: 'Hores' },
  { name: 'hour-bank-card-member', role: 'member', path: `/projects/${state.bankProjectId}`, tab: 'Hores' },
  { name: 'hour-bank-terms', role: 'admin', path: `/projects/${state.bankProjectId}`, tab: 'Edita' },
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
  ...['general', 'areas', 'people', 'entities', 'rates', 'notifications', 'time', 'import', 'api', 'agents', 'integrations'].map(tab => ({ name: `settings-${tab}`, role: 'admin' as Role, path: `/settings?tab=${tab}` })),
  { name: 'today-member', role: 'member', path: '/today' },
  { name: 'palette', role: 'member', path: '/today', open: 'keyboard:ControlOrMeta+k' },
  { name: 'shortcuts-help', role: 'member', path: '/today', open: 'keyboard:Shift+?' },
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
  { name: 'project-Automatitzacions', role: 'admin', path: P, tab: 'Automatitzacions' },
  { name: 'automation-editor', role: 'admin', path: P, tab: 'Automatitzacions', open: 'Nova regla' },
  { name: 'automation-edit', role: 'admin', path: P, tab: 'Automatitzacions', open: 'Edita' },
  { name: 'automation-test', role: 'admin', path: P, tab: 'Automatitzacions', open: 'Prova' },
  { name: 'automation-runs', role: 'admin', path: P, tab: 'Automatitzacions', open: 'Registre' },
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
    await panel.locator('summary[aria-label="Fils recents"]').click()
    await panel.getByRole('button', { name: 'Pressupost de Web Acme' }).click()
    await panel.getByRole('group', { name: /^Confirma-ho abans que es faci/ }).waitFor()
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
  { name: 'clients-member', role: 'member', path: '/clients' },
  { name: 'clients-list', role: 'admin', path: '/clients', open: 'Llista' },
  { name: 'clients-steps', role: 'admin', path: '/clients', open: 'Propers passos' },
  { name: 'clients-lost-dialog', role: 'admin', path: '/clients', open: '~Mou… Fusteria Prova', then: 'Perdut' },
  { name: 'client-record', role: 'admin', path: `/clients/${state.clientId}` },
  { name: 'client-record-member', role: 'member', path: `/clients/${state.clientId}` },
  { name: 'client-activity-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Registra' },
  { name: 'client-step-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Planifica' },
  { name: 'client-step-done', role: 'admin', path: `/clients/${state.clientId}`, open: '~Fet: Trucar per la factura' },
  { name: 'client-planned-form', role: 'admin', path: `/clients/${state.clientId}`, open: 'Nou projecte plantejat' },
  { name: 'client-planned-win', role: 'admin', path: `/clients/${state.clientId}`, open: '~Guanyat: crea el projecte: Botiga' },
  { name: 'client-planned-lose', role: 'admin', path: `/clients/${state.clientId}`, open: '~Perduda: Botiga' },
  // v0.11.0 llista ràpida i objectius: Today with the goals strip and the list (decide, carried, done, repetition), every
  // form and menu of an item, the Done history, the Goals page (week, month, new, a past period's summary) and goals.
  { name: 'quick-more', role: 'admin', path: '/today', open: 'Opcions' },
  { name: 'quick-edit', role: 'admin', path: '/today', open: '~Edita: Revisar els correus' },
  { name: 'quick-edit-series', role: 'admin', path: '/today', open: '~Edita: Mirar la bústia compartida', then: 'Converteix en tasca' },
  { name: 'quick-move', role: 'admin', path: '/today', open: '~Mou… Trucar al gestor' },
  { name: 'quick-delete-series', role: 'admin', path: '/today', open: '~Elimina: Mirar la bústia compartida' },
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
  { name: 'portal-change-request', role: 'client', path: `/portal/projects/${state.projectId}`, open: 'Demana canvis' },
  { name: 'portal-new-request', role: 'client', path: `/portal/projects/${state.projectId}`, open: 'Nova sol·licitud' },
  { name: 'portal-request', role: 'client', path: `/portal/requests/${state.requestId}` },
  { name: 'portal-notifications', role: 'client', path: '/portal/notifications' },
  // v0.12.0 block-editor: the task sheet, the block editor's «/» menu, block menu, shortcuts, «ask an agent» and a review.
  { name: 'task-sheet', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: sheetReady },
  { name: 'editor-slash', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/') ; await page.getByRole('listbox', { name: 'Blocs' }).waitFor() } },
  { name: 'editor-block-menu', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.press('Escape'); await page.keyboard.press('Enter'); await page.getByRole('menu', { name: 'Opcions del bloc' }).waitFor() } },
  { name: 'editor-shortcuts', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/dreceres'); await page.keyboard.press('Enter'); await page.getByRole('dialog', { name: 'Dreceres' }).waitFor() } },
  { name: 'editor-ask-agent', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => { await editorAtEnd(page); await page.keyboard.type('/agent'); await page.keyboard.press('Enter'); await page.getByRole('dialog', { name: /Demana a un agent/ }).waitFor() } },
  { name: 'editor-review', role: 'admin', path: `/tasks?task=${state.reviewTaskId}`, act: async (page) => { await sheetReady(page); await page.getByRole('button', { name: 'Revisa: Ajudant E2E' }).click(); await page.getByRole('region', { name: 'Canvis suggerits' }).waitFor() } },
  // v0.13.0 task-board: the board on Tasks, «Mou…» open, a folded column opened, and the minimap (wide) / tabs (phone).
  { name: 'board-tasks', role: 'admin', path: '/tasks?view=board', act: boardReady },
  { name: 'board-move-menu', role: 'admin', path: `${P}`, tab: 'Tauler', act: async (page) => { await boardReady(page); await page.getByRole('button', { name: /^Mou… / }).first().click(); await page.getByRole('list', { name: /^Mou «/ }).first().waitFor() } },
  { name: 'board-open-done', role: 'admin', path: '/tasks?view=board', act: async (page) => { await boardReady(page); const open = page.getByRole('button', { name: /^Feta \d+ en 2 setmanes: desplega/ }); if (await open.count()) await open.click(); const tab = page.getByRole('tab', { name: /^Feta \d+$/ }); if (await tab.count()) await tab.click() } },
  { name: 'board-minimap-jump', role: 'admin', path: `${P}`, tab: 'Tauler', act: async (page) => { await boardReady(page); const go = page.getByRole('button', { name: /^Ves a En revisió/ }); if (await go.count()) await go.click(); else await page.getByRole('tab', { name: /^En revisió \d+$/ }).click() } },
  // v0.14.0 task-hours-by-day: «Afegeix temps fet» empty (Time), with rows spread and placed (task sheet), and with
  // a row that does not fit and a total that does not add up.
  { name: 'worked-empty', role: 'admin', path: '/time', open: 'Afegeix temps fet', act: workedOpen },
  { name: 'worked-preview', role: 'admin', path: `/tasks?task=${state.sheetTaskId}`, act: async (page) => {
    await sheetReady(page)
    await page.getByRole('button', { name: 'Afegeix temps fet', exact: true }).click()
    const dlg = await workedOpen(page)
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
  // v0.23.0 project templates: the tab, a template's page (editable and read-only), the save dialog, and the picker with
  // its preview in the new-project form and the win form.
  { name: 'templates', role: 'admin', path: '/projects?tab=templates' },
  { name: 'template-new', role: 'admin', path: '/projects?tab=templates', open: 'Nova plantilla' },
  { name: 'template-page', role: 'admin', path: `/projects/templates/${state.templateId}`, act: async (page) => { await page.locator('summary', { hasText: 'Més detalls' }).first().click() } },
  { name: 'template-page-member', role: 'member', path: `/projects/templates/${state.templateId}` },
  { name: 'template-unshare', role: 'admin', path: `/projects/templates/${state.templateId}`, open: 'Deixa de compartir' },
  { name: 'project-save-template', role: 'admin', path: P, tab: 'Edita', open: 'Desa com a plantilla' },
  { name: 'project-new-template', role: 'admin', path: `/projects?template=${state.templateId}`, act: templatePreview },
  { name: 'client-planned-win-template', role: 'admin', path: `/clients/${state.clientId}`, open: '~Guanyat: crea el projecte: Botiga', act: async (page) => {
    await page.getByRole('combobox', { name: 'Plantilla (opcional)' }).selectOption({ label: 'Web corporativa' })
    await templatePreview(page)
  } },
  // v0.24.0 accounting-invoicing: the four tabs, an invoice draft and its «Emet» confirmation, an issued invoice with a
  // payment and its dialogs (payment, «Rectifica» for the whole invoice and for some lines, «Envia»), a sent quote with a billing plan (editing it, accepting it)
  // and the client's «Pressupostos i factures».
  ...['Factures', 'Pressupostos', 'Catàleg', 'Configuració'].map(tab => ({ name: `accounting-${tab}`, role: 'admin' as Role, path: '/accounting', tab })),
  // The lists' «Nova factura» form with the client combobox open, «Filtres» open with its client combobox, and the
  // forms that open on demand in the catalogue and the settings.
  { name: 'accounting-new-invoice', role: 'admin', path: '/accounting', tab: 'Factures', open: 'Nova factura', act: async (page) => {
    await page.getByRole('combobox', { name: 'Client' }).pressSequentially('Client')
    await page.getByRole('option', { name: 'Client Exemple' }).waitFor()
  } },
  { name: 'accounting-quote-filters', role: 'admin', path: '/accounting', tab: 'Pressupostos', act: async (page) => {
    await page.getByRole('button', { name: /^Filtres/ }).click()
    await page.getByRole('combobox', { name: 'Client' }).click()
    await page.getByRole('option', { name: 'Tots els clients' }).waitFor()
  } },
  { name: 'accounting-catalog-form', role: 'admin', path: '/accounting', tab: 'Catàleg', open: 'Nou article' },
  { name: 'accounting-config-forms', role: 'admin', path: '/accounting', tab: 'Configuració', act: async (page) => {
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
  { name: 'client-accounting', role: 'admin', path: `/clients/${state.accountingClientId}`, act: async (page) => { await page.getByRole('heading', { name: 'Pressupostos i factures' }).waitFor() } },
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
]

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

async function boardReady(page: Page) {
  await page.locator('.board').waitFor()
}
async function sheetReady(page: Page) {
  await page.locator('dialog.task-sheet .be-doc').waitFor()
}
/** The cursor at the end of the description, in a new empty paragraph (where «/» opens the menu). */
async function editorAtEnd(page: Page) {
  await sheetReady(page)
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
      if (v.mockFetch) {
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
