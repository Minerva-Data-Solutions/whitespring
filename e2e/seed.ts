// E2E fixture (us-diari OR-8): a fresh `whitespring_e2e` database with fictitious data created through the services,
// one account per role and a pending invitation. Writes the generated passwords to e2e/.state (gitignored).
// Never touches any other database. Run with bun: `bun e2e/seed.ts` (the Playwright global setup does it).
import { randomBytes } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'

// E2E_DB_NAME lets two checkouts run the suite at the same time (e.g. whitespring_e2e_feature); it must start with whitespring_e2e.
const dbName = process.env.E2E_DB_NAME ?? 'whitespring_e2e'
if (!/^whitespring_e2e\w*$/.test(dbName)) throw new Error('e2e seed only runs against a whitespring_e2e* database')
const url = new URL(process.env.E2E_DATABASE_URL ?? `postgres://whitespring:whitespring@127.0.0.1:54329/${dbName}`)
if (url.pathname !== `/${dbName}`) throw new Error('e2e seed only runs against a whitespring_e2e* database')
const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: '/whitespring' }).toString() })
await admin.connect()
await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`)
await admin.query(`CREATE DATABASE ${dbName}`)
await admin.end()
const pool = new pg.Pool({ connectionString: url.toString(), max: 1 })
await migrate(drizzle({ client: pool }), { migrationsFolder: './server/database/migrations' })
await pool.end()

process.env.DATABASE_URL = url.toString()
process.env.FILES_DIR = '.data/e2e-files' // same volume as the e2e server (playwright.config.ts)
// Same throwaway key as the e2e server: calendar credentials in the fixture are encrypted with it.
process.env.CALENDAR_ENCRYPTION_KEY = 'ZTJlLW9ubHktY2FsZW5kYXIta2V5LW5vdC1yZWFsLTA='
const { closeDb } = await import('../server/database')
const { loadActor } = await import('../server/services/access/actor')
const { createArea } = await import('../server/services/areas')
const { inviteClientUser } = await import('../server/services/client-access')
const { saveClient } = await import('../server/services/clients')
const { addVersion, createDeliverable, publishVersion } = await import('../server/services/deliverables')
const { acceptInvitation, createBootstrapInvitation, createInvitation } = await import('../server/services/invitations')
const { createBlock } = await import('../server/services/planning')
const { createProject, getProject, saveMilestone, updateProject } = await import('../server/services/projects')
const { publishProjectInfo, setMilestoneSharing, setProjectPortal } = await import('../server/services/publishing')
const { updateSettings, getSettings } = await import('../server/services/settings')
const { portalBeginUpload, portalCreateRequest, portalDecide, portalStoreDocument } = await import('../server/services/portal')
const { picture } = await import('./picture')
const { createClientAsk, portalAddAskFile, portalBeginAskUpload, portalOpenAnswer, portalSubmitAnswer, storeAskFile } = await import('../server/services/portal/asks')
const { publishPortal } = await import('../server/services/portal/publications')
const { createProjectLink } = await import('../server/services/portal/links')
const { getProjectPortal } = await import('../server/services/portal/overview')
const { commentOnRequest, getRequest, setRequestStatus } = await import('../server/services/client-requests')
const { createComment } = await import('../server/services/comments')
const { Readable } = await import('node:stream')
const { createTask } = await import('../server/services/tasks')
const { createEntry } = await import('../server/services/time')
const { createUpdate, publishUpdate } = await import('../server/services/updates')
const { addDays, addMonths, fromZoned, mondayOf, toZoned } = await import('../shared/utils/tz')

const pw = () => `e2e-${randomBytes(12).toString('base64url')}`
const creds = { admin: { email: 'admin@e2e.test', password: pw() }, member: { email: 'mia@e2e.test', password: pw() }, client: { email: 'carla@client.test', password: pw() }, pendingInvite: '' }

const boot = await createBootstrapInvitation({ email: creds.admin.email })
const a = await acceptInvitation({ token: boot.token, name: 'Admin E2E', password: creds.admin.password })
const adm = await loadActor(a.userId!)
const inv = await createInvitation(adm, { email: creds.member.email, role: 'member' })
const m = await acceptInvitation({ token: inv.token, name: 'Mia E2E', password: creds.member.password })
const mia = await loadActor(m.userId!)
creds.pendingInvite = (await createInvitation(adm, { email: 'new@e2e.test', role: 'member' })).token

const { timezone: tz } = await getSettings()
const monday = mondayOf(toZoned(new Date(), tz).date)
const at = (d: number, h: number) => fromZoned(addDays(monday, d), h * 60, tz)
const area = await createArea(adm, { name: 'Equip', visibility: 'all_internal' })
// project-area (v0.16.0): a closed area the admin belongs to (as its creator), a destination for moving a project.
await createArea(adm, { name: 'Estudi', visibility: 'members' })
const acme = await saveClient(adm, { name: 'Acme Fictícia', locale: 'ca', status: 'active', email: 'hola@client.test' })
const web = await createProject(adm, { areaId: area.id, clientId: acme.id, name: 'Web Acme', agreedAmount: '4000.00', budgetMinutes: 2400, dueDate: addDays(monday, 30) })
const support = await createProject(adm, { areaId: area.id, clientId: acme.id, name: 'Suport Acme', contractType: 'hourly', billingIncrementMinutes: 15 })
const t1 = await createTask(adm, web.id, { title: 'Maqueta de la portada', assigneeId: mia.userId, dueDate: addDays(monday, 2), status: 'in_progress' })
const legal = await createTask(adm, web.id, { title: 'Textos legals', status: 'blocked' })
const t3 = await createTask(adm, support.id, { title: 'Incidències del mes', assigneeId: adm.userId })
await saveMilestone(adm, web.id, { title: 'Primera versió', dueDate: addDays(monday, 14) })
await createBlock(adm, { taskId: t3.id, startsAt: at(0, 9), endsAt: at(0, 11) })
await createBlock(adm, { taskId: t1.id, startsAt: at(1, 10), endsAt: at(1, 12), userId: mia.userId })
await createEntry(adm, { taskId: t3.id, startedAt: at(-3, 9), endedAt: at(-3, 10) })
await createEntry(mia, { taskId: t1.id, startedAt: at(-3, 11), endedAt: at(-3, 13) })
// planning-calendar (v0.15.0): on today's column, two blocks that overlap («!»), a session that ended ten minutes ago,
// and open tasks due today (and yesterday, when it is still this week: «Vençuda»), for the axe matrix and the walk. The
// overlap is in the afternoon: on a Monday it must not cover the morning block above, which the touch test drags.
{
  const day = toZoned(new Date(), tz).date
  await createBlock(adm, { taskId: t3.id, startsAt: fromZoned(day, 13 * 60, tz), endsAt: fromZoned(day, 14 * 60 + 30, tz) })
  await createBlock(adm, { taskId: t3.id, startsAt: fromZoned(day, 14 * 60, tz), endsAt: fromZoned(day, 15 * 60, tz) })
  await createEntry(adm, { taskId: t3.id, startedAt: new Date(Date.now() - 70 * 60_000), endedAt: new Date(Date.now() - 10 * 60_000) })
  await createTask(adm, web.id, { title: 'Revisar l\'entrega', assigneeId: adm.userId, dueDate: day })
  if (addDays(day, -1) >= monday) await createTask(adm, web.id, { title: 'Enviar l\'acta revisada', assigneeId: adm.userId, dueDate: addDays(day, -1) })
}

let v = (await getProject(adm, web.id)).version
await setProjectPortal(adm, web.id, { version: v, enabled: true, clientObjective: 'Un web nou abans de l\'estiu.', clientStatus: 'in_progress' })
v = (await getProject(adm, web.id)).version
await publishProjectInfo(adm, web.id, v)
const ms = (await getProject(adm, web.id)).milestones[0]!
await setMilestoneSharing(adm, web.id, ms.id, true)
const up = await createUpdate(adm, web.id, { title: 'Setmana 1', body: 'Hem tancat **l\'estructura** del web.' })
await publishUpdate(adm, up.id, up.version)
const d = await createDeliverable(adm, web.id, { title: 'Maqueta' })
const ver = await addVersion(adm, d.id, { note: 'Primera proposta.', file: { data: Buffer.from('%PDF-1.4\n% e2e\n'), name: 'maqueta.pdf' } })
await publishVersion(adm, ver.id)
const grant = await inviteClientUser(adm, acme.id, { allProjects: true })
const carlaId = (await acceptInvitation({ token: grant.token, name: 'Carla Client', email: creds.client.email, password: creds.client.password })).userId!
const carla = await loadActor(carlaId)
// client-portal OR-2: a picture with two versions (the first one got a change request), for the client's review page.
const cover = await createDeliverable(adm, web.id, { title: 'Portada' })
const first = await addVersion(adm, cover.id, { note: 'Primera idea.', file: { data: picture(1), name: 'portada-v1.png' } })
await publishVersion(adm, first.id)
await portalDecide(carla, first.id, { decision: 'changes_requested', comment: 'Podem posar els mobles més venuts a dalt?' })
// client-portal OR-3: a published ask of each kind still waiting for the client, and one the client has answered.
const askFor = async (kind: 'files' | 'photos' | 'text' | 'answer', title: string, detail: string, dueDate?: string) => {
  const ask = await createClientAsk(adm, web.id, { kind, title, detail, dueDate })
  await publishPortal(adm, web.id, [{ kind: 'ask', id: ask.id, revision: ask.version }])
  return ask
}
await askFor('photos', 'Fotos del taller', 'Amb llum de dia: el banc, les eines i algun moble acabat.', addDays(monday, 9))
await askFor('files', 'El logotip en vectorial', 'El fitxer que us va donar qui el va dibuixar (SVG, PDF o AI).', addDays(monday, 11))
await askFor('text', 'La història del taller', 'Quatre ratlles: quan vau començar i què us agrada fer.')
await askFor('answer', 'Quin horari hi posem?', 'El que voleu que es vegi a la pàgina de contacte.')
const shown = await askFor('photos', 'Fotos de l\'equip', 'Una de cadascú, si pot ser treballant.')
const answer = await portalOpenAnswer(carla, shown.id, {})
for (const [n, name] of [[1, 'taller-1.png'], [2, 'taller-2.png']] as const) {
  const data = picture(n)
  await portalAddAskFile(carla, await portalBeginAskUpload(carla, answer.id, data.length), await storeAskFile(carla, Readable.from([data]), name))
}
await portalSubmitAnswer(carla, answer.id)
const second = await addVersion(adm, cover.id, { note: 'Colors de fusta, i els més venuts a dalt.', file: { data: picture(2), name: 'portada-v2.png' } })
await publishVersion(adm, second.id)
// client-portal OR-4: the client's home — who to write to, two fixed links and the path of milestones; and a second,
// finished project of the same client.
const contactOf = async (projectId: string) => {
  await setProjectPortal(adm, projectId, { version: (await getProject(adm, projectId)).version, contactId: adm.userId })
  const draft = (await getProjectPortal(adm, projectId)).drafts.find(x => x.kind === 'contact')!
  await publishPortal(adm, projectId, [{ kind: 'contact', id: draft.id, revision: draft.revision }])
}
await contactOf(web.id)
for (const [title, url] of [['Web de proves', 'https://proves.acme.example'], ['Reserva una trucada', 'https://agenda.example.com/estudi']] as const) {
  const link = await createProjectLink(adm, web.id, { title, url })
  await publishPortal(adm, web.id, [{ kind: 'link', id: link.id, revision: link.version }])
}
await saveMilestone(adm, web.id, { title: ms.title, position: 1 }, ms.id)
for (const [position, title, days, status] of [[0, 'Idees i estructura', -10, 'done'], [2, 'Botiga en proves', 24, 'open'], [3, 'Web publicat', 30, 'open']] as const) {
  const made = await saveMilestone(adm, web.id, { title, position, status, dueDate: addDays(monday, days) })
  await setMilestoneSharing(adm, web.id, made.id, true)
}
const catalog = await createProject(adm, { areaId: area.id, clientId: acme.id, name: 'Catàleg Acme', status: 'active' })
await setProjectPortal(adm, catalog.id, { version: catalog.version, enabled: true, clientObjective: 'El catàleg ja és a impremta. Gràcies per tot!' })
await publishProjectInfo(adm, catalog.id, (await getProject(adm, catalog.id)).version)
await contactOf(catalog.id)
const printed = await createDeliverable(adm, catalog.id, { title: 'Catàleg imprès' })
await publishVersion(adm, (await addVersion(adm, printed.id, { note: 'La versió que ha anat a impremta.', file: { data: picture(1), name: 'cataleg.png' } })).id)
await updateProject(adm, catalog.id, (await getProject(adm, catalog.id)).version, { status: 'completed' })
// client-portal OR-7: a portal never opened (the preparation: milestones and a link that start unticked), and an
// invitation still waiting. A paused portal is prepared further down, for another client.
for (const [position, title] of [[0, 'Posada a punt'], [1, 'Primera revisió']] as const) await saveMilestone(adm, support.id, { title, position, status: 'open' })
await createProjectLink(adm, support.id, { title: 'El vostre web', url: 'https://web.acme.example' })
await inviteClientUser(adm, acme.id, { email: 'jordi@acme.example', allProjects: false, projectIds: [web.id] })
// client-portal OR-5: a conversation that is closed, and (below) the team's reply in a file's thread.
const phone = await portalCreateRequest(carla, web.id, { body: 'Canviar el telèfon del peu\nEl que hi surt és l\'antic.' })
await commentOnRequest(adm, phone.id, { audience: 'client', body: 'Canviat.' })
await setRequestStatus(adm, phone.id, { version: (await getRequest(adm, phone.id)).version, status: 'resolved' })
const req = await portalCreateRequest(carla, web.id, { kind: 'issue', title: 'El formulari no envia', body: 'Des del mòbil no passa res.' })
await commentOnRequest(adm, req.id, { audience: 'client', body: 'Ho mirem avui.' })
await commentOnRequest(adm, req.id, { audience: 'internal', body: 'Revisar el CSRF del formulari.' })
const pdf = Buffer.from('%PDF-1.4\n% briefing\n')
await portalStoreDocument(carla, await portalBeginUpload(carla, web.id, null, pdf.length), Readable.from([pdf]), 'briefing.pdf')
await portalStoreDocument(carla, await portalBeginUpload(carla, web.id, req.id, pdf.length), Readable.from([pdf]), 'captura.pdf')
await createComment(adm, cover.id, { audience: 'client', body: 'Ja ho tens a la **versió 2**: els més venuts, a dalt.' })
// client-portal OR-6: something prepared and not published (the team's preview shows it), and a question to answer.
await createUpdate(adm, web.id, { title: 'La botiga ja es pot provar', body: 'Hi podeu fer comandes de prova des de l\'enllaç de sota.' })
await portalCreateRequest(carla, web.id, { body: 'Podrem canviar els preus nosaltres?\nO us ho hem de demanar cada vegada?' })
// v0.7.0 agents-actius: an agent with proposals (one for the matrix, two for the keyboard walks) and a conversation.
const { createAgent } = await import('../server/services/agents')
const { setAreaMember } = await import('../server/services/areas')
const { createProposal } = await import('../server/services/proposals')
const { createThread, postMessage } = await import('../server/services/agent-threads')
const { getDb } = await import('../server/database')
const { oauthGrants } = await import('../server/database/schema')
const bot = await createAgent(adm, { name: 'Ajudant E2E', scope: 'write', expiresInDays: null })
await setAreaMember(adm, area.id, bot.agent.id, true)
const agent = { ...(await loadActor(bot.agent.id)), tokenId: bot.id, scope: 'write' as const }
const ask = (title: string) => createProposal(agent, { title, reason: 'Resum de la setmana per al client.', operations: [
  { operation: 'createRequestForClient', params: { id: web.id }, body: { kind: 'question', title: 'Revisió de textos', body: 'Ens podeu confirmar els textos de la portada?' } },
] })
const proposal = await ask('Matriu: preguntar al client')
await ask('Teclat: preguntar al client')
await ask('Teclat: preguntar al client (mòbil)')
const thread = await createThread(adm, { with: bot.agent.id, title: 'Textos de la portada', resource: { type: 'project', id: web.id }, body: 'Pots preparar la pregunta per al client?' })
await postMessage(agent, thread.id, { body: 'Aquí la tens, **revisa-la** abans d\'aprovar-la.', proposalId: proposal.id })
// v0.12.0 block-editor 04: per keyboard project, a task with a description and an agent's open suggestion to review.
const { suggestDescription } = await import('../server/services/description-suggestions')
// v0.13.0 task-board: per keyboard project, a task to move around the board.
for (const project of ['keyboard-task-board', 'keyboard-task-board-mobile']) await createTask(adm, web.id, { title: `Moure ${project}`, priority: 'urgent' })
// v0.33.0 keyboard-first OR-6: per palette project, a task to change from ⌘K over its sheet and one to act on from the results.
for (const project of ['keyboard-palette', 'keyboard-palette-mobile']) {
  await createTask(adm, web.id, { title: `Paleta ${project} (full)` })
  await createTask(adm, web.id, { title: `Paleta ${project} (resultat)` })
}
// v0.14.0 task-hours-by-day: per keyboard project, a task to add forgotten time to.
for (const project of ['keyboard-worked-time', 'keyboard-worked-time-mobile']) await createTask(adm, web.id, { title: `Temps ${project}` })
// …and one for the a11y matrix, reviewed but never decided there.
const styleA11y = await createTask(adm, web.id, { title: 'Guia d\'estil a11y', description: 'Colors de la marca\n\n- Blau\n- Gris' })
await suggestDescription(agent, { resource: { type: 'task', id: styleA11y.id }, body: 'Colors i tipografia de la marca\n\n- Blau\n- Verd', baseVersion: styleA11y.version, note: 'He afegit la tipografia' })
for (const project of ['keyboard-task-sheet', 'keyboard-task-sheet-mobile']) {
  const g = await createTask(adm, web.id, { title: `Guia d'estil ${project}`, description: 'Colors de la marca\n\n- Blau\n- Gris' })
  await suggestDescription(agent, { resource: { type: 'task', id: g.id }, body: 'Colors i tipografia de la marca\n\n- Blau\n- Verd', baseVersion: g.version, note: 'He afegit la tipografia' })
}
await getDb().insert(oauthGrants).values({ userId: adm.userId, clientId: 'https://claude.ai/oauth/claude-code-client-metadata', clientName: 'Claude Code', scope: 'read', redirectUri: 'http://127.0.0.1:53682/callback' })

