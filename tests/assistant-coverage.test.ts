// v0.22.0 assistant-transcripts OR-1: the chat reaches everything people do every day. Each typical request (the
// research table, assets/02) must find its tool: in the core, with the page, or among the first results of searchTools
// for the words a model would use. Pure: no database.
import { describe, expect, it } from 'vitest'
import { assistantTools, CORE_TOOLS, searchTools, SEARCH_LIMIT } from '../server/assistant/tools'
import type { Actor } from '../server/services/access/actor'

const admin: Actor = { userId: 'u1', role: 'admin', kind: 'person', canViewFinance: true, canPublish: true, canEditOthersTime: true, canManageAccounting: true, tokenId: 't', scope: 'write', assistant: { threadId: 'th', via: 'api' } }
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
  // Today (v0.31.0): the day, replanning a block that has started, the collision before moving, the team.
  ['Què tinc avui?', 'today', ''],
  ['Passa el bloc de les 4 a demà', 'updateBlock', 'move planned block'],
  ['Mou el que queda del bloc a les 5', 'moveRemainingBlock', 'block already started rest'],
  ['Amb què xocaria el bloc a les 3?', 'previewBlock', 'block collide conflicts'],
  ["Com està l'equip avui?", 'todayTeam', 'team today planned'],
  ['La setmana vinent faig vacances', 'createAbsence', 'absence'],
  ['Objectiu: 3 clients nous aquest mes', 'createGoal', 'create goal'],
  ['Suma 1 a l\'objectiu', 'countGoal', 'count goal'],
  ['Apunta: enviar factura a Acme demà', 'createQuickItem', ''],
  ['Quines peticions té Acme?', 'listRequests', 'client requests'],
  ['Fes-ne una tasca', 'createTaskFromRequest', 'task from request'],
  ['Publica una actualització al portal', 'createUpdate', 'portal update'],
  // v0.48.0 OR-6: the «Escriu-me la novetat de la setmana» button of the project's Portal tab.
  ['Escriu la novetat de la setmana per al client', 'clientUpdateDraft', 'client update draft'],
  ['Afegeix 300 € de llicències', 'addDirectCost', ''],
  ['Puja el pressupost a 50 h', 'reviseBudget', ''],
  ['Tarifa per hora del projecte', 'createHourlyRate', 'project hourly rate'],
  ['Tanca el mes de novembre', 'closeMonthGroup', 'month close'],
  ['Què tinc pendent?', 'myAttention', ''],
  ["Escriu a l'agent X", 'postThreadMessage', 'conversation message'],
  ['Quina capacitat té l\'equip?', 'getCapacity', 'capacity forecast'],
  // Project health (v0.30.0 OR-5): the portfolio, a project's health and its changes.
  ['Com van els projectes?', 'listProjectsHealth', 'projects health portfolio'],
  ['Quins projectes estan en risc?', 'listProjectsHealth', 'projects at risk health'],
  ['Com està de salut el projecte Web?', 'getProjectHealth', 'project health'],
  ['Quan es va posar en risc el projecte Web?', 'listProjectHealthChanges', 'project health changes'],
  // Accounting (v0.26.0 OR-10): with the accounting flag.
  ['Fes una factura a Acme', 'createInvoice', ''],
  ['Quines factures recurrents tenim?', 'listRecurringInvoices', 'list recurring invoices'],
  ['Crea una factura recurrent de manteniment', 'createRecurringInvoice', 'create recurring invoice'],
  ['Previsualitza la factura recurrent', 'previewRecurringInvoice', 'preview recurring invoice'],
  ['Pausa la factura recurrent', 'actRecurringInvoice', 'act recurring invoice pause'],
  ['Quines factures tenim pendents?', 'listInvoices', ''],
  ['Pressupost per a Acme', 'createQuote', ''],
  ['Quins articles té el catàleg?', 'listCatalogItems', ''],
  ['Marca cobrada la factura', 'createInvoicePayment', 'invoice payment'],
  ['Registra un cobrament de 500 €', 'createInvoicePayment', 'register payment'],
  ['Envia la factura al client', 'sendInvoice', 'send invoice'],
  ['Emet la factura', 'issueInvoice', 'issue invoice'],
  ['Rectifica la factura F-2026-0400', 'createCreditNote', 'credit note'],
  ["Fes-me l'enllaç de la factura", 'createInvoiceShareLink', 'invoice share link'],
  ['Afegeix un article al catàleg', 'createCatalogItem', 'create catalog item'],
  ['Envia el pressupost', 'sendQuote', 'send quote'],
  ['El client ha acceptat el pressupost', 'acceptQuote', 'accept quote'],
  ['Factura la primera fita del pressupost', 'createQuoteInvoice', 'invoice from quote'],
  ['Proposa línies per al pressupost', 'suggestQuoteLines', 'suggest quote lines'],
  ['Vull pujar el document de la proposta', 'createUploadLink', 'upload link planned project'],
  ['Factura el tancament del mes', 'invoiceMonthClose', 'invoice month close'],
  ['Quins dispositius tinc amb notificacions?', 'listPushSubscriptions', 'push devices'],
  ['Treu les notificacions del mòbil que he perdut', 'deletePushSubscription', 'push device off'],
  ['No vull push de tasques assignades', 'setNotificationPreference', 'notification push preference'],
  ['Quants avisos tinc sense llegir?', 'unreadNotifications', 'unread notifications count'],
  // Expenses (v0.27.0 OR-9): with the accounting flag.
  ['Registra una despesa', 'createExpense', ''],
  ['Aquí tens el tiquet del dinar amb el client', 'createExpense', ''],
  ['Quines despeses tenim per revisar?', 'listExpenses', ''],
  ['He pagat la factura de la llum', 'payExpense', 'mark expense paid'],
  ['Hem pagat la factura del gestor', 'payExpense', 'pay expense'],
  ['Desfés el pagament de la despesa', 'unpayExpense', 'undo expense payment'],
  ['Confirma la despesa de la subscripció', 'confirmExpense', 'confirm expense'],
  ['Tenim una subscripció nova de 20 € al mes', 'createRecurringExpense', 'recurring expense subscription'],
  ['Quines despeses recurrents tenim?', 'listRecurringExpenses', 'list recurring expenses'],
  ['Puja el justificant de la despesa', 'createExpenseUploadLink', 'expense receipt upload link'],
  ['Nou proveïdor', 'createSupplier', 'create supplier'],
  ['Imputa la despesa al projecte Web', 'listAccountingProjects', 'accounting projects expense'],
  ['Exporta el llibre de rebudes', 'exportExpenseRegister', 'expense register ledger'],
  ['Quines retencions hem de declarar aquest trimestre?', 'exportExpenseWithholdings', 'expense withholdings quarter'],
  ['Quant hem gastat per categoria?', 'expenseSummary', 'expense summary'],
  ['Arxiva la despesa duplicada', 'archiveExpense', 'archive expense'],
  // Assets (v0.28.0 OR-9): with the accounting flag; nothing new in the core.
  ['Registra un actiu', 'createAsset', 'create asset'],
  ['Converteix la despesa dels portàtils en actius', 'convertExpenseToAssets', 'convert expense to assets'],
  ['Aquesta despesa és un immobilitzat', 'convertExpenseToAssets', 'capitalize expense fixed asset'],
  ['Dona de baixa el portàtil, l\'hem venut', 'disposeAsset', 'dispose asset sale'],
  ['Desfés la baixa del portàtil', 'undisposeAsset', 'undo asset disposal'],
  ['Arxiva l\'actiu entrat per error', 'archiveAsset', 'archive asset'],
  ['Revisa la vida útil del portàtil: 3 anys', 'reviseAsset', 'revise asset useful life'],
  ['Quin és el quadre d\'amortització?', 'exportAssetSchedule', 'depreciation schedule'],
  ['Passa el registre d\'actius al gestor', 'exportAssetRegister', 'asset register'],
  ['Quins actius tenim?', 'listAssets', 'list assets'],
  ['Quines categories d\'actiu hi ha?', 'listAssetCategories', 'asset categories'],
  // Sales registers (v0.29.0 OR-6): JSON tools with the accounting flag.
  ['Passa el registre de factures emeses del trimestre al gestor', 'exportInvoiceRegister', 'invoice register issued quarter'],
  ['Quins cobraments hem tingut aquest trimestre?', 'exportPaymentRegister', 'payment register quarter'],
  // The accounting dashboard (v0.29.0 OR-4).
  ['Com anem aquest trimestre?', 'accountingDashboard', 'accounting dashboard quarter'],
  ['Quant tenim pendent de cobrar?', 'accountingDashboard', 'accounting receivables pending'],
  // Treasury (v0.29.0 OR-7): balances, movements, transfers and adjustments.
  ['Passa 500 € del banc a la targeta', 'createTreasuryMovement', 'transfer between treasury accounts'],
  ['Apunta la comissió del banc', 'createTreasuryMovement', 'treasury adjustment bank fee'],
  ['Quin saldo tinc al banc?', 'getBankAccount', 'bank account balance'],
  ['Quins comptes tenim?', 'listBankAccounts', 'list bank accounts'],
  ['Moviments del compte', 'listAccountMovements', 'account movements'],
  ['Exporta els moviments de la caixa', 'exportAccountMovements', 'export account movements'],
  ['Esborra la transferència d\'ahir', 'deleteTreasuryMovement', 'delete treasury movement'],
  ['Exporta les factures emeses del trimestre', 'exportInvoiceRegister', 'issued invoices register quarter'],
  // Payroll and dividends (v0.41.0).
  ['Registra la nòmina de desembre d\'en Pol', 'createPayroll', 'create payroll'],
  ['Quant hem pagat de sous aquest any?', 'listPayrolls', 'list payrolls'],
  ['Registra el dividend de 810 € a en Pol', 'createDistribution', 'create distribution dividend'],
  ['Quins socis tenim?', 'listPartners', 'list partners'],
  ['Afegeix l\'Anna com a empleada', 'createEmployee', 'create employee'],
]

