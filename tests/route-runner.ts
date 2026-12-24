// The /api/v1 pipeline for the assistant tests (agent-chat): Bearer actor, contract gate (authorize), contract
// validation, approval check, then the same service the route handler calls. Production uses Nitro's local fetch
// (server/utils/assistant-runner.ts) with the same token; the routes are exercised end to end in the browser.
import { authorize, needsApprovalFor } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { actorFromBearer, type Actor } from '../server/services/access/actor'
import type { RouteRunner } from '../server/services/assistant/loop'
import { getClient, saveClient, listClients } from '../server/services/clients'
import { createActivity } from '../server/services/pipeline/activities'
import { moveStage } from '../server/services/pipeline/board'
import { createPlanned, listPlanned } from '../server/services/pipeline/planned-projects'
import { createStep } from '../server/services/pipeline/next-steps'
import { createItem } from '../server/services/quick-list/items'
import { archiveGoal, listGoals } from '../server/services/goals/goals'
import { createProject, getProject, listProjects, updateProject } from '../server/services/projects'
import { createProposal, getProposal } from '../server/services/proposals'
import { addDirectCost } from '../server/services/rates'
import { search } from '../server/services/search'
import { publishVersion, updateVersion } from '../server/services/deliverables'
import { publishPortal } from '../server/services/portal/publications'
import { reviewAskAnswer } from '../server/services/portal/asks'
import { publishProjectInfo, setMilestoneSharing } from '../server/services/publishing'
import { editUpdate, publishUpdate } from '../server/services/updates'
import { createTask, listTasks, updateTask } from '../server/services/tasks'
import { deleteBlock } from '../server/services/planning'
import type { Executor } from '../server/services/proposals'
import { splitArgs } from '../server/mcp/tools'
import { listAccountingClients } from '../server/services/accounting/clients'
import { listCatalogItems } from '../server/services/accounting/catalog'
import { createQuote, getQuote, updateQuote } from '../server/services/accounting/quotes'
import { sendQuote } from '../server/services/accounting/quote-actions'
import { createShareLink } from '../server/services/accounting/share-links'
import { suggestQuoteLines } from '../server/services/accounting/suggest'
import { createExpenseUploadLink, createUploadLink } from '../server/services/accounting/upload-links'
import { createSupplier, listSuppliers } from '../server/services/accounting/suppliers'
import { createExpense, getExpense, listExpenses, reviewExpense, updateExpense } from '../server/services/accounting/expenses'
import { setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { listAccountingProjects } from '../server/services/accounting/expense-direct-costs'
import { expenseRegister, expenseWithholdings } from '../server/services/accounting/expense-exports'
import { assetRegister, assetScheduleExport } from '../server/services/accounting/asset-exports'
import { listAssetCategories } from '../server/services/accounting/asset-categories'
import { previewAsset } from '../server/services/accounting/asset-preview'
import { listAssetFiles, detachAssetFile } from '../server/services/accounting/asset-files'
import { archiveAsset, createAsset, disposeAsset, getAsset, listAssets, restoreAsset, reviseAsset, undisposeAsset, updateAsset } from '../server/services/accounting/assets'
import { convertExpenseToAssets } from '../server/services/accounting/expense-assets'
import { invoiceRegister, paymentRegister } from '../server/services/accounting/sales-exports'
import { accountingDashboard } from '../server/services/accounting/dashboard'
import { createTreasuryMovement, deleteTreasuryMovement, getBankAccount, listAccountMovements } from '../server/services/accounting/treasury'
import { createEmployee, listEmployees } from '../server/services/accounting/employees'
import { createPartner, listPartners } from '../server/services/accounting/partners'
import { createPayroll, deletePayroll, listPayrolls, previewPayroll, updatePayroll } from '../server/services/accounting/payroll'
import { createDistribution, deleteDistribution, listDistributions } from '../server/services/accounting/distributions'
import { listBankAccounts } from '../server/services/accounting/config'

type Svc = (a: Actor, params: any, query: any, body: any, key?: string) => Promise<unknown>
const SERVICES: Partial<Record<keyof typeof routes, Svc>> = {
  search: (a, _p, q) => search(a, q.q),
  // What reaches the client (client-portal): proposals run these as the approver.
  updateVersion: (a, p, _q, b) => updateVersion(a, p.id, b),
  publishVersion: (a, p, q) => publishVersion(a, p.id, q?.revision),
  editUpdate: (a, p, _q, b) => editUpdate(a, p.id, b),
  publishUpdate: (a, p, _q, b) => publishUpdate(a, p.id, b.version),
  publishProjectInfo: (a, p, _q, b) => publishProjectInfo(a, p.id, b.version),
  setMilestoneSharing: (a, p, _q, b) => setMilestoneSharing(a, p.id, p.mid, b.shared, b.revision),
  publishPortal: (a, p, _q, b, k) => publishPortal(a, p.id, b.items, k),
  reviewAskAnswer: (a, p) => reviewAskAnswer(a, p.id),
  listClients: (a, _p, q) => listClients(a, q),
  createClient: (a, _p, _q, b) => saveClient(a, b),
  getClient: (a, p) => getClient(a, p.id),
  createClientActivity: (a, p, _q, b, k) => createActivity(a, p.id, b, k),
  moveClientStage: (a, p, _q, b) => moveStage(a, p.id, b),
  createPlannedProject: (a, p, _q, b, k) => createPlanned(a, p.id, b, k),
  createNextStep: (a, p, _q, b, k) => createStep(a, p.id, b, k),
  createQuickItem: (a, _p, _q, b, k) => createItem(a, b, k),
  listProjects: (a, _p, q) => listProjects(a, q),
  getProject: (a, p) => getProject(a, p.id),
  createProject: (a, _p, _q, b) => createProject(a, b),
  updateProject: (a, p, _q, b) => updateProject(a, p.id, b.version, b),
  addDirectCost: (a, p, _q, b, k) => addDirectCost(a, p.id, b, k),
  listTasks: (a, _p, q) => listTasks(a, q),
  createTask: (a, p, _q, b) => createTask(a, p.id, b),
  updateTask: (a, p, _q, { version, ...patch }) => updateTask(a, p.id, version, patch),
  deleteBlock: (a, p) => deleteBlock(a, p.id),
  createProposal: (a, _p, _q, b, k) => createProposal(a, b, k),
  listGoals: (a, _p, q) => listGoals(a, q),
  archiveGoal: (a, p, _q, b) => archiveGoal(a, p.id, b),
  getProposal: (a, p) => getProposal(a, p.id),
  listPlannedProjects: (a, p, q) => listPlanned(a, p.id, q),
  // Accounting (v0.26.0 OR-10): the quote flow of an agent.
  listAccountingClients: (a, _p, q) => listAccountingClients(a, q),
  listCatalogItems: (a, _p, q) => listCatalogItems(a, q),
  createQuote: (a, _p, _q, b, k) => createQuote(a, b, k),
  getQuote: (a, p) => getQuote(a, p.id),
  updateQuote: (a, p, _q, b) => updateQuote(a, p.id, b),
  sendQuote: (a, p, _q, b, k) => sendQuote(a, p.id, b, k),
  createQuoteShareLink: (a, p, _q, b) => createShareLink(a, 'quote', p.id, b),
  suggestQuoteLines: (a, p) => suggestQuoteLines(a, p.id),
  createUploadLink: (a, p) => createUploadLink(a, p.id),
  // Accounting expenses (v0.27.0 OR-9): an agent registers a receipt; a person reviews it.
  listSuppliers: (a, _p, q) => listSuppliers(a, q),
  createSupplier: (a, _p, _q, b, k) => createSupplier(a, b, k),
  listAccountingProjects: (a, _p, q) => listAccountingProjects(a, q),
  listExpenses: (a, _p, q) => listExpenses(a, q),
  createExpense: (a, _p, _q, b, k) => createExpense(a, b, k),
  getExpense: (a, p) => getExpense(a, p.id),
  updateExpense: (a, p, _q, b) => updateExpense(a, p.id, b),
  reviewExpense: (a, p, _q, b) => reviewExpense(a, p.id, b),
  createExpenseUploadLink: (a, p) => createExpenseUploadLink(a, p.id),
  setExpensesPeriod: (a, p, _q, b) => setExpensesPeriod(a, p.id, b),
  // The exports as tools answer JSON (format=json), as their handlers do.
  exportExpenseRegister: (a, _p, { format: _f, ...q }) => expenseRegister(a, q),
  exportExpenseWithholdings: (a, _p, { format: _f, ...q }) => expenseWithholdings(a, q),
  // Accounting assets (v0.28.0 OR-8): the register and the schedule, also JSON as tools.
  exportAssetRegister: (a, _p, { format: _f, ...q }) => assetRegister(a, q),
  exportAssetSchedule: (a, _p, { format: _f, ...q }) => assetScheduleExport(a, q),
  // Accounting assets (v0.28.0 OR-9): an agent converts an expense, revises and disposes; the assistant holds what is destructive.
  listAssetCategories: (a, _p, q) => listAssetCategories(a, q),
  previewAsset: (a, _p, _q, b) => previewAsset(a, b),
  listAssets: (a, _p, q) => listAssets(a, q),
  createAsset: (a, _p, _q, b, k) => createAsset(a, b, k),
  getAsset: (a, p) => getAsset(a, p.id),
  updateAsset: (a, p, _q, b) => updateAsset(a, p.id, b),
  convertExpenseToAssets: (a, p, _q, b, k) => convertExpenseToAssets(a, p.id, b, k),
  reviseAsset: (a, p, _q, b, k) => reviseAsset(a, p.id, b, k),
  disposeAsset: (a, p, _q, b, k) => disposeAsset(a, p.id, b, k),
  undisposeAsset: (a, p, q) => undisposeAsset(a, p.id, q),
  archiveAsset: (a, p, _q, b) => archiveAsset(a, p.id, b),
  restoreAsset: (a, p, _q, b) => restoreAsset(a, p.id, b),
  listAssetFiles: (a, p, q) => listAssetFiles(a, p.id, q),
  detachAssetFile: (a, p) => detachAssetFile(a, p.id),
  // Accounting treasury (v0.29.0 OR-6): the sales registers, JSON as tools.
  exportInvoiceRegister: (a, _p, { format: _f, ...q }) => invoiceRegister(a, q),
  exportPaymentRegister: (a, _p, { format: _f, ...q }) => paymentRegister(a, q),
  // Accounting treasury (v0.29.0 OR-3): an account's balance and movements; transfers and adjustments are direct.
  getBankAccount: (a, p) => getBankAccount(a, p.id),
  listAccountMovements: (a, p, q) => listAccountMovements(a, p.id, q),
  exportAccountMovements: (a, p, { format: _f, ...q }) => listAccountMovements(a, p.id, q),
  createTreasuryMovement: (a, p, _q, b, k) => createTreasuryMovement(a, p.id, b, k),
  deleteTreasuryMovement: (a, p) => deleteTreasuryMovement(a, p.id),
  // Payroll and dividends (v0.41.0): direct for agents with the flag; deleting waits for the person in the assistant.
  listEmployees: (a, p, q) => listEmployees(a, p.id, q),
  createEmployee: (a, p, _q, b, k) => createEmployee(a, p.id, b, k),
  listPartners: (a, p, q) => listPartners(a, p.id, q),
  createPartner: (a, p, _q, b, k) => createPartner(a, p.id, b, k),
  previewPayroll: (a, _p, _q, b) => previewPayroll(a, b),
  listPayrolls: (a, _p, q) => listPayrolls(a, q),
  createPayroll: (a, _p, _q, b, k) => createPayroll(a, b, k),
  updatePayroll: (a, p, _q, b) => updatePayroll(a, p.id, b),
  deletePayroll: (a, p) => deletePayroll(a, p.id),
  listDistributions: (a, _p, q) => listDistributions(a, q),
  createDistribution: (a, _p, _q, b, k) => createDistribution(a, b, k),
  deleteDistribution: (a, p) => deleteDistribution(a, p.id),
  // Accounting treasury (v0.29.0 OR-4): the dashboard.
  accountingDashboard: (a, _p, q) => accountingDashboard(a, q),
  // Accounting treasury (v0.29.0 OR-7): the accounts with their balances, as an agent reads them.
  listBankAccounts: (a, p, q) => listBankAccounts(a, p.id, q),
}

export const calls: string[] = []

// As Nitro does, a fixed segment wins over a parameter: GET /expenses/register is not GET /expenses/{id}.
const BY_SPECIFICITY = (Object.entries(routes) as [string, Contract][]).sort(([, a], [, b]) => (a.path.match(/\{/g)?.length ?? 0) - (b.path.match(/\{/g)?.length ?? 0))

function match(method: string, path: string): [string, Contract, Record<string, string>] | null {
  const [p] = path.split('?')
  for (const [name, c] of BY_SPECIFICITY) {
    if (c.method.toUpperCase() !== method) continue
    const re = new RegExp(`^/api/v1${c.path.replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}$`)
    const m = re.exec(p!)
    if (m) return [name, c, Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]))]
  }
  return null
}

