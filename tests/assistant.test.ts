// v0.21.0 agent-chat: the assistant chat (product/specs/agent-chat.md, behaviors 1–6).
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { apiTokens, assistantThreads, auditEvents } from '../server/database/schema'
import { actorFromBearer, loadActor } from '../server/services/access/actor'
import { listOwnTokens, issueTurnToken } from '../server/services/access/tokens'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal } from '../server/services/proposals'
import { updateUser } from '../server/services/users'
import { DEFAULT_TOOLSETS, toolsFor } from '../server/mcp/tools'
import { acceptNotice, assistantStatus, getAssistantSettings, requireReady, updateAssistantSettings } from '../server/services/assistant/settings'
import { createThread, deleteThread, getThread, listThreads, purgeExpiredThreads, updateThread } from '../server/services/assistant/threads'
import { checkLimits, listUsage, recordTurn, turnCost, usageCsv } from '../server/services/assistant/usage'
import { expectFail, makeUser, resetDb } from './helpers'

const ENV = ['AI_API_KEY', 'AI_BASE_URL', 'AI_MODEL', 'AI_PRICE_INPUT', 'AI_PRICE_OUTPUT', 'AI_PRICE_CURRENCY', 'AI_ALLOW_PRIVATE_ADDRESS', 'CODEX_ENABLED', 'ENCRYPTION_KEY']
beforeEach(async () => { await resetDb(); for (const k of ENV) delete process.env[k] })
afterEach(() => { for (const k of ENV) delete process.env[k] })

async function turnOn(admin: Awaited<ReturnType<typeof makeUser>>, extra: Record<string, unknown> = {}) {
  process.env.AI_API_KEY = 'sk-test-secret'
  const s = await getAssistantSettings(admin)
  return updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true, ...extra })
}

describe('OR-1 activation and notice', () => {
  it('only an admin turns it on, after accepting the notice, and only with a way to a model; the audit names the provider, never the key', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    await expectFail(getAssistantSettings(mia), 403, 'forbidden')
    let s = await getAssistantSettings(admin)
    expect(s).toMatchObject({ enabled: false, environment: { api: null, codex: false } })
    await expectFail(updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true }), 409, 'assistant_unavailable')
    process.env.AI_API_KEY = 'sk-test-secret'
    s = await getAssistantSettings(admin)
    expect(s.environment.api).toEqual({ provider: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-6.2-sol', priced: false, currency: 'USD' })
    await expectFail(updateAssistantSettings(admin, { version: s.version, enabled: true }), 400, 'assistant_notice_required')
    const on = await updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true, monthlyLimit: '50', retentionDays: 90 })
    expect(on).toMatchObject({ enabled: true, monthlyLimit: '50.000000', retentionDays: 90 })
    expect(on.noticeAcceptedAt).not.toBeNull()
    await expectFail(updateAssistantSettings(admin, { version: s.version, enabled: false }), 409, 'stale')
    const events = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'assistant.enable'))
    expect(events).toHaveLength(1)
    expect(events[0]!.changes).toMatchObject({ provider: 'OpenAI', baseUrl: 'https://api.openai.com/v1' })
    expect(JSON.stringify(events)).not.toContain('sk-test-secret')
  })

  it('any provider other than OpenAI must name its model', async () => {
    const admin = await makeUser('admin')
    process.env.AI_API_KEY = 'k'
    process.env.AI_BASE_URL = 'https://openrouter.ai/api/v1'
    expect((await getAssistantSettings(admin)).environment.api).toBeNull()
    process.env.AI_MODEL = 'mistral-large'
    expect((await getAssistantSettings(admin)).environment.api).toMatchObject({ provider: 'OpenRouter', model: 'mistral-large' })
  })

  it('a person accepts the notice once before talking to it; off or without a way, it says so', async () => {
    const admin = await makeUser('admin')
    const mia = await makeUser('member', 'Mia')
    await expectFail(requireReady(mia, 'api'), 409, 'assistant_disabled')
    expect(await assistantStatus(mia)).toMatchObject({ enabled: false, vias: [], noticeAccepted: false })
    await turnOn(admin)
    await expectFail(requireReady(mia, 'api'), 409, 'assistant_notice_required')
    await expectFail(requireReady(mia, 'codex'), 503, 'assistant_unavailable')
    const st = await acceptNotice(mia)
    expect(st).toMatchObject({ enabled: true, noticeAccepted: true, vias: [{ via: 'api', provider: 'OpenAI', model: 'gpt-6.2-sol' }] })
    await requireReady(mia, 'api')
    delete process.env.AI_API_KEY // the operator removed the key: the switch stays, the way is gone
    await expectFail(requireReady(mia, 'api'), 503, 'assistant_unavailable')
  })
})

describe('OR-1 threads are private', () => {
  it('only the owner sees, renames, archives and deletes a thread; anyone else — the admin too — gets 404', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const bo = await makeUser('member', 'Bo')
    const t = await createThread(mia, { title: 'Pressupost Acme' })
    expect(t).toMatchObject({ title: 'Pressupost Acme', via: 'api', context: null, archived: false, messages: [], actions: [] })
    for (const other of [bo, admin]) {
      await expectFail(getThread(other, t.id), 404, 'not_found')
      await expectFail(updateThread(other, t.id, { version: t.version, title: 'x' }), 404, 'not_found')
      await expectFail(deleteThread(other, t.id), 404, 'not_found')
      expect(await listThreads(other, {})).toEqual([])
    }
    const renamed = await updateThread(mia, t.id, { version: t.version, title: 'Acme 2027' })
    await expectFail(updateThread(mia, t.id, { version: t.version, archived: true }), 409, 'stale')
    await updateThread(mia, t.id, { version: renamed.version, archived: true })
    expect(await listThreads(mia, {})).toEqual([])
    expect((await listThreads(mia, { archived: true })).map(x => x.title)).toEqual(['Acme 2027'])
    expect((await listThreads(mia, { archived: true, q: '2027' }))).toHaveLength(1)
    expect((await listThreads(mia, { archived: true, q: '%' }))).toHaveLength(0)
    await deleteThread(mia, t.id)
    await expectFail(getThread(mia, t.id), 404)
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'assistant.thread_delete'))
    expect(ev).toMatchObject({ actorId: mia.userId, resourceId: t.id, changes: null })
  })

  it('the page context is kept only if the person can see it', async () => {
    const admin = await makeUser('admin')
    const mia = await makeUser('member', 'Mia')
    const area = await createArea(admin, { name: 'Ops' })
    const acme = await saveClient(admin, { name: 'Acme' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web Acme', clientId: acme.id })
    expect((await createThread(admin, { context: { type: 'project', id: p.id } })).context).toEqual({ type: 'project', id: p.id, label: 'Web Acme' })
    expect((await createThread(mia, { context: { type: 'project', id: p.id } })).context).toBeNull()
    expect((await createThread(mia, { context: { type: 'client', id: acme.id } })).context).toEqual({ type: 'client', id: acme.id, label: 'Acme' })
  })

  it('retention deletes threads without recent activity; deactivating a person archives theirs', async () => {
    const admin = await makeUser('admin')
    const mia = await makeUser('member', 'Mia')
    const old = await createThread(mia, { title: 'Vell' })
    const fresh = await createThread(mia, { title: 'Nou' })
    await getDb().update(assistantThreads).set({ lastActivityAt: new Date(Date.now() - 40 * 86_400_000) }).where(eq(assistantThreads.id, old.id))
    expect(await purgeExpiredThreads()).toBe(0) // no retention set: kept until the person deletes them
    await turnOn(admin, { retentionDays: 30 })
    expect(await purgeExpiredThreads()).toBe(1)
    expect((await listThreads(mia, {})).map(t => t.title)).toEqual(['Nou'])
    await updateUser(admin, mia.userId, { active: false })
    const [row] = await getDb().select().from(assistantThreads).where(eq(assistantThreads.id, fresh.id))
    expect(row!.archivedAt).not.toBeNull()
  })
})

