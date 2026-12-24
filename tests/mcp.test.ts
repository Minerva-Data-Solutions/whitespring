// v0.4.0 OR-3: MCP tools generated from the /api/v1 contracts (product/specs/agents-mcp.md, M6–M8, M10).
import { describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { DEFAULT_TOOLSETS, inputSchemaFor, parseToolsets, toolsFor, toRequest } from '../server/mcp/tools'
import type { Actor } from '../server/services/access/actor'

const actor = (over: Partial<Actor> = {}): Actor => ({ userId: 'u1', role: 'member', kind: 'person', canViewFinance: false, canPublish: false, canEditOthersTime: false, tokenId: 't1', scope: 'write', ...over })
const names = (a: Actor, sets = DEFAULT_TOOLSETS) => toolsFor(a, sets).map(t => t.name).sort()

describe('OR-3 MCP tools', () => {
  it('toolsets come from contract tags; default = Projects, Tasks, Planning, Time, Proposals, Conversations, Assist; unknown → validation_error', () => {
    expect([...parseToolsets(undefined)]).toEqual(['Projects', 'Tasks', 'Planning', 'Time', 'Proposals', 'Conversations', 'Assist'])
    expect([...parseToolsets('tasks, Economics')].sort()).toEqual(['Economics', 'Tasks'])
    expect(parseToolsets('all').size).toBeGreaterThan(8)
    expect(() => parseToolsets('Tasks,Nope')).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'validation_error' }) }))
  })

  it('M6 a write token sees every eligible route of the chosen groups; never session, portal, public or binary routes', () => {
    const all = toolsFor(actor({ role: 'admin' }), parseToolsets('all'))
    const byName = new Map(all.map(t => [t.name, t.contract]))
    for (const forbidden of ['createOwnToken', 'listAgents', 'createInvitation', 'updateSettings', 'portalProjects', 'peekInvitation', 'openapi', 'exportProjects', 'exportBlocksIcs', 'downloadFile', 'uploadAssetFile', 'exportData', 'rotateFeed'])
      expect(byName.has(forbidden as never), forbidden).toBe(false)
    for (const c of byName.values()) {
      expect(c.auth).toBe('any')
      expect((c as { audience?: string }).audience ?? 'internal').toBe('internal')
    }
    const def = names(actor())
    expect(def).toContain('listTasks')
    expect(def).toContain('startTimer')
    expect(def).toContain('createBlock')
    expect(def).not.toContain('listClients') // not in the default groups
    expect(def).toEqual(expect.arrayContaining(['createProposal', 'approveProposal']))
    // Agents propose; approving, editing and rejecting are for people.
    const agentTools = names(actor({ kind: 'agent' }))
    expect(agentTools).toEqual(expect.arrayContaining(['createProposal', 'listProposals', 'getProposal']))
    expect(agentTools.filter(n => /^(approve|edit|reject)Proposal$/.test(n))).toEqual([])
  })

  it('M6 a read token only gets read tools; admin-only routes are hidden from non-admins', () => {
    const read = toolsFor(actor({ scope: 'read' }), parseToolsets('all'))
    expect(read.every(t => t.contract.method === 'get')).toBe(true)
    expect(read.map(t => t.name)).toContain('listTasks')
    expect(names(actor(), parseToolsets('Areas'))).not.toContain('createArea')
    expect(names(actor({ role: 'admin' }), parseToolsets('Areas'))).toContain('createArea')
  })

  it('M7 each tool input is exactly the contract\'s params + query + body, with no name collisions', () => {
    for (const [name, c] of Object.entries(routes)) {
      const parts = [c.params, c.query, c.body].filter(Boolean) as { shape?: Record<string, unknown> }[]
      const keys = parts.flatMap(p => Object.keys(p.shape ?? { body: 1 }))
      expect(new Set(keys).size, `${name} has colliding input names`).toBe(keys.length)
      expect(keys.filter(k => k === 'dryRun' || k === 'idempotencyKey'), name).toEqual([])
    }
    const s = inputSchemaFor(routes.updateTask)
    expect(Object.keys(s.shape).sort()).toEqual(['afterTaskId', 'assigneeId', 'description', 'dryRun', 'dueDate', 'estimateMinutes', 'goalId', 'id', 'lagMaxDays', 'lagMinDays', 'milestoneId', 'parallel', 'parentId', 'paymentId', 'priority', 'reviewerId', 'status', 'title', 'version'].sort())
    expect(Object.keys(inputSchemaFor(routes.listTasks).shape)).not.toContain('dryRun') // reads have no effects
    expect(Object.keys(inputSchemaFor(routes.startTimer).shape)).toContain('idempotencyKey')
    expect(Object.keys(inputSchemaFor(routes.rateImpact).shape)).toEqual(['body', 'dryRun']) // non-object body stays nested
  })

  it('M7 tool arguments map to the same HTTP request the API expects', () => {
    expect(toRequest(routes.updateTask, { id: 'a/b', version: 3, status: 'done' })).toEqual({ method: 'PATCH', path: '/api/v1/tasks/a%2Fb', body: { version: 3, status: 'done' }, headers: {} })
    expect(toRequest(routes.listTasks, { status: 'pending,ready', q: 'logo' })).toEqual({ method: 'GET', path: '/api/v1/tasks?q=logo&status=pending%2Cready', body: undefined, headers: {} })
    expect(toRequest(routes.startTimer, { taskId: 't', idempotencyKey: 'k1' })).toEqual({ method: 'POST', path: '/api/v1/timer/start', body: { taskId: 't' }, headers: { 'idempotency-key': 'k1' } })
    expect(toRequest(routes.rateImpact, { body: { id: 'r', hourlyAmount: '1.00' } }).body).toEqual({ id: 'r', hourlyAmount: '1.00' })
  })

  it('M10 the input schema validates without transforming (values travel to the API as sent)', () => {
    const s = inputSchemaFor(routes.listBlocks)
    const raw = { from: '2026-11-02T00:00:00Z', to: '2026-11-09T00:00:00Z' }
    const out = s['~standard'].validate(raw) as { value?: unknown, issues?: unknown }
    expect(out.value).toEqual(raw) // not turned into Date objects
    expect((s['~standard'].validate({ from: 'nope' }) as { issues?: unknown[] }).issues?.length).toBeGreaterThan(0)
  })
})
