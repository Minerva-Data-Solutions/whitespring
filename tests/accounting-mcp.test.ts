// v0.26.0 accounting-invoicing OR-10, flow 7 and behaviour 7, over MCP: an external agent with a token and the
// accounting flag asks for the Accounting tools, reads the client and the catalogue, creates a quote draft with lines
// from a proposal text, is told to propose sending it, proposes «send + signed link» in one bundle, a person with the
// accounting flag (notified) approves, and the agent reads the link's URL in the proposal. Each tool call goes through
// the MCP server (server/mcp/server.ts) and then through the same contract pipeline and services as the HTTP routes
// (tests/route-runner.ts), with the agent's real token.
import { createMcpHandler } from '@modelcontextprotocol/server'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { internalMemberships } from '../server/database/schema'
import { buildServer, instructions } from '../server/mcp/server'
import { DEFAULT_TOOLSETS, parseToolsets, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor } from '../server/services/access/actor'
import { createCatalogItem } from '../server/services/accounting/catalog'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { listNotifications } from '../server/services/notifications'
import { createPlanned } from '../server/services/pipeline/planned-projects'
import { approveProposal } from '../server/services/proposals'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'
import { serviceExecutor, serviceRunner } from './route-runner'

beforeEach(resetDb)

const fiscal = { legalName: 'Minerva Data Solutions SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella' }
const PROPOSAL_TEXT = 'Proposta per a Botiga Central: web nova de 5 pàgines (400 € cadascuna) i manteniment mensual durant un any.'

async function flagged(role: 'member' | 'admin', name: string, flags: { canManageAccounting?: boolean, canViewFinance?: boolean }) {
  const u = await makeUser(role, name)
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, u.userId))
  return loadActor(u.userId)
}

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await flagged('member', 'Mia', { canManageAccounting: true })
  const financeOnly = await flagged('member', 'Fina', { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
  await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', billingEmail: 'factures@botiga.test' })
  const planned = await createPlanned(admin, client.id, { name: 'Web nova', description: PROPOSAL_TEXT, currency: 'EUR' })
  const page = await createCatalogItem(admin, routes.createCatalogItem.body.parse({ name: 'Pàgina web', unit: 'unit', unitPrice: '400' }))
  await createCatalogItem(admin, routes.createCatalogItem.body.parse({ name: 'Manteniment', unit: 'month', unitPrice: null }))
  const bot = await createAgent(admin, { name: 'Grok', scope: 'write', expiresInDays: null })
  await updateAgent(admin, bot.agent.id, { canManageAccounting: true })
  const plain = await createAgent(admin, { name: 'Sense marca', scope: 'write', expiresInDays: null })
  return { admin, accountant, financeOnly, minerva, client, planned, page, bot: bot.token!, plain: plain.token! }
}

/** An MCP client for one token and toolsets, talking JSON-RPC to the real MCP server. */
async function connect(token: string, toolsets: string) {
  const actor = await actorFromBearer(`Bearer ${token}`)
  const fetch = async (path: string, init: { method: string, headers: Record<string, string>, body?: string }) => {
    const headers = Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v]))
    const r = await serviceRunner({ method: init.method, path, body: init.body ? JSON.parse(init.body) : undefined, headers }, token)
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } })
  }
  const handler = createMcpHandler(() => buildServer({ actor, token, toolsets: parseToolsets(toolsets), fetch }), { legacy: 'stateless' })
  let id = 0
  async function rpc(method: string, params: Record<string, unknown> = {}) {
    const res = await handler.fetch(new Request('http://localhost/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept': 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    }), { authInfo: { token, clientId: actor.userId, scopes: ['write'] } } as never)
    const text = await res.text()
    const data = text.split('\n').find(l => l.startsWith('data: '))
    const msg = JSON.parse(data ? data.slice(6) : text) as { result?: Record<string, unknown>, error?: unknown }
    if (msg.error) throw new Error(JSON.stringify(msg.error))
    return msg.result!
  }
  return {
    rpc,
    tools: async () => ((await rpc('tools/list')).tools as { name: string, description: string, inputSchema: { properties: Record<string, { description?: string }> } }[]),
    call: async (name: string, args: Record<string, unknown> = {}) => {
      const r = await rpc('tools/call', { name, arguments: args }) as { isError?: boolean, content: { text: string }[], structuredContent?: Record<string, unknown> }
      const out = JSON.parse(r.content[0]!.text) as any
      return r.isError ? { error: out.error as Record<string, any> } : { ok: out }
    },
  }
}