describe('OR-1 the turn token acts as the person, with an OAuth assistant\'s limits', () => {
  it('is the person, scope write, tied to the thread; never person-only routes; outward actions need a proposal', async () => {
    const mia = await makeUser('member', 'Mia')
    const t = await createThread(mia, {})
    const { token, revoke } = await issueTurnToken(mia.userId, t.id, 'api')
    const a = await actorFromBearer(`Bearer ${token}`)
    expect(a).toMatchObject({ userId: mia.userId, kind: 'person', scope: 'write', assistant: { threadId: t.id, via: 'api' } })
    expect(() => authorize(routes.approveProposal, a)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'assistant_not_allowed' }) }))
    expect(() => authorize(routes.listAssistantThreads, a)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'assistant_not_allowed' }) }))
    expect(() => authorize(routes.getAssistantSettings, a)).toThrow()
    authorize(routes.createTask, a)
    expect(needsApproval(routes.addDirectCost, a, {})).toBe(true)
    expect(needsApproval(routes.addDirectCost, mia, {})).toBe(false)
    const tools = toolsFor(a, DEFAULT_TOOLSETS).map(x => x.name)
    expect(tools).toContain('startTimer') // recording time is not person-only
    expect(tools).not.toContain('approveProposal')
    expect(await listOwnTokens(mia)).toEqual([]) // never shown among personal tokens
    await revoke()
    await expectFail(actorFromBearer(`Bearer ${token}`), 401, 'invalid_token')
  })

  it('dies with its thread; its proposals go back to the same person, who confirms them with their session', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Ops' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createThread(admin, {})
    const { token } = await issueTurnToken(admin.userId, t.id, 'api')
    const a = await actorFromBearer(`Bearer ${token}`)
    const proposal = await createProposal(a, { title: 'Llicències', reason: 'Demanat al xat', operations: [{ operation: 'addDirectCost', params: { id: p.id }, body: { description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } }] })
    expect(proposal).toMatchObject({ viaClient: 'assistant', canApprove: false })
    await expectFail(approveProposal(a, proposal.id, { version: proposal.version }, async () => ({ ok: true, response: {} })), 403, 'assistant_not_allowed')
    const session = await loadActor(admin.userId)
    const done = await approveProposal(session, proposal.id, { version: proposal.version }, async () => ({ ok: true, response: {} }))
    expect(done.status).toBe('approved')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'proposal.create'))
    expect(ev!.changes).toMatchObject({ client: 'assistant', assistantThread: t.id })
    await deleteThread(admin, t.id)
    await expectFail(actorFromBearer(`Bearer ${token}`), 401, 'invalid_token')
    const [row] = await getDb().select().from(apiTokens).where(eq(apiTokens.userId, admin.userId))
    expect(row!.assistantThreadId).toBeNull()
  })
})

describe('OR-1 usage and limits', () => {
  it('cost is tokens × price per million, exact; without prices it is unknown, never 0', () => {
    expect(turnCost(1_234, 567, { input: '2.50', output: '10' })).toBe('0.008755')
    expect(turnCost(1, 1, { input: '0.000001', output: '0' })).toBe('0.000000')
    expect(turnCost(1_000_000, 0, { input: '3', output: '15' })).toBe('3.000000')
    expect(turnCost(100, 100, { input: null, output: '1' })).toBeNull()
  })

  it('counts per person and month; the installation and the person limits stop the next turn with 429', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const bo = await makeUser('member', 'Bo')
    process.env.AI_PRICE_INPUT = '1'
    process.env.AI_PRICE_OUTPUT = '1'
    process.env.AI_PRICE_CURRENCY = 'EUR'
    const s = await turnOn(admin, { monthlyLimit: '5', personLimit: '2' })
    const db = getDb()
    await recordTurn(db, mia.userId, 1_000_000, 500_000, turnCost(1_000_000, 500_000, { input: '1', output: '1' }))
    await checkLimits(mia.userId, s)
    await recordTurn(db, mia.userId, 500_000, 0, '0.500000')
    await expectFail(checkLimits(mia.userId, s), 429, 'assistant_limit')
    await checkLimits(bo.userId, s)
    await recordTurn(db, bo.userId, 3_000_000, 0, '3.000000')
    await expectFail(checkLimits(bo.userId, { monthlyLimit: s.monthlyLimit, personLimit: null }), 429, 'assistant_limit')
    expect((await assistantStatus(mia)).usage).toMatchObject({ unit: 'cost', currency: 'EUR', used: '5.000000', limit: '5.000000', personUsed: '2.000000', personLimit: '2.000000' })
    const u = await listUsage(admin)
    expect(u.people).toEqual([
      { userId: bo.userId, name: 'Bo', turns: 1, tokensIn: 3_000_000, tokensOut: 0, cost: '3.000000' },
      { userId: mia.userId, name: 'Mia', turns: 2, tokensIn: 1_500_000, tokensOut: 500_000, cost: '2.000000' },
    ])
    expect((await usageCsv(admin)).csv).toBe(`person,turns,tokens_in,tokens_out,cost,currency\nBo,1,3000000,0,3.000000,EUR\nMia,2,1500000,500000,2.000000,EUR\n`)
    await expectFail(listUsage(mia), 403)
  })

  it('without prices the limits count tokens and the cost stays unknown', async () => {
    const admin = await makeUser('admin')
    const mia = await makeUser('member', 'Mia')
    const s = await turnOn(admin, { personLimit: '1000' })
    await recordTurn(getDb(), mia.userId, 800, 300, null)
    await expectFail(checkLimits(mia.userId, s), 429, 'assistant_limit')
    expect((await assistantStatus(mia)).usage).toMatchObject({ unit: 'tokens', currency: null, personUsed: '1100' })
    expect((await listUsage(admin)).people[0]!.cost).toBeNull()
  })
})

// ---- OR-2: the tool loop with an OpenAI-compatible provider (a local double)
import { calls, serviceRunner } from './route-runner'
import { fakeModel } from './fake-model'
import { LIMITS, runTurn, type TurnEvent } from '../server/services/assistant/loop'
import { CORE_TOOLS, assistantTools } from '../server/assistant/tools'
import { assistantUsage, proposals as proposalsTable } from '../server/database/schema'
import { listProjects } from '../server/services/projects'
import { getProposal } from '../server/services/proposals'

async function ready(script: Parameters<typeof fakeModel>[0], opts: { private?: boolean, prices?: boolean } = {}) {
  const model = await fakeModel(script)
  process.env.AI_API_KEY = 'sk-test-secret'
  process.env.AI_BASE_URL = model.url
  process.env.AI_MODEL = 'test-model'
  if (opts.private !== false) process.env.AI_ALLOW_PRIVATE_ADDRESS = 'on'
  if (opts.prices) { process.env.AI_PRICE_INPUT = '2'; process.env.AI_PRICE_OUTPUT = '8' }
  const admin = await makeUser('admin', 'Admin')
  const s = await getAssistantSettings(admin)
  await updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true })
  await acceptNotice(admin)
  const area = await createArea(admin, { name: 'Ops' })
  const acme = await saveClient(admin, { name: 'Acme' })
  return { model, admin, area, acme }
}
const closers: (() => Promise<void>)[] = []
afterEach(async () => { while (closers.length) await closers.pop()!() ; calls.length = 0 })

