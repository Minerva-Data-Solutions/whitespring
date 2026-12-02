// v0.22.0 assistant-transcripts OR-1: the chat reaches everything people do every day. Each typical request (the
// research table, assets/02) must find its tool: in the core, with the page, or among the first results of searchTools
// for the words a model would use. Pure: no database.
import { describe, expect, it } from 'vitest'
import { assistantTools, CORE_TOOLS, searchTools, SEARCH_LIMIT } from '../server/assistant/tools'
import type { Actor } from '../server/services/access/actor'

const admin: Actor = { userId: 'u1', role: 'admin', kind: 'person', canViewFinance: true, canPublish: true, canEditOthersTime: true, tokenId: 't', scope: 'write', assistant: { threadId: 'th', via: 'api' } }
const core = new Set(assistantTools(admin, []).map(t => t.name))
const found = (query: string) => searchTools(admin, query, core).map(t => t.name)

// [request, tool it needs, what the model would search if it is not in the core]
const CASES: [string, string, string][] = [
  ['Busca Acme', 'search', ''],
  ['Hem fet una reunió amb Acme', 'createClientActivity', ''],
  ['Passa Acme a proposta enviada', 'moveClientStage', ''],
  ["Recorda'm trucar-los dijous", 'createNextStep', ''],
  ['Planteja-li un web de 12.000 €', 'createPlannedProject', ''],
  ["Ja l'he enviada", 'sendPlannedProject', 'mark planned project sent'],
  ["L'hem guanyat", 'winPlannedProject', 'win planned project'],
  ['Han dit que no, per preu', 'losePlannedProject', 'planned project lost'],
  ['Com va el pipeline?', 'getPipeline', 'pipeline board'],
  ['Quins passos tinc?', 'listNextSteps', 'list next steps'],
  ['Fes que en Joan porti Acme', 'updateClientSales', 'client sales owner'],
  ['Nou client Beta SL', 'createClient', ''],
  ["Afegeix la Maria com a contacte d'Acme", 'createContact', 'add client contact'],
  ['Crea el projecte Web Acme', 'createProject', ''],
  ['Afegeix una fita de llançament', 'createMilestone', 'project milestone'],
  ['Posa la Laia al projecte', 'addProjectMember', 'add project member'],
  ['Crea aquestes 6 tasques', 'createTasksFromLines', 'create tasks from lines'],
  ['Marca la tasca X com a feta', 'updateTask', ''],
  ['Comença el temporitzador', 'startTimer', ''],
  ['Canvia el temporitzador a Y', 'switchTimer', 'switch timer'],
  ['Ahir vaig fer 2 h a Acme', 'addWorkedTime', ''],
  ["Corregeix l'entrada d'ahir", 'updateEntry', 'edit time entry'],
  ['Què he fet avui?', 'today', ''],
  ['Hores per dia aquesta setmana', 'dailyTotals', 'daily totals hours'],
  ['Planifica 3 h dimarts', 'createBlock', ''],
  ['Mou el bloc a dijous', 'updateBlock', 'move planned block'],
  ['La setmana vinent faig vacances', 'createAbsence', 'absence'],
  ['Objectiu: 3 clients nous aquest mes', 'createGoal', 'create goal'],
  ['Suma 1 a l\'objectiu', 'countGoal', 'count goal'],
  ['Apunta: enviar factura a Acme demà', 'createQuickItem', ''],
  ['Quines peticions té Acme?', 'listRequests', 'client requests'],
  ['Fes-ne una tasca', 'createTaskFromRequest', 'task from request'],
  ['Publica una actualització al portal', 'createUpdate', 'portal update'],
  ['Afegeix 300 € de llicències', 'addDirectCost', ''],
  ['Puja el pressupost a 50 h', 'reviseBudget', ''],
  ['Tarifa per hora del projecte', 'createHourlyRate', 'project hourly rate'],
  ['Tanca el mes de novembre', 'closeMonthGroup', 'month close'],
  ['Què tinc pendent?', 'myAttention', ''],
  ["Escriu a l'agent X", 'postThreadMessage', 'conversation message'],
  ['Quina capacitat té l\'equip?', 'getCapacity', 'capacity forecast'],
  ['Quins dispositius tinc amb notificacions?', 'listPushSubscriptions', 'push devices'],
  ['Treu les notificacions del mòbil que he perdut', 'deletePushSubscription', 'push device off'],
  ['No vull push de tasques assignades', 'setNotificationPreference', 'notification push preference'],
  ['Quants avisos tinc sense llegir?', 'unreadNotifications', 'unread notifications count'],
]

describe('OR-1 the chat reaches everything', () => {
  it('the core has the CRM and stays small (≈30 tools, ≤ 40 with what is found)', () => {
    expect(CORE_TOOLS.length).toBe(32)
    expect(core.size).toBe(32)
    for (const n of ['createClientActivity', 'moveClientStage', 'createNextStep', 'createPlannedProject', 'listUsers', 'createQuickItem', 'today'])
      expect(core.has(n), n).toBe(true)
  })

  it.each(CASES)('«%s» finds %s', (_request, tool, query) => {
    if (!query) expect(core.has(tool), `${tool} should be in the core`).toBe(true)
    else expect(found(query).slice(0, SEARCH_LIMIT), `searchTools(«${query}»)`).toContain(tool)
  })

  it('Catalan words work too, and the page brings its own few tools', () => {
    expect(found('fita del projecte')).toContain('createMilestone')
    expect(found('vacances')).toContain('createAbsence')
    expect(found('els meus dispositius')).toContain('listPushSubscriptions')
    expect(assistantTools(admin, [], 'client').map(t => t.name)).toEqual(expect.arrayContaining(['updateClient', 'listClientNextSteps']))
    expect(assistantTools(admin, [], 'goal').map(t => t.name)).toContain('countGoal')
  })

  it('never person-only, session or file routes, nor the assistant\'s own', () => {
    for (const q of ['approve proposal', 'invite client user', 'export entries csv', 'assistant threads', 'sync my calendar'])
      expect(found(q).filter(n => /^(approveProposal|inviteClientUser|exportEntries|listAssistantThreads|syncMyCalendar)$/.test(n)), q).toEqual([])
  })
})