// v0.8.0 calendari-real: the admin has a CalDAV calendar connected (fictitious server, never contacted: the sync worker
// is off in e2e) with busy time today around now and a tentative slot tomorrow; the member has none.
const { encryptSecret } = await import('../server/services/calendar-sync/crypto')
const { calendarBusy, calendarConnections } = await import('../server/database/schema')
const secret = encryptSecret('e2e-app-password')
const home = 'https://caldav.example.test/123/calendars/'
const [conn] = await getDb().insert(calendarConnections).values({
  userId: adm.userId, provider: 'caldav', serverUrl: 'https://caldav.example.test', username: 'admin@e2e.test', secretEnc: secret.value, secretKeyId: secret.keyId,
  calendarId: `${home}whitespring-1/`, calendars: [{ url: `${home}home/`, name: 'Casa' }, { url: `${home}work/`, name: 'Feina' }, { url: `${home}whitespring-1/`, name: 'Whitespring' }],
  status: 'ok', lastSyncedAt: new Date(),
}).returning({ id: calendarConnections.id })
const nowMs = Date.now()
await getDb().insert(calendarBusy).values([
  { connectionId: conn!.id, startsAt: new Date(nowMs - 3600_000), endsAt: new Date(nowMs + 3 * 3600_000), tentative: false },
  { connectionId: conn!.id, startsAt: new Date(nowMs + 24 * 3600_000), endsAt: new Date(nowMs + 25 * 3600_000), tentative: true },
])