export const serviceRunner: RouteRunner = async (req, token) => {
  const found = match(req.method, req.path)
  if (!found) return { status: 404, json: { data: { code: 'not_found' } } }
  const [name, c, rawParams] = found
  calls.push(name)
  try {
    const actor = await actorFromBearer(`Bearer ${token}`)
    authorize(c, actor)
    const query = Object.fromEntries(new URLSearchParams(req.path.split('?')[1] ?? ''))
    const params = c.params ? c.params.parse(rawParams) : undefined
    const q = c.query ? c.query.parse(query) : undefined
    const body = c.body ? c.body.parse(req.body) : undefined
    if (await needsApprovalFor(c, actor, params, body)) {
      return { status: 403, json: { data: { code: 'approval_required', proposeWith: { operation: name, ...splitArgs(c, { ...(params ?? {}), ...(body as object ?? {}) }) } } } }
    }
    const svc = SERVICES[name as keyof typeof routes]
    if (!svc) throw new Error(`route-runner: no service for ${name}`)
    const out = await svc(actor, params, q, body, req.headers['idempotency-key'])
    return { status: 200, json: JSON.parse(JSON.stringify(out ?? null)) }
  }
  catch (err) {
    const e = err as { statusCode?: number, data?: Record<string, unknown>, issues?: unknown }
    if (e.issues) return { status: 400, json: { data: { code: 'validation_error' } } }
    if (!e.statusCode) throw err
    return { status: e.statusCode, json: { data: e.data } }
  }
}

/** Proposals and confirmed actions: the same services, as the person who decides (no token). */
export const serviceExecutor: Executor = async (op, _c, { actor, idempotencyKey }) => {
  const svc = SERVICES[op.operation as keyof typeof routes]
  if (!svc) throw new Error(`route-runner: no service for ${op.operation}`)
  calls.push(op.operation)
  try {
    // As the route would: params and body through the contract's schemas (dates become Date, defaults apply).
    const c = routes[op.operation as keyof typeof routes] as Contract
    const params = c.params ? c.params.parse(op.params ?? {}) : op.params
    const query = c.query ? c.query.parse(op.query ?? {}) : op.query
    const body = c.body ? c.body.parse(op.body ?? {}) : op.body
    return { ok: true, response: JSON.parse(JSON.stringify(await svc(actor, params, query, body, idempotencyKey) ?? null)) }
  }
  catch (err) {
    const e = err as { statusCode?: number, data?: { code?: string }, issues?: unknown }
    if (e.issues) return { ok: false, httpStatus: 400, code: 'validation_error' }
    if (!e.statusCode) throw err
    return { ok: false, httpStatus: e.statusCode, code: e.data?.code ?? 'error' }
  }
}
