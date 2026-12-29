// The assistant's tools (agent-chat 09, assistant-transcripts 06): a core of everyday operations — the CRM included —,
// the few tools of the page the person is on, and the specific tools the model found with `searchTools` (kept on the
// thread, at most MAX_EXTRA). Every tool is an /api/v1 route — the same names, inputs and filters as the MCP tools
// (server/mcp/tools.ts) — so permissions, approvals and audit are the API's own. Pure module: no I/O.
import { z } from 'zod'
import type { Contract } from '../contracts/routes'
import type { Actor } from '../services/access/actor'
import { inputSchemaFor, toolsFor, TOOLSETS, type Tool } from '../mcp/tools'

/**
 * The core: what people ask for every day (v0.22.0: 32; v0.26.0: 36 with invoices, quotes and the catalogue; v0.27.0: 38
 * with expenses; accounting only with the accounting flag). A test fails if a name stops existing or being eligible.
 */
export const CORE_TOOLS = [
  'search', 'today', 'myAttention', 'listUsers', 'listAreas',
  'listClients', 'getClient', 'createClient', 'listClientActivities', 'createClientActivity', 'moveClientStage',
  'createNextStep', 'completeNextStep', 'createPlannedProject',
  'listProjects', 'getProject', 'createProject', 'updateProject', 'reviseBudget', 'projectFinance', 'addDirectCost',
  'listTasks', 'getTask', 'createTask', 'updateTask',
  'startTimer', 'stopTimer', 'createEntry', 'addWorkedTime', 'createBlock',
  'createQuickItem', 'listProposals',
  'listInvoices', 'createInvoice', 'createQuote', 'listCatalogItems', 'createExpense', 'listExpenses',
] as const

export const SEARCH_TOOLS = 'searchTools'
/** Tools found with searchTools kept on a thread; older ones leave first. */
export const MAX_EXTRA = 10
/** Results of one search. */
export const SEARCH_LIMIT = 8

/** The few tools of the record the person is looking at, offered with the page (never a whole group). */
const PAGE_TOOLS: Record<string, string[]> = {
  project: ['projectSummary', 'listEntries'],
  client: ['updateClient', 'listClientNextSteps'],
  task: ['listEntries'],
  goal: ['getGoal', 'updateGoal', 'countGoal'],
}

/** Everything the assistant could ever use for this actor (the MCP filters, minus the assistant's own routes). */
const eligible = (actor: Actor) => toolsFor(actor, new Set(TOOLSETS))

/** The tools for this turn: core + the page's + the ones found earlier in the thread. */
export function assistantTools(actor: Actor, extra: string[], pageType?: string | null): Tool[] {
  const wanted = new Set<string>([...CORE_TOOLS, ...(PAGE_TOOLS[pageType ?? ''] ?? []), ...extra])
  return eligible(actor).filter(t => wanted.has(t.name))
}