// v0.9.0 automatitzacions: an enabled project rule with one run, a paused one, an installation schedule, a webhook
// destination (never contacted: the worker is off and its address is not reached by the suite) and a rule proposal.
const { createRule, setRuleStatus } = await import('../server/services/automations/rules')
const { runAutomations } = await import('../server/services/automations/runner')
const { createWebhook } = await import('../server/services/automations/webhooks')
const { updateTask } = await import('../server/services/tasks')
const { automationRules } = await import('../server/database/schema')
const { eq } = await import('drizzle-orm')
const hook = await createWebhook(adm, { name: 'n8n (proves)', url: 'https://8.8.8.8/hook', headerName: 'X-Api-Key', headerValue: 'e2e-only' })
const blockedRule = {
  name: 'Tasca bloquejada → avisa el responsable', scope: 'project' as const, projectId: web.id,
  trigger: { type: 'task.status_changed', params: {} }, conditions: [{ field: 'data.to', op: 'in' as const, values: ['blocked'] }],
  actions: [{ kind: 'notify' as const, userIds: [], roles: ['project_owner' as const], text: 'Bloquejada: {data.title}' }, { kind: 'webhook' as const, destinationId: hook.destination.id }],
}
const r1 = await createRule(adm, blockedRule)
await setRuleStatus(adm, r1.id, r1.version, 'enabled')
const ready = await updateTask(adm, legal.id, legal.version, { status: 'ready' })
await updateTask(adm, legal.id, ready.version, { status: 'blocked' })
await runAutomations()
const r2 = await createRule(adm, { name: 'Venciments de demà', scope: 'project', projectId: web.id, trigger: { type: 'task.due_soon', params: { days: 1 } }, conditions: [], actions: [{ kind: 'notify', userIds: [], roles: ['task_assignee'], text: 'Venç demà: {data.title}' }] })
await getDb().update(automationRules).set({ status: 'paused', pausedReason: 'too_many_failures' }).where(eq(automationRules.id, r2.id))
await createRule(adm, { name: 'Resum setmanal', scope: 'installation', trigger: { type: 'schedule.fired', params: { frequency: 'weekly', time: '09:00', weekdays: [1] } }, conditions: [], actions: [{ kind: 'agent.message', agentId: bot.agent.id, title: 'Resum {data.scheduledFor}', text: 'Prepara el resum setmanal.' }] })
const ruleProposal = await createProposal(agent, { title: 'Avisar quan arriba una sol·licitud', reason: 'L\'equip vol saber-ho de seguida.', operations: [
  { operation: 'createAutomation', body: { name: 'Sol·licitud nova → avisa el responsable', scope: 'project', projectId: web.id, trigger: { type: 'client_request.created', params: {} }, conditions: [{ field: 'actor.kind', op: 'in', values: ['client'] }], actions: [{ kind: 'notify', userIds: [], roles: ['project_owner'], text: 'Sol·licitud nova: {data.title}' }] } },
] })

// v0.10.0 clients i pipeline: Acme is an active client with a sales owner, a meeting, an overdue and a today's step and
// open planned projects (one with an amount); Fusteria Prova is a prospect for the keyboard walk; Bosc is lost.
const { getCard, updateSales, moveStage } = await import('../server/services/pipeline/board')
const { createActivity } = await import('../server/services/pipeline/activities')
const { createStep } = await import('../server/services/pipeline/next-steps')
const { createPlanned, sendPlanned } = await import('../server/services/pipeline/planned-projects')
const today = toZoned(new Date(), tz).date
await updateSales(adm, acme.id, { salesOwnerId: adm.userId, source: 'referral', website: 'https://acme.example', version: (await getCard(adm, acme.id)).version })
await moveStage(adm, acme.id, { stage: 'active', version: (await getCard(adm, acme.id)).version })
await createActivity(adm, acme.id, { kind: 'meeting', subject: 'Kick-off', body: '**Acords:** proposta abans de divendres.', userIds: [adm.userId, mia.userId], nextStep: { title: 'Enviar l\'acta', dueDate: today } })
await createStep(adm, acme.id, { title: 'Trucar per la factura', dueDate: addDays(today, -3), dueTime: '10:00' })
const shop = await createPlanned(adm, acme.id, { name: 'Botiga en línia', description: 'Catàleg i pagament.', estimatedAmount: '6500.00', estimatedMinutes: 3600, expectedOn: addDays(today, 20) })
await sendPlanned(adm, shop.id, { version: shop.version })
await createPlanned(adm, acme.id, { name: 'Manteniment anual' })
const fusteria = await saveClient(adm, { name: 'Fusteria Prova', locale: 'ca', status: 'active' })
const bosc = await saveClient(adm, { name: 'Bosc Arquitectes', locale: 'ca', status: 'active' })
await moveStage(adm, bosc.id, { stage: 'lost', lostReason: 'competitor', version: (await getCard(adm, bosc.id)).version })

