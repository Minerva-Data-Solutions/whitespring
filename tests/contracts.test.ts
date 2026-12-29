// v0.4.0 OR-2: every JSON route's response schema matches what its service really returns (M4). Each case calls the
// same service the handler calls, round-trips the value through JSON (as HTTP does) and checks it against the
// contract: it must parse, and parsing must not strip anything (no undocumented fields).
import { createApp, createRouter, eventHandler, getRouterParam, toWebHandler } from 'h3'
import { beforeAll, describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { Ok, routes, type Routes } from '../server/contracts/routes'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createOwnToken, listOwnTokens, listUserTokens } from '../server/services/access/tokens'
import { createAgent, issueAgentToken, listAgents } from '../server/services/agents'
import { createArea, listAreas, setAreaMember, updateArea } from '../server/services/areas'
import { moveProject } from '../server/services/project-move'
import { listBudgetRevisions, reviseBudget } from '../server/services/budgets'
import { changeBudget, getProjectTracking } from '../server/services/tracking'
import { getProjectsTimeline } from '../server/services/timeline'
import { getTaskTeam } from '../server/services/task-team'
import { clientFeed, undoEvent } from '../server/services/pipeline/feed'
import { getClientOverview } from '../server/services/pipeline/client-overview'
import { feedStatus } from '../server/services/calendar'
import { inviteClientUser, listClientAccess, portalMe } from '../server/services/client-access'
import { addExternalRef, createProject, getProject, listProjects, saveMilestone, updateProject } from '../server/services/projects'
import { getClient, listClients, saveClient, saveContact } from '../server/services/clients'
import { getHourlyPrices, setClientPrice, setCompanyPrice } from '../server/services/prices'
import { createComment, listComments } from '../server/services/comments'
import { addVersion, copyVersion, createDeliverable, listDecisions, listDeliverables, publishVersion, updateDeliverable, updateVersion, withdrawVersion } from '../server/services/deliverables'
import { financeOverview, projectFinance } from '../server/services/finance'
import { getClientQuota, setClientQuota } from '../server/services/client-quota'
import { archiveClientDocument, linkDocumentTask, listClientDocuments, reviewClientDocument, unlinkDocumentTask } from '../server/services/client-documents'
import { createClientAsk, listClientAsks, portalAddAskFile, portalAsks, portalBeginAskUpload, portalOpenAnswer, portalSubmitAnswer, storeAskFile, updateClientAsk } from '../server/services/portal/asks'
import { remindClient } from '../server/services/portal/reminders'
import { Readable } from 'node:stream'
import { commentOnRequest, createRequestForClient, createTaskFromRequest, getRequest, linkRequestTask, listRequests, setRequestStatus, unlinkRequestTask } from '../server/services/client-requests'
import { importCsv } from '../server/services/imports'
import { createHourlyRate, hourlyImpact, listHourlyRates, setBilling, updateHourlyRate } from '../server/services/hourly'
import { acceptInvitation, createInvitation, listPendingInvitations, peekInvitation } from '../server/services/invitations'
import { copyBlock, createBlock, listBlocks, moveRemaining, planningLoad, previewBlock, updateBlock } from '../server/services/planning'
import { portalBeginUpload, portalMarkRead, portalNotificationPreferences, portalNotifications, portalUnreadNotifications, portalSetNotificationPreference, portalComment, portalComments, portalConversations, portalReadConversation, portalCreateRequest, portalDocuments, portalStoreDocument, portalWithdrawDocument, portalDecide, portalReplyRequest, portalRequest, portalRequests, portalDeliverables, portalHome, portalNews, portalProject, portalProjects, portalUpdates } from '../server/services/portal'
import { createProjectLink, updateProjectLink } from '../server/services/portal/links'
import { setProjectPortal, publishProjectInfo, setMilestoneShareDraft } from '../server/services/publishing'
import { getClientPortal } from '../server/services/portal/client'
import { getProjectPortal } from '../server/services/portal/overview'
import { previewProjectPortal } from '../server/services/portal/preview'
import { discardPortalDraft, listPortalPublications, publishPortal, withdrawPortalItem } from '../server/services/portal/publications'
import { addDirectCost, createRate, listDirectCosts, listRates, rateImpact, updateDirectCost, updateRate } from '../server/services/rates'
import { capacity, capacityWeek } from '../server/services/capacity/forecast'
import { addHoliday, createAbsence, deleteAbsence, deleteHoliday, deleteSchedule, importHolidays, listAbsences, listHolidays, listSchedules, setSchedule, updateAbsence } from '../server/services/capacity/availability'
import { getProjectHealth, listHealthChanges } from '../server/services/health/check'
import { DEFAULT_HEALTH_THRESHOLDS } from '../server/services/health/thresholds'
import { acknowledgeSignal, withdrawAcknowledgement } from '../server/services/health/acks'
import { listPortfolio } from '../server/services/health/portfolio'
import { addDays, toZoned } from '../shared/utils/tz'
import { getHourBank, setEnd as setHourBankEnd, setTerms as setHourBankTerms } from '../server/services/hour-bank'
import { closeGroup, groupDetail, listMonth, markSent, reopenClose, setFixedAmount, unmarkSent } from '../server/services/month-close'
import { projectHoursSummary } from '../server/services/reports'
import { getLegal, getPublicSettings, getSettings, listLegalEntities, saveLegalEntity, settingsView, updateSettings } from '../server/services/settings'
import { removeAppIcon } from '../server/services/app-identity'
import { bulkUpdateTasks, createTask, createTasksFromLines, getTask, listTaskPage, listTasks, updateTask } from '../server/services/tasks'
import { addWorkedTime, createEntry, dailyTotals, getTimer, listEntries, listProjectEntries, startTimer, stopTimer, switchTimer, updateEntry } from '../server/services/time'
import { getToday, getTodayTeam } from '../server/services/today'
import { createUpdate, editUpdate, listUpdates, publishUpdate, withdrawUpdate } from '../server/services/updates'
import { getMe, listUsers, updateMyPreferences } from '../server/services/users'
import { search, searchSuggestions } from '../server/services/search'
import { getNotificationPreferences, listNotifications, markRead, setNotificationPreference, unreadNotifications } from '../server/services/notifications'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { hourlyPrices, session } from '../server/database/schema'
import { setPushTransport } from '../server/services/push/send'
import { listDevices, registerDevice, testDevice } from '../server/services/push/subscriptions'
import { generateVapidKeys, publicPushConfig } from '../server/services/push/vapid'
import { completePasswordReset, createResetLink, peekPasswordReset } from '../server/services/password-reset'
import { approveProposal, createProposal, editProposal, getProposal, listProposals, rejectProposal } from '../server/services/proposals'
import { attention } from '../server/services/attention'
import { createCard, listMyCards, listProjectCards, listTreeCards, getCard, updateCard } from '../server/services/well-done/cards'
import { createNote, getVault, listNotes, saveVault, updateNote } from '../server/services/well-done/private-notes'
import { closeWeek } from '../server/services/well-done/today'
import { getWorkTree, listTeamTrees } from '../server/services/work-tree'
import { addParticipant, archiveThread, createThread, getThread, inbox, listMessages, listThreads, markThreadRead, postMessage } from '../server/services/agent-threads'
import { taskBoard } from '../server/services/task-board'
import { acceptSuggestion, getSuggestion, listSuggestions, rejectSuggestion, requestDescription, suggestDescription } from '../server/services/description-suggestions'
import { clientUpdateDraft } from '../server/services/assist/client-update-draft'
import { nextTask } from '../server/services/assist/next-task'
import { planWeek } from '../server/services/assist/plan-week'
import { weeklySummary } from '../server/services/assist/weekly-summary'
import { consent, listGrants, setClientMetadataFetcher } from '../server/services/oauth'
import { listBusy } from '../server/services/calendar-sync/busy'
import { getDb } from '../server/database'
import { calendarBusy, calendarConnections } from '../server/database/schema'
import { eq } from 'drizzle-orm'
import { syncMyCalendar, connectCaldav, getMyCalendar, listCalendarConnections, setCalendarProviders, setCalendarTargets, startGoogle } from '../server/services/calendar-sync/connections'
import { catalog } from '../server/services/automations/catalog'
import { acceptNotice as acceptAssistantNotice, assistantStatus, getAssistantSettings, updateAssistantSettings } from '../server/services/assistant/settings'
import { createThread as createAssistantThread, getThread as getAssistantThread, listThreads as listAssistantThreads, updateThread as updateAssistantThread } from '../server/services/assistant/threads'
import { listUsage as listAssistantUsage, recordTurn } from '../server/services/assistant/usage'
import { runTurn as runAssistantTurn } from '../server/services/assistant/loop'
import { confirmAction as confirmAssistantAction, rejectAction as rejectAssistantAction } from '../server/services/assistant/actions'
import { assistantActions } from '../server/database/schema'
import { fakeModel } from './fake-model'
import { archiveTemplate as archiveProjectTemplate, createTemplate as createProjectTemplate, getTemplate as getProjectTemplate, listTemplates as listProjectTemplates, setTemplateShared as setProjectTemplateShared, updateTemplate as updateProjectTemplate } from '../server/services/templates/templates'
import { saveAsTemplate as saveProjectAsTemplate } from '../server/services/templates/snapshot'
import { instantiateTemplate as instantiateProjectTemplate } from '../server/services/templates/instantiate'
import { createExampleTemplate } from '../server/services/templates/example'
import { getChain, getOrigin, prepareProject, previewOfferPlan, reschedule } from '../server/services/chain'
import { applyChangeSet as applyAssistantChangeSet, getChangeSet as getAssistantChangeSet, submitTranscript as submitAssistantTranscript, updateChangeItem as updateAssistantChangeItem } from '../server/services/assistant/transcripts'
import { codexStatus as getMyCodex, connectCodex as connectMyCodex } from '../server/services/assistant/codex'
import { serviceExecutor, serviceRunner } from './route-runner'
import { createRule, getRule, listRules, listRuns, setRuleStatus, testRule, updateRule } from '../server/services/automations/rules'
import { runAutomations } from '../server/services/automations/runner'
import { createWebhook, listDeliveries, listWebhooks, processWebhookDeliveries, rotateWebhookSecret, setWebhookStatus, setWebhookTransport, testWebhook, updateWebhook } from '../server/services/automations/webhooks'
import { getBoard, moveStage, updateSales } from '../server/services/pipeline/board'
import { archiveActivity, createActivity, listActivities, stageHistory, updateActivity } from '../server/services/pipeline/activities'
import { cancelStep, completeStep, convertStep, createStep, listSteps, updateStep } from '../server/services/pipeline/next-steps'
import { archivePlanned, createPlanned, listPlanned, losePlanned, sendPlanned, updatePlanned, winPlanned } from '../server/services/pipeline/planned-projects'
import { activeGoals, archiveGoal, carryGoal, closeGoal, countGoal, createGoal, getGoal, listGoals, setGoalDone, stopGoalRepeat, updateGoal } from '../server/services/goals/goals'
import { dismissSummary, dueSummaries, getSummary } from '../server/services/goals/summary'
import { completeItem, convertItem, createItem, deleteItem, getQuickList, listDone, moveItem, reopenItem, stopSeries, updateItem, updateSeries } from '../server/services/quick-list/items'
import { createBankAccount, listBankAccounts, setLogo as setLegalEntityLogo, updateBankAccount } from '../server/services/accounting/config'
import { listAccountingClients } from '../server/services/accounting/clients'
import { createTaxExemption, createTaxRate, listTaxExemptions, listTaxRates, updateTaxExemption, updateTaxRate } from '../server/services/accounting/taxes'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createCatalogItem, listCatalogItems, updateCatalogItem } from '../server/services/accounting/catalog'
import { createExpenseCategory, listExpenseCategories, updateExpenseCategory } from '../server/services/accounting/expense-categories'
import { createSupplier, getSupplier, listSuppliers, updateSupplier } from '../server/services/accounting/suppliers'
import { createWithholdingType, listWithholdingTypes, updateWithholdingType } from '../server/services/accounting/withholdings'
import { listAccountingProjects } from '../server/services/accounting/expense-direct-costs'
import { getExpensesPeriod, setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createAssetCategory, listAssetCategories, updateAssetCategory } from '../server/services/accounting/asset-categories'
import { getAssetSettings, setAssetSettings } from '../server/services/accounting/asset-settings'
import { previewAsset } from '../server/services/accounting/asset-preview'
import { archiveAsset, createAsset, disposeAsset, getAsset, listAssets, restoreAsset, reviseAsset, undisposeAsset, updateAsset } from '../server/services/accounting/assets'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { detachAssetFile, listAssetFiles, receiveAssetFile } from '../server/services/accounting/asset-files'
import { assetRegister, assetScheduleExport } from '../server/services/accounting/asset-exports'
import { invoiceRegister, paymentRegister } from '../server/services/accounting/sales-exports'
import { accountingDashboard } from '../server/services/accounting/dashboard'
import { createTreasuryMovement, deleteTreasuryMovement, getBankAccount, listAccountMovements } from '../server/services/accounting/treasury'
import { createEmployee, listEmployees, updateEmployee } from '../server/services/accounting/employees'
import { createPartner, listPartners, updatePartner } from '../server/services/accounting/partners'
import { createPayroll, deletePayroll, getPayroll, getPayrollSettings, listPayrolls, previewPayroll, setPayrollSettings, updatePayroll } from '../server/services/accounting/payroll'
import { createDistribution, deleteDistribution, getDistribution, listDistributions, previewDistribution, updateDistribution } from '../server/services/accounting/distributions'
import { expenseRegister, expenseSummary, expenseWithholdings } from '../server/services/accounting/expense-exports'
import { archiveExpense, confirmExpense, createExpense, getExpense, listExpenses, payExpense, previewExpense, restoreExpense, reviewExpense, unpayExpense, updateExpense } from '../server/services/accounting/expenses'
import { calculate as calculateDocument, createInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice, previewCreditNote } from '../server/services/accounting/issue'
import { createInvoicePayment, listInvoicePayments } from '../server/services/accounting/payments'
import { getInvoiceMailDraft, sendInvoice } from '../server/services/accounting/send'
import { createShareLink, listShareLinks } from '../server/services/accounting/share-links'
import { createQuote, getQuote, listQuoteRevisions, listQuotes, updateQuote } from '../server/services/accounting/quotes'
import { acceptQuote, getQuoteMailDraft, rejectQuote, sendQuote } from '../server/services/accounting/quote-actions'
import { createQuoteInvoice, previewBillingPlan, setBillingPlan } from '../server/services/accounting/quote-billing'
import { invoiceMonthClose } from '../server/services/accounting/month-close-invoice'
import { createPlanned as createPlannedForQuote } from '../server/services/pipeline/planned-projects'
import { createExpenseUploadLink, createUploadLink, listPlannedFiles } from '../server/services/accounting/upload-links'
import { listExpenseFiles, receiveExpenseFile } from '../server/services/accounting/expense-files'
import { actRecurringInvoice, createRecurringInvoice, getRecurringInvoice, listRecurringInvoices, previewRecurringInvoice } from '../server/services/accounting/recurring-invoices'
import { createRecurringExpense, getRecurringExpense, listRecurringExpenses, runRecurringExpenses, updateRecurringExpense } from '../server/services/accounting/recurring'
import { today as accountingToday } from '../server/services/accounting/documents'
import { suggestQuoteLines } from '../server/services/accounting/suggest'
import { storeFile } from '../server/services/files'
import { files as filesTable } from '../server/database/schema'
import { archiveTheme, createTheme, exportTheme, getTheme, importTheme, listThemes, restoreTheme, updateTheme } from '../server/services/themes/themes'
import { decideCard, givePassword, makeUser, priceVersion, resetDb } from './helpers'