describe('accounting over MCP (OR-10)', () => {
  it('the Accounting tools are asked for with ?toolsets=, never by default, and only with the flag; the instructions say how', async () => {
    const w = await world()
    expect(DEFAULT_TOOLSETS.has('Accounting')).toBe(false)
    const byDefault = await connect(w.bot, '')
    expect((await byDefault.tools()).map(t => t.name)).not.toContain('createQuote')
    const init = await byDefault.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    expect(init.instructions).toMatch(/\?toolsets=.*Accounting/)
    expect(instructions(parseToolsets('Accounting'))).toContain('Tool groups in this connection: Accounting.')

    const mcp = await connect(w.bot, 'Accounting,Pipeline,Proposals')
    const tools = await mcp.tools()
    const names = tools.map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(['listAccountingClients', 'listCatalogItems', 'createQuote', 'updateQuote', 'sendQuote', 'createQuoteShareLink', 'suggestQuoteLines', 'createUploadLink', 'listPlannedProjectFiles', 'createProposal', 'getProposal']))
    // Configuration stays with people (admin, person only); binaries are not tools.
    for (const n of ['createBankAccount', 'updateNumberSeries', 'createTaxRate', 'setLegalEntityLogo', 'getInvoicePdf', 'getQuotePdf']) expect(names, n).not.toContain(n)
    // What a model reads: outward routes say they are proposed; ambiguous inputs are described.
    const send = tools.find(t => t.name === 'sendQuote')!
    expect(send.description).toContain('createProposal')
    const create = tools.find(t => t.name === 'createQuote')!
    expect(create.inputSchema.properties.lines!.description).toMatch(/catalogItemId/)
    expect(tools.find(t => t.name === 'updateQuote')!.inputSchema.properties.version!.description).toMatch(/stale/)
    for (const t of tools.filter(t => routes[t.name as keyof typeof routes]?.tag === 'Accounting'))
      expect(t.description, t.name).toMatch(/Error codes: .*accounting_forbidden/)

    // An agent without the flag is not offered them (they would answer 403 accounting_forbidden).
    expect(toolsFor(await actorFromBearer(`Bearer ${w.plain}`), parseToolsets('all')).filter(t => t.contract.tag === 'Accounting')).toEqual([])
  })

  it('flow 7: draft from the proposal text → proposal to send it and share it → a person with the flag approves → the agent gets the URL', async () => {
    const w = await world()
    const mcp = await connect(w.bot, 'Accounting,Pipeline,Proposals')

    // The agent finds the client and its planned project, and the catalogue.
    const clients = (await mcp.call('listAccountingClients', { q: 'Botiga' })).ok!
    expect(clients[0]).toMatchObject({ id: w.client.id, legalName: 'Botiga Central SA' })
    const planned = (await mcp.call('listPlannedProjects', { id: w.client.id })).ok!
    expect(planned[0]).toMatchObject({ id: w.planned.id, description: PROPOSAL_TEXT })
    const catalog = (await mcp.call('listCatalogItems', { active: 'true' })).ok!
    const page = catalog.find((i: { name: string }) => i.name === 'Pàgina web')

    // Draft: direct. A catalogue line and a free line without a known price (the agent must not invent one).
    const noPrice = await mcp.call('createQuote', { clientId: w.client.id, plannedProjectId: w.planned.id, lines: [{ description: 'Manteniment', quantity: '12', unit: 'month' }] })
    expect(noPrice.error).toMatchObject({ status: 400, code: 'price_required' })
    const created = (await mcp.call('createQuote', {
      clientId: w.client.id, plannedProjectId: w.planned.id, validUntil: '2026-12-31', idempotencyKey: 'quote-1',
      lines: [{ catalogItemId: page.id, quantity: '5' }],
    })).ok!
    expect(created).toMatchObject({ status: 'draft', number: null, netTotal: '2000.00', total: '2090.00', plannedProject: { id: w.planned.id } })
    const again = (await mcp.call('createQuote', { clientId: w.client.id, plannedProjectId: w.planned.id, validUntil: '2026-12-31', idempotencyKey: 'quote-1', lines: [{ catalogItemId: page.id, quantity: '5' }] })).ok!
    expect(again.id).toBe(created.id) // a retried call never makes a second draft
    const editedRes = (await mcp.call('updateQuote', { id: created.id, version: created.version, lines: [{ id: created.lines[0].id, catalogItemId: page.id, quantity: '5' }, { description: 'Manteniment mensual', quantity: '12', unit: 'month', unitPrice: '60' }] }))
    expect(editedRes.error?.code).toBeUndefined()
    const edited = editedRes.ok!
    expect(edited).toMatchObject({ netTotal: '2720.00', version: created.version + 1 })

    // Sending is outward: the tool says so and hands back what to propose.
    const refused = await mcp.call('sendQuote', { id: created.id, version: edited.version, sentManually: true })
    expect(refused.error).toMatchObject({ status: 403, code: 'approval_required', proposeWith: { operation: 'sendQuote', params: { id: created.id }, body: { sentManually: true, version: edited.version } } })
    const dry = await mcp.call('createQuoteShareLink', { id: created.id, dryRun: true })
    expect(dry.error).toMatchObject({ code: 'approval_required', proposeWith: { operation: 'createQuoteShareLink', params: { id: created.id } } })

    const proposed = (await mcp.call('createProposal', {
      title: 'Envia el pressupost de la web a Botiga', reason: 'Pressupost fet a partir de la proposta',
      operations: [refused.error!.proposeWith, { operation: 'createQuoteShareLink', params: { id: created.id }, body: { expiresInDays: 14 } }],
    })).ok!
    expect(proposed).toMatchObject({ status: 'pending', required: ['accounting'] })

    // Whoever holds the accounting flag is told (not only the admins); finance alone is not enough.
    expect((await listNotifications(w.accountant, {})).map(n => [n.kind, n.path])).toEqual([['proposal_received', `/proposals/${proposed.id}`]])
    expect((await listNotifications(w.financeOnly, {})).map(n => n.kind)).not.toContain('proposal_received')
    await expectFail(approveProposal(w.financeOnly, proposed.id, { version: proposed.version }, serviceExecutor), 404)
    const done = await approveProposal(w.accountant, proposed.id, { version: proposed.version }, serviceExecutor)
    expect(done.status).toBe('approved')

    // The agent reads the outcome: the quote is sent with its number, and the link's URL is in the proposal.
    const seen = (await mcp.call('getProposal', { id: proposed.id })).ok!
    expect(seen.status).toBe('approved')
    expect(seen.operations[0].result.response).toMatchObject({ status: 'sent', number: 'P-2026-0001' })
    expect(seen.operations[1].result.response.url).toMatch(/^http:\/\/localhost:3000\/d\/[\w-]{43}$/)
    const quote = (await mcp.call('getQuote', { id: created.id })).ok!
    expect(quote).toMatchObject({ status: 'sent', number: 'P-2026-0001', sentVia: 'manual' })
  })

  it('the original document: the agent asks for a one-time upload link directly', async () => {
    const w = await world()
    const mcp = await connect(w.bot, 'Accounting')
    const link = (await mcp.call('createUploadLink', { id: w.planned.id })).ok!
    expect(link.url).toMatch(/^http:\/\/localhost:3000\/u\/[\w-]{43}$/)
    expect(Date.parse(link.expiresAt) - Date.now()).toBeGreaterThan(25 * 60_000)
    // «Proposa línies» needs a model configured in this installation.
    const q = (await mcp.call('createQuote', { clientId: w.client.id, plannedProjectId: w.planned.id })).ok!
    expect((await mcp.call('suggestQuoteLines', { id: q.id })).error).toMatchObject({ status: 409, code: 'ai_unavailable' })
  })
})