describe('OR-1 the chat reaches everything', () => {
  it('sales registers in Catalan: «registre de factures» and «cobraments del trimestre»', () => {
    for (const [q, tool] of [['registre de factures', 'exportInvoiceRegister'], ['llibre de factures emeses', 'exportInvoiceRegister'], ['registre de cobraments', 'exportPaymentRegister']] as const)
      expect(found(q)[0], q).toBe(tool)
    for (const [q, tool] of [['cobraments del trimestre', 'exportPaymentRegister'], ['factures del trimestre', 'exportInvoiceRegister']] as const)
      expect(found(q), q).toContain(tool)
  })

  it('the accounting dashboard in Catalan comes first; «del» is not «delete»', () => {
    for (const q of ['com anem aquest trimestre', 'resum de comptabilitat', 'quant tinc pendent de cobrar', 'saldo dels comptes'])
      expect(found(q)[0], `${q}: ${found(q).join()}`).toBe('accountingDashboard')
    expect(found('cobraments del trimestre')[0]).toBe('exportPaymentRegister')
    expect([found('del'), found('com les dels')]).toEqual([[], []])
  })

  it('treasury in Catalan: a transfer, a bank fee, a balance and an account\'s movements lead with their tool', () => {
    const first: [string, string][] = [
      ['transferència del banc a la targeta', 'createTreasuryMovement'], ['traspàs a la caixa', 'createTreasuryMovement'],
      ['apunta la comissió del banc', 'createTreasuryMovement'], ['ajust del compte', 'createTreasuryMovement'],
      ['esborra la transferència', 'deleteTreasuryMovement'], ['moviments del compte', 'listAccountMovements'],
      ['moviments de la caixa', 'listAccountMovements'], ['exporta els moviments del compte', 'exportAccountMovements'],
      ['exporta les factures emeses del trimestre', 'exportInvoiceRegister'], ['com anem aquest trimestre', 'accountingDashboard'],
    ]
    for (const [q, tool] of first) expect(found(q)[0], `${q}: ${found(q).join()}`).toBe(tool)
    const within: [string, string][] = [
      ['passa 500 € del banc a la targeta', 'createTreasuryMovement'], ['quin saldo tinc al banc', 'getBankAccount'],
      ['saldo de la targeta', 'getBankAccount'], ['comptes de tresoreria', 'listBankAccounts'], ['quins comptes tenim', 'listBankAccounts'],
    ]
    for (const [q, tool] of within) expect(found(q), q).toContain(tool)
    // «banc d'hores» is still the hour bank.
    expect(found('banc d\'hores')[0]).toBe('getHourBank')
  })

  it('the core has the CRM and stays small (≈30 tools, ≤ 48 with what is found)', () => {
    expect(CORE_TOOLS.length).toBe(38)
    expect(core.size).toBe(38)
    for (const n of ['createClientActivity', 'moveClientStage', 'createNextStep', 'createPlannedProject', 'listUsers', 'createQuickItem', 'today'])
      expect(core.has(n), n).toBe(true)
  })

  it.each(CASES)('«%s» finds %s', (_request, tool, query) => {
    if (!query) expect(core.has(tool), `${tool} should be in the core`).toBe(true)
    else expect(found(query).slice(0, SEARCH_LIMIT), `searchTools(«${query}»)`).toContain(tool)
  })

  it('project health in Catalan: the portfolio, a project\'s health and its changes (project-health OR-5)', () => {
    const cases: [string, string][] = [
      ['com van els projectes', 'listProjectsHealth'], ['quins projectes estan en risc', 'listProjectsHealth'], ['cartera de projectes', 'listProjectsHealth'],
      ['salut del projecte', 'getProjectHealth'], ['el projecte està en risc', 'getProjectHealth'], ['canvis de salut del projecte', 'listProjectHealthChanges'],
    ]
    for (const [q, tool] of cases) expect(found(q).slice(0, 3), `${q}: ${found(q).join()}`).toContain(tool)
  })

  it('Catalan words work too, and the page brings its own few tools', () => {
    expect(found('fita del projecte')).toContain('createMilestone')
    expect(found('vacances')).toContain('createAbsence')
    expect(found('els meus dispositius')).toContain('listPushSubscriptions')
    expect(assistantTools(admin, [], 'client').map(t => t.name)).toEqual(expect.arrayContaining(['updateClient', 'listClientNextSteps']))
    expect(assistantTools(admin, [], 'goal').map(t => t.name)).toContain('countGoal')
  })

  it('accounting in Catalan: «factura» is an invoice, not the month close', () => {
    const cases: [string, string][] = [
      ['marca cobrada', 'createInvoicePayment'], ['registra un cobrament', 'createInvoicePayment'], ['envia la factura', 'sendInvoice'],
      ['emet la factura', 'issueInvoice'], ['rectifica', 'createCreditNote'], ['enllaç de la factura', 'createInvoiceShareLink'],
      ['catàleg', 'createCatalogItem'], ['envia el pressupost', 'sendQuote'], ['proposa línies', 'suggestQuoteLines'], ['enllaç de pujada', 'createUploadLink'],
    ]
    for (const [q, tool] of cases) expect(found(q), q).toContain(tool)
    expect(found('factura')[0]).not.toBe('closeMonthGroup')
    expect(found('factura').slice(0, 3).every(n => /Invoice/.test(n)), found('factura').join()).toBe(true)
  })

  it('expenses in Catalan: a ticket or a supplier invoice is an expense, a subscription is a recurring one', () => {
    const cases: [string, string][] = [
      ['registra una despesa', 'createExpense'], ['he pagat la factura del proveïdor', 'payExpense'], ['despesa pagada', 'payExpense'],
      ['subscripció', 'createRecurringExpense'], ['despesa recurrent', 'createRecurringExpense'], ['confirma la despesa', 'confirmExpense'],
      ['justificant de la despesa', 'createExpenseUploadLink'], ['proveïdor', 'createSupplier'], ['retencions', 'listWithholdingTypes'],
      ['exporta el llibre de rebudes', 'exportExpenseRegister'], ['llibre de factures rebudes', 'exportExpenseRegister'], ['retencions del trimestre', 'exportExpenseWithholdings'], ['resum de despeses', 'expenseSummary'], ['categories de despesa', 'listExpenseCategories'],
    ]
    for (const [q, tool] of cases) expect(searchTools(admin, q, new Set()).map(t => t.name), q).toContain(tool)
    // «He pagat la factura» is what we paid (an expense); what a client paid us is «cobrada».
    expect(searchTools(admin, 'he pagat la factura de la llum', new Set())[0]!.name).toBe('payExpense')
    expect(searchTools(admin, 'marca cobrada la factura', new Set())[0]!.name).toBe('createInvoicePayment')
    // Reviewing what an agent registered and closing the period are for people, in the app: never a tool.
    for (const q of ['review expense', 'revisa la despesa', 'expenses period close'])
      expect(searchTools(admin, q, new Set()).map(t => t.name), q).not.toEqual(expect.arrayContaining(['reviewExpense']))
    expect(searchTools(admin, 'expenses period', new Set()).map(t => t.name)).not.toContain('setExpensesPeriod')
  })

  it('assets in Catalan and English: «actiu» is an asset (or active), «donar de baixa» a disposal, capitalizing is converting', () => {
    const cases: [string, string][] = [
      ['registra un actiu', 'createAsset'], ['nou actiu', 'createAsset'], ['converteix la despesa en actiu', 'convertExpenseToAssets'],
      ['capitalitza la despesa', 'convertExpenseToAssets'], ['capitalize expense', 'convertExpenseToAssets'], ['fixed asset from expense', 'convertExpenseToAssets'],
      ['dona de baixa el portàtil', 'disposeAsset'], ['hem venut el portàtil', 'disposeAsset'], ['desfés la baixa', 'undisposeAsset'],
      ['quadre d\'amortització', 'exportAssetSchedule'], ['registre d\'actius', 'exportAssetRegister'], ['revisa la vida útil', 'reviseAsset'],
      ['categories d\'actiu', 'listAssetCategories'], ['arxiva l\'actiu', 'archiveAsset'], ['fitxers de l\'actiu', 'listAssetFiles'],
    ]
    for (const [q, tool] of cases) expect(searchTools(admin, q, new Set()).map(t => t.name), q).toContain(tool)
    // The typical phrase leads with its tool.
    for (const [q, tool] of [['registra un actiu', 'createAsset'], ['converteix la despesa en actiu', 'convertExpenseToAssets'], ['capitalize expense', 'convertExpenseToAssets'],
      ['dona de baixa el portàtil', 'disposeAsset'], ['quadre d\'amortització', 'exportAssetSchedule'], ['registre d\'actius', 'exportAssetRegister'],
      ['revisa la vida útil', 'reviseAsset'], ['categories d\'actiu', 'listAssetCategories']] as const)
      expect(searchTools(admin, q, new Set())[0]!.name, q).toBe(tool)
    // The settings are an admin's in person, and files go by the app: never tools.
    for (const q of ['asset settings proration', 'amortització de la societat', 'puja la garantia de l\'actiu', 'upload asset file'])
      expect(searchTools(admin, q, new Set()).map(t => t.name), q).not.toEqual(expect.arrayContaining(['setAssetSettings']))
    expect(searchTools(admin, 'upload asset file', new Set()).map(t => t.name)).not.toContain('uploadAssetFile')
  })

  it('without the accounting flag no accounting tool is offered, in the core or by search', () => {
    const plain: Actor = { ...admin, canManageAccounting: false }
    const names = assistantTools(plain, []).map(t => t.name)
    expect(names).not.toEqual(expect.arrayContaining(['createInvoice']))
    expect(names.filter(n => ['listInvoices', 'createInvoice', 'createQuote', 'listCatalogItems', 'createExpense', 'listExpenses'].includes(n))).toEqual([])
    expect(names).toHaveLength(32)
    expect(searchTools(plain, 'issue invoice').map(t => t.contract.tag)).not.toContain('Accounting')
    expect(searchTools(plain, 'registra un actiu').map(t => t.contract.tag)).not.toContain('Accounting')
  })

  it('never person-only, session or file routes, nor the assistant\'s own', () => {
    for (const q of ['approve proposal', 'invite client user', 'export entries csv', 'assistant threads', 'sync my calendar'])
      expect(found(q).filter(n => /^(approveProposal|inviteClientUser|exportEntries|listAssistantThreads|syncMyCalendar)$/.test(n)), q).toEqual([])
  })
})