// v0.11.0 llista ràpida i objectius: the admin's list has today's items (one with a note and links), one carried over,
// one waiting for a decision, tomorrow's, one with no day, a done one and a daily repetition (not weekdays: it must be
// on Avui on weekends too); goals: a repeating company counter, a company goal broken down into items, a personal one
// and last week's, to close.
const { createItem, completeItem } = await import('../server/services/quick-list/items')
const { createGoal, countGoal } = await import('../server/services/goals/goals')
const thisMonday = mondayOf(today)
const counter = await createGoal(adm, { scope: 'company', period: 'month', startsOn: `${today.slice(0, 7)}-01`, title: 'Trobar tres clients nous', measure: 'counter', target: 3, ownerId: adm.userId, repeats: true })
await countGoal(adm, counter.id, { delta: 1 })
const launch = await createGoal(adm, { scope: 'company', period: 'week', startsOn: thisMonday, title: 'Llançar la web nova', description: 'Portada, textos i **fotos**.', measure: 'items', ownerId: mia.userId })
await createGoal(adm, { scope: 'personal', period: 'week', startsOn: thisMonday, title: 'Preparar la formació de seguretat', measure: 'binary' })
await createGoal(adm, { scope: 'company', period: 'week', startsOn: addDays(thisMonday, -7), title: 'Fer la declaració trimestral', measure: 'binary', ownerId: adm.userId })
await createItem(adm, { title: 'Revisar els correus', day: today, note: 'Inclou **la bústia de suport**.', clientId: acme.id, projectId: web.id })
await createItem(adm, { title: 'Revisar els textos de la portada', day: today, goalId: launch.id })
await createItem(adm, { title: 'Trucar al gestor', day: addDays(today, -2) })
await createItem(adm, { title: 'Actualitzar la intranet', day: addDays(today, -6) })
await createItem(adm, { title: 'Comprar tòner', day: addDays(today, 1) })
await createItem(adm, { title: 'Idea: butlletí mensual' })
const sent = await createItem(adm, { title: 'Enviar l\'acta del kick-off', day: today })
await completeItem(adm, sent.id, { version: sent.version })
await createItem(adm, { title: 'Mirar la bústia compartida', day: today, repeat: { freq: 'daily', interval: 1 } })
await createItem(mia, { title: 'Preparar les fotos', day: today, goalId: launch.id })

// v0.17.0 month close: last month, «Beta Serveis» has 3 h of support at 55 €/h, a fixed-price project to decide and a
// rebillable licence (a draft); «Gamma Fictícia» already has its month closed.
const { createHourlyRate } = await import('../server/services/hourly')
const { addDirectCost } = await import('../server/services/rates')
const { closeGroup } = await import('../server/services/month-close')
const prevMonth = addMonths(today.slice(0, 7), -1)
const beta = await saveClient(adm, { name: 'Beta Serveis', locale: 'ca', status: 'active' })
const betaSupport = await createProject(adm, { areaId: area.id, clientId: beta.id, name: 'Manteniment Beta', status: 'active', contractType: 'hourly', billingIncrementMinutes: 15 })
await createHourlyRate(adm, betaSupport.id, { hourlyAmount: '55.00', validFrom: `${prevMonth}-01` })
const betaTask = await createTask(adm, betaSupport.id, { title: 'Incidències Beta', assigneeId: mia.userId })
await createEntry(mia, { taskId: betaTask.id, startedAt: fromZoned(`${prevMonth}-10`, 9 * 60, tz), endedAt: fromZoned(`${prevMonth}-10`, 12 * 60, tz) })
const betaWeb = await createProject(adm, { areaId: area.id, clientId: beta.id, name: 'Intranet Beta', status: 'active', agreedAmount: '2400.00' })
await addDirectCost(adm, betaWeb.id, { description: 'Llicència del servidor', amount: '90.00', currency: 'EUR', incurredOn: `${prevMonth}-12`, rebillable: true })
// v0.18.0 hour bank: «Suport Beta», 10 h a month for 600 € since last month, over at 65 €/h; 4 h last month and,
// once this month has started, 3 h this month.
const { setBilling } = await import('../server/services/hourly')
const { setTerms } = await import('../server/services/hour-bank')
const bankProject = await createProject(adm, { areaId: area.id, clientId: beta.id, name: 'Suport Beta', status: 'active', billingIncrementMinutes: 15 })
await setBilling(adm, bankProject.id, { version: bankProject.version, contractType: 'hour_bank' })
await setTerms(adm, bankProject.id, { validFrom: prevMonth, includedMinutes: 600, monthlyFee: '600.00', reason: 'Contracte de manteniment' })
await createHourlyRate(adm, bankProject.id, { hourlyAmount: '65.00', validFrom: `${prevMonth}-01` })
const bankTask = await createTask(adm, bankProject.id, { title: 'Consultes Beta', assigneeId: mia.userId })
await createEntry(mia, { taskId: bankTask.id, startedAt: fromZoned(`${prevMonth}-14`, 9 * 60, tz), endedAt: fromZoned(`${prevMonth}-14`, 13 * 60, tz) })
if (today >= `${today.slice(0, 7)}-02`) await createEntry(mia, { taskId: bankTask.id, startedAt: fromZoned(`${today.slice(0, 7)}-01`, 9 * 60, tz), endedAt: fromZoned(`${today.slice(0, 7)}-01`, 12 * 60, tz) })
const gamma = await saveClient(adm, { name: 'Gamma Fictícia', locale: 'ca', status: 'active' })
const gammaSupport = await createProject(adm, { areaId: area.id, clientId: gamma.id, name: 'Suport Gamma', status: 'active', contractType: 'hourly', billingIncrementMinutes: 30 })
await createHourlyRate(adm, gammaSupport.id, { hourlyAmount: '60.00', validFrom: `${prevMonth}-01` })
await createEntry(mia, { taskId: (await createTask(adm, gammaSupport.id, { title: 'Consultes Gamma', assigneeId: mia.userId })).id, startedAt: fromZoned(`${prevMonth}-11`, 9 * 60, tz), endedAt: fromZoned(`${prevMonth}-11`, 10 * 60, tz) })
await closeGroup(adm, { month: prevMonth, clientId: gamma.id, legalEntityId: null, currency: 'EUR' })

// v0.19.0 capacity: the company works 8 h Monday to Friday; Mia, 6 h on Fridays; a holiday in two weeks and Mia away
// for two days next week (a note only she reads).
const { addHoliday, createAbsence, setSchedule } = await import('../server/services/capacity/availability')
await setSchedule(adm, { validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] })
await setSchedule(mia, { userId: mia.userId, validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 360, 0, 0] })
await addHoliday(adm, { date: addDays(thisMonday, 16), name: 'Festa major' })
await createAbsence(mia, { startsOn: addDays(thisMonday, 8), endsOn: addDays(thisMonday, 9), note: 'Formació' })