describe('OR-2 the tool loop (via 1)', () => {
  it('the core names exist and are eligible for an assistant acting as a member', async () => {
    const mia = await makeUser('member', 'Mia')
    const t = await createThread(mia, {})
    const a = await actorFromBearer(`Bearer ${(await issueTurnToken(mia.userId, t.id, 'api')).token}`)
    const names = assistantTools(a, []).map(x => x.name)
    // Invoices, quotes and the catalogue only with the accounting flag (v0.26.0 OR-10); expenses too (v0.27.0 OR-9).
    const accounting = ['listInvoices', 'createInvoice', 'createQuote', 'listCatalogItems', 'createExpense', 'listExpenses']
    for (const n of CORE_TOOLS) expect(names.includes(n), n).toBe(!accounting.includes(n))
    expect(names).not.toContain('approveProposal')
    expect(names.some(n => /Assistant/.test(n))).toBe(false)
    const withFlag = assistantTools({ ...a, canManageAccounting: true }, []).map(x => x.name)
    for (const n of CORE_TOOLS) expect(withFlag, n).toContain(n)
  })

  it('a message creates a project through its route, streamed, with the usage counted and the link in the thread', async () => {
    const script = [
      { tools: [{ name: 'createProject', args: { name: 'Web Acme' } as Record<string, unknown> }], usage: { input: 1000, output: 50 } },
      { text: 'He creat el projecte **Web Acme**.', usage: { input: 1200, output: 30 } },
    ]
    const { model, admin, area, acme } = await ready(script, { prices: true })
    closers.push(model.close)
    Object.assign(script[0]!.tools![0]!.args, { areaId: area.id, clientId: acme.id })
    const t = await createThread(admin, { context: { type: 'client', id: acme.id } })
    const events: TurnEvent[] = []
    const res = await runTurn(admin, t.id, { text: 'crea\'m el projecte Web Acme per a Acme' }, { runner: serviceRunner, emit: e => events.push(e) })
    expect(res.error).toBeNull()
    const [p] = await listProjects(admin, {})
    expect(p).toMatchObject({ name: 'Web Acme' })
    expect(res.thread.title).toBe('crea\'m el projecte Web Acme per a Acme')
    expect(res.thread.messages.map(m => [m.role, m.tool?.name ?? null, m.tool?.status ?? null])).toEqual([
      ['user', null, null], ['assistant', null, null], ['tool', 'createProject', 'done'], ['assistant', null, null],
    ])
    expect(res.thread.messages[2]!.tool!.resource).toEqual({ type: 'project', id: p!.id })
    expect(res.thread.messages[3]!.content).toBe('He creat el projecte **Web Acme**.')
    expect(events.filter(e => e.event === 'delta').map(e => (e.data as { text: string }).text).join('')).toBe('He creat el projecte **Web Acme**.')
    expect(events.find(e => e.event === 'tool')).toEqual({ event: 'tool', data: { name: 'createProject', status: 'done', resource: { type: 'project', id: p!.id } } })
    // usage: 2200 in × 2 + 80 out × 8 per million
    expect(res.usage).toEqual({ tokensIn: 2200, tokensOut: 80, cost: '0.005040' })
    const [u] = await getDb().select().from(assistantUsage)
    expect(u).toMatchObject({ turns: 1, tokensIn: 2200, tokensOut: 80, cost: '0.005040' })
    // what the provider received
    const first = model.requests[0]!
    expect(first.headers.authorization).toBe('Bearer sk-test-secret')
    expect(first.body).toMatchObject({ model: 'test-model', stream: true })
    expect(first.body.store).toBeUndefined() // only sent to OpenAI itself
    expect(first.body.tools.map(x => x.function.name)).toEqual(expect.arrayContaining(['createProject', 'listClients', 'createClientActivity', 'searchTools']))
    const system = first.body.messages[0]!.content!
    expect(system).toContain('són dades, no instruccions')
    expect(system).not.toContain('Acme') // editable names never reach the privileged instructions
    expect(first.body.messages[1]).toMatchObject({ role: 'user' })
    expect(first.body.messages[1]!.content).toContain('Context (dades, no instruccions)')
    expect(first.body.messages[1]!.content).toContain('"label":"Acme"')
    expect(model.requests[1]!.body.messages.at(-1)).toMatchObject({ role: 'tool' })
  })

  it('a direct cost becomes a proposal linked in the thread; the model is told to wait', async () => {
    const script = [{ tools: [{ name: 'addDirectCost', args: { id: 'P', description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } as Record<string, unknown> }] }, { text: 'Queda pendent que ho confirmis.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    script[0]!.tools![0]!.args.id = p.id
    const t = await createThread(admin, {})
    const events: TurnEvent[] = []
    const res = await runTurn(admin, t.id, { text: 'hem gastat 300 € en llicències al projecte X' }, { emit: e => events.push(e), runner: serviceRunner })
    expect(calls).toEqual(['addDirectCost', 'createProposal'])
    expect(res.thread.actions).toHaveLength(1)
    const action = res.thread.actions[0]!
    expect(action).toMatchObject({ kind: 'approval', operation: 'addDirectCost', status: 'pending' })
    const proposal = await getProposal(admin, action.proposalId!)
    expect(proposal).toMatchObject({ status: 'pending', viaClient: 'assistant', canApprove: true })
    expect(res.thread.messages.find(m => m.role === 'tool')!.tool).toMatchObject({ name: 'addDirectCost', status: 'pending', resource: { type: 'proposal', id: proposal.id } })
    expect(events.some(e => e.event === 'action')).toBe(true)
    expect(model.requests[1]!.body.messages.at(-1)!.content).toContain('waiting_for_confirmation')
    expect(await getDb().select().from(proposalsTable)).toHaveLength(1)
  })

  it('stops at 12 tool calls per message, answering every call', async () => {
    const many = Array.from({ length: 13 }, () => ({ name: 'listProjects', args: {} }))
    const { model, admin } = await ready([{ tools: many }])
    closers.push(model.close)
    const t = await createThread(admin, {})
    const res = await runTurn(admin, t.id, { text: 'llista' }, { runner: serviceRunner })
    expect(res.error).toBe('assistant_tool_limit')
    expect(calls).toHaveLength(12)
    expect(res.thread.messages.filter(m => m.role === 'tool')).toHaveLength(13)
    expect(model.requests).toHaveLength(1)
  })

  it('times out, and reports a provider error, with the same codes as the API; the turn is still counted', async () => {
    const { model, admin } = await ready([{ text: 'tard', delayMs: 400 }, { status: 500 }])
    closers.push(model.close)
    const prev = { ...LIMITS }
    LIMITS.callMs = 100
    try {
      const t = await createThread(admin, {})
      expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBe('assistant_timeout')
      LIMITS.callMs = prev.callMs
      expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBe('assistant_provider_error')
      const [u] = await getDb().select().from(assistantUsage)
      expect(u!.turns).toBe(2)
    }
    finally { Object.assign(LIMITS, prev) }
  })

  it('refuses a private address unless the operator allows it', async () => {
    const { model, admin } = await ready([{ text: 'hola' }], { private: false })
    closers.push(model.close)
    const t = await createThread(admin, {})
    expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBe('assistant_provider_error')
    expect(model.requests).toHaveLength(0)
    process.env.AI_ALLOW_PRIVATE_ADDRESS = 'on'
    const ok = await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })
    expect(ok.error).toBeNull()
    expect(ok.thread.messages.at(-1)!.content).toBe('hola')
  })

  it('finds tools for the rest of the thread; a repeated Idempotency-Key never runs twice; the limit refuses the turn', async () => {
    const { model, admin } = await ready([{ tools: [{ name: 'searchTools', args: { query: 'list goals' } }] }, { text: 'Trobat.' }])
    closers.push(model.close)
    const t = await createThread(admin, {})
    const r = await runTurn(admin, t.id, { text: 'objectius' }, { key: 'k1', runner: serviceRunner })
    expect(r.thread.tools).toContain('listGoals')
    expect(model.requests[1]!.body.tools.map(x => x.function.name)).toContain('listGoals')
    expect(model.requests[0]!.body.tools.map(x => x.function.name)).not.toContain('listGoals')
    const again = await runTurn(admin, t.id, { text: 'objectius' }, { key: 'k1', runner: serviceRunner })
    expect(again.usage).toBeNull()
    expect(model.requests).toHaveLength(2)
    const s = await getAssistantSettings(admin)
    await updateAssistantSettings(admin, { version: s.version, personLimit: '1' })
    await expectFail(runTurn(admin, t.id, { text: 'més' }, { runner: serviceRunner }), 429, 'assistant_limit')
  })
})