type Op = keyof Routes
const PDF = Buffer.from('%PDF-1.7\n%%EOF\n')
const results = new Map<Op, unknown>()
/** More answers of an operation already in `results` (another shape of the same route, e.g. a `preview`). */
const moreResults: [Op, unknown][] = []
let admin: Actor

/** Strip-free check: parse, then compare with the original so extra fields fail too. */
function conforms(op: Op, value: unknown) {
  const schema = (routes[op] as { response?: z.ZodType }).response
  if (!schema) throw new Error(`${op} has no response schema`)
  const wire = JSON.parse(JSON.stringify(value ?? null))
  const parsed = schema.safeParse(wire)
  if (!parsed.success) return { op, issues: parsed.error.issues.slice(0, 5).map(i => `${i.path.join('.')}: ${i.message}`) }
  const stripped = JSON.stringify(sortKeys(parsed.data)) !== JSON.stringify(sortKeys(wire))
  return stripped ? { op, issues: [`undocumented fields: ${extraKeys(parsed.data, wire).slice(0, 8).join(', ')}`] } : null
}
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort().map(([k, x]) => [k, sortKeys(x)])) : v)
function extraKeys(a: unknown, b: unknown, path = ''): string[] {
  if (Array.isArray(b)) return b.flatMap((x, i) => extraKeys((a as unknown[])?.[i], x, `${path}[${i}]`)).filter((k, i, all) => all.indexOf(k) === i)
  if (!b || typeof b !== 'object') return []
  return Object.keys(b).flatMap(k => (a && typeof a === 'object' && k in a ? extraKeys((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`) : [`${path}.${k}`.replace(/\[\d+\]/g, '[]')]))
}

beforeAll(async () => {
  await resetDb()
  admin = await makeUser('admin', 'Admin')
  const r = (op: Op, v: unknown) => { results.set(op, v); return v }
  const area = r('createArea', await createArea(admin, { name: 'Studio', visibility: 'members' })) as { id: string }
  await setAreaMember(admin, area.id, admin.userId, true)
  r('updateArea', await updateArea(admin, area.id, { name: 'Studio 2' }))
  r('listAreas', await listAreas(admin))
  const client = r('createClient', await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })) as { id: string }
  r('updateClient', await saveClient(admin, { name: 'Acme SL', locale: 'ca', status: 'active' }, client.id))
  // ---- light CRM (v0.10.0)
  const moved = r('moveClientStage', await moveStage(admin, client.id, { stage: 'lost', lostReason: 'timing', lostNote: 'Més endavant', version: 1 })) as { version: number }
  r('updateClientSales', await updateSales(admin, client.id, { salesOwnerId: admin.userId, source: 'website', website: 'https://acme.example', version: moved.version }))
  const contactAcme = await saveContact(admin, client.id, { name: 'Marta' })
  const act = r('createClientActivity', await createActivity(admin, client.id, { kind: 'meeting', subject: 'Kick-off', body: '**Acords**', userIds: [admin.userId], contactIds: [contactAcme.id] })) as { id: string, version: number }
  const act2 = r('updateClientActivity', await updateActivity(admin, act.id, { version: act.version, body: 'Acords revisats' })) as { version: number }
  await createActivity(admin, client.id, { kind: 'email', body: 'Bon dia', emailDirection: 'received' })
  r('archiveClientActivity', await archiveActivity(admin, act.id, { version: act2.version }))
  r('listClientActivities', await listActivities(admin, client.id, { includeArchived: true }))
  r('clientStageHistory', await stageHistory(admin, client.id))
  const contact = r('createContact', await saveContact(admin, client.id, { name: 'Carla', email: 'carla@acme.test' })) as { id: string }
  r('updateContact', await saveContact(admin, client.id, { name: 'Carla R', email: 'carla@acme.test' }, contact.id))
  r('addClientRef', await addExternalRef(admin, 'client', client.id, { provider: 'notion', url: 'https://notion.so/x' }))
  r('listClients', await listClients(admin))
  r('getClient', await getClient(admin, client.id))
  const ent = r('createLegalEntity', await saveLegalEntity(admin, { name: 'Minerva SL', currency: 'EUR', active: true })) as { id: string }
  r('updateLegalEntity', await saveLegalEntity(admin, { name: 'Minerva SLU', currency: 'EUR', active: true }, ent.id))
  r('listLegalEntities', await listLegalEntities(admin))
  // Accounting (v0.26.0, accounting-invoicing OR-1).
  r('setLegalEntityLogo', await setLegalEntityLogo(admin, ent.id, Readable.from([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2])]), 'logo.png'))
  const bank = r('createBankAccount', await createBankAccount(admin, ent.id, routes.createBankAccount.body.parse({ name: 'Principal', iban: 'AD1200012030200359100100', isDefault: true }))) as { id: string, version: number }
  r('updateBankAccount', await updateBankAccount(admin, bank.id, { name: 'Principal EUR', version: bank.version }))
  r('listBankAccounts', await listBankAccounts(admin, ent.id))
  r('listAccountingClients', await listAccountingClients(admin, {}))
  // Accounting OR-2: tax rates, «no tax» reasons, series and the catalogue.
  const taxRate = r('createTaxRate', await createTaxRate(admin, ent.id, routes.createTaxRate.body.parse({ name: 'General', percent: '4.5', validFrom: '2026-01-01', isDefault: true }))) as { id: string, version: number }
  r('updateTaxRate', await updateTaxRate(admin, taxRate.id, { name: 'IGI general', version: taxRate.version }))
  r('listTaxRates', await listTaxRates(admin, ent.id, { on: '2026-06-01' }))
  const exemption = r('createTaxExemption', await createTaxExemption(admin, ent.id, { code: 'export', label: 'Fora', legalText: 'No subjecta.', isForeignDefault: true })) as { id: string, version: number }
  r('updateTaxExemption', await updateTaxExemption(admin, exemption.id, { label: 'Clients de fora', version: exemption.version }))
  r('listTaxExemptions', await listTaxExemptions(admin, ent.id))
  const series = r('listNumberSeries', await listNumberSeries(admin, ent.id)) as { id: string, pattern: string, version: number }[]
  r('updateNumberSeries', await updateNumberSeries(admin, series[0]!.id, { pattern: series[0]!.pattern, nextNumber: 400, resetYearly: false, version: series[0]!.version }))
  const item = r('createCatalogItem', await createCatalogItem(admin, routes.createCatalogItem.body.parse({ name: 'Hora', unit: 'hour', unitPrice: '65' }))) as { id: string, version: number }
  r('updateCatalogItem', await updateCatalogItem(admin, item.id, { description: 'Consultoria', version: item.version }))
  r('listCatalogItems', await listCatalogItems(admin, {}))
  // Accounting expenses OR-1: categories, withholding types and suppliers (a repeated tax id comes with a warning).
  const expCat = r('createExpenseCategory', await createExpenseCategory(admin, routes.createExpenseCategory.body.parse({ name: 'Lloguer' }))) as { id: string, version: number }
  r('updateExpenseCategory', await updateExpenseCategory(admin, expCat.id, { taxDeductiblePercent: '50', version: expCat.version }))
  r('listExpenseCategories', await listExpenseCategories(admin, {}))
  const wht = r('createWithholdingType', await createWithholdingType(admin, ent.id, routes.createWithholdingType.body.parse({ name: 'IRPF', kind: 'professional', percent: '15' }))) as { id: string, version: number }
  r('updateWithholdingType', await updateWithholdingType(admin, wht.id, { name: 'IRPF professionals', version: wht.version }))
  r('listWithholdingTypes', await listWithholdingTypes(admin, ent.id))
  const sup = await createSupplier(admin, routes.createSupplier.body.parse({ name: 'Gestoria Pi', taxId: 'B12345678', country: 'ES', defaultCategoryId: expCat.id, defaultWithholdingTypeId: wht.id }))
  r('createSupplier', await createSupplier(admin, { name: 'Pi (repetit)', taxId: 'B12345678' }))
  r('updateSupplier', await updateSupplier(admin, sup.id, { phone: '+34 900 000 000', version: sup.version }))
  r('getSupplier', await getSupplier(admin, sup.id))
  r('listSuppliers', await listSuppliers(admin, {}))
  // Accounting expenses OR-2: a full invoice with withholding, an incomplete one in USD (no rate) and a duplicate warning.
  const expBody = { legalEntityId: ent.id, supplierId: sup.id, documentKind: 'full', issueDate: '2026-06-01', documentNumber: 'G-1', lines: [{ base: '100', taxRateId: taxRate.id }, { base: '20', regime: 'reverse_charge', percent: '21' }] }
  r('previewExpense', await previewExpense(admin, routes.previewExpense.body.parse(expBody)))
  // OR-5: charged to a project (the accounting picker), it is that project's direct cost.
  const expProject = await createProject(admin, { areaId: area.id, clientId: client.id, legalEntityId: ent.id, name: 'Despeses', currency: 'EUR' })
  r('listAccountingProjects', await listAccountingProjects(admin, { q: 'desp' }))
  const exp = r('createExpense', await createExpense(admin, routes.createExpense.body.parse({ ...expBody, projectId: expProject.id, rebillable: true }))) as { id: string, version: number }
  await createExpense(admin, routes.createExpense.body.parse({ legalEntityId: ent.id, categoryId: expCat.id, documentKind: 'ticket', issueDate: '2026-06-01', currency: 'USD', lines: [{ base: '9.99' }] }))
  const expUpd = r('updateExpense', await updateExpense(admin, exp.id, { notes: 'Revisada', version: exp.version })) as { version: number }
  const expArch = r('archiveExpense', await archiveExpense(admin, exp.id, { reason: 'Prova', version: expUpd.version })) as { version: number }
  const expBack = r('restoreExpense', await restoreExpense(admin, exp.id, { version: expArch.version })) as { version: number }
  const expPaid = r('payExpense', await payExpense(admin, exp.id, routes.payExpense.body.parse({ method: 'card', chargedAmount: '12.30', version: expBack.version }))) as { version: number }
  r('unpayExpense', await unpayExpense(admin, exp.id, { version: expPaid.version }))
  r('getExpense', await getExpense(admin, exp.id))
  // OR-9: what an assistant registers through OAuth waits for a person's review.
  const viaOauth = await createExpense({ ...admin, oauth: { grantId: crypto.randomUUID(), clientName: 'Claude' } }, routes.createExpense.body.parse({ legalEntityId: ent.id, categoryId: expCat.id, documentKind: 'ticket', issueDate: '2026-06-02', lines: [{ base: '8.50' }] }))
  r('reviewExpense', await reviewExpense(admin, viaOauth.id, { version: viaOauth.version }))
  r('listExpenses', await listExpenses(admin, { includeArchived: true }))
  // Accounting expenses OR-4: a receipt through the multipart route (it reads the body itself), the list and a link.
  const receiptForm = new FormData()
  receiptForm.append('file', new Blob([new Uint8Array(PDF)], { type: 'application/pdf' }), 'factura.pdf')
  const receiptApp = toWebHandler(createApp().use(createRouter().post('/e/:id', eventHandler(e => receiveExpenseFile(admin, getRouterParam(e, 'id')!, e)))))
  r('uploadExpenseFile', await (await receiptApp(new Request(`http://localhost/e/${exp.id}`, { method: 'POST', body: receiptForm }))).json())
  r('listExpenseFiles', await listExpenseFiles(admin, exp.id, { includeDetached: true }))
  r('createExpenseUploadLink', await createExpenseUploadLink(admin, exp.id))
  // Accounting expenses OR-6: a monthly recurring expense due today makes its expense to confirm, then confirmed.
  const recDay = await accountingToday(getDb())
  const rec = r('createRecurringExpense', await createRecurringExpense(admin, routes.createRecurringExpense.body.parse({ legalEntityId: ent.id, supplierId: sup.id, categoryId: expCat.id, documentKind: 'full', periodUnit: 'month', nextOn: recDay, projectId: expProject.id, lines: [{ base: '30', taxRateId: taxRate.id }] }))) as { id: string, version: number }
  r('getRecurringExpense', await getRecurringExpense(admin, rec.id))
  await runRecurringExpenses(new Date(`${recDay}T12:00:00Z`))
  r('updateRecurringExpense', await updateRecurringExpense(admin, rec.id, { noticeDays: 5, version: rec.version + 1 }))
  r('listRecurringExpenses', await listRecurringExpenses(admin, {}))
  const recMade = (await listExpenses(admin, { status: ['to_confirm'] })).items[0]!
  r('confirmExpense', await confirmExpense(admin, recMade.id, routes.confirmExpense.body.parse({ documentNumber: 'R-1', version: recMade.version })))
  // Accounting expenses OR-7: the closed period (closed, read, opened again so the rest of the run is not affected).
  r('setExpensesPeriod', await setExpensesPeriod(admin, ent.id, routes.setExpensesPeriod.body.parse({ closedUntil: '2026-05-31', reason: 'T1 presentat' })))
  r('getExpensesPeriod', await getExpensesPeriod(admin, ent.id))
  await setExpensesPeriod(admin, ent.id, { closedUntil: null, reason: 'Prova' })
  // Accounting assets (v0.28.0 OR-1): categories and the company's depreciation settings.
  const assetCat = r('createAssetCategory', await createAssetCategory(admin, routes.createAssetCategory.body.parse({ name: 'Equips', defaultLifeMonths: 48, minYears: 3, maxYears: 6 }))) as { id: string, version: number }
  r('updateAssetCategory', await updateAssetCategory(admin, assetCat.id, { maxYears: null, version: assetCat.version }))
  r('listAssetCategories', await listAssetCategories(admin, {}))
  r('setAssetSettings', await setAssetSettings(admin, ent.id, routes.setAssetSettings.body.parse({ proration: 'whole_month', suggestThreshold: '300' })))
  r('getAssetSettings', await getAssetSettings(admin, ent.id))
  r('previewAsset', await previewAsset(admin, routes.previewAsset.body.parse({ legalEntityId: ent.id, cost: '1200', lifeMonths: 48, inServiceOn: '2026-01-15', categoryId: assetCat.id, opening: { accumulated: '100', asOf: '2026-03-31' } })))
  // Accounting assets OR-3: an asset already in use, assigned to a person, edited, archived and restored, and a disposed one.
  const asset = r('createAsset', await createAsset(admin, routes.createAsset.body.parse({ legalEntityId: ent.id, name: 'Portàtil', categoryId: assetCat.id, acquiredOn: '2026-01-15', cost: '1200', residualValue: '100', serialNumber: 'C02', opening: { accumulated: '100', asOf: '2026-03-31' }, assignedUserId: admin.userId, investmentGood: true, regularizationUntil: '2030-12-31' }))) as { id: string, version: number }
  const assetUpd = r('updateAsset', await updateAsset(admin, asset.id, { location: 'Oficina', lifeMonths: 120, version: asset.version })) as { version: number }
  const assetArch = r('archiveAsset', await archiveAsset(admin, asset.id, { reason: 'Prova', version: assetUpd.version })) as { version: number }
  const assetBack = r('restoreAsset', await restoreAsset(admin, asset.id, { version: assetArch.version })) as { version: number }
  // Accounting assets OR-5: a revision (with a warning), a sale disposed of, undone and disposed of again.
  const revised = r('reviseAsset', await reviseAsset(admin, asset.id, routes.reviseAsset.body.parse({ effectiveMonth: '2026-05', lifeMonths: 12, reason: 'Es renova', version: assetBack.version }))) as { version: number }
  const sold = r('disposeAsset', await disposeAsset(admin, asset.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-30', kind: 'sale', proceeds: '500', notes: 'Venut', version: revised.version }))) as { version: number }
  const unsold = r('undisposeAsset', await undisposeAsset(admin, asset.id, { version: sold.version })) as { version: number }
  await disposeAsset(admin, asset.id, routes.disposeAsset.body.parse({ disposedOn: '2026-06-30', kind: 'sale', proceeds: '500', notes: 'Venut', version: unsold.version }))
  r('getAsset', await getAsset(admin, asset.id))
  await createAsset(admin, routes.createAsset.body.parse({ legalEntityId: ent.id, name: 'Furgoneta', categoryId: assetCat.id, acquiredOn: '2090-01-01', cost: '9000', opening: { accumulated: '100', asOf: '2099-12-31' } }))
  // Accounting assets OR-4: an expense (no project) turned into two assets, one assigned; the expense then lists them.
  const capex = await createExpense(admin, routes.createExpense.body.parse({ ...expBody, documentNumber: 'G-2', lines: [{ base: '2000', taxRateId: taxRate.id }] }))
  r('convertExpenseToAssets', await convertExpenseToAssets(admin, capex.id, routes.convertExpenseToAssets.body.parse({ assets: [{ name: 'Portàtil A', categoryId: assetCat.id, cost: '1200', assignedUserId: admin.userId }, { name: 'Portàtil B', categoryId: assetCat.id, cost: '800', inServiceOn: '2026-06-15' }] })))
  r('getExpense', await getExpense(admin, capex.id))
  r('listAssets', await listAssets(admin, { includeArchived: true }))
  // Accounting assets OR-7: a file of an asset (the warranty), listed with the withdrawn ones.
  const warrantyForm = new FormData()
  warrantyForm.append('file', new Blob([new Uint8Array(PDF)], { type: 'application/pdf' }), 'garantia.pdf')
  const assetFileApp = toWebHandler(createApp().use(createRouter().post('/a/:id', eventHandler(e => receiveAssetFile(admin, getRouterParam(e, 'id')!, e)))))
  const warranty = r('uploadAssetFile', await (await assetFileApp(new Request(`http://localhost/a/${asset.id}`, { method: 'POST', body: warrantyForm }))).json()) as { id: string }
  await detachAssetFile(admin, warranty.id)
  r('listAssetFiles', await listAssetFiles(admin, asset.id, { includeDetached: true }))
  // Accounting assets OR-8: the register of a year (a sold asset, an unknown one) and the schedule, as JSON.
  r('exportAssetRegister', await assetRegister(admin, { legalEntityId: ent.id, year: 2026 }))
  r('exportAssetSchedule', await assetScheduleExport(admin, { legalEntityId: ent.id, from: '2026-01', to: '2026-12' }))
  // Accounting expenses OR-8: the ledger and withholdings as JSON (the CSV is a file) and the summary.
  r('exportExpenseRegister', await expenseRegister(admin, { legalEntityId: ent.id, includeArchived: true }))
  r('exportExpenseWithholdings', await expenseWithholdings(admin, { legalEntityId: ent.id, year: 2026 }))
  r('expenseSummary', await expenseSummary(admin, { legalEntityId: ent.id }))
  const schedule = routes.createRecurringInvoice.body.parse({
    clientId: client.id, legalEntityId: ent.id, description: 'Hosting', amount: '120.00', startOn: '2026-06-01',
    unit: 'month', every: 1, alignment: 'anniversary', timing: 'advance', taxRateId: taxRate.id,
  })
  r('previewRecurringInvoice', await previewRecurringInvoice(admin, schedule))
  const subscription = await createRecurringInvoice(admin, schedule)
  r('createRecurringInvoice', subscription)
  r('getRecurringInvoice', await getRecurringInvoice(admin, subscription.id))
  r('listRecurringInvoices', await listRecurringInvoices(admin, routes.listRecurringInvoices.query.parse({})))
  r('actRecurringInvoice', await actRecurringInvoice(admin, subscription.id, routes.actRecurringInvoice.body.parse({ action: 'pause', version: subscription.version })))
  // Accounting OR-3: invoice drafts (a rate, a «no tax» reason and a line without either) and the calculation.
  const invBody = { legalEntityId: ent.id, clientId: client.id, issueDate: '2026-06-01', discount: { kind: 'percent', value: '5' }, lines: [
    { catalogItemId: item.id, quantity: '2', taxRateId: taxRate.id }, { description: 'Lliure', quantity: '1', unitPrice: '10', taxExemptionId: exemption.id },
    { description: 'Sense impost', quantity: '1.5', unitPrice: '1', discountPercent: '10' },
  ] }
  await createInvoice(admin, routes.createInvoice.body.parse({ legalEntityId: ent.id, clientId: client.id }))
  const invoice = r('createInvoice', await createInvoice(admin, routes.createInvoice.body.parse(invBody))) as { id: string, version: number }
  r('updateInvoice', await updateInvoice(admin, invoice.id, routes.updateInvoice.body.parse({ notes: 'Gràcies', secondLocale: 'en', dueDate: '2026-07-01', version: invoice.version })))
  r('getInvoice', await getInvoice(admin, invoice.id))
  r('listInvoices', await listInvoices(admin, { limit: 1 }))
  r('calculateDocument', await calculateDocument(admin, routes.calculateDocument.body.parse({ invoiceId: invoice.id, lines: invBody.lines })))
  // Accounting OR-4: issue an invoice, correct it in full (it is cancelled) and read it back with its frozen parties.
  await saveLegalEntity(admin, { name: 'Minerva SLU', currency: 'EUR', active: true, legalName: 'Minerva SLU', taxId: 'L-1', addressLine1: 'C/ 1', postalCode: 'AD500', city: 'Andorra', country: 'AD', registryText: 'Registre 1' }, ent.id)
  const fiscalClient = await saveClient(admin, { name: 'Fiscal', legalName: 'Fiscal SA', taxId: 'A-1', addressLine1: 'C/ 2', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  const toIssue = await createInvoice(admin, routes.createInvoice.body.parse({ legalEntityId: ent.id, clientId: fiscalClient.id, issueDate: '2026-06-02', lines: [{ description: 'Feina', quantity: '1', unitPrice: '100', taxRateId: taxRate.id }] }))
  expect(routes.issueInvoice.response.strict().safeParse(JSON.parse(JSON.stringify(await issueInvoice(admin, toIssue.id, { version: toIssue.version, preview: true })))).error).toBeUndefined()
  const issued = await issueInvoice(admin, toIssue.id, { version: toIssue.version })
  r('createInvoicePayment', await createInvoicePayment(admin, issued.id, routes.createInvoicePayment.body.parse({ amount: '10', method: 'transfer', note: 'Avançament' })))
  r('listInvoicePayments', await listInvoicePayments(admin, issued.id))
  // Accounting OR-7: the default mail, «mark as sent» (no SMTP in tests) and a signed link.
  r('getInvoiceMailDraft', await getInvoiceMailDraft(admin, issued.id))
  r('sendInvoice', await sendInvoice(admin, issued.id, routes.sendInvoice.body.parse({ sentManually: true, to: ['factures@fiscal.test'] })))
  r('createInvoiceShareLink', await createShareLink(admin, 'invoice', issued.id, routes.createInvoiceShareLink.body.parse({ expiresInDays: 3 })))
  r('listInvoiceShareLinks', await listShareLinks(admin, 'invoice', issued.id))
  r('previewCreditNote', await previewCreditNote(admin, issued.id, routes.previewCreditNote.body.parse({ lines: [{ invoiceLineId: issued.lines[0]!.id, reduceBy: '10' }] })))
  const creditNote = r('createCreditNote', await createCreditNote(admin, issued.id, { reason: 'Error', full: true })) as { id: string, version: number }
  r('issueInvoice', await issueInvoice(admin, creditNote.id, { version: creditNote.version }))
  r('getInvoice', await getInvoice(admin, issued.id))
  // Accounting treasury OR-6: the sales registers (the cancelled invoice; its payment, on the day it was registered).
  r('exportInvoiceRegister', await invoiceRegister(admin, { legalEntityId: ent.id, from: '2026-06-01', to: '2026-06-30' }))
  const paidOn = (await listInvoicePayments(admin, issued.id)).items[0]!.paidOn
  r('exportPaymentRegister', await paymentRegister(admin, { legalEntityId: ent.id, from: paidOn, to: paidOn }))
  // Accounting treasury OR-3: a cash account, a transfer and an adjustment (deleted), the balance and the movements.
  const till = await createBankAccount(admin, ent.id, routes.createBankAccount.body.parse({ name: 'Caixa', kind: 'cash', openingBalance: '-5', openingDate: '2026-01-01' }))
  r('createTreasuryMovement', await createTreasuryMovement(admin, ent.id, routes.createTreasuryMovement.body.parse({ kind: 'transfer', accountId: bank.id, toAccountId: till.id, movedOn: paidOn, amount: '20', concept: 'Canvi' })))
  const fee = await createTreasuryMovement(admin, ent.id, routes.createTreasuryMovement.body.parse({ kind: 'adjustment', accountId: till.id, movedOn: paidOn, amount: '-1.5', concept: 'Comissió' }))
  r('getBankAccount', await getBankAccount(admin, bank.id))
  r('listAccountMovements', await listAccountMovements(admin, bank.id, { from: paidOn, to: paidOn }))
  r('exportAccountMovements', await listAccountMovements(admin, till.id, { from: paidOn, to: paidOn }))
  r('deleteTreasuryMovement', await deleteTreasuryMovement(admin, fee.id))
  // Payroll and dividends (v0.41.0): an employee and a partner, the settings, a paid payroll and a dividend (both
  // edited, then a second one deleted), so the dashboard below has a personnel row and distributions.
  r('listEmployees', await listEmployees(admin, ent.id))
  const worker = r('createEmployee', await createEmployee(admin, ent.id, routes.createEmployee.body.parse({ name: 'Anna', nia: '123456A', iban: 'AD1200012030200359100100', startedOn: '2026-01-01' }))) as { id: string, version: number }
  r('updateEmployee', await updateEmployee(admin, worker.id, routes.updateEmployee.body.parse({ email: 'anna@example.test', version: worker.version })))
  r('listPartners', await listPartners(admin, ent.id))
  const owner = r('createPartner', await createPartner(admin, ent.id, routes.createPartner.body.parse({ name: 'Sòcia', sharePercent: '60' }))) as { id: string, version: number }
  r('updatePartner', await updatePartner(admin, owner.id, routes.updatePartner.body.parse({ sharePercent: '100', version: owner.version })))
  r('getPayrollSettings', await getPayrollSettings(admin, ent.id))
  r('setPayrollSettings', await setPayrollSettings(admin, ent.id, routes.setPayrollSettings.body.parse({ workerCassPercent: '6.5', employerCassPercent: '15.5' })))
  r('previewPayroll', await previewPayroll(admin, routes.previewPayroll.body.parse({ legalEntityId: ent.id, gross: '2000' })))
  const payroll = r('createPayroll', await createPayroll(admin, routes.createPayroll.body.parse({ employeeId: worker.id, period: paidOn.slice(0, 7), gross: '2000', irpfWithholding: '50', paidOn, bankAccountId: bank.id }))) as { id: string, version: number }
  r('updatePayroll', await updatePayroll(admin, payroll.id, routes.updatePayroll.body.parse({ notes: 'Nòmina', version: payroll.version })))
  r('getPayroll', await getPayroll(admin, payroll.id))
  r('listPayrolls', await listPayrolls(admin, routes.listPayrolls.query.parse({ legalEntityId: ent.id })))
  const extra = await createPayroll(admin, routes.createPayroll.body.parse({ employeeId: worker.id, period: paidOn.slice(0, 7), kind: 'extra', gross: '100' }))
  r('deletePayroll', await deletePayroll(admin, extra.id))
  r('previewDistribution', await previewDistribution(admin, routes.previewDistribution.body.parse({ legalEntityId: ent.id, gross: '500' })))
  const dividend = r('createDistribution', await createDistribution(admin, routes.createDistribution.body.parse({ partnerId: owner.id, paidOn, gross: '500', fiscalYear: 2025, bankAccountId: till.id }))) as { id: string, version: number }
  r('updateDistribution', await updateDistribution(admin, dividend.id, routes.updateDistribution.body.parse({ notes: 'Junta', version: dividend.version })))
  r('getDistribution', await getDistribution(admin, dividend.id))
  r('listDistributions', await listDistributions(admin, routes.listDistributions.query.parse({ legalEntityId: ent.id })))
  const second = await createDistribution(admin, routes.createDistribution.body.parse({ partnerId: owner.id, paidOn, gross: '1', bankAccountId: till.id }))
  r('deleteDistribution', await deleteDistribution(admin, second.id))
  r('listAccountMovements', await listAccountMovements(admin, bank.id, { from: paidOn, to: paidOn }))
  // Accounting treasury OR-4: the dashboard, both bases (an issued invoice, its credit note, a payment, accounts).
  r('accountingDashboard', await accountingDashboard(admin, { legalEntityId: ent.id, from: '2026-01', to: '2026-12' }))
  r('accountingDashboard', await accountingDashboard(admin, { legalEntityId: ent.id, from: '2026-01', to: '2026-12', basis: 'cash', currency: 'USD' }))
  // Accounting OR-8: a quote from a planned project, revised, sent, accepted and invoiced by milestone.
  const qPlanned = await createPlannedForQuote(admin, fiscalClient.id, { name: 'Web', currency: 'EUR' })
  const quote = r('createQuote', await createQuote(admin, routes.createQuote.body.parse({ legalEntityId: ent.id, clientId: fiscalClient.id, plannedProjectId: qPlanned.id, issueDate: '2026-06-03', validUntil: '2026-07-03', lines: [{ description: 'Feina', quantity: '2', unitPrice: '100', taxRateId: taxRate.id }] }))) as { id: string, version: number }
  const qPlan = r('setQuoteBillingPlan', await setBillingPlan(admin, quote.id, routes.setQuoteBillingPlan.body.parse({ version: quote.version, milestones: [{ label: 'Inici', percent: '40' }, { label: 'Final', percent: '60', expectedOn: '2026-08-01' }] }))) as { version: number }
  r('previewQuoteBillingPlan', await previewBillingPlan(admin, quote.id, routes.previewQuoteBillingPlan.body.parse({ kind: 'percent', shares: ['40', null], ids: [null, null] })))
  r('getQuoteMailDraft', await getQuoteMailDraft(admin, quote.id))
  const qSent = await sendQuote(admin, quote.id, routes.sendQuote.body.parse({ sentManually: true, version: qPlan.version }))
  const qRev = await updateQuote(admin, quote.id, routes.updateQuote.body.parse({ revise: true, version: qSent.version, notes: 'Revisat', issueDate: '2026-06-10', validUntil: '2026-07-10' }))
  r('updateQuote', qRev)
  const qSent2 = r('sendQuote', await sendQuote(admin, quote.id, routes.sendQuote.body.parse({ sentManually: true, to: ['p@fiscal.test'], version: (qRev as { version: number }).version }))) as { version: number }
  r('listQuoteRevisions', await listQuoteRevisions(admin, quote.id))
  r('createQuoteShareLink', await createShareLink(admin, 'quote', quote.id, routes.createQuoteShareLink.body.parse({})))
  r('listQuoteShareLinks', await listShareLinks(admin, 'quote', quote.id))
  const qAccepted = r('acceptQuote', await acceptQuote(admin, quote.id, routes.acceptQuote.body.parse({ version: qSent2.version }))) as { billingPlan: { milestones: { id: string }[] } }
  r('createQuoteInvoice', await createQuoteInvoice(admin, quote.id, routes.createQuoteInvoice.body.parse({ milestoneId: qAccepted.billingPlan.milestones[0]!.id })))
  r('getQuote', await getQuote(admin, quote.id))
  r('listQuotes', await listQuotes(admin, { limit: 5 }))
  const qOther = await createQuote(admin, routes.createQuote.body.parse({ legalEntityId: ent.id, clientId: fiscalClient.id, lines: [{ description: 'Altra', quantity: '1', unitPrice: '10', taxRateId: taxRate.id }] }))
  const qOtherSent = await sendQuote(admin, qOther.id, routes.sendQuote.body.parse({ sentManually: true, version: qOther.version }))
  r('rejectQuote', await rejectQuote(admin, qOther.id, routes.rejectQuote.body.parse({ version: qOtherSent.version, reason: 'No' })))
  // Accounting OR-10: the proposal document through a one-time link, and the planned project's files.
  r('createUploadLink', await createUploadLink(admin, qPlanned.id))
  const proposalDoc = await storeFile(Buffer.from('%PDF-1.4\n%%EOF\n'), 'proposta.pdf')
  await getDb().insert(filesTable).values({ ...proposalDoc, ownerType: 'planned_project', ownerId: qPlanned.id, createdBy: admin.userId })
  r('listPlannedProjectFiles', await listPlannedFiles(admin, qPlanned.id))
  r('updateSettings', await updateSettings(admin, { brandName: 'Studio' }))
  r('getSettings', settingsView(await getSettings()))
  expect(settingsView(await getSettings()).appVersion).toBe((await import('../package.json')).version)
  r('updateSettings', settingsView(await updateSettings(admin, { brandName: 'Studio', appShortName: 'Studio' })))
  r('updateSettings', settingsView(await updateSettings(admin, { healthThresholds: { ...DEFAULT_HEALTH_THRESHOLDS, inactiveDays: 10 }, version: (await getSettings()).version })))
  r('getSettings', settingsView(await getSettings()))
  // Same shape as setting one (tests/app-identity.test.ts uploads real PNG files).
  r('setAppIcon', r('removeAppIcon', await removeAppIcon(admin)))
  r('me', await getMe(admin))
  r('updateMyPreferences', await updateMyPreferences(admin, { workdayStart: '08:00' }))
  r('publicSettings', await getPublicSettings())
  r('legal', await getLegal())
  await updateSettings(admin, { legalText: '## Terms' })
  r('legal', await getLegal())

  const project = r('createProject', await createProject(admin, { areaId: area.id, clientId: client.id, name: 'Web', agreedAmount: '1000.00', budgetMinutes: 600 })) as { id: string, version: number }
  r('updateProject', await updateProject(admin, project.id, project.version, { description: 'Corporate site' }))
  {
    // ---- moving a project (v0.16.0): the preview, then the move
    const other = await createArea(admin, { name: 'Altra', visibility: 'all_internal' })
    const spare = await createProject(admin, { areaId: area.id, name: 'Mou' })
    r('moveProject', await moveProject(admin, spare.id, { areaId: other.id, version: spare.version, preview: true }))
    r('moveProject', await moveProject(admin, spare.id, { areaId: other.id, version: spare.version }))
  }
  // ---- next steps (v0.10.0)
  const st = r('createNextStep', await createStep(admin, client.id, { title: 'Enviar proposta', dueDate: '2026-11-20', dueTime: '10:30' })) as { id: string, version: number }
  const st2 = r('updateNextStep', await updateStep(admin, st.id, { version: st.version, title: 'Enviar la proposta' })) as { version: number }
  r('completeNextStep', await completeStep(admin, st.id, { version: st2.version, note: 'Enviada', next: { title: 'Trucar', dueDate: '2026-11-25' } }))
  const st3 = await createStep(admin, client.id, { title: 'Preparar kick-off', dueDate: '2026-11-21' })
  r('convertNextStep', await convertStep(admin, st3.id, { version: st3.version, projectId: project.id }))
  const st4 = await createStep(admin, client.id, { title: 'Ja no cal', dueDate: '2026-11-22' })
  r('cancelNextStep', await cancelStep(admin, st4.id, { version: st4.version, reason: 'Duplicat' }))
  r('listNextSteps', await listSteps(admin, { status: ['open', 'done', 'cancelled'] }))
  r('listClientNextSteps', await listSteps(admin, { clientId: client.id }))
  // ---- planned projects (v0.10.0)
  const pp = r('createPlannedProject', await createPlanned(admin, client.id, { name: 'Botiga', description: '**Fase 1**', estimatedAmount: '1000', estimatedMinutes: 600, expectedOn: '2026-12-01' })) as { id: string, version: number }
  const pp2 = r('updatePlannedProject', await updatePlanned(admin, pp.id, { version: pp.version, name: 'Botiga en línia' })) as { version: number }
  const pp3 = r('sendPlannedProject', await sendPlanned(admin, pp.id, { version: pp2.version })) as { version: number }
  r('winPlannedProject', await winPlanned(admin, pp.id, { version: pp3.version, areaId: area.id }))
  const lost = await createPlanned(admin, client.id, { name: 'App' })
  r('losePlannedProject', await losePlanned(admin, lost.id, { version: lost.version, lostReason: 'price' }))
  const old = await createPlanned(admin, client.id, { name: 'Vell' })
  r('archivePlannedProject', await archivePlanned(admin, old.id, { version: old.version }))
  await createPlanned(admin, client.id, { name: 'Obert sense import' })
  r('listPlannedProjects', await listPlanned(admin, client.id, { includeArchived: true }))
  r('getPipeline', await getBoard(admin, { includeInactive: true }))
  // v0.38.0: the client's feed, and «Desfés» on its newest entry (the step completed above).
  const feed = r('getClientFeed', await clientFeed(admin, client.id)) as { items: { id: string, type: string, event?: { undo: boolean } }[] }
  r('undoClientFeedEntry', await undoEvent(admin, client.id, feed.items.find(i => i.event?.undo)!.id))
  r('getClientOverview', await getClientOverview(admin, client.id))
  const goal = r('createGoal', await createGoal(admin, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Tres clients', description: '**Nous**', measure: 'counter', target: 3, repeats: true })) as { id: string, version: number }
  const goal2 = r('updateGoal', await updateGoal(admin, goal.id, { title: 'Trobar tres clients', version: goal.version })) as { version: number }
  r('countGoal', await countGoal(admin, goal.id, { delta: 1 }))
  const bin = await createGoal(admin, { scope: 'personal', period: 'week', startsOn: '2026-11-16', title: 'Declaració', measure: 'binary' }) as { id: string }
  r('doneGoal', await setGoalDone(admin, bin.id, true))
  r('undoGoal', await setGoalDone(admin, bin.id, false))
  const items = await createGoal(admin, { scope: 'company', period: 'week', startsOn: '2026-11-09', title: 'Formació', measure: 'items' }) as { id: string, version: number }
  await createItem(admin, { title: 'Temari', goalId: items.id })
  r('carryGoal', await carryGoal(admin, items.id))
  r('closeGoal', await closeGoal(admin, items.id, { outcome: 'partial', note: 'Mig', version: (await getGoal(admin, items.id)).version }))
  r('stopGoalRepeat', await stopGoalRepeat(admin, goal.id, { version: goal2.version + 1 }))
  r('getGoal', await getGoal(admin, items.id))
  r('listGoals', await listGoals(admin, { includeArchived: true }))
  r('activeGoals', await activeGoals(admin))
  const gone = await createGoal(admin, { scope: 'company', period: 'month', startsOn: '2026-11-01', title: 'Esborrany', measure: 'binary' }) as { id: string, version: number }
  r('archiveGoal', await archiveGoal(admin, gone.id, { version: gone.version }))
  const conv = await createItem(admin, { title: 'Convertir', note: 'Nota' }) as { id: string, version: number }
  r('convertQuickItem', await convertItem(admin, conv.id, { projectId: project.id, version: conv.version }))
  r('goalSummary', await getSummary(admin, { period: 'week', start: '2026-11-09', scope: 'company' }))
  r('goalSummary', await getSummary(admin, { period: 'week', start: '2026-11-16', scope: 'personal' }))
  r('dueSummaries', await dueSummaries(admin, new Date('2026-11-16T12:00:00+01:00')))
  r('dismissSummary', await dismissSummary(admin, { period: 'week', start: '2026-11-09' }))
  const qi = r('createQuickItem', await createItem(admin, { title: 'Revisar correus', day: '2026-11-17', note: '**Tots**', clientId: client.id, projectId: project.id })) as { id: string, version: number }
  const qi2 = r('updateQuickItem', await updateItem(admin, qi.id, { title: 'Revisar tots els correus', version: qi.version })) as { version: number }
  const qi3 = r('moveQuickItem', await moveItem(admin, qi.id, { day: null, version: qi2.version })) as { version: number }
  const qi4 = r('completeQuickItem', await completeItem(admin, qi.id, { version: qi3.version })) as { version: number }
  r('listDoneQuickItems', await listDone(admin, { status: ['done', 'missed'] }))
  r('reopenQuickItem', await reopenItem(admin, qi.id, { version: qi4.version }))
  await createItem(admin, { title: 'Ahir', day: '2026-11-01' })
  const rep = r('createQuickItem', await createItem(admin, { title: 'Revisar correus', day: '2026-11-02', repeat: { freq: 'weekly', interval: 1, weekdays: [1, 3] } })) as { series: { id: string, version: number } }
  const qs = r('updateQuickSeries', await updateSeries(admin, rep.series.id, { title: 'Revisar tots els correus', repeat: { freq: 'monthly', interval: 1, monthDay: 'last' }, version: rep.series.version })) as { version: number }
  r('stopQuickSeries', await stopSeries(admin, rep.series.id, { version: qs.version }))
  await createItem(admin, { title: 'Cada dia', day: '2026-11-01', repeat: { freq: 'daily', interval: 1 } })
  r('getQuickList', await getQuickList(admin))
  r('deleteQuickItem', await deleteItem(admin, qi.id))
  r('addProjectRef', await addExternalRef(admin, 'project', project.id, { provider: 'other', label: 'Drive', url: 'https://example.com/d' }))
  const ms = r('createMilestone', await saveMilestone(admin, project.id, { title: 'Design', dueDate: '2026-12-01' })) as { id: string }
  r('updateMilestone', await saveMilestone(admin, project.id, { title: 'Design approved', dueDate: '2026-12-01' }, ms.id))
  let p = await getProject(admin, project.id)
  r('reviseBudget', await reviseBudget(admin, project.id, { version: p.version, budgetMinutes: 700, reason: 'More' }))
  r('listBudgetRevisions', await listBudgetRevisions(admin, project.id))
  p = await getProject(admin, project.id)
  r('changeBudget', await changeBudget(admin, project.id, { version: p.version, budgetMinutes: 720, agreedAmount: p.budget?.agreedAmount ?? null }))
  r('getProjectTracking', await getProjectTracking(admin, project.id))
  r('listProjects', await listProjects(admin))
  r('getProjectsTimeline', await getProjectsTimeline(admin))

  const task = r('createTask', await createTask(admin, project.id, { title: 'Build', estimateMinutes: 60, dueDate: '2026-12-01' })) as { id: string, version: number }
  r('getTaskTeam', await getTaskTeam(admin))
  const updatedTask = r('updateTask', await updateTask(admin, task.id, task.version, { status: 'in_progress' })) as { version: number }
  // keyboard-first OR-1: one applied, one not found (a project id is no task).
  r('bulkUpdateTasks', await bulkUpdateTasks(admin, { items: [{ id: task.id, version: updatedTask.version }, { id: project.id, version: 1 }], set: { priority: 'high' } }))
  r('createTasksFromLines', await createTasksFromLines(admin, project.id, ['One', 'Two']))
  r('getTask', await getTask(admin, task.id))
  r('listTasks', await listTasks(admin, {}))
  r('listTasksPage', await listTaskPage(admin, {}))
  r('listTasksPage', await listTaskPage(admin, { limit: 1 }))
  r('getTaskBoard', await taskBoard(admin, { projectId: project.id }))

  await createRate(admin, { userId: null, hourlyAmount: '30.00', currency: 'EUR', validFrom: '2026-01-01' })
  const rate = r('createRate', await createRate(admin, { userId: admin.userId, hourlyAmount: '40.00', currency: 'EUR', validFrom: '2026-01-01' })) as { id: string, version: number }
  const entry = r('createEntry', await createEntry(admin, { taskId: task.id, startedAt: new Date('2026-11-02T08:00:00Z'), endedAt: new Date('2026-11-02T10:00:00Z'), note: 'Work' })) as { id: string }
  r('addWorkedTime', await addWorkedTime(admin, { taskId: task.id, preview: true, rows: [{ date: '2026-11-03', minutes: 90 }, { date: '2026-11-03', minutes: 600, startTime: '20:00' }] }))
  r('addWorkedTime', await addWorkedTime(admin, { taskId: task.id, rows: [{ date: '2026-11-03', minutes: 90 }], note: 'Oblidat' }))
  r('updateEntry', await updateEntry(admin, entry.id, { note: 'Work done' }))
  r('rateImpact', await rateImpact(admin, { id: rate.id, hourlyAmount: '45.00' }))
  r('updateRate', await updateRate(admin, rate.id, { version: rate.version, hourlyAmount: '45.00', reason: 'Fix' }))
  r('listRates', await listRates(admin))
  // Hourly prices (visual-redesign OR-1).
  r('setCompanyPrice', await setCompanyPrice(admin, { hourlyAmount: '50.00', version: await priceVersion() }))
  r('setClientPrice', await setClientPrice(admin, client.id, { hourlyAmount: '55.00', version: await priceVersion(client.id) }))
  r('getHourlyPrices', await getHourlyPrices(admin))
  await getDb().delete(hourlyPrices) // the projects below set their own prices
  r('addDirectCost', await addDirectCost(admin, project.id, { description: 'Fonts', amount: '40.00', currency: 'EUR', incurredOn: '2026-11-03' }))
  r('listDirectCosts', await listDirectCosts(admin, project.id))
  {
    // Month close (v0.17.0): a fixed-price project of a client with a rebillable cost in October.
    const mcClient = await saveClient(admin, { name: 'Tancament SA' })
    const fixed = await createProject(admin, { areaId: area.id, clientId: mcClient.id, legalEntityId: ent.id, name: 'Fix', status: 'active', agreedAmount: '1000.00' })
    const cost = await addDirectCost(admin, fixed.id, { description: 'Llicència', amount: '20.00', currency: 'EUR', incurredOn: '2026-10-03' })
    r('updateDirectCost', await updateDirectCost(admin, fixed.id, cost.id, { rebillable: true }))
    r('setMonthFixedAmount', await setFixedAmount(admin, { month: '2026-10', projectId: fixed.id, amount: '400.00', reason: 'Primer lliurament' }))
    r('listMonthCloses', await listMonth(admin, '2026-10'))
    r('getMonthCloseGroup', await groupDetail(admin, '2026-10', { clientId: mcClient.id, legalEntityId: ent.id, currency: 'EUR' }))
    const mcKey = { month: '2026-10', clientId: mcClient.id, legalEntityId: ent.id, currency: 'EUR' }
    r('closeMonthGroup', await closeGroup(admin, { ...mcKey, preview: true }))
    let mc = r('closeMonthGroup', await closeGroup(admin, mcKey)) as { id: string, version: number }
    mc = r('markMonthCloseSent', await markSent(admin, mc.id, { version: mc.version, externalRef: 'FAC-1', externalDate: '2026-11-02' })) as typeof mc
    mc = r('unmarkMonthCloseSent', await unmarkSent(admin, mc.id, { version: mc.version })) as typeof mc
    // Accounting OR-9: the closed month as an invoice draft (reopening deletes it).
    r('invoiceMonthClose', await invoiceMonthClose(admin, mc.id))
    mc = r('getMonthCloseGroup', await groupDetail(admin, '2026-10', mcKey)) as typeof mc
    r('reopenMonthClose', await reopenClose(admin, mc.id, { version: mc.version, reason: 'Prova' }))
  }
  r('listEntries', await listEntries(admin, {}))
  r('listEntries', await listEntries(admin, { unvalued: true }))
  r('listProjectEntries', await listProjectEntries(admin, project.id))
  r('listProjectEntries', await listProjectEntries(admin, project.id, { unvalued: true }))
  r('listProjectEntries', await listProjectEntries(admin, project.id, { unpriced: true }))
  r('dailyTotals', await dailyTotals(admin, { fromDate: '2026-11-01', toDate: '2026-11-08' }))
  r('startTimer', await startTimer(admin, task.id))
  r('getTimer', await getTimer(admin))
  const other = await createTask(admin, project.id, { title: 'Review' })
  r('switchTimer', await switchTimer(admin, other.id))
  r('stopTimer', await stopTimer(admin))
  r('projectSummary', await projectHoursSummary(admin, project.id))
  r('projectFinance', await projectFinance(admin, project.id))
  {
    // Project health (v0.30.0): a signal with elements (an overdue milestone) and the first state change.
    const sick = await createProject(admin, { areaId: area.id, name: 'Salut', budgetMinutes: 600 })
    const m = await saveMilestone(admin, sick.id, { title: 'Disseny', dueDate: '2020-01-01' })
    await createTask(admin, sick.id, { title: 'Logo', milestoneId: m.id, estimateMinutes: 60 })
    r('getProjectHealth', await getProjectHealth(admin, sick.id))
    r('listProjectHealthChanges', await listHealthChanges(admin, sick.id))
    // OR-2 and OR-3: the portfolio, and acknowledging and withdrawing a signal.
    r('listProjectsHealth', await listPortfolio(admin, {}))
    r('listProjectsHealth', await listPortfolio(admin, { level: ['at_risk'], ownerId: 'me', limit: 1 }))
    const until = addDays(toZoned(new Date(), (await getSettings()).timezone).date, 5)
    r('acknowledgeHealthSignal', await acknowledgeSignal(admin, sick.id, { signal: 'milestone_overdue', reason: 'El client ho sap', until }))
    r('withdrawHealthAcknowledgement', await withdrawAcknowledgement(admin, sick.id, 'milestone_overdue'))
  }
  const hourly = await createProject(admin, { areaId: area.id, name: 'Support', contractType: 'hourly', billingIncrementMinutes: 15 })
  const price = r('createHourlyRate', await createHourlyRate(admin, hourly.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })) as { id: string, version: number }
  r('updateHourlyRate', await updateHourlyRate(admin, hourly.id, price.id, { version: price.version, hourlyAmount: '65.00' }))
  r('listHourlyRates', await listHourlyRates(admin, hourly.id))
  r('billingImpact', await hourlyImpact(admin, hourly.id, { billing: { incrementMinutes: 30 } }))
  r('setBilling', await setBilling(admin, hourly.id, { version: hourly.version, incrementMinutes: 30 }))
  r('projectFinance', await projectFinance(admin, hourly.id))
  {
    // Hour bank (v0.18.0): the contract type, terms from a month and an end.
    const bank = await createProject(admin, { areaId: area.id, name: 'Bossa' })
    await setBilling(admin, bank.id, { version: bank.version, contractType: 'hour_bank' })
    r('setHourBankTerms', await setHourBankTerms(admin, bank.id, { validFrom: '2026-01', includedMinutes: 1200, monthlyFee: '1100.00', reason: 'Contracte' }))
    r('setHourBankEnd', await setHourBankEnd(admin, bank.id, { endMonth: '2026-12', version: (await getProject(admin, bank.id)).version }))
    r('getHourBank', await getHourBank(admin, bank.id, new Date('2026-11-15T10:00:00Z')))
  }
  {
    // Capacity (v0.19.0): schedules, holidays and absences.
    const ws = r('setWorkSchedule', await setSchedule(admin, { validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] })) as { id: string }
    r('listWorkSchedules', await listSchedules(admin))
    r('deleteWorkSchedule', await deleteSchedule(admin, ws.id))
    const h = r('addHoliday', await addHoliday(admin, { date: '2026-12-25', name: 'Nadal' })) as { id: string }
    r('importHolidays', await importHolidays(admin, '2026-01-01,Cap d\'any'))
    r('listHolidays', await listHolidays(admin))
    r('deleteHoliday', await deleteHoliday(admin, h.id))
    const ab = r('createAbsence', await createAbsence(admin, { startsOn: '2026-12-22', endsOn: '2026-12-24', note: 'Privat' })) as { id: string, version: number }
    r('updateAbsence', await updateAbsence(admin, ab.id, { version: ab.version, minutesPerDay: 240 }))
    r('listAbsences', await listAbsences(admin))
    r('deleteAbsence', await deleteAbsence(admin, ab.id))
    await setSchedule(admin, { validFrom: '2026-01-01', minutes: [480, 480, 480, 480, 480, 0, 0] })
    r('getCapacity', await capacity(admin, { weeks: 4 }))
    r('getCapacityWeek', await capacityWeek(admin, admin.userId, '2026-11-16'))
  }
  r('financeOverview', await financeOverview(admin))

  const block = r('createBlock', await createBlock(admin, { taskId: task.id, startsAt: new Date('2026-12-01T09:00:00Z'), endsAt: new Date('2026-12-01T11:00:00Z'), note: 'Focus' })) as { id: string, version: number }
  r('updateBlock', await updateBlock(admin, block.id, block.version, { endsAt: new Date('2026-12-01T12:00:00Z') }))
  r('listBlocks', await listBlocks(admin, { from: new Date('2026-11-30T00:00:00Z'), to: new Date('2026-12-07T00:00:00Z') }))
  r('today', await getToday(admin))
  r('todayTeam', await getTodayTeam(admin))
  r('previewBlock', await previewBlock(admin, { taskId: task.id, startsAt: new Date('2026-12-01T10:00:00Z'), endsAt: new Date('2026-12-01T13:00:00Z'), ignoreId: block.id }))
  {
    const running = await createBlock(admin, { taskId: task.id, startsAt: new Date('2026-12-02T09:00:00Z'), endsAt: new Date('2026-12-02T11:00:00Z') })
    r('moveRemainingBlock', await moveRemaining(admin, running.id, { version: running.version, startsAt: new Date('2026-12-02T14:00:00Z'), endsAt: new Date('2026-12-02T15:00:00Z') }, undefined, new Date('2026-12-02T10:00:00Z')))
  }
  r('feedStatus', await feedStatus(admin))

  p = await getProject(admin, project.id)
  r('setProjectPortal', await setProjectPortal(admin, project.id, { version: p.version, enabled: true, clientObjective: 'Faster site', clientStatus: 'in_progress' }))
  p = await getProject(admin, project.id)
  r('publishProjectInfo', await publishProjectInfo(admin, project.id, p.version))
  r('getProject', await getProject(admin, project.id, { health: true }))
  const up = r('createUpdate', await createUpdate(admin, project.id, { title: 'Week 1', body: 'Draft' })) as { id: string, version: number }
  const edited = r('editUpdate', await editUpdate(admin, up.id, { version: up.version, body: 'Hello **client**' })) as { version: number }
  const pubUp = r('publishUpdate', await publishUpdate(admin, up.id, edited.version)) as { version: number }
  const up2 = await createUpdate(admin, project.id, { body: 'Second' })
  const pub2 = await publishUpdate(admin, up2.id, up2.version)
  r('withdrawUpdate', await withdrawUpdate(admin, up2.id, pub2.version))
  r('listUpdates', await listUpdates(admin, project.id))
  void pubUp
  const d = r('createDeliverable', await createDeliverable(admin, project.id, { title: 'Brand book', description: 'Internal' })) as { id: string }
  r('updateDeliverable', await updateDeliverable(admin, d.id, { title: 'Brand book v' }))
  const v = r('addVersion', await addVersion(admin, d.id, { note: 'First', file: { data: PDF, name: 'b.pdf' } })) as { id: string }
  r('publishVersion', await publishVersion(admin, v.id))
  const v2 = await addVersion(admin, d.id, { note: 'Second' })
  await publishVersion(admin, v2.id)
  r('withdrawVersion', await withdrawVersion(admin, v2.id))
  r('listDeliverables', await listDeliverables(admin, project.id))
  r('createComment', await createComment(admin, d.id, { audience: 'client', body: 'Here it is' }))
  r('listComments', await listComments(admin, d.id))
  {
    // Publishing together (v0.48.0): drafts, review, publication, withdrawal and discard.
    r('setMilestoneShareDraft', await setMilestoneShareDraft(admin, project.id, ms.id, true))
    await setProjectPortal(admin, project.id, { version: (await getProject(admin, project.id)).version, clientObjective: 'A faster site', contactId: admin.userId })
    await createUpdate(admin, project.id, { title: 'Week 2', body: 'Soon' })
    await addVersion(admin, (await createDeliverable(admin, project.id, { title: 'Poster' })).id, { file: { data: PDF, name: 'c.pdf' } })
    const { drafts } = r('getProjectPortal', await getProjectPortal(admin, project.id)) as Awaited<ReturnType<typeof getProjectPortal>>
    r('publishPortal', await publishPortal(admin, project.id, drafts))
    r('withdrawPortalItem', await withdrawPortalItem(admin, project.id, { kind: 'info', id: project.id }))
    r('listPortalPublications', await listPortalPublications(admin, project.id))
    await createUpdate(admin, project.id, { body: 'Never' })
    const [never] = (await getProjectPortal(admin, project.id)).drafts
    r('discardPortalDraft', await discardPortalDraft(admin, project.id, never!))
  }

  const inv = r('createInvitation', await createInvitation(admin, { email: 'mia@x.test', role: 'member' })) as { token: string }
  r('peekInvitation', await peekInvitation(inv.token))
  r('listInvitations', await listPendingInvitations(admin))
  const ci = await inviteClientUser(admin, client.id, { email: 'carla@acme.test', allProjects: true })
  r('inviteClientUser', ci)
  const { userId } = await acceptInvitation({ token: ci.token, name: 'Carla', password: 'a-long-password-1' })
  await inviteClientUser(admin, client.id, { allProjects: false, projectIds: [project.id] })
  r('listClientAccess', await listClientAccess(admin, client.id))
  r('getClientPortal', await getClientPortal(admin, client.id))
  const link = r('createResetLink', await createResetLink(admin, userId!)) as { token: string }
  r('peekPasswordReset', await peekPasswordReset(link.token))
  r('completePasswordReset', await completePasswordReset(link.token, 'another-password-1'))
  const clientUser = await loadActor(userId!)
  r('portalMe', await portalMe(clientUser))
  r('portalProjects', await portalProjects(clientUser))
  r('portalProject', await portalProject(clientUser, project.id))
  r('portalUpdates', await portalUpdates(clientUser, project.id))
  r('portalDeliverables', await portalDeliverables(clientUser, project.id))
  r('portalComment', await portalComment(clientUser, d.id, { body: 'Nice' }))
  r('portalComments', await portalComments(clientUser, d.id))
  r('portalDecide', await portalDecide(clientUser, v.id, { decision: 'changes_requested', comment: 'Bigger logo' }))
  r('portalComments', await portalComments(clientUser, d.id))
  r('portalDeliverables', await portalDeliverables(clientUser, project.id))
  r('listDeliverables', await listDeliverables(admin, project.id))
  r('listDecisions', await listDecisions(admin, d.id))
  const copy = r('copyVersion', await copyVersion(admin, v2.id)) as { id: string, revision: number }
  r('updateVersion', await updateVersion(admin, copy.id, { revision: copy.revision, url: 'https://acme.test', dueDate: '2027-01-15' }))
  r('listDeliverables', await listDeliverables(admin, project.id))
  r('getClientQuota', await getClientQuota(admin, client.id))
  r('setClientQuota', await setClientQuota(admin, client.id, 2_000_000_000))
  const req = r('portalCreateRequest', await portalCreateRequest(clientUser, project.id, { kind: 'change', title: 'New logo', body: 'Bigger' })) as { id: string }
  r('portalReplyRequest', await portalReplyRequest(clientUser, req.id, { body: 'Thanks' }))
  r('portalRequests', await portalRequests(clientUser, project.id))
  r('portalRequest', await portalRequest(clientUser, req.id))
  r('createRequestForClient', await createRequestForClient(admin, project.id, { kind: 'question', title: 'By phone', body: 'Asked by phone' }))
  r('commentOnRequest', await commentOnRequest(admin, req.id, { audience: 'client', body: 'On it' }))
  const rt = r('createTaskFromRequest', await createTaskFromRequest(admin, req.id, {})) as { id: string }
  r('unlinkRequestTask', await unlinkRequestTask(admin, req.id, rt.id))
  r('linkRequestTask', await linkRequestTask(admin, req.id, rt.id))
  const reqRow = r('listRequests', await listRequests(admin, {})) as { id: string, version: number }[]
  r('setRequestStatus', await setRequestStatus(admin, req.id, { version: reqRow.find(x => x.id === req.id)!.version, status: 'discarded', reason: 'Duplicate' }))
  r('getRequest', await getRequest(admin, req.id))
  const again = r('portalCreateRequest', await portalCreateRequest(clientUser, project.id, { body: 'Again', followsId: req.id })) as { id: string }
  r('portalRequest', await portalRequest(clientUser, again.id))
  r('getRequest', await getRequest(admin, again.id))
  r('portalConversations', await portalConversations(clientUser, project.id))
  r('portalReadConversation', await portalReadConversation(clientUser, 'client_request', req.id))
  r('portalNotifications', await portalNotifications(clientUser, {}))
  r('portalUnreadNotifications', await portalUnreadNotifications(clientUser))
  r('portalMarkNotificationsRead', await portalMarkRead(clientUser, { all: true }))
  r('portalNotificationPreferences', await portalNotificationPreferences(clientUser))
  r('portalSetNotificationPreference', await portalSetNotificationPreference(clientUser, 'request_reply', { email: false }))
  const doc = r('portalUploadDocument', await portalStoreDocument(clientUser, await portalBeginUpload(clientUser, project.id, null, PDF.length), Readable.from([PDF]), 'brief.pdf')) as { id: string }
  r('portalDocuments', await portalDocuments(clientUser, project.id))
  r('reviewClientDocument', await reviewClientDocument(admin, doc.id))
  r('linkDocumentTask', await linkDocumentTask(admin, doc.id, rt.id))
  r('listClientDocuments', await listClientDocuments(admin, project.id))
  r('unlinkDocumentTask', await unlinkDocumentTask(admin, doc.id, rt.id))
  r('archiveClientDocument', await archiveClientDocument(admin, doc.id, false))
  r('portalWithdrawDocument', await portalWithdrawDocument(clientUser, doc.id))

  const ask = r('createClientAsk', await createClientAsk(admin, project.id, { kind: 'files', title: 'Logos', dueDate: '2027-01-15' })) as { id: string, version: number }
  const changedAsk = r('updateClientAsk', await updateClientAsk(admin, ask.id, { version: ask.version, detail: 'In vector format' })) as { version: number }
  await publishPortal(admin, project.id, [{ kind: 'ask', id: ask.id, revision: changedAsk.version }])
  r('remindClientAsk', await remindClient(admin, 'ask', ask.id))
  const answer = r('portalOpenAnswer', await portalOpenAnswer(clientUser, ask.id, {})) as { id: string }
  const upload = await portalBeginAskUpload(clientUser, answer.id, PDF.length)
  r('portalUploadAskFile', await portalAddAskFile(clientUser, upload, await storeAskFile(clientUser, Readable.from([PDF]), 'logo.pdf')))
  r('portalAsks', await portalAsks(clientUser, project.id))
  r('portalSubmitAnswer', await portalSubmitAnswer(clientUser, answer.id))
  r('portalAsks', await portalAsks(clientUser, project.id))
  r('listClientAsks', await listClientAsks(admin, project.id))
  const pending = await createDeliverable(admin, project.id, { title: 'Poster' })
  const pv = await addVersion(admin, pending.id, { file: { data: PDF, name: 'poster.pdf' } })
  await publishVersion(admin, pv.id)
  r('remindDeliverableVersion', await remindClient(admin, 'version', pv.id))
  const fixed = r('createProjectLink', await createProjectLink(admin, project.id, { title: 'Preview', url: 'https://example.com/' })) as { id: string, version: number }
  await publishPortal(admin, project.id, [{ kind: 'link', id: fixed.id, revision: fixed.version }])
  r('listPortalPublications', await listPortalPublications(admin, project.id))
  r('updateProjectLink', await updateProjectLink(admin, fixed.id, { version: fixed.version + 1, title: 'New preview' }))
  r('getProjectPortal', await getProjectPortal(admin, project.id))
  r('portalHome', await portalHome(clientUser))
  r('portalProject', await portalProject(clientUser, project.id))
  r('portalNews', await portalNews(clientUser, project.id))
  // The preview returns the client's own shapes; an opened thread of each kind is checked with the rest.
  moreResults.push(['previewProjectPortal', await previewProjectPortal(admin, project.id, { view: 'live', open: `client_request:${req.id}` })])
  r('previewProjectPortal', await previewProjectPortal(admin, project.id, { view: 'draft', open: `deliverable:${d.id}` }))

  r('createOwnToken', await createOwnToken(admin, { name: 'cli', scope: 'read', expiresInDays: 30 }))
  r('listOwnTokens', await listOwnTokens(admin))
  const agent = r('createAgent', await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: 30 })) as { agent: { id: string } }
  r('issueAgentToken', await issueAgentToken(admin, agent.agent.id, { name: 'v2', scope: 'read', expiresInDays: null }))
  r('listUserTokens', await listUserTokens(admin, agent.agent.id))
  r('listAgents', await listAgents(admin))
  r('listUsers', await listUsers(admin, { kind: 'all' }))
  r('search', await search(admin, 'we'))
  r('searchSuggestions', await searchSuggestions(admin))
  r('importCsv', await importCsv(admin, { csv: 'type,key,name,area\nproject,h-1,Imported,Studio\n', preview: true }))
  r('copyBlock', await copyBlock(admin, block.id, [1, 7]))
  r('planningLoad', await planningLoad(admin, { from: '2026-11-30', to: '2026-12-07' }))
  r('listNotifications', await listNotifications(admin, {}))
  r('unreadNotifications', await unreadNotifications(admin))
  r('markNotificationsRead', await markRead(admin, { all: true }))
  r('pushConfig', publicPushConfig())
  r('getNotificationPreferences', await getNotificationPreferences(admin))
  r('setNotificationPreference', await setNotificationPreference(admin, 'due_soon', { email: false }))
  // Push devices (installable-app 06): a browser session registers one; the push service is a stub here.
  {
    const vapid = generateVapidKeys()
    Object.assign(process.env, { VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey })
    setPushTransport(async () => ({ status: 201, retryAfter: null }))
    const sessionId = randomUUID()
    await getDb().insert(session).values({ id: sessionId, token: randomUUID(), userId: admin.userId, expiresAt: new Date(Date.now() + 3600_000) })
    const browser = createECDH('prime256v1')
    browser.generateKeys()
    const device = r('createPushSubscription', await registerDevice({ ...admin, sessionId }, {
      endpoint: 'https://fcm.googleapis.com/fcm/send/contract-test', keys: { p256dh: browser.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
    }, 'Mozilla/5.0 (Macintosh) Chrome/142.0 Safari/537.36')) as { id: string }
    r('listPushSubscriptions', await listDevices({ ...admin, sessionId }))
    r('testPushSubscription', await testDevice(admin, device.id))
    setPushTransport(null)
    delete process.env.VAPID_PUBLIC_KEY
    delete process.env.VAPID_PRIVATE_KEY
  }

  // Proposals (agents-actius 01): an agent proposes, the admin edits, approves or rejects.
  const bot = { ...(await loadActor(agent.agent.id)), scope: 'write' as const }
  await setAreaMember(admin, area.id, bot.userId, true)
  const propose = () => createProposal(bot, { title: 'Publicar', reason: 'r', operations: [
    { operation: 'createRequestForClient', params: { id: project.id }, body: { kind: 'question', title: 'Dubte', body: 'Text' } },
  ] })
  const pr = r('createProposal', await propose()) as { id: string, version: number }
  const prEdited = r('editProposal', await editProposal(admin, pr.id, { version: pr.version, edits: [{ step: 0, field: 'body', value: 'Text revisat' }] })) as { version: number }
  r('approveProposal', await approveProposal(admin, pr.id, { version: prEdited.version }, async () => ({ ok: true, response: { id: 'x' } })))
  const pr2 = await propose()
  r('rejectProposal', await rejectProposal(admin, pr2.id, { version: pr2.version, comment: 'No' }))
  r('getProposal', await getProposal(admin, pr.id))
  r('listProposals', await listProposals(admin))

  // Conversations (agents-actius 02)
  const ona = await makeUser('member', 'Ona')
  await setAreaMember(admin, area.id, ona.userId, true)
  const th = r('createThread', await createThread(admin, { with: bot.userId, title: 'Web', resource: { type: 'project', id: project.id }, body: 'Hola' })) as { id: string }
  r('addThreadParticipant', await addParticipant(admin, th.id, { userId: ona.userId }))
  r('postThreadMessage', await postMessage(bot, th.id, { body: 'Proposta', proposalId: pr.id }))
  r('threadInbox', await inbox(admin))
  r('markThreadRead', await markThreadRead(admin, { threadId: th.id }))
  r('listThreadMessages', await listMessages(admin, th.id))
  r('getThread', await getThread(admin, th.id))
  r('listThreads', await listThreads(admin))
  r('myAttention', await attention(admin))
  r('myWorkTree', await getWorkTree(admin))
  r('listTeamTrees', await listTeamTrees(admin))
  const wd = r('createWellDone', await createCard(admin, { body: 'Entrega rodona', recipientId: ona.userId, projectId: project.id })) as { id: string }
  r('updateWellDone', await updateCard(admin, wd.id, { body: 'Una entrega rodona', version: 1 }))
  r('placeWellDone', await decideCard(ona, wd.id, 'tree', 2))
  r('getWellDone', await getCard(ona, wd.id))
  r('closeWellDoneWeek', await closeWeek(admin))
  r('listWellDone', await listMyCards(admin, { box: 'written' }))
  r('listProjectWellDone', await listProjectCards(admin, project.id))
  r('listUserWellDone', await listTreeCards(admin, ona.userId))
  const sealed = { salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iterations: 600_000, key: 'bG9ja2VkIGluIHRoZSBicm93c2Vy' }
  await givePassword(admin, 'contrasenya-llarga-1')
  const vault = r('savePrivateVault', await saveVault(admin, { userId: admin.userId, password: 'contrasenya-llarga-1', byPassword: sealed, byRecovery: sealed })) as { id: string }
  r('myPrivateVault', await getVault(admin))
  const secret = r('createPrivateNote', await createNote(admin, { id: crypto.randomUUID(), vaultId: vault.id, ciphertext: sealed.key })) as { id: string }
  r('updatePrivateNote', await updateNote(admin, secret.id, { vaultId: vault.id, ciphertext: sealed.key, version: 1 }))
  r('listPrivateNotes', await listNotes(admin, vault.id))
  // Descriptions with an agent (block-editor 04)
  r('requestDescription', await requestDescription(admin, { resource: { type: 'task', id: task.id }, agentId: bot.userId, instruction: 'Ordena-ho', quote: 'Build' }))
  const sug = r('suggestDescription', await suggestDescription(bot, { resource: { type: 'task', id: task.id }, body: '- [ ] Pas', baseVersion: (await getTask(admin, task.id)).version, note: 'Nota' })) as { id: string }
  r('listDescriptionSuggestions', await listSuggestions(admin, { resourceType: 'task', resourceId: task.id }))
  r('getDescriptionSuggestion', await getSuggestion(admin, sug.id))
  r('acceptDescriptionSuggestion', await acceptSuggestion(admin, sug.id, { description: '- [ ] Pas', version: (await getTask(admin, task.id)).version }))
  const sug2 = await suggestDescription(bot, { resource: { type: 'project', id: project.id }, body: 'Altre', baseVersion: 1 })
  r('rejectDescriptionSuggestion', await rejectSuggestion(admin, sug2.id, { note: 'No' }))
  r('archiveThread', await archiveThread(admin, th.id, { archived: true }))

  // Curated tools (agents-actius 04): with work assigned, so every list in the answers has items.
  for (const x of [{ title: 'A fer', estimateMinutes: 90, dueDate: '2030-03-05' }, { title: 'Aturada', status: 'blocked' as const }, { title: 'Acabada', status: 'done' as const }])
    await createTask(admin, project.id, { ...x, assigneeId: admin.userId })
  r('weeklySummary', await weeklySummary(admin, { scope: 'project', id: project.id }))
  r('clientUpdateDraft', await clientUpdateDraft(admin, project.id))
  r('nextTask', await nextTask(admin, {}))
  r('planWeek', await planWeek(admin, { week: '2030-W10' }, new Date('2030-01-01T00:00:00Z')))

  // OAuth grants (agents-actius 06)
  process.env.MCP_OAUTH = 'on'
  const cimd = 'https://client.example/meta'
  setClientMetadataFetcher(async () => ({ client_id: cimd, client_name: 'Client', redirect_uris: ['http://localhost/cb'] }))
  await consent(admin, { response_type: 'code', client_id: cimd, redirect_uri: 'http://localhost:9/cb', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', resource: `${process.env.APP_URL ?? 'http://localhost:3000'}/mcp` }, { approve: true, scope: 'read' })
  r('listOAuthGrants', await listGrants(admin))
  setClientMetadataFetcher(null)
  delete process.env.MCP_OAUTH

  // Calendar connections (calendari-real 04), with fake providers
  process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')
  // ---- automations (v0.9.0)
  r('automationCatalog', catalog())
  const rule = r('createAutomation', await createRule(admin, {
    name: 'Bloquejades', scope: 'project', projectId: project.id, trigger: { type: 'task.status_changed', params: {} },
    conditions: [{ field: 'data.to', op: 'in', values: ['blocked'] }],
    actions: [{ kind: 'notify', userIds: [admin.userId], roles: ['project_owner'], text: 'Bloquejada: {data.title}' }, { kind: 'task.create', title: 'Desbloquejar {data.title}', priority: 'high', dueInDays: 1 }],
  })) as { id: string, version: number }
  const renamed = r('updateAutomation', await updateRule(admin, rule.id, { version: rule.version, name: 'Tasques bloquejades' })) as { version: number }
  const on = r('enableAutomation', await setRuleStatus(admin, rule.id, renamed.version, 'enabled')) as { version: number }
  const blockedTask = await createTask(admin, project.id, { title: 'Bloc' })
  await updateTask(admin, blockedTask.id, blockedTask.version, { status: 'blocked' })
  await runAutomations()
  r('testAutomation', await testRule(admin, rule.id))
  r('listAutomationRuns', await listRuns(admin, rule.id))
  r('getAutomation', await getRule(admin, rule.id))
  r('listAutomations', await listRules(admin))
  // ---- signed webhooks (v0.9.0)
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')
  setWebhookTransport(async () => ({ status: 204, retryAfter: null }))
  const hook = r('createWebhook', await createWebhook(admin, { name: 'n8n', url: 'https://8.8.8.8/hook', headerName: 'X-Api-Key', headerValue: 'k' })) as { destination: { id: string, version: number } }
  const hook2 = r('updateWebhook', await updateWebhook(admin, hook.destination.id, { version: hook.destination.version, name: 'n8n (prod)' })) as { version: number }
  const hook3 = r('rotateWebhookSecret', await rotateWebhookSecret(admin, hook.destination.id, { version: hook2.version })) as { destination: { version: number } }
  r('testWebhook', await testWebhook(admin, hook.destination.id))
  const hookRule = await createRule(admin, { name: 'Webhook', scope: 'project', projectId: project.id, trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'webhook', destinationId: hook.destination.id }] })
  await setRuleStatus(admin, hookRule.id, hookRule.version, 'enabled')
  await createTask(admin, project.id, { title: 'Per al webhook' })
  await runAutomations()
  await processWebhookDeliveries()
  r('listWebhookDeliveries', await listDeliveries(admin, hook.destination.id))
  r('listWebhooks', [...await listWebhooks(admin), ...await listWebhooks(await makeUser('member', 'Wm'))])
  const hOff = r('disableWebhook', await setWebhookStatus(admin, hook.destination.id, { version: hook3.destination.version }, 'disabled')) as { version: number }
  const hOn = r('enableWebhook', await setWebhookStatus(admin, hook.destination.id, { version: hOff.version }, 'enabled')) as { version: number }
  r('archiveWebhook', await setWebhookStatus(admin, hook.destination.id, { version: hOn.version }, 'archived'))
  setWebhookTransport(null)
  delete process.env.ENCRYPTION_KEY
  const off = r('disableAutomation', await setRuleStatus(admin, rule.id, on.version, 'disabled')) as { version: number }
  r('archiveAutomation', await setRuleStatus(admin, rule.id, off.version, 'archived'))
  setCalendarProviders({ caldav: {
    discover: async c => ({ homeUrl: `${c.serverUrl}/h/`, calendars: [{ url: `${c.serverUrl}/h/a/`, name: 'Casa' }] }),
    makeCalendar: async (_c, home) => `${home}ws/`,
  } })
  const calUser = await makeUser('member', 'Cal')
  r('connectCaldav', await connectCaldav(calUser, { username: 'cal@icloud.test', appPassword: 'p' }))
  r('setCalendarTargets', await setCalendarTargets(calUser, { busyCalendars: null }))
  r('getMyCalendar', await getMyCalendar(calUser))
  r('listCalendarConnections', await listCalendarConnections(admin))
  r('syncMyCalendar', await syncMyCalendar(calUser))
  const [calConn] = await getDb().select().from(calendarConnections).where(eq(calendarConnections.userId, calUser.userId))
  await getDb().insert(calendarBusy).values({ connectionId: calConn!.id, startsAt: new Date('2026-12-01T09:00:00Z'), endsAt: new Date('2026-12-01T10:00:00Z'), tentative: true })
  r('listBusy', await listBusy(admin, { userId: calUser.userId, from: new Date('2026-11-30T00:00:00Z'), to: new Date('2026-12-07T00:00:00Z') }))
  process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'secret'
  setCalendarProviders({ google: { authUrl: () => 'https://accounts.example/auth', exchangeCode: async () => ({ refreshToken: 'r', accessToken: 'a', expiresIn: 1 }), refresh: async () => ({ accessToken: 'a', expiresIn: 1 }), createCalendar: async () => 'c', calendarExists: async () => true, revoke: async () => undefined } })
  r('startGoogleCalendar', await startGoogle(admin))
  setCalendarProviders({ caldav: null, google: null })
  // ---- project templates (v0.23.0)
  const tpl = r('createProjectTemplate', await createProjectTemplate(admin, { name: 'Web', roles: ['Disseny'], agreedAmount: '1000.00', milestones: [{ key: 'm', title: 'Fita', offsetDays: 7 }], tasks: [{ key: 't', title: 'Tasca', milestoneKey: 'm', role: 'Disseny', dueOffsetDays: 3 }], automations: [{ name: 'Avís', rule: { trigger: { type: 'task.created', params: {} }, conditions: [], actions: [{ kind: 'notify', roles: ['project_owner'], text: 'Nova' }] } as never }] })) as { id: string, version: number }
  const tpl2 = r('updateProjectTemplate', await updateProjectTemplate(admin, tpl.id, { name: 'Web 2', version: tpl.version })) as { version: number }
  r('shareProjectTemplate', await setProjectTemplateShared(admin, tpl.id, true))
  r('unshareProjectTemplate', await setProjectTemplateShared(admin, tpl.id, false))
  r('getProjectTemplate', await getProjectTemplate(admin, tpl.id))
  r('listProjectTemplates', await listProjectTemplates(admin))
  const example = r('createExampleTemplate', await createExampleTemplate(admin)) as { id: string }
  // ---- offer → project (v0.37.0)
  const offer = r('createPlannedProject', await createPlanned(admin, client.id, { name: 'Formació', templateId: example.id })) as { id: string, version: number }
  r('planPlannedProject', await previewOfferPlan(admin, offer.id, { areaId: area.id, startDate: '2027-02-01', roles: {} }))
  const wonOffer = r('winPlannedProject', await winPlanned(admin, offer.id, { version: offer.version, areaId: area.id, startDate: '2027-02-01' })) as { projectId: string }
  r('getProjectOrigin', await getOrigin(admin, wonOffer.projectId))
  moreResults.push(['prepareProject', await prepareProject(admin, wonOffer.projectId, { roles: {}, preview: true })])
  r('prepareProject', await prepareProject(admin, wonOffer.projectId, { roles: {} }))
  const chain = r('getProjectChain', await getChain(admin, wonOffer.projectId)) as { tasks: { id: string, dueDate: string | null }[] }
  const first = chain.tasks.find(x => x.dueDate)!
  r('rescheduleProject', await reschedule(admin, wonOffer.projectId, { taskId: first.id, dueDate: '2027-03-01', preview: true }))
  r('rescheduleProject', await reschedule(admin, wonOffer.projectId, { taskId: first.id, dueDate: '2027-03-01' }))
  r('getPipeline', await getBoard(admin, { templateId: example.id }))
  r('getProjectTemplate', await updateProjectTemplate(admin, tpl.id, { name: 'Web 3', version: tpl2.version + 2, quoteLines: [{ description: 'Disseny', quantity: '10', unit: 'hour', unitPrice: '60.00' }], payments: [{ key: 'p', label: 'Inici', percent: '100', moment: 'on_win' }] }))
  r('instantiateProjectTemplate', await instantiateProjectTemplate(admin, tpl.id, { name: 'Des de plantilla', areaId: area.id, startDate: '2027-02-01', preview: true }))
  r('instantiateProjectTemplate', await instantiateProjectTemplate(admin, tpl.id, { name: 'Des de plantilla', areaId: area.id, startDate: '2027-02-01' }))
  r('archiveProjectTemplate', await archiveProjectTemplate(admin, tpl.id, true))
  r('saveProjectAsTemplate', await saveProjectAsTemplate(admin, project.id, { name: 'Des del projecte' }))
  // ---- themes (v0.34.0)
  const theme = r('createTheme', await createTheme(admin, { name: 'Oceà', base: 'dark', colors: { background: '#0b1d2a' }, shared: true }, 'theme-k')) as { id: string, version: number }
  r('createTheme', await createTheme(admin, { name: 'Oceà', base: 'dark', preview: true }))
  const themeOut = r('getTheme', await exportTheme(admin, theme.id))
  r('getTheme', await getTheme(admin, theme.id))
  r('getTheme', await getTheme(admin, 'nord'))
  r('importTheme', await importTheme(admin, { text: JSON.stringify(themeOut), preview: true }))
  r('importTheme', await importTheme(admin, { text: '@plugin "daisyui/theme" { name: "d"; --color-base-100: oklch(100% 0 0); --radius-box: 1rem; }' }))
  const theme2 = r('updateTheme', await updateTheme(admin, theme.id, { name: 'Oceà 2', colors: { line: '#0c1e2b' }, version: theme.version })) as { version: number }
  r('updateTheme', await updateTheme(admin, theme.id, { version: theme2.version, preview: true }))
  r('listThemes', await listThemes(admin))
  r('archiveTheme', await archiveTheme(admin, theme.id))
  r('restoreTheme', await restoreTheme(admin, theme.id))
  void tpl2
  // ---- assistant chat (v0.21.0)
  process.env.AI_API_KEY = 'sk-test'; process.env.AI_PRICE_INPUT = '1'; process.env.AI_PRICE_OUTPUT = '2'
  const aset = r('getAssistantSettings', await getAssistantSettings(admin)) as { version: number }
  r('updateAssistantSettings', await updateAssistantSettings(admin, { version: aset.version, enabled: true, acceptNotice: true, monthlyLimit: '10', personLimit: null }))
  r('acceptAssistantNotice', await acceptAssistantNotice(admin))
  const athread = r('createAssistantThread', await createAssistantThread(admin, { context: { type: 'project', id: project.id } })) as { id: string, version: number }
  await recordTurn(getDb(), admin.userId, 1000, 200, '0.001400')
  r('updateAssistantThread', await updateAssistantThread(admin, athread.id, { version: athread.version, title: 'Fil' }))
  r('getAssistantThread', await getAssistantThread(admin, athread.id))
  r('listAssistantThreads', await listAssistantThreads(admin, {}))
  r('assistantStatus', await assistantStatus(admin))
  r('assistantUsage', await listAssistantUsage(admin))
  const fm = await fakeModel([{ text: 'Hola' }])
  process.env.AI_BASE_URL = fm.url; process.env.AI_MODEL = 'm'; process.env.AI_ALLOW_PRIVATE_ADDRESS = 'on'
  r('sendAssistantMessage', await runAssistantTurn(admin, athread.id, { text: 'hola' }, { runner: serviceRunner }))
  await fm.close()
  const fm2 = await fakeModel([{ json: { changes: [{ kind: 'quickItem', targetType: 'none', targetName: null, quote: 'Cal trucar al client dijous sense falta', group: null, title: 'Trucar al client', body: null, date: null, stage: null, amount: null, assignee: null }] } }])
  process.env.AI_BASE_URL = fm2.url
  const cset = r('sendAssistantTranscript', await submitAssistantTranscript(admin, athread.id, { text: 'Notes: Cal trucar al client dijous sense falta.' })) as { id: string, version: number, items: { id: string, version: number }[] }
  await fm2.close()
  // Accounting OR-10: «Proposa línies» with the same model.
  const fm3 = await fakeModel([{ json: { lines: [{ catalogRef: null, description: 'Disseny', quantity: '2', unit: 'day' }] } }])
  process.env.AI_BASE_URL = fm3.url
  const sPlanned = await createPlannedForQuote(admin, fiscalClient.id, { name: 'Web 2', description: 'Disseny de dues pantalles', currency: 'EUR' })
  const sQuote = await createQuote(admin, routes.createQuote.body.parse({ legalEntityId: ent.id, clientId: fiscalClient.id, plannedProjectId: sPlanned.id }))
  r('suggestQuoteLines', await suggestQuoteLines(admin, sQuote.id))
  await fm3.close()
  const cset2 = r('updateAssistantChangeItem', await updateAssistantChangeItem(admin, cset.items[0]!.id, { version: cset.items[0]!.version, fields: { title: 'Trucar al client dijous' } })) as { version: number, items: { id: string }[] }
  r('getAssistantChangeSet', await getAssistantChangeSet(admin, cset.id))
  r('applyAssistantChangeSet', await applyAssistantChangeSet(admin, cset.id, { itemIds: cset2.items.map(i => i.id), version: cset2.version }, serviceExecutor))
  delete process.env.AI_BASE_URL; delete process.env.AI_MODEL; delete process.env.AI_ALLOW_PRIVATE_ADDRESS
  const [aAct1, aAct2] = await getDb().insert(assistantActions).values([
    { threadId: athread.id, toolCallId: 'c1', operation: 'deleteBlock', args: { id: block.id }, kind: 'destructive' as const, expiresAt: new Date(Date.now() + 60_000) },
    { threadId: athread.id, toolCallId: 'c2', operation: 'deleteBlock', args: { id: block.id }, kind: 'destructive' as const, expiresAt: new Date(Date.now() + 60_000) },
  ]).returning()
  r('rejectAssistantAction', await rejectAssistantAction(admin, aAct2!.id))
  process.env.CODEX_ENABLED = 'on'; process.env.ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64')
  r('connectMyCodex', await connectMyCodex(admin, { accessToken: 'at-business-0123456789' }))
  r('getMyCodex', await getMyCodex(admin))
  delete process.env.CODEX_ENABLED; delete process.env.ENCRYPTION_KEY
  r('confirmAssistantAction', await confirmAssistantAction(admin, aAct1!.id, serviceExecutor))
  delete process.env.AI_API_KEY; delete process.env.AI_PRICE_INPUT; delete process.env.AI_PRICE_OUTPUT
  delete process.env.CALENDAR_ENCRYPTION_KEY; delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET
  // One call per route (issuing renders a PDF with a stand-in binary): longer than vitest's default 10 s hook limit.
}, 60_000)

// Self-describing documents: kept open on purpose.
const OPEN = new Set<Op>(['openapi', 'exportData', 'exportQuickList'])
// Proposals carry other routes' inputs and responses (each documented on its own route): those parts stay open.
const OPEN_PARTS = new Set<Op>(['createProposal', 'getProposal', 'editProposal', 'approveProposal', 'rejectProposal',
  // Assistant actions carry a tool call's input and the route's answer (each documented on its own route).
  'createAssistantThread', 'getAssistantThread', 'updateAssistantThread', 'sendAssistantMessage', 'confirmAssistantAction', 'rejectAssistantAction',
  'sendAssistantTranscript', 'getAssistantChangeSet', 'updateAssistantChangeItem', 'applyAssistantChangeSet'])

describe('M4 response schemas match the services', () => {
  it('every JSON route with a response is exercised here', () => {
    const json = (Object.entries(routes) as [Op, { response?: unknown, produces?: string }][])
      .filter(([op, c]) => c.response && c.response !== Ok && !c.produces && !OPEN.has(op)).map(([op]) => op)
    const notCovered = json.filter(op => !results.has(op) && !['integrations', 'githubStars', 'acceptInvitation', 'rotateFeed', 'portalVersionFile'].includes(op))
    expect(notCovered).toEqual([])
  })

  it('no main resource is documented as an open object', () => {
    const open = (Object.entries(routes) as [Op, { response?: z.ZodType }][])
      .filter(([op, c]) => !OPEN.has(op) && !OPEN_PARTS.has(op) && c.response && JSON.stringify(c.response.toJSONSchema?.({ io: 'output', unrepresentable: 'any' }) ?? {}).includes('"additionalProperties":{}'))
      .map(([op]) => op)
    expect(open).toEqual([])
  })

  it('each service result parses against its contract without undocumented fields', () => {
    const failures = [...results, ...moreResults].map(([op, v]) => conforms(op, v)).filter(Boolean)
    expect(failures).toEqual([])
  })
})

// Developer aid: SHAPES_OUT=/path/file.json bunx vitest run tests/contracts.test.ts dumps the wire values.
if (process.env.SHAPES_OUT) {
  it('dumps wire shapes', async () => {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(process.env.SHAPES_OUT!, JSON.stringify(Object.fromEntries([...results].map(([k, v]) => [k, JSON.parse(JSON.stringify(v ?? null))])), null, 1))
  })
}