// v0.21.0 assistant: on for the team (the e2e server talks to the local fake model), the admin's notice accepted, and a
// thread with an answer, a tool line and a card waiting for confirmation (written directly: no model in the seed).
process.env.AI_API_KEY ??= 'e2e-fake-key'
const { getAssistantSettings, updateAssistantSettings, acceptNotice } = await import('../server/services/assistant/settings')
const { createThread: createAssistantThread } = await import('../server/services/assistant/threads')
const { assistantMessages, assistantActions } = await import('../server/database/schema')
await updateAssistantSettings(adm, { version: (await getAssistantSettings(adm)).version, enabled: true, acceptNotice: true })
await acceptNotice(adm)
const assistantThread = await createAssistantThread(adm, { title: 'Pressupost de Web Acme' })
const [, toolMsg] = await getDb().insert(assistantMessages).values([
  { threadId: assistantThread.id, seq: 1, role: 'user', content: 'Arxiva el bloc de proves' },
  { threadId: assistantThread.id, seq: 2, role: 'assistant', content: '' },
  { threadId: assistantThread.id, seq: 3, role: 'tool', toolName: 'deleteBlock', toolCallId: 'call_seed', toolStatus: 'pending', toolArgs: {}, toolOutput: '{}' },
  { threadId: assistantThread.id, seq: 4, role: 'assistant', content: 'Ho has de **confirmar** a la targeta.' },
]).returning()
// v0.22.0: a pasted transcript and its list of changes to review (one needs the client chosen).
const { assistantChangeSets, assistantChangeItems } = await import('../server/database/schema')
const [tMsg] = await getDb().insert(assistantMessages).values({ threadId: assistantThread.id, seq: 5, role: 'user', kind: 'transcript', content: 'Maria: Ens agrada la proposta.\nMia: Us passarem la revisada dilluns.' }).returning()
const [cset] = await getDb().insert(assistantChangeSets).values({ threadId: assistantThread.id, messageId: tMsg!.id }).returning()
await getDb().insert(assistantChangeItems).values([
  { changeSetId: cset!.id, position: 0, kind: 'meeting', draft: { title: 'Seguiment', body: 'Els agrada la proposta.' }, quote: 'Ens agrada la proposta.', targetType: 'client', targetId: acme.id, selected: true },
  { changeSetId: cset!.id, position: 1, kind: 'stage', draft: { stage: 'proposal_sent' }, quote: 'Us passarem la revisada dilluns.', targetType: 'client', targetId: acme.id, current: { stage: 'active' }, selected: true },
  { changeSetId: cset!.id, position: 2, kind: 'nextStep', draft: { title: 'Enviar la revisada', date: '2027-01-11' }, quote: 'Us passarem la revisada dilluns.', targetType: 'client', targetId: null, candidates: [{ id: acme.id, label: 'Acme Fictícia' }, { id: fusteria.id, label: 'Fusteria Prova' }], selected: false },
])
await getDb().insert(assistantActions).values({ threadId: assistantThread.id, messageId: toolMsg!.id, toolCallId: 'call_seed', operation: 'deleteBlock', args: { id: web.id, note: 'Bloc de proves' }, kind: 'destructive', expiresAt: new Date(Date.now() + 7 * 86_400_000) })

// v0.23.0 project templates: a shared one with roles, a milestone, tasks (one a subtask) and a paused rule.
const { createTemplate, setTemplateShared } = await import('../server/services/templates/templates')
const webTemplate = await createTemplate(adm, {
  name: 'Web corporativa', description: 'Disseny i desenvolupament d\'un web.', currency: 'EUR', contractType: 'fixed_price', budgetMinutes: 2400, agreedAmount: '4000.00',
  roles: ['Disseny', 'Desenvolupament'],
  milestones: [{ key: 'm1', title: 'Disseny aprovat', offsetDays: 14 }],
  tasks: [
    { key: 't1', title: 'Wireframes', milestoneKey: 'm1', role: 'Disseny', estimateMinutes: 600, dueOffsetDays: 7 },
    { key: 't2', title: 'Revisió amb el client', parentKey: 't1', role: 'Disseny', dueOffsetDays: 10 },
    { key: 't3', title: 'Maquetació', role: 'Desenvolupament', dueOffsetDays: 21 },
  ],
  automations: [{ name: 'Tasca bloquejada', rule: { trigger: { type: 'task.status_changed', params: {} }, conditions: [], actions: [{ kind: 'notify', roles: ['project_owner'], userIds: ['role:Disseny'], text: 'Tasca bloquejada' }] } as never }],
})
await setTemplateShared(adm, webTemplate.id, true)