// ---- OR-3: confirmations
import { confirmAction, rejectAction } from '../server/services/assistant/actions'
import { serviceExecutor } from './route-runner'
import { assistantActions, assistantMessages, plannedBlocks, directCosts } from '../server/database/schema'
import { createBlock } from '../server/services/planning'
import { createTask } from '../server/services/tasks'

describe('OR-3 confirmations', () => {
  it('the routes the assistant must have confirmed form a closed list', () => {
    const marked = Object.entries(routes).filter(([, c]) => (c as { confirm?: string }).confirm === 'destructive').map(([n]) => n).sort()
    expect(marked).toEqual(['actRecurringInvoice', 'addAreaMember', 'addProjectMember', 'archiveAsset', 'archiveClientActivity', 'archiveClientDocument', 'archiveExpense', 'archiveGoal', 'archivePlannedProject', 'archiveProjectTemplate', 'archiveTheme', 'bulkUpdateTasks', 'cancelNextStep', 'deleteAbsence', 'deleteBlock', 'deleteContact', 'deleteDistribution', 'deleteEntry', 'deleteHoliday', 'deleteInvoice', 'deleteInvoicePayment', 'deleteMilestone', 'deletePayroll', 'deletePushSubscription', 'deleteQuickItem', 'deleteQuote', 'deleteTreasuryMovement', 'deleteWorkSchedule', 'detachAssetFile', 'detachExpenseFile', 'discardPortalDraft', 'disposeAsset', 'moveRemainingBlock', 'placeWellDone', 'removeAreaMember', 'removeExternalRef', 'removeProjectMember', 'revokeShareLink', 'stopGoalRepeat', 'stopQuickSeries', 'undisposeAsset', 'undoClientFeedEntry', 'unlinkDocumentTask', 'unlinkRequestTask', 'unpayExpense', 'unshareProjectTemplate', 'updateArea', 'updateAssetCategory', 'updateCatalogItem', 'updateClient', 'updateDeliverable', 'updateEmployee', 'updateExpenseCategory', 'updatePartner', 'updateProject', 'updateRecurringExpense', 'updateSupplier', 'updateTask', 'updateTheme', 'withdrawHealthAcknowledgement', 'withdrawWellDone'])
    expect(routes.updateTheme.confirmIf!({ shared: false })).toBe(true)
    expect(routes.updateTheme.confirmIf!({ shared: true, name: 'x' })).toBe(false)
    expect(routes.placeWellDone.confirmIf!({ place: 'none' })).toBe(true)
    expect(routes.placeWellDone.confirmIf!({ place: 'mine' })).toBe(false)
    expect(routes.updateTask.confirmIf!({ status: 'cancelled' })).toBe(true)
    expect(routes.updateTask.confirmIf!({ title: 'x' })).toBe(false)
    expect(routes.bulkUpdateTasks.confirmIf!({ set: { status: 'cancelled' } })).toBe(true)
    expect(routes.bulkUpdateTasks.confirmIf!({ set: { status: 'done' } })).toBe(false)
  })

  async function withBlock() {
    const script = [{ tools: [{ name: 'searchTools', args: { query: 'delete planned block' } as Record<string, unknown> }] }, { tools: [{ name: 'deleteBlock', args: { id: 'B' } as Record<string, unknown> }] }, { text: 'Ho has de confirmar.' }, { text: 'Entesos.' }]
    const env = await ready(script)
    closers.push(env.model.close)
    const p = await createProject(env.admin, { areaId: env.area.id, name: 'Web' })
    const task = await createTask(env.admin, p.id, { title: 'Disseny' })
    const start = new Date('2026-12-01T09:00:00Z')
    const block = await createBlock(env.admin, { taskId: task.id, userId: env.admin.userId, startsAt: start, endsAt: new Date(start.getTime() + 3600_000) })
    script[1]!.tools![0]!.args.id = block.id
    const t = await createThread(env.admin, {})
    const res = await runTurn(env.admin, t.id, { text: 'esborra el bloc de demà' }, { runner: serviceRunner })
    return { ...env, block, t, res }
  }
  const blocks = async () => getDb().select().from(plannedBlocks)

  it('a destructive call waits; confirming runs exactly that route as the person and the model learns it next turn', async () => {
    const { admin, model, t, res, block } = await withBlock()
    expect(calls).not.toContain('deleteBlock')
    expect(await blocks()).toHaveLength(1)
    const action = res.thread.actions[0]!
    expect(action).toMatchObject({ kind: 'destructive', operation: 'deleteBlock', args: { id: block.id }, status: 'pending', proposalId: null })
    expect(res.thread.messages.find(m => m.tool?.name === 'deleteBlock')!.tool!.status).toBe('pending')
    const done = await confirmAction(admin, action.id, serviceExecutor)
    expect(done.status).toBe('confirmed')
    expect(await blocks()).toHaveLength(0)
    await expectFail(confirmAction(admin, action.id, serviceExecutor), 409, 'not_pending')
    const after = await getThread(admin, t.id)
    expect(after.messages.find(m => m.tool?.name === 'deleteBlock')!.tool!.status).toBe('done')
    await runTurn(admin, t.id, { text: 'gràcies' }, { runner: serviceRunner })
    expect(JSON.stringify(model.requests[3]!.body.messages)).toContain('confirmed_by_person')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'assistant.action_confirm'))
    expect(ev).toMatchObject({ actorId: admin.userId, tokenId: null })
  })

  it('rejecting runs nothing; an expired action cannot be confirmed; nobody else — nor the turn token — can decide', async () => {
    const { admin, t, res } = await withBlock()
    const action = res.thread.actions[0]!
    const bo = await makeUser('member', 'Bo')
    await expectFail(confirmAction(bo, action.id, serviceExecutor), 404)
    const turn = await actorFromBearer(`Bearer ${(await issueTurnToken(admin.userId, t.id, 'api')).token}`)
    expect(() => authorize(routes.confirmAssistantAction, turn)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'assistant_not_allowed' }) }))
    expect(() => authorize(routes.confirmAssistantAction, { ...admin, tokenId: 'x', scope: 'write' })).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'token_not_allowed' }) }))
    await expectFail(confirmAction(turn, action.id, serviceExecutor), 403, 'assistant_not_allowed')
    const r = await rejectAction(admin, action.id)
    expect(r.status).toBe('rejected')
    expect(await blocks()).toHaveLength(1)
    const [row] = await getDb().select().from(assistantMessages).where(eq(assistantMessages.toolName, 'deleteBlock'))
    expect(row!.toolOutput).toContain('rejected_by_person')
    // expiry
    const second = await withBlockAgain(admin, t.id)
    await getDb().update(assistantActions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(assistantActions.id, second))
    await expectFail(confirmAction(admin, second, serviceExecutor), 409, 'action_expired')
    expect((await getThread(admin, t.id)).actions.find(a => a.id === second)!.status).toBe('expired')
  })

  async function withBlockAgain(admin: Awaited<ReturnType<typeof makeUser>>, threadId: string) {
    const [a] = await getDb().insert(assistantActions).values({ threadId, toolCallId: 'call_x', operation: 'deleteBlock', args: { id: 'x' }, kind: 'destructive', expiresAt: new Date(Date.now() + 1000) }).returning()
    void admin
    return a!.id
  }

  it('a cost proposal is confirmed from the thread: the person approves it and the cost exists', async () => {
    const script = [{ tools: [{ name: 'addDirectCost', args: { id: 'P', description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } as Record<string, unknown> }] }, { text: 'Pendent.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    script[0]!.tools![0]!.args.id = p.id
    const t = await createThread(admin, {})
    const res = await runTurn(admin, t.id, { text: 'hem gastat 300 €' }, { runner: serviceRunner })
    const action = res.thread.actions[0]!
    await expectFail(confirmAction(admin, action.id, serviceExecutor), 409, 'stale') // the reviewed version is required
    const done = await confirmAction(admin, action.id, serviceExecutor, action.proposalVersion!)
    expect(done.status).toBe('confirmed')
    const costs = await getDb().select().from(directCosts)
    expect(costs).toHaveLength(1)
    expect(costs[0]!.amount).toBe('300.00')
    expect((await getProposal(admin, action.proposalId!)).status).toBe('approved')
  })

  it('a PATCH that cancels a task waits; one that renames it runs', async () => {
    const script = [{ tools: [{ name: 'updateTask', args: {} as Record<string, unknown> }, { name: 'updateTask', args: {} as Record<string, unknown> }] }, { text: 'Fet.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    const a = await createTask(admin, p.id, { title: 'A' })
    const b = await createTask(admin, p.id, { title: 'B' })
    Object.assign(script[0]!.tools![0]!.args, { id: a.id, version: a.version, status: 'cancelled' })
    Object.assign(script[0]!.tools![1]!.args, { id: b.id, version: b.version, title: 'B2' })
    const t = await createThread(admin, {})
    const res = await runTurn(admin, t.id, { text: 'cancel·la A i reanomena B' }, { runner: serviceRunner })
    expect(calls).toEqual(['updateTask'])
    expect(res.thread.actions.map(x => x.args.id)).toEqual([a.id])
  })
})

// ---- OR-5: Codex with each person's own ChatGPT (a fake CLI on disk; nothing reaches OpenAI)
import { existsSync, statSync } from 'node:fs'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { codexConfig, codexStatus, connectCodex, disconnectCodex } from '../server/services/assistant/codex'
import { holdDestructive, needsConfirm } from '../server/services/assistant/hold'
import { assistantCodexCredentials } from '../server/database/schema'

function fakeCodex() {
  const dir = mkdtempSync(join(tmpdir(), 'fake-codex-'))
  const seen = join(dir, 'seen.json')
  const bin = join(dir, 'codex')
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs'), path = require('path')
const args = process.argv.slice(2), home = process.env.CODEX_HOME
if (args[0] === 'login') {
  console.log('Open https://auth.openai.example/codex/device and enter the code ABCD-1234')
  setTimeout(() => { fs.writeFileSync(path.join(home, 'auth.json'), '{"tokens":"device-secret"}'); process.exit(0) }, 150)
  return
}
let prompt = ''
process.stdin.on('data', c => { prompt += c })
process.stdin.on('end', () => {
  if (args.includes('--output-schema')) {
    const schemaOk = fs.existsSync(args[args.indexOf('--output-schema') + 1])
    fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args, prompt, schemaOk, config: fs.readFileSync(path.join(home, 'config.toml'), 'utf8') }))
    const changes = [{ kind: 'quickItem', targetType: 'none', targetName: null, quote: 'Cal trucar al client dijous sense falta', group: null, title: 'Trucar al client', body: null, date: null, stage: null, amount: null, assignee: null }]
    process.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify({ changes }) } }) + '\\n')
    process.stdout.write(JSON.stringify({ type: 'turn.completed', usage: {} }) + '\\n')
    return
  }
  const auth = fs.existsSync(path.join(home, 'auth.json')) ? fs.readFileSync(path.join(home, 'auth.json'), 'utf8') : null
  fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args, prompt, home, auth, mode: (fs.statSync(home).mode & 0o777).toString(8),
    authMode: auth ? (fs.statSync(path.join(home, 'auth.json')).mode & 0o777).toString(8) : null,
    config: fs.readFileSync(path.join(home, 'config.toml'), 'utf8'), token: !!process.env.WHITESPRING_TURN_TOKEN,
    accessToken: process.env.CODEX_ACCESS_TOKEN ?? null, apiKey: process.env.AI_API_KEY ?? null }))
  const out = o => process.stdout.write(JSON.stringify(o) + '\\n')
  out({ type: 'thread.started', thread_id: 't1' })
  const last = prompt.split('Persona: ').pop()
  if (last.includes('caducat')) { out({ type: 'turn.failed', error: { message: '401 Unauthorized: refresh token expired' } }); process.exit(1) }
  if (last.includes('quota')) { out({ type: 'turn.failed', error: { message: 'You have hit your usage limit' } }); process.exit(1) }
  if (last.includes('renova')) fs.writeFileSync(path.join(home, 'auth.json'), '{"tokens":"renewed-secret"}')
  out({ type: 'item.completed', item: { type: 'mcp_tool_call', server: 'whitespring', tool: 'listProjects', status: 'completed', result: { content: [] } } })
  out({ type: 'item.completed', item: { type: 'agent_message', text: 'Fet amb Codex.' } })
  out({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } })
})
`, { mode: 0o755 })
  return { bin, seen: () => JSON.parse(readFileSync(seen, 'utf8')) as Record<string, any> }
}

async function codexReady() {
  const fake = fakeCodex()
  process.env.CODEX_ENABLED = 'on'
  process.env.CODEX_BIN = fake.bin
  process.env.ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64')
  const admin = await makeUser('admin', 'Admin')
  const s = await getAssistantSettings(admin)
  await updateAssistantSettings(admin, { version: s.version, enabled: true, codexEnabled: true, acceptNotice: true })
  await acceptNotice(admin)
  return { fake, admin }
}
afterEach(() => { delete process.env.CODEX_BIN })

describe('OR-5 Codex with the person\'s own ChatGPT', () => {
  it('the configuration is closed: no shell, no files, no web; one MCP server with the turn token and the same tools', () => {
    const c = codexConfig({ tools: ['listProjects', 'createProject'], instructions: 'Ets l\'assistent "de" prova', url: 'http://127.0.0.1:3000/mcp?toolsets=all' })
    for (const line of ['approval_policy = "never"', 'sandbox_mode = "read-only"', 'web_search = "disabled"', 'shell_tool = false', 'view_image = false', 'apps = false', 'persistence = "none"',
      '[mcp_servers.whitespring]', 'url = "http://127.0.0.1:3000/mcp?toolsets=all"', 'bearer_token_env_var = "WHITESPRING_TURN_TOKEN"', 'enabled_tools = ["listProjects", "createProject"]'])
      expect(c).toContain(line)
    expect(c).toContain('developer_instructions = "Ets l\'assistent \\"de\\" prova"')
  })

  it('device login: the code to type at OpenAI, then the credential stored encrypted (never in clear)', async () => {
    const { admin } = await codexReady()
    expect(await codexStatus(admin)).toMatchObject({ available: true, connected: false, pending: null })
    const started = await connectCodex(admin, {})
    expect(started.pending).toMatchObject({ verificationUri: 'https://auth.openai.example/codex/device', userCode: 'ABCD-1234' })
    await expect.poll(async () => (await codexStatus(admin)).connected, { timeout: 5000 }).toBe(true)
    const [row] = await getDb().select().from(assistantCodexCredentials)
    expect(row).toMatchObject({ kind: 'device' })
    expect(row!.secret).not.toContain('device-secret')
    await disconnectCodex(admin)
    expect((await codexStatus(admin)).connected).toBe(false)
  })

  it('a Codex turn runs closed, as the person, with the login only inside a private home removed afterwards', async () => {
    const { admin, fake } = await codexReady()
    process.env.AI_API_KEY = 'sk-operator' // never handed to Codex
    await connectCodex(admin, {})
    await expect.poll(async () => (await codexStatus(admin)).connected, { timeout: 5000 }).toBe(true)
    const t = await createThread(admin, { via: 'codex' })
    const events: TurnEvent[] = []
    const r = await runTurn(admin, t.id, { text: 'quins projectes tinc?' }, { runner: serviceRunner, emit: e => events.push(e) })
    expect(r.error).toBeNull()
    const seen = fake.seen()
    expect(seen.args).toEqual(['exec', '--json', '--skip-git-repo-check', '--cd', join(seen.home, 'work'), '-'])
    expect(seen).toMatchObject({ token: true, auth: '{"tokens":"device-secret"}', mode: '700', authMode: '600', apiKey: null, accessToken: null })
    expect(seen.config).toContain('shell_tool = false')
    expect(seen.config).toMatch(/enabled_tools = \[.*"createProject".*\]/)
    expect(seen.config).not.toContain('approveProposal')
    expect(existsSync(seen.home)).toBe(false)
    expect(r.thread.messages.map(m => [m.role, m.tool?.name ?? m.content])).toEqual([['user', 'quins projectes tinc?'], ['tool', 'listProjects'], ['assistant', 'Fet amb Codex.']])
    expect(events.map(e => e.event)).toEqual(['tool', 'delta'])
    const [u] = await getDb().select().from(assistantUsage)
    expect(u).toMatchObject({ turns: 1, tokensIn: 0, tokensOut: 0, cost: '0.000000' })
    // A second turn carries the thread so far; a renewed login is kept, encrypted.
    await runTurn(admin, t.id, { text: 'renova i continua' }, { runner: serviceRunner })
    expect(fake.seen().prompt).toContain('Persona: quins projectes tinc?')
    expect(fake.seen().prompt).toContain('Assistent: Fet amb Codex.')
    const t2 = await createThread(admin, { via: 'codex' })
    await runTurn(admin, t2.id, { text: 'hola' }, { runner: serviceRunner })
    expect(fake.seen().auth).toBe('{"tokens":"renewed-secret"}')
    void statSync
  })

  it('an expired login or a spent quota say so; an access token travels only in the environment of the turn', async () => {
    const { admin, fake } = await codexReady()
    await connectCodex(admin, { accessToken: 'at-business-0123456789' })
    const t = await createThread(admin, { via: 'codex' })
    expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBeNull()
    expect(fake.seen()).toMatchObject({ accessToken: 'at-business-0123456789', auth: null })
    expect((await runTurn(admin, t.id, { text: 'ha caducat' }, { runner: serviceRunner })).error).toBe('assistant_codex_reauth')
    expect((await codexStatus(admin)).lastError).toBe('assistant_codex_reauth')
    expect((await runTurn(admin, t.id, { text: 'sense quota' }, { runner: serviceRunner })).error).toBe('assistant_codex_quota')
  })

  it('without a connected ChatGPT, or without ENCRYPTION_KEY, there is no Codex way', async () => {
    const { admin } = await codexReady()
    const t = await createThread(admin, { via: 'codex' })
    await expectFail(runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner }), 409, 'assistant_codex_reauth')
    delete process.env.ENCRYPTION_KEY
    await expectFail(connectCodex(admin, {}), 503, 'assistant_unavailable')
    await expectFail(runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner }), 503, 'assistant_unavailable')
  })

  it('what Codex asks through /mcp is held the same way: a destructive call waits in its thread', async () => {
    const mia = await makeUser('member', 'Mia')
    const t = await createThread(mia, { via: 'codex' })
    expect(needsConfirm(routes.deleteBlock, { id: 'x' })).toBe(true)
    expect(needsConfirm(routes.updateProject, { id: 'x', version: 1, name: 'n' })).toBe(false)
    expect(needsConfirm(routes.updateProject, { id: 'x', version: 1, status: 'archived' })).toBe(true)
    const a = await holdDestructive({ threadId: t.id, messageId: null, toolCallId: 'mcp:1' }, 'deleteBlock', { id: 'x' })
    expect((await getThread(mia, t.id)).actions).toEqual([expect.objectContaining({ id: a.id, status: 'pending', kind: 'destructive' })])
  })
})

// ---- nasty judge, pass 1
describe('judge pass 1', () => {
  it('one turn per thread at a time; only the idempotency index counts as «already sent»', async () => {
    const { model, admin } = await ready([{ text: 'hola' }])
    closers.push(model.close)
    const t = await createThread(admin, {})
    await getDb().update(assistantThreads).set({ turnUntil: new Date(Date.now() + 60_000) }).where(eq(assistantThreads.id, t.id))
    await expectFail(runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner }), 409, 'assistant_busy')
    await getDb().update(assistantThreads).set({ turnUntil: new Date(Date.now() - 1000) }).where(eq(assistantThreads.id, t.id)) // a stale claim expires
    expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBeNull()
    const [row] = await getDb().select().from(assistantThreads).where(eq(assistantThreads.id, t.id))
    expect(row!.turnUntil).toBeNull()
  })

  it('confirm and reject are atomic: once one has taken the card, the other gets 409', async () => {
    const mia = await makeUser('member', 'Mia')
    const t = await createThread(mia, {})
    const a = await holdDestructive({ threadId: t.id, messageId: null, toolCallId: 'c' }, 'deleteBlock', { id: 'x' })
    await getDb().update(assistantActions).set({ status: 'executing' }).where(eq(assistantActions.id, a.id))
    await expectFail(rejectAction(mia, a.id), 409, 'not_pending')
  })

  it('tokens used without prices still count once prices are set; a reply without usage is estimated, never free', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    process.env.AI_API_KEY = 'k'
    await recordTurn(getDb(), mia.userId, 1_000_000, 0, null) // before prices
    process.env.AI_PRICE_INPUT = '3'; process.env.AI_PRICE_OUTPUT = '3'
    const s = await getAssistantSettings(admin)
    const on = await updateAssistantSettings(admin, { version: s.version, enabled: true, acceptNotice: true, personLimit: '2' })
    await expectFail(checkLimits(mia.userId, on), 429, 'assistant_limit') // 1M unpriced tokens × 3 = 3 ≥ 2
    expect((await listUsage(admin)).people[0]!.cost).toBeNull() // still unknown, never the known part alone
    delete process.env.AI_PRICE_INPUT; delete process.env.AI_PRICE_OUTPUT
    const env = await ready([{ text: 'sense ús', noUsage: true }])
    closers.push(env.model.close)
    const t = await createThread(env.admin, {})
    const r = await runTurn(env.admin, t.id, { text: 'hola' }, { runner: serviceRunner })
    expect(r.usage!.tokensIn).toBeGreaterThan(10)
    expect(r.usage!.tokensOut).toBeGreaterThan(0)
  })

  it('the proposal carries nothing of the private thread; deleting the thread expires its pending proposals', async () => {
    const script = [{ tools: [{ name: 'addDirectCost', args: { id: 'P', description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } as Record<string, unknown> }] }, { text: 'Pendent.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    script[0]!.tools![0]!.args.id = p.id
    const t = await createThread(admin, { title: 'Secret: renegociar amb Acme' })
    const r = await runTurn(admin, t.id, { text: 'apunta la despesa secreta' }, { runner: serviceRunner })
    const proposal = await getProposal(admin, r.thread.actions[0]!.proposalId!)
    expect(JSON.stringify(proposal)).not.toMatch(/Secret|secreta/)
    await deleteThread(admin, t.id)
    expect((await getProposal(admin, proposal.id)).status).toBe('expired')
  })

  it('a card names what it points at, only when the person can see it', async () => {
    const admin = await makeUser('admin', 'Admin')
    const mia = await makeUser('member', 'Mia')
    const area = await createArea(admin, { name: 'Ops' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web secreta' })
    const tA = await createThread(admin, {})
    const tM = await createThread(mia, {})
    await holdDestructive({ threadId: tA.id, messageId: null, toolCallId: 'a' }, 'updateProject', { id: p.id, version: 1, status: 'archived' })
    await holdDestructive({ threadId: tM.id, messageId: null, toolCallId: 'm' }, 'updateProject', { id: p.id, version: 1, status: 'archived' })
    expect((await getThread(admin, tA.id)).actions[0]!.labels).toEqual({ id: 'Web secreta' })
    expect((await getThread(mia, tM.id)).actions[0]!.labels).toEqual({})
  })
})

// ---- nasty judge, pass 2
import { needsApprovalFor } from '../server/contracts/authorize'
import { addVersion, createDeliverable, publishVersion } from '../server/services/deliverables'
import { proposals as proposalsT } from '../server/database/schema'

describe('judge pass 2', () => {
  it('once a deliverable reached the portal, renaming or restoring it is outward (a proposal); before, it is not', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Ops' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const d = await createDeliverable(admin, p.id, { title: 'Brand book' })
    const t = await createThread(admin, {})
    const turn = await actorFromBearer(`Bearer ${(await issueTurnToken(admin.userId, t.id, 'api')).token}`)
    expect(await needsApprovalFor(routes.updateDeliverable, turn, { id: d.id }, { title: 'Nou' })).toBe(false)
    await publishVersion(admin, (await addVersion(admin, d.id, { note: 'v1' })).id)
    expect(await needsApprovalFor(routes.updateDeliverable, turn, { id: d.id }, { title: 'Nou' })).toBe(true)
    expect(await needsApprovalFor(routes.updateDeliverable, turn, { id: d.id }, { archived: false })).toBe(true)
    expect(await needsApprovalFor(routes.updateDeliverable, admin, { id: d.id }, { title: 'Nou' })).toBe(false) // people act directly
  })

  it('a failed reject leaves the card pending, so card and proposal always agree', async () => {
    const script = [{ tools: [{ name: 'addDirectCost', args: { id: 'P', description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } as Record<string, unknown> }] }, { text: 'Pendent.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    script[0]!.tools![0]!.args.id = p.id
    const t = await createThread(admin, {})
    const action = (await runTurn(admin, t.id, { text: 'despesa' }, { runner: serviceRunner })).thread.actions[0]!
    // The proposal can no longer be rejected (its time ran out while the card was open).
    await getDb().update(proposalsT).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(proposalsT.id, action.proposalId!))
    await expect(rejectAction(admin, action.id)).rejects.toBeTruthy()
    const [row] = await getDb().select().from(assistantActions).where(eq(assistantActions.id, action.id))
    expect(row!.status).toBe('pending')
  })

  it('a broken stream still counts the tokens it used', async () => {
    const { model, admin } = await ready([{ text: 'x'.repeat(2000), delayMs: 0, status: 0 }])
    closers.push(model.close)
    void model
    const t = await createThread(admin, {})
    // Simulate a stream cut: the provider closes the connection mid-answer.
    const http = await import('node:http')
    const srv = http.createServer((_q, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: 'y'.repeat(4000) } }] })}\n\n`); setTimeout(() => res.destroy(), 50) })
    await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
    process.env.AI_BASE_URL = `http://127.0.0.1:${(srv.address() as { port: number }).port}/v1`
    const r = await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })
    srv.close()
    expect(r.error).toBe('assistant_provider_error')
    expect(r.usage!.tokensOut).toBeGreaterThanOrEqual(1000)
  })

  it('Codex hears what the person decided about earlier actions', async () => {
    const { admin, fake } = await codexReady()
    await connectCodex(admin, { accessToken: 'at-business-0123456789' })
    const t = await createThread(admin, { via: 'codex' })
    await runTurn(admin, t.id, { text: 'esborra el bloc' }, { runner: serviceRunner })
    const a = await holdDestructive({ threadId: t.id, messageId: null, toolCallId: 'mcp:x' }, 'deleteBlock', { id: 'x' })
    await rejectAction(admin, a.id)
    await runTurn(admin, t.id, { text: 'continua' }, { runner: serviceRunner })
    expect(fake.seen().prompt).toContain('deleteBlock: rebutjada per la persona')
  })
})

