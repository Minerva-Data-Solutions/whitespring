// The assistant's tools (agent-chat 09): a curated core of everyday operations, plus whole groups the model loads with
// `loadToolset` when it needs them (at most 3, kept on the thread). Every tool is an /api/v1 route — the same names,
// inputs and filters as the MCP tools (server/mcp/tools.ts) — so permissions, approvals and audit are the API's own.
// Pure module: no I/O.
import { z } from 'zod'
import type { Contract } from '../contracts/routes'
import type { Actor } from '../services/access/actor'
import { inputSchemaFor, toolsFor, TOOLSETS, type Tool } from '../mcp/tools'

/** The core: what people ask for every day. A test fails if a name stops existing or being eligible. */
export const CORE_TOOLS = [
  'search', 'listAreas', 'listClients', 'getClient', 'createClient', 'listProjects', 'getProject', 'createProject', 'updateProject',
  'reviseBudget', 'projectFinance', 'addDirectCost', 'listTasks', 'getTask', 'createTask', 'updateTask', 'startTimer', 'stopTimer',
  'createEntry', 'addWorkedTime', 'planningLoad', 'createBlock', 'getCapacity', 'listProposals', 'getProposal', 'myAttention',
] as const

export const MAX_TOOLSETS = 3
export const LOAD_TOOLSET = 'loadToolset'

/** Groups the model may load: every tag that has tools, except the assistant's own routes. */
export const LOADABLE = TOOLSETS.filter(t => t !== 'Assistant').sort()

/** The group that comes loaded with the page the person is on. */
export function pageToolset(type: string | null | undefined) {
  return type === 'project' ? 'Projects' : type === 'client' ? 'Clients' : type === 'task' ? 'Tasks' : type === 'goal' ? 'Goals' : null
}

/** The tools for this turn: the core plus the loaded groups, filtered exactly like the MCP tools for this actor. */
export function assistantTools(actor: Actor, loaded: string[]): Tool[] {
  const all = toolsFor(actor, new Set(TOOLSETS))
  const core = new Set<string>(CORE_TOOLS)
  const groups = new Set(loaded)
  return all.filter(t => core.has(t.name) || groups.has(t.contract.tag))
}

export interface ModelTool { type: 'function', function: { name: string, description: string, parameters: Record<string, unknown> } }

function describe(t: Tool) {
  const c: Contract = t.contract
  return [c.summary,
    c.approval ? 'Outward action (amounts or what the client sees): the person confirms it in the thread before it runs.' : '',
    c.confirm ? 'Destructive: the person confirms it in the thread before it runs.' : '',
    c.errors?.length ? `Error codes: ${c.errors.join(', ')}.` : ''].filter(Boolean).join(' ')
}

/** JSON Schema of a tool's input (the contract's params + query + body), without dryRun: the server decides that. */
function parameters(c: Contract) {
  const { dryRun: _d, ...shape } = inputSchemaFor(c).shape
  return z.toJSONSchema(z.object(shape), { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>
}

const loadToolsetTool = (loaded: string[]): ModelTool => ({
  type: 'function',
  function: {
    name: LOAD_TOOLSET,
    description: `Load a whole group of Whitespring tools for the rest of this thread (at most ${MAX_TOOLSETS}). Loaded: ${loaded.join(', ') || 'none'}.`,
    parameters: { type: 'object', properties: { name: { type: 'string', enum: LOADABLE } }, required: ['name'], additionalProperties: false },
  },
})

export function modelTools(tools: Tool[], loaded: string[]): ModelTool[] {
  return [
    ...tools.map(t => ({ type: 'function' as const, function: { name: t.name, description: describe(t), parameters: parameters(t.contract) } })),
    loadToolsetTool(loaded),
  ]
}