// v0.26.0 accounting-invoicing: a fictitious issuing company with fiscal data, an IGI rate, a «no tax» reason, a bank
// account and catalogue items; a client with fiscal data; an invoice draft, an issued invoice with a partial payment and
// a sent quote with a billing plan. Issuing and sending store a PDF: the stand-in Typst unless E2E_TYPST_BIN names a
// real one (the e2e server uses the same, playwright.config.ts). The admin has the accounting flag (bootstrap admin).
// Added last, so the projects above keep no issuing company («Sense societat» in the month close).
process.env.TYPST_BIN = process.env.E2E_TYPST_BIN || resolve('tests/fixtures/fake-typst.mjs')
const { routes } = await import('../server/contracts/routes')
const { saveLegalEntity } = await import('../server/services/settings')
const { createTaxRate, createTaxExemption } = await import('../server/services/accounting/taxes')
const { createBankAccount } = await import('../server/services/accounting/config')
const { createCatalogItem } = await import('../server/services/accounting/catalog')
const { createInvoice } = await import('../server/services/accounting/invoices')
const { issueInvoice } = await import('../server/services/accounting/issue')
const { createInvoicePayment } = await import('../server/services/accounting/payments')
const { createQuote } = await import('../server/services/accounting/quotes')
const { setBillingPlan } = await import('../server/services/accounting/quote-billing')
const { sendQuote } = await import('../server/services/accounting/quote-actions')
const exemple = await saveLegalEntity(adm, { name: 'Exemple Serveis', currency: 'EUR', country: 'AD', active: true, taxId: 'L-000000-X', legalName: 'Exemple Serveis SL', addressLine1: 'Carrer de Prova 1', postalCode: 'AD500', city: 'Andorra la Vella' } as Parameters<typeof saveLegalEntity>[1])
const igi = await createTaxRate(adm, exemple.id, { name: 'IGI general', percent: '4.5', isDefault: true })
await createTaxExemption(adm, exemple.id, { code: 'export', label: 'Exportació de serveis', legalText: 'Operació no subjecta (text fictici).', isForeignDefault: true })
const mainAccount = await createBankAccount(adm, exemple.id, routes.createBankAccount.body.parse({ name: 'Compte principal', iban: 'AD1200012030200359100100', isDefault: true, openingBalance: '18500.00', openingDate: addDays(today, -420) }))
await createCatalogItem(adm, { name: 'Hora de consultoria', description: 'Consultoria tècnica', unit: 'hour', unitPrice: '60.00', currency: 'EUR' })
await createCatalogItem(adm, { name: 'Manteniment mensual', unit: 'month', unitPrice: '250.00', currency: 'EUR' })
const fiscalClient = await saveClient(adm, { name: 'Client Exemple', legalName: 'Client Exemple SA', taxId: 'A-000000-Z', addressLine1: 'Avinguda Fictícia 3', postalCode: 'AD700', city: 'Escaldes-Engordany', country: 'AD', locale: 'ca', status: 'active', billingEmail: 'factures@client-exemple.test', dueDays: 30 } as Parameters<typeof saveClient>[1])
const invoiceLines = [{ description: 'Disseny de la portada', quantity: '10', unit: 'hour', unitPrice: '60.00', taxRateId: igi.id }, { description: 'Allotjament anual', quantity: '1', unitPrice: '120.00', taxRateId: igi.id }]
// v0.29.0 accounting-treasury (OR-5b): a year and a bit of fictitious business for the accounting home — a cash box, a
// company card (it goes negative) and a cash box in dollars, each with an opening balance; three more clients with
// fiscal data and seventeen invoices issued over the last 400 days (before the one above, which is issued today:
// numbers follow dates), most paid into an account (one into the cash box, one with no account), some still pending:
// open, and overdue by 1–30, 31–60, 61–90 and more than 90 days. The expenses come below, before the period closes.
const cashBox = await createBankAccount(adm, exemple.id, routes.createBankAccount.body.parse({ name: 'Caixa de l\'oficina', kind: 'cash', openingBalance: '300.00', openingDate: addDays(today, -420) }))
const companyCard = await createBankAccount(adm, exemple.id, routes.createBankAccount.body.parse({ name: 'Targeta de l\'empresa', kind: 'card', openingBalance: '0.00', openingDate: addDays(today, -420) }))
await createBankAccount(adm, exemple.id, routes.createBankAccount.body.parse({ name: 'Caixa en dòlars', kind: 'cash', currency: 'USD', openingBalance: '250.00', openingDate: addDays(today, -420) }))
const fiscal = (name: string, legalName: string, taxId: string, dueDays: number) => saveClient(adm, { name, legalName, taxId, addressLine1: 'Carrer Inventat 7', postalCode: 'AD200', city: 'Encamp', country: 'AD', locale: 'ca', status: 'active', dueDays } as Parameters<typeof saveClient>[1])
const hotel = await fiscal('Hotel Muntanya Prova', 'Hotel Muntanya Prova SA', 'A-000001-Y', 30)
const association = await fiscal('Associació Cultural Exemple', 'Associació Cultural Exemple', 'F-000002-X', 15)
const greenShop = await fiscal('Botiga Verda Prova', 'Botiga Verda Prova SL', 'L-000003-W', 45)
const sales: [number, string, string, string, 'full' | 'partial' | 'none', number, string | null][] = [
  // days ago, client, concept, base, paid, days to pay, account (null: paid with no account)
  [400, hotel.id, 'Consultoria de reserves en línia', '1200.00', 'full', 25, mainAccount.id],
  [372, association.id, 'Manteniment del web (trimestre)', '750.00', 'full', 20, mainAccount.id],
  [330, fiscalClient.id, 'Disseny de la campanya d\'hivern', '1800.00', 'full', 28, mainAccount.id],
  [305, hotel.id, 'Nou motor de reserves', '2400.00', 'full', 30, mainAccount.id],
  [280, greenShop.id, 'Fotografia de producte', '950.00', 'full', 40, cashBox.id],
  [250, association.id, 'Manteniment del web (trimestre)', '750.00', 'full', 15, mainAccount.id],
  [220, fiscalClient.id, 'Botiga en línia: primera fase', '3200.00', 'full', 35, mainAccount.id],
  [190, hotel.id, 'Integració amb el sistema de caixa', '1600.00', 'full', 20, null],
  [160, greenShop.id, 'Catàleg imprès', '1250.00', 'none', 0, null],
  [130, fiscalClient.id, 'Botiga en línia: segona fase', '2750.00', 'full', 30, mainAccount.id],
  [100, hotel.id, 'Campanya d\'estiu', '2100.00', 'none', 0, null],
  [75, association.id, 'Manteniment del web (trimestre)', '750.00', 'none', 0, null],
  [55, fiscalClient.id, 'Botiga en línia: llançament', '4100.00', 'partial', 35, mainAccount.id],
  [40, greenShop.id, 'Etiquetes i embalatge', '1890.00', 'full', 12, mainAccount.id],
  [25, hotel.id, 'Fotografia de les habitacions', '2600.00', 'full', 10, mainAccount.id],
  [12, association.id, 'Manteniment del web (trimestre)', '750.00', 'none', 0, null],
  [6, fiscalClient.id, 'Suport i millores', '3300.00', 'none', 0, null],
]
for (const [ago, clientId, description, unitPrice, paid, after, accountId] of sales) {
  const draft = await createInvoice(adm, routes.createInvoice.body.parse({ clientId, issueDate: addDays(today, -ago), lines: [{ description, quantity: '1', unitPrice, taxRateId: igi.id }] }))
  const inv = await issueInvoice(adm, draft.id, { version: draft.version })
  if (paid === 'none') continue
  const amount = paid === 'full' ? inv.total! : '2000.00'
  await createInvoicePayment(adm, inv.id, routes.createInvoicePayment.body.parse({ amount, paidOn: addDays(today, -ago + after), method: accountId === cashBox.id ? 'cash' : 'transfer', bankAccountId: accountId }))
}
const draftInvoice = await createInvoice(adm, routes.createInvoice.body.parse({ clientId: fiscalClient.id, notes: 'Esborrany de prova.', lines: invoiceLines }))
const toIssue = await createInvoice(adm, routes.createInvoice.body.parse({ clientId: fiscalClient.id, lines: invoiceLines }))
const issuedInvoice = await issueInvoice(adm, toIssue.id, { version: toIssue.version })
await createInvoicePayment(adm, issuedInvoice.id, routes.createInvoicePayment.body.parse({ amount: '200.00', method: 'transfer', note: 'Primer termini' }))
const quoteDraft = await createQuote(adm, routes.createQuote.body.parse({ clientId: fiscalClient.id, validUntil: addDays(today, 30), lines: [{ description: 'Web corporativa', quantity: '1', unitPrice: '3000.00', taxRateId: igi.id }] }))
const planned = await setBillingPlan(adm, quoteDraft.id, routes.setQuoteBillingPlan.body.parse({ version: quoteDraft.version, milestones: [{ label: 'Inici', percent: '40' }, { label: 'Lliurament', percent: '60', expectedOn: addDays(today, 45) }] }))
const quote = await sendQuote(adm, quoteDraft.id, routes.sendQuote.body.parse({ sentManually: true, version: planned.version }))
// A full credit-note draft of the issued invoice; a quote draft pricing Acme's planned «Botiga en línia» («Proposa
// línies»: the e2e server has a model); and last month closed for this client and company, ready to invoice (OR-9).
const { createCreditNote } = await import('../server/services/accounting/issue')
const creditNote = await createCreditNote(adm, issuedInvoice.id, { reason: 'Import duplicat (prova)', full: true })
const plannedQuote = await createQuote(adm, routes.createQuote.body.parse({ clientId: acme.id, plannedProjectId: shop.id, lines: [{ description: 'Botiga en línia', quantity: '1', unitPrice: '6500.00' }] }))
const exempleSupport = await createProject(adm, { areaId: area.id, clientId: fiscalClient.id, legalEntityId: exemple.id, name: 'Suport Client Exemple', status: 'active', contractType: 'hourly', billingIncrementMinutes: 15 })
await createHourlyRate(adm, exempleSupport.id, { hourlyAmount: '70.00', validFrom: `${prevMonth}-01` })
await createEntry(mia, { taskId: (await createTask(adm, exempleSupport.id, { title: 'Consultes Client Exemple', assigneeId: mia.userId })).id, startedAt: fromZoned(`${prevMonth}-12`, 9 * 60, tz), endedAt: fromZoned(`${prevMonth}-12`, 11 * 60, tz) })
await closeGroup(adm, { month: prevMonth, clientId: fiscalClient.id, legalEntityId: exemple.id, currency: 'EUR' })