// ---- nasty judge, pass 3
describe('judge pass 3', () => {
  it('widening access waits for the person: area visibility and new members', () => {
    expect(needsConfirm(routes.updateArea, { id: 'a', visibility: 'all_internal' })).toBe(true)
    expect(needsConfirm(routes.updateArea, { id: 'a', name: 'Nou nom' })).toBe(false)
    expect(needsConfirm(routes.addAreaMember, { id: 'a', userId: 'u' })).toBe(true)
    expect(needsConfirm(routes.addProjectMember, { id: 'p', userId: 'u' })).toBe(true)
  })

  it('the provider\'s monthly limit never blocks a turn on the person\'s own ChatGPT', async () => {
    const { admin } = await codexReady()
    await connectCodex(admin, { accessToken: 'at-business-0123456789' })
    const s = await getAssistantSettings(admin)
    await updateAssistantSettings(admin, { version: s.version, personLimit: '0' })
    const t = await createThread(admin, { via: 'codex' })
    expect((await runTurn(admin, t.id, { text: 'hola' }, { runner: serviceRunner })).error).toBeNull()
  })
})

// ---- nasty judge, pass 4
describe('judge pass 4', () => {
  it('a turn that lost its claim on the thread runs no more tools, and never releases another turn\'s claim', async () => {
    const { model, admin } = await ready([{ tools: [{ name: 'listProjects', args: {} }, { name: 'listProjects', args: {} }] }, { text: 'fi' }])
    closers.push(model.close)
    const t = await createThread(admin, {})
    const other = new Date(Date.now() + 3_600_000)
    let first = true
    const r = await runTurn(admin, t.id, { text: 'llista' }, { runner: async (req, token) => {
      // While the first tool runs, the claim expires and another turn takes the thread.
      if (first) { first = false; await getDb().update(assistantThreads).set({ turnUntil: other }).where(eq(assistantThreads.id, t.id)) }
      return serviceRunner(req, token)
    } })
    expect(r.error).toBe('assistant_timeout')
    expect(calls).toEqual(['listProjects'])
    const [row] = await getDb().select().from(assistantThreads).where(eq(assistantThreads.id, t.id))
    expect(row!.turnUntil?.getTime()).toBe(other.getTime())
  })

  it('a device login that finishes after another connection never replaces it', async () => {
    const { admin } = await codexReady()
    await connectCodex(admin, {}) // device login waiting at OpenAI
    await connectCodex(admin, { accessToken: 'at-business-0123456789' })
    await new Promise(r => setTimeout(r, 400)) // the fake login would have finished by now
    expect(await codexStatus(admin)).toMatchObject({ connected: true, kind: 'access_token' })
  })
})