// ---- searchTools: a local search over names, summaries and groups; no model involved.

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Catalan words people use → the English words of operation names and summaries. */
const SYNONYMS: Record<string, string[]> = {
  client: ['client'], clients: ['client'], contacte: ['contact'], contactes: ['contact'], projecte: ['project'], projectes: ['project'],
  tasca: ['task'], tasques: ['task'], subtasca: ['task'], reunio: ['activity', 'meeting'], trucada: ['activity', 'call'], nota: ['note', 'activity'],
  correu: ['email', 'activity'], etapa: ['stage'], pas: ['step'], passos: ['step'], plantejat: ['planned'], proposta: ['proposal'],
  pressupost: ['budget', 'quote'], pressupostos: ['budget', 'quote'], despesa: ['expense', 'cost'], despeses: ['expense', 'cost'], tarifa: ['rate'], preu: ['rate', 'price'], hores: ['time', 'entry', 'hour'],
  temps: ['time', 'entry'], temporitzador: ['timer'], bloc: ['block'], blocs: ['block'], planificacio: ['planning', 'block'],
  capacitat: ['capacity'], objectiu: ['goal'], objectius: ['goal'], fita: ['milestone'], fites: ['milestone'], llista: ['quick'],
  reconeixement: ['well', 'done'], reconeix: ['well', 'done'], felicita: ['well', 'done'], ben: ['well', 'done'],
  absencia: ['absence'], vacances: ['absence'], festiu: ['holiday'], jornada: ['schedule'], lliurable: ['deliverable'],
  versio: ['version'], sollicitud: ['request'], peticio: ['request'], conversa: ['thread'], portal: ['portal'],
  publica: ['publish'], actualitzacio: ['update'], tancament: ['close', 'month'], mes: ['month'],
  // Accounting (v0.26.0): «factura» is an invoice (no longer the month close).
  manteniment: ['recurring', 'invoice'], manteniments: ['recurring', 'invoice'], previsualitza: ['preview'], pausa: ['pause'],
  factura: ['invoice'], factures: ['invoice'], cobrament: ['payment'], cobraments: ['payment'], cobrada: ['payment', 'paid'], cobrat: ['payment', 'paid'],
  cobra: ['payment'], registra: ['create', 'add', 'register'], emet: ['issue'], emetre: ['issue'], envia: ['send'], enviar: ['send'], rectifica: ['credit', 'note'],
  rectificativa: ['credit', 'note'], enllac: ['link', 'share'], cataleg: ['catalog'], article: ['catalog', 'item'], articles: ['catalog', 'item'],
  linies: ['line'], proposa: ['suggest'], pujada: ['upload'], puja: ['upload'],
  // Expenses (v0.27.0): a supplier's invoice or a ticket is an expense («he pagat»: what we paid; «cobrat» is an invoice);
  // a subscription is a recurring expense.
  proveidor: ['supplier'], proveidors: ['supplier'], tiquet: ['expense', 'receipt'], tiquets: ['expense', 'receipt'], rebut: ['expense', 'receipt'],
  justificant: ['receipt', 'upload'], justificants: ['receipt', 'upload'], pagat: ['pay', 'paid', 'expense'], pagada: ['pay', 'paid', 'expense'], paga: ['pay'], pagar: ['pay'],
  subscripcio: ['recurring', 'expense'], subscripcions: ['recurring', 'expense'], recurrent: ['recurring'], recurrents: ['recurring'],
  confirma: ['confirm'], retencio: ['withholding'], retencions: ['withholding'], categoria: ['category'], categories: ['category'],
  llibre: ['register', 'ledger'], rebudes: ['expense', 'received'], exporta: ['export', 'summary'], resum: ['summary'],
  // Assets (v0.28.0): «actiu» is also the adjective (active); «donar de baixa» is a disposal; the register and the
  // schedule are exports; «capitalitzar» an expense is converting it into assets.
  actiu: ['asset', 'active'], actius: ['asset', 'active'], immobilitzat: ['asset'], inventari: ['inventory', 'asset'], equip: ['asset'], equips: ['asset'],
  portatil: ['asset', 'laptop'], portatils: ['asset', 'laptop'], converteix: ['convert'], convertir: ['convert'],
  capitalitza: ['convert', 'asset'], capitalitzar: ['convert', 'asset'], capitalize: ['convert', 'asset'], capitalise: ['convert', 'asset'],
  baixa: ['dispose', 'disposal'], venut: ['dispose', 'sale'], venuda: ['dispose', 'sale'], amortitzacio: ['depreciation', 'schedule'],
  amortitzacions: ['depreciation', 'schedule'], amortitza: ['depreciation'], quadre: ['schedule'], registre: ['register'],
  revisa: ['revise'], vida: ['life'], util: ['useful', 'life'], residual: ['residual'],
  // Sales registers (v0.29.0 OR-6): what the adviser asks for each quarter.
  trimestre: ['quarter'], emeses: ['issued', 'invoice'], emesa: ['issued', 'invoice'],
  // The accounting dashboard (v0.29.0 OR-4): «com anem», «resum de comptabilitat», «pendent de cobrar», «saldo».
  comptabilitat: ['accounting', 'dashboard'], anem: ['dashboard'], saldo: ['balance', 'dashboard'], saldos: ['balance', 'dashboard'],
  pendent: ['pending', 'dashboard'], cobrar: ['collect', 'receivable'], compte: ['account'], comptes: ['account'],
  // Treasury (v0.29.0 OR-7): a bank, cash or card account; «transferència»/«traspàs» between two of them and an «ajust»
  // (a bank fee) are manual movements; «passa 500 € del banc a la targeta» is a transfer. «banc» is a bank account here
  // (the hour bank is «banc d'hores» or «bossa d'hores»: «hores» → hour).
  passa: ['transfer'], transferencia: ['transfer', 'treasury', 'movement'], transferencies: ['transfer', 'treasury', 'movement'], transfereix: ['transfer', 'treasury', 'movement'],
  traspas: ['transfer', 'treasury', 'movement'], traspassos: ['transfer', 'treasury', 'movement'], traspassa: ['transfer', 'treasury', 'movement'],
  comissio: ['fee', 'adjustment', 'treasury', 'movement'], comissions: ['fee', 'adjustment', 'treasury', 'movement'], ajust: ['adjustment', 'treasury', 'movement'],
  ajustos: ['adjustment', 'treasury', 'movement'], ajusta: ['adjustment', 'treasury', 'movement'], moviment: ['movement'], moviments: ['movement', 'list'],
  tresoreria: ['treasury', 'account'], caixa: ['cash', 'account'], targeta: ['card', 'account'], targetes: ['card', 'account'],
  desfes: ['undo'], desfer: ['undo'], fitxer: ['file'], fitxers: ['file'], garantia: ['file', 'asset'], nou: ['create'], nova: ['create'],
  arxiva: ['archive'], esborra: ['delete'], elimina: ['delete', 'remove'], crea: ['create'], afegeix: ['add', 'create'],
  canvia: ['update'], mou: ['move'], llegeix: ['get', 'list'], area: ['area'], arees: ['area'],
  membre: ['member'], membres: ['member'], document: ['document'], documents: ['document'], automatitzacio: ['automation'],
  economia: ['finance'], marge: ['finance'], banc: ['bank'], bancs: ['bank'], bossa: ['hour', 'bank'], persona: ['user'], persones: ['user'],
  // Project health (v0.30.0 OR-5): «com van els projectes?», «quins estan en risc?», «la salut del projecte», «la cartera».
  salut: ['health'], risc: ['health', 'risk'], van: ['health'], cartera: ['portfolio', 'health'], canvis: ['changes'], canviat: ['changes'],
  // Payroll and dividends (v0.41.0): a «nòmina» of an «empleat» (salary, CASS, IRPF); a «dividend» or «repartiment» to a «soci».
  nomina: ['payroll'], nomines: ['payroll'], sou: ['payroll'], sous: ['payroll'], salari: ['payroll'], salaris: ['payroll'],
  empleat: ['employee'], empleats: ['employee'], empleada: ['employee'], treballador: ['employee'], treballadors: ['employee'],
  cass: ['cass', 'payroll'], irpf: ['irpf', 'payroll'], dividend: ['distribution', 'dividend'], dividends: ['distribution', 'dividend'],
  repartiment: ['distribution'], soci: ['partner'], socis: ['partner'], socia: ['partner'], socies: ['partner'],
  notificacio: ['notification'], notificacions: ['notification'], avis: ['notification'], avisos: ['notification'], dispositiu: ['device', 'push'], dispositius: ['device', 'push'],
}
/**
 * Words that say nothing about the operation (Catalan articles, prepositions and pronouns of 3+ letters, and a few
 * English ones): without this, «del» scored as «delete» (v0.29.0 OR-4).
 */