// v0.27.0 accounting-expenses (OR-10): two fictitious suppliers (one with a 15 % withholding by default), a monthly
// recurring expense, and expenses for the a11y matrix: one overdue with a receipt and a project, one archived, one in
// the closed period, one to confirm and one an agent registered (to review). The keyboard projects get their own
// to-confirm, to-review and closed-period expenses (each run changes them). The period closes 60 days ago, last.
const { listExpenseCategories } = await import('../server/services/accounting/expense-categories')
const { createSupplier } = await import('../server/services/accounting/suppliers')
const { createWithholdingType } = await import('../server/services/accounting/withholdings')
const { insertExpense, archiveExpense } = await import('../server/services/accounting/expenses')
const { insertExpenseFile } = await import('../server/services/accounting/expense-files')
const { createRecurringExpense } = await import('../server/services/accounting/recurring')
const { setExpensesPeriod } = await import('../server/services/accounting/expenses-period')
const { storeFile } = await import('../server/services/files')
const { readFile } = await import('node:fs/promises')
const category = async (name: string) => (await listExpenseCategories(adm)).find(c => c.name === name)!.id
const irpf = await createWithholdingType(adm, exemple.id, routes.createWithholdingType.body.parse({ name: 'IRPF professionals', kind: 'professional', percent: '15' }))
const paper = await createSupplier(adm, routes.createSupplier.body.parse({ name: 'Papereria Fictícia', legalName: 'Papereria Fictícia SL', taxId: 'L-111111-A', country: 'AD', defaultCategoryId: await category('Material d\'oficina') }))
const adviser = await createSupplier(adm, routes.createSupplier.body.parse({ name: 'Assessoria Prova', taxId: 'F-222222-B', country: 'AD', defaultCategoryId: await category('Serveis professionals'), defaultWithholdingTypeId: irpf.id }))
await createRecurringExpense(adm, routes.createRecurringExpense.body.parse({ legalEntityId: exemple.id, supplierId: null, categoryId: await category('Programari i subscripcions'), description: 'Programari de disseny', documentKind: 'full', lines: [{ base: '20.00', taxRateId: igi.id }], withholdingTypeId: null, periodUnit: 'month', nextOn: addDays(today, 10) }))
const expenseInput = (x: Record<string, unknown>) => routes.createExpense.body.parse({ legalEntityId: exemple.id, documentKind: 'ticket', issueDate: today, lines: [{ base: '24.00' }], ...x })
const makeExpense = (actor: typeof adm, x: Record<string, unknown>, status?: 'to_confirm') => getDb().transaction(tx => insertExpense(tx, actor, expenseInput(x), { status }))
const overdue = await makeExpense(adm, { supplierId: paper.id, documentKind: 'full', documentNumber: 'FP-0001', description: 'Paper i tòner', dueDate: addDays(today, -5), lines: [{ base: '80.00', taxRateId: igi.id }], projectId: exempleSupport.id, rebillable: true })
const png = await readFile('public/icons/icon-192.png')
await insertExpenseFile(getDb(), adm, overdue.id, await storeFile(png, 'tiquet-paper.png'), undefined)
const archived = await makeExpense(adm, { supplierId: paper.id, description: 'Carpetes (repetida)' })
await archiveExpense(adm, archived.id, { version: archived.version, reason: 'Entrada dues vegades' })
const expenseIds: Record<string, string> = { expenseId: overdue.id, archivedExpenseId: archived.id }
for (const run of ['a11y', 'accounting-expenses', 'accounting-expenses-mobile']) {
  expenseIds[`toConfirm:${run}`] = (await makeExpense(adm, { description: `Allotjament web ${run}`, categoryId: await category('Programari i subscripcions'), documentKind: 'full', lines: [{ base: '15.00', taxRateId: igi.id }] }, 'to_confirm')).id
  expenseIds[`toReview:${run}`] = (await makeExpense(agent, { description: `Dinar amb el client ${run}`, categoryId: await category('Atencions a clients'), lines: [{ base: '42.00', percent: '4.5' }] })).id
  expenseIds[`locked:${run}`] = (await makeExpense(adm, { supplierId: adviser.id, documentKind: 'full', documentNumber: `AP-${run}`, issueDate: addDays(today, -90), withholdingTypeId: irpf.id, lines: [{ base: '300.00', taxRateId: igi.id }] })).id
}
// v0.28.0 accounting-assets (OR-10): Exemple Serveis suggests an asset from 500 €; its assets in every state — a laptop
// Mia has (in use for 200 days, so it depreciates in the closed period; with a warranty file), office furniture already
// in use before Whitespring (opening at 31/12/2025), a tablet sold 20 days ago with its invoice, software fully
// depreciated, and two monitors made from one expense (the summary's investments). Each keyboard run gets an asset to
// revise and dispose of and an expense to convert (each run changes them), and the a11y matrix one expense it never
// converts. Made before the period closes (60 days ago): what starts in it could not be created afterwards.
const { setAssetSettings } = await import('../server/services/accounting/asset-settings')
const { listAssetCategories } = await import('../server/services/accounting/asset-categories')
const { createAsset, disposeAsset } = await import('../server/services/accounting/assets')
const { convertExpenseToAssets } = await import('../server/services/accounting/expense-assets')
const { insertAssetFile } = await import('../server/services/accounting/asset-files')
await setAssetSettings(adm, exemple.id, { proration: 'daily', suggestThreshold: '500.00' })
const assetCategory = async (name: string) => (await listAssetCategories(adm)).find(c => c.name === name)!.id
const itShop = await createSupplier(adm, routes.createSupplier.body.parse({ name: 'Informàtica Prova', taxId: 'L-333333-C', country: 'AD', defaultCategoryId: await category('Equips informàtics') }))
const asset = (x: Record<string, unknown>) => createAsset(adm, routes.createAsset.body.parse({ legalEntityId: exemple.id, ...x }))
const laptop = await asset({ name: 'Portàtil de disseny', categoryId: await assetCategory('Equips informàtics'), acquiredOn: addDays(today, -200), cost: '1450.00', assignedUserId: mia.userId, serialNumber: 'SN-E2E-0001', location: 'Oficina', investmentGood: true })
await getDb().transaction(async tx => insertAssetFile(tx, adm, laptop.id, await storeFile(png, 'garantia.png')))
const furniture = await asset({ name: 'Mobiliari de l\'oficina', categoryId: await assetCategory('Mobiliari'), acquiredOn: '2023-04-01', cost: '4800.00', lifeMonths: 120, opening: { accumulated: '1320.00', asOf: '2025-12-31' } })
const tablet = await asset({ name: 'Tauleta de proves', categoryId: await assetCategory('Equips informàtics'), acquiredOn: addDays(today, -400), cost: '900.00', lifeMonths: 36 })
const sold = await disposeAsset(adm, tablet.id, routes.disposeAsset.body.parse({ disposedOn: addDays(today, -20), kind: 'sale', proceeds: '400.00', invoiceId: issuedInvoice.id, notes: 'Venuda a un client (prova).', version: tablet.version }))
const software = await asset({ name: 'Llicència de comptabilitat', categoryId: await assetCategory('Programari'), acquiredOn: '2021-02-15', cost: '600.00', lifeMonths: 24 })
const screenCategory = await assetCategory('Equips informàtics')
const screens = await makeExpense(adm, { supplierId: itShop.id, documentKind: 'full', documentNumber: 'IP-0001', description: 'Dos monitors', lines: [{ base: '700.00' }] })
await convertExpenseToAssets(adm, screens.id, routes.convertExpenseToAssets.body.parse({ assets: ['A', 'B'].map(n => ({ name: `Monitor 27" ${n}`, categoryId: screenCategory, cost: '350.00' })) }))
const assetIds: Record<string, string> = { assetId: laptop.id, openingAssetId: furniture.id, disposedAssetId: sold.id, depreciatedAssetId: software.id }
for (const run of ['accounting-assets', 'accounting-assets-mobile']) {
  assetIds[`asset:${run}`] = (await asset({ name: `Càmera ${run}`, categoryId: await assetCategory('Equips informàtics'), acquiredOn: addDays(today, -40), cost: '1200.00' })).id
}
for (const run of ['a11y', 'accounting-assets', 'accounting-assets-mobile']) {
  assetIds[`convert:${run}`] = (await makeExpense(adm, { supplierId: itShop.id, documentKind: 'full', documentNumber: `IP-${run}`, description: `Tres portàtils ${run}`, lines: [{ base: '3600.00' }] })).id
}
// v0.29.0 accounting-treasury (OR-5b): a year of the company's running costs — rent, telephone and software every
// month, the adviser every quarter, advertising, training, insurance and office supplies — paid from the bank, the
// card or the cash box; one expense overdue and one not due yet; a transfer to the cash box and three adjustments
// (a bank fee, the card's foreign-currency fee and interest). Before the period closes: most of it is older.
const landlord = await createSupplier(adm, routes.createSupplier.body.parse({ name: 'Immobiliària Prova', taxId: 'L-444444-D', country: 'AD', defaultCategoryId: await category('Lloguer') }))
const telecom = await createSupplier(adm, routes.createSupplier.body.parse({ name: 'Telecom Fictícia', taxId: 'A-555555-E', country: 'AD', defaultCategoryId: await category('Telecomunicacions') }))
const { payExpense } = await import('../server/services/accounting/expenses')
const { createTreasuryMovement } = await import('../server/services/accounting/treasury')
const spend = async (ago: number, x: Record<string, unknown>, pay?: { after: number, method: 'transfer' | 'card' | 'cash' | 'direct_debit', account: string }) => {
  const e = await makeExpense(adm, { documentKind: 'full', issueDate: addDays(today, -ago), ...x })
  if (pay) await payExpense(adm, e.id, routes.payExpense.body.parse({ paidOn: addDays(today, Math.min(0, -ago + pay.after)), method: pay.method, bankAccountId: pay.account, version: e.version }))
  return e
}
for (let month = 11; month >= 0; month--) {
  const ago = month * 30 + 4
  await spend(ago, { supplierId: landlord.id, documentNumber: `LL-${12 - month}`, description: 'Lloguer de l\'oficina', lines: [{ base: '900.00', taxRateId: igi.id }] }, { after: 2, method: 'transfer', account: mainAccount.id })
  await spend(ago - 2, { supplierId: telecom.id, description: 'Fibra i mòbils', lines: [{ base: '65.00', taxRateId: igi.id }] }, { after: 0, method: 'direct_debit', account: mainAccount.id })
  await spend(ago - 1, { description: 'Programari de disseny', categoryId: await category('Programari i subscripcions'), documentKind: 'ticket', lines: [{ base: '49.00' }] }, { after: 0, method: 'card', account: companyCard.id })
}
for (const ago of [275, 185, 95]) await spend(ago, { supplierId: adviser.id, description: 'Assessoria fiscal del trimestre', withholdingTypeId: irpf.id, lines: [{ base: '300.00', taxRateId: igi.id }] }, { after: 10, method: 'transfer', account: mainAccount.id })
await spend(210, { description: 'Anuncis a xarxes socials', categoryId: await category('Publicitat'), lines: [{ base: '480.00', taxRateId: igi.id }] }, { after: 0, method: 'card', account: companyCard.id })
await spend(150, { description: 'Curs d\'accessibilitat web', categoryId: await category('Formació'), lines: [{ base: '320.00', taxRateId: igi.id }] }, { after: 5, method: 'card', account: companyCard.id })
await spend(300, { description: 'Assegurança de responsabilitat civil', categoryId: await category('Assegurances'), lines: [{ base: '610.00' }] }, { after: 3, method: 'direct_debit', account: mainAccount.id })
await spend(88, { supplierId: paper.id, description: 'Material d\'oficina', documentKind: 'ticket', lines: [{ base: '38.50' }] }, { after: 0, method: 'cash', account: cashBox.id })
await spend(40, { description: 'Fulletons per a la fira', categoryId: await category('Publicitat'), dueDate: addDays(today, -10), lines: [{ base: '260.00', taxRateId: igi.id }] })
await spend(5, { description: 'Taller de fotografia', categoryId: await category('Formació'), dueDate: addDays(today, 20), lines: [{ base: '180.00', taxRateId: igi.id }] })
const movement = (x: Record<string, unknown>) => createTreasuryMovement(adm, exemple.id, routes.createTreasuryMovement.body.parse(x))
await movement({ kind: 'transfer', accountId: mainAccount.id, toAccountId: cashBox.id, movedOn: addDays(today, -50), amount: '300.00' })
await movement({ kind: 'adjustment', accountId: mainAccount.id, movedOn: addDays(today, -33), amount: '-18.00', concept: 'Comissió de manteniment del compte' })
await movement({ kind: 'adjustment', accountId: companyCard.id, movedOn: addDays(today, -150), amount: '-4.50', concept: 'Comissió per pagament en divises' })
await movement({ kind: 'adjustment', accountId: mainAccount.id, movedOn: addDays(today, -2), amount: '2.35', concept: 'Interessos del compte' })
// v0.41.0 payroll-dividends: an employee and a partner of Exemple Serveis, last month's payroll paid from the bank and a
// dividend paid with the company card (fictitious names and amounts). The keyboard runs add their own.
const { createEmployee } = await import('../server/services/accounting/employees')
const { createPartner } = await import('../server/services/accounting/partners')
const { createPayroll } = await import('../server/services/accounting/payroll')
const { createDistribution } = await import('../server/services/accounting/distributions')
const employee = await createEmployee(adm, exemple.id, routes.createEmployee.body.parse({ name: 'Empleada de Prova', nia: 'NIA-000001', startedOn: '2025-09-01' }))
const partner = await createPartner(adm, exemple.id, routes.createPartner.body.parse({ name: 'Sòcia de Prova', sharePercent: '60' }))
await createPayroll(adm, routes.createPayroll.body.parse({ employeeId: employee.id, period: prevMonth, gross: '1500.00', irpfWithholding: '45.00', paidOn: `${prevMonth}-28`, bankAccountId: mainAccount.id }))
await createDistribution(adm, routes.createDistribution.body.parse({ partnerId: partner.id, fiscalYear: Number(today.slice(0, 4)) - 1, paidOn: addDays(today, -15), gross: '500.00', bankAccountId: companyCard.id }))
await setExpensesPeriod(adm, exemple.id, { closedUntil: addDays(today, -60), reason: 'Trimestre presentat (prova)' })