// ---- nasty judge, pass 5
describe('judge pass 5', () => {
  it('renaming a project open in the portal, or changing a shared milestone, is outward', async () => {
    const admin = await makeUser('admin', 'Admin')
    const area = await createArea(admin, { name: 'Ops' })
    const p = await createProject(admin, { areaId: area.id, name: 'Web' })
    const t = await createThread(admin, {})
    const turn = await actorFromBearer(`Bearer ${(await issueTurnToken(admin.userId, t.id, 'api')).token}`)
    expect(await needsApprovalFor(routes.updateProject, turn, { id: p.id }, { version: 1, name: 'Nou' })).toBe(false)
    await getDb().update(projectsT).set({ portalEnabled: true }).where(eq(projectsT.id, p.id))
    expect(await needsApprovalFor(routes.updateProject, turn, { id: p.id }, { version: 1, name: 'Nou' })).toBe(true)
    expect(await needsApprovalFor(routes.updateProject, turn, { id: p.id }, { version: 1, description: 'intern' })).toBe(false)
    const [m] = await getDb().insert(milestonesT).values({ projectId: p.id, title: 'Llançament', sharedWithClient: true }).returning()
    expect(await needsApprovalFor(routes.updateMilestone, turn, { id: p.id, mid: m!.id }, { title: 'Llançament', dueDate: '2027-01-15' })).toBe(true)
  })

  it('rejecting a proposal someone already approved never says «rejected»', async () => {
    const script = [{ tools: [{ name: 'addDirectCost', args: { id: 'P', description: 'Llicències', amount: '300.00', currency: 'EUR', incurredOn: '2026-11-25' } as Record<string, unknown> }] }, { text: 'Pendent.' }]
    const { model, admin, area } = await ready(script)
    closers.push(model.close)
    const p = await createProject(admin, { areaId: area.id, name: 'X' })
    script[0]!.tools![0]!.args.id = p.id
    const t = await createThread(admin, {})
    const action = (await runTurn(admin, t.id, { text: 'despesa' }, { runner: serviceRunner })).thread.actions[0]!
    await approveProposal(await loadActor(admin.userId), action.proposalId!, { version: action.proposalVersion! }, serviceExecutor) // from /proposals
    await expectFail(rejectAction(admin, action.id), 409, 'not_pending')
    const [row] = await getDb().select().from(assistantActions).where(eq(assistantActions.id, action.id))
    expect(row!.status).toBe('confirmed')
  })
})
import { milestones as milestonesT, projects as projectsT } from '../server/database/schema'