const STOPWORDS = new Set([
  'del', 'dels', 'les', 'els', 'per', 'amb', 'com', 'que', 'quin', 'quina', 'quins', 'quines', 'una', 'uns', 'unes', 'aquest', 'aquesta',
  'aquests', 'aquestes', 'tinc', 'tenim', 'hem', 'han', 'fins', 'des', 'meu', 'meva', 'meus', 'meves', 'nostre', 'nostra', 'nostres', 'molt',
  'the', 'and', 'for', 'our', 'how',
])
/** camelCase name → words: createClientActivity → create client activity. */
const words = (name: string) => fold(name.replace(/([a-z])([A-Z])/g, '$1 $2'))

export function searchTools(actor: Actor, query: string, exclude: Set<string> = new Set(), limit = SEARCH_LIMIT) {
  const terms = [...new Set(fold(query).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOPWORDS.has(w)).flatMap(w => [w, ...(SYNONYMS[w] ?? [])]))]
  if (!terms.length) return []
  const stem = (w: string) => w.replace(/(ies|es|s)$/, '')
  const scored = eligible(actor).filter(t => !exclude.has(t.name)).map((t) => {
    const name = words(t.name)
    const text = fold(`${t.contract.summary} ${t.contract.tag}`)
    let score = 0
    for (const term of terms) {
      const s = stem(term)
      if (name.split(' ').some(w => stem(w) === s)) score += 3
      else if (text.includes(s)) score += 1
    }
    return { t, score }
  }).filter(x => x.score > 0)
  scored.sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name))
  return scored.slice(0, limit).map(x => x.t)
}

/** The thread's found tools after adding `found` (newest last, at most MAX_EXTRA). */
export function mergeExtra(current: string[], found: string[]) {
  const merged = [...current.filter(n => !found.includes(n)), ...found]
  return merged.slice(-MAX_EXTRA)
}

// ---- tool definitions for the model

export interface ModelTool { type: 'function', function: { name: string, description: string, parameters: Record<string, unknown> } }

function describe(t: Tool) {
  const c: Contract = t.contract
  return [c.summary,
    c.approval ? 'Outward action (amounts, accounting documents or what the client sees): the person confirms it in the thread before it runs.' : '',
    c.confirm ? 'Destructive: the person confirms it in the thread before it runs.' : '',
    c.errors?.length ? `Error codes: ${c.errors.join(', ')}.` : ''].filter(Boolean).join(' ')
}

/** JSON Schema of a tool's input (the contract's params + query + body), without dryRun: the server decides that. */
function parameters(c: Contract) {
  const { dryRun: _d, ...shape } = inputSchemaFor(c).shape
  return z.toJSONSchema(z.object(shape), { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>
}

export const searchToolsDefinition: ModelTool = {
  type: 'function',
  function: {
    name: SEARCH_TOOLS,
    description: `Find Whitespring tools you do not have yet (goals, milestones, absences, portal, month close…). Describe what you need in a few words; the matching tools (up to ${SEARCH_LIMIT}) are added to this thread and can be called right away.`,
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'What you need, e.g. «project milestones», «mark a goal done»' } }, required: ['query'], additionalProperties: false },
  },
}

export function modelTools(tools: Tool[]): ModelTool[] {
  return [
    ...tools.map(t => ({ type: 'function' as const, function: { name: t.name, description: describe(t), parameters: parameters(t.contract) } })),
    searchToolsDefinition,
  ]
}