// v0.30.0 project health: «Llançament Beta» is at risk (an overdue milestone with open work); every project gets its
// first team reading, so the list shows its badge.
const launchBeta = await createProject(adm, { areaId: area.id, clientId: beta.id, name: 'Llançament Beta', status: 'active' })
for (const enabled of [true, false]) await setProjectPortal(adm, betaWeb.id, { version: (await getProject(adm, betaWeb.id)).version, enabled })
const launchMilestone = await saveMilestone(adm, launchBeta.id, { title: 'Disseny aprovat', dueDate: addDays(today, -4) })
await createTask(adm, launchBeta.id, { title: 'Revisar els esbossos', milestoneId: launchMilestone.id, estimateMinutes: 120 })
await (await import('../server/services/health/check')).runHealthCheck()

// v0.49.0 well-done: what the admin has had for a month (the card of the day is one of these) and one waiting; the
// notices about them go, so the bell's own tests keep their counts.
{
  const { createCard, placeCard } = await import('../server/services/well-done/cards')
  const { getDb } = await import('../server/database')
  const { eq } = await import('drizzle-orm')
  const { notifications, wellDoneCards, wellDoneHangs } = await import('../server/database/schema')
  const aMonthAgo = new Date(Date.now() - 30 * 86_400_000)
  for (const card of [
    { body: 'Vas explicar al client per què no calia fer-ho tot de cop, i ho va entendre a la primera.', recipientId: adm.userId, projectId: web.id },
    { body: 'La migració va acabar sense que ningú se n\'adonés.', projectId: support.id },
  ]) {
    const { id } = await createCard(mia, card)
    await placeCard(adm, id, { from: 'recipientId' in card ? 'pending' : 'none', place: 'tree', version: 1 })
    await getDb().update(wellDoneCards).set({ createdAt: aMonthAgo }).where(eq(wellDoneCards.id, id))
    await getDb().update(wellDoneHangs).set({ createdAt: aMonthAgo }).where(eq(wellDoneHangs.cardId, id))
  }
  await createCard(mia, { body: 'Gràcies per quedar-te a repassar els textos amb mi.', recipientId: adm.userId })
  await getDb().delete(notifications).where(eq(notifications.kind, 'well_done_received'))
}

await updateSettings(adm, { primaryColor: '#e16c50', supportEmail: 'ajuda@example.com', legalText: '## Qui som\n\nText fictici per a les proves.\n\n## Dades\n\n- Nom i correu' })

await mkdir('e2e/.state', { recursive: true })
await writeFile('e2e/.state/creds.json', JSON.stringify({ ...creds, projectId: web.id, finishedProjectId: catalog.id, unopenedProjectId: support.id, pausedProjectId: betaWeb.id, deliverableId: cover.id, approveId: d.id, requestId: req.id, closedRequestId: phone.id, proposalId: proposal.id, threadId: thread.id, ruleProposalId: ruleProposal.id, clientId: acme.id, fusteriaId: fusteria.id, goalId: counter.id, itemsGoalId: launch.id, sheetTaskId: t1.id, reviewTaskId: styleA11y.id, lastMonday: addDays(thisMonday, -7), prevMonth, bankProjectId: bankProject.id, healthProjectId: launchBeta.id, assistantThreadId: assistantThread.id, templateId: webTemplate.id, accountingClientId: fiscalClient.id, draftInvoiceId: draftInvoice.id, issuedInvoiceId: issuedInvoice.id, quoteId: quote.id, creditNoteId: creditNote.id, plannedQuoteId: plannedQuote.id, mainAccountId: mainAccount.id, ...expenseIds, ...assetIds }, null, 2), { mode: 0o600 })
await closeDb()
console.log(`[e2e] seeded ${dbName}`)