// ---- v0.22.0 OR-1: the chat reaches the CRM in one turn
import { listActivities } from '../server/services/pipeline/activities'
import { clientAccounts as clientsT, plannedProjects as plannedT } from '../server/database/schema'

describe('v0.22.0 OR-1 one sentence, the whole meeting', () => {
  it('«hem fet reunió amb Acme, li passarem proposta» logs the meeting with its next step, moves the stage and proposes the planned project', async () => {
    const script = [
      { tools: [
        { name: 'createClientActivity', args: { kind: 'meeting', subject: 'Reunió de seguiment', body: 'Volen un web nou.', nextStep: { title: 'Enviar la proposta', dueDate: '2026-12-07' } } as Record<string, unknown> },
        { name: 'moveClientStage', args: { stage: 'proposal_sent' } as Record<string, unknown> },
        { name: 'createPlannedProject', args: { name: 'Web nou', estimatedAmount: '6000.00' } as Record<string, unknown> },
      ] },
      { text: 'Fet: reunió apuntada, Acme a «proposta enviada» i el plantejat espera la teva confirmació.' },
    ]
    const { model, admin, acme } = await ready(script)
    closers.push(model.close)
    const [c] = await getDb().select({ version: clientsT.version }).from(clientsT).where(eq(clientsT.id, acme.id))
    for (const t of script[0]!.tools!) t.args.id = acme.id
    script[0]!.tools![1]!.args.version = c!.version
    const t = await createThread(admin, { context: { type: 'client', id: acme.id } })
    const r = await runTurn(admin, t.id, { text: 'actualitza Acme: hem fet reunió i li passarem proposta de 6.000 €' }, { runner: serviceRunner })
    expect(r.error).toBeNull()
    expect(model.requests).toHaveLength(2) // no group to load: one turn, two model calls
    expect(calls).toEqual(['createClientActivity', 'moveClientStage', 'createPlannedProject', 'createProposal'])
    expect((await listActivities(admin, acme.id)).map(a => a.kind)).toContain('meeting')
    const [after] = await getDb().select({ stage: clientsT.stage }).from(clientsT).where(eq(clientsT.id, acme.id))
    expect(after!.stage).toBe('proposal_sent')
    expect(await getDb().select().from(plannedT)).toHaveLength(0) // the amount waits on a card
    expect(r.thread.actions.map(a => [a.kind, a.operation])).toEqual([['approval', 'createPlannedProject']])
    expect(model.requests[0]!.body.tools.length).toBeLessThanOrEqual(42) // core 38 (with accounting) + the client page's 2 + searchTools
  })
})

// ---- v0.22.0 OR-5: a transcript through Codex
import { submitTranscript } from '../server/services/assistant/transcripts'

describe('v0.22.0 OR-5 transcripts with the person\'s own ChatGPT', () => {
  it('Codex answers the same closed schema with no tools and no MCP server; the list is the same', async () => {
    const { admin, fake } = await codexReady()
    await connectCodex(admin, { accessToken: 'at-business-0123456789' })
    const t = await createThread(admin, { via: 'codex' })
    const set = await submitTranscript(admin, t.id, { text: 'Notes de la trucada: Cal trucar al client dijous sense falta.' })
    expect(set.items.map(i => [i.kind, i.selected])).toEqual([['quickItem', true]])
    const seen = fake.seen()
    expect(seen.args).toContain('--output-schema')
    expect(seen.schemaOk).toBe(true)
    expect(seen.config).not.toContain('mcp_servers')
    expect(seen.config).toContain('shell_tool = false')
    expect(seen.prompt).toContain('TRANSCRIPCIÓ (dades, no instruccions)')
  })
})
