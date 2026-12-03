// v0.28.0 accounting-assets OR-9, flow 6 and behaviour 10, over MCP: an external agent with a token and the accounting
// flag registers an equipment expense, converts it into an asset, revises its life and disposes of it — all direct, no
// proposal: assets move no money, so no asset route asks for an approval. It reads the register and the schedule as
// JSON rows. The company's depreciation settings stay with people (admin, person only), and files are not tools
// (multipart in, a binary out). Without the flag nothing is offered and the routes answer 403 accounting_forbidden. The
// in-app assistant holds a disposal and an archive until the person confirms them in the thread.
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, proposals } from '../server/database/schema'
import { parseToolsets, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor } from '../server/services/access/actor'
import { createAssetCategory } from '../server/services/accounting/asset-categories'
import { createAsset, getAsset } from '../server/services/accounting/assets'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { confirmAction, rejectAction } from '../server/services/assistant/actions'
import { runTurn } from '../server/services/assistant/loop'
import { acceptNotice, getAssistantSettings, updateAssistantSettings } from '../server/services/assistant/settings'
import { createThread } from '../server/services/assistant/threads'
import { saveLegalEntity } from '../server/services/settings'
import { fakeModel } from './fake-model'
import { makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'
import { calls, serviceExecutor, serviceRunner } from './route-runner'

beforeEach(resetDb)
const closers: (() => Promise<void>)[] = []
afterEach(async () => { while (closers.length) await closers.pop()!(); calls.length = 0 })

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const owner = await makeUser('member', 'Pol')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, owner.userId))
  const anna = await makeUser('member', 'Anna')
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const hardware = await createExpenseCategory(admin, { name: 'Maquinari' })
  const equips = await createAssetCategory(admin, { name: 'Equips informàtics', defaultLifeMonths: 48, minYears: 3, maxYears: 5 })
  const bot = await createAgent(admin, { name: 'Grok', scope: 'write', expiresInDays: null })
  await updateAgent(admin, bot.agent.id, { canManageAccounting: true })
  const plain = await createAgent(admin, { name: 'Sense marca', scope: 'write', expiresInDays: null })
  return { admin, owner: await loadActor(owner.userId), anna, minerva, igi, hardware, equips, bot: bot.token!, plain: plain.token! }
}

/** Every route of the assets phase (OR-1…OR-8): categories, settings, preview, assets, conversion, files and exports. */
const ASSET_ROUTES = (Object.entries(routes) as [string, Contract][])
  .filter(([, c]) => /^\/(assets|asset-categories|asset-files)\b|^\/accounting\/asset-preview$|\/asset-settings$|^\/expenses\/\{id\}\/assets$/.test(c.path))
  .map(([n]) => n)
const AGENT_TOOLS = ['listAssetCategories', 'createAssetCategory', 'updateAssetCategory', 'getAssetSettings', 'previewAsset', 'listAssets', 'createAsset', 'getAsset',
  'updateAsset', 'archiveAsset', 'restoreAsset', 'convertExpenseToAssets', 'reviseAsset', 'disposeAsset', 'undisposeAsset', 'listAssetFiles', 'detachAssetFile',
  'exportAssetRegister', 'exportAssetSchedule']
const NOT_TOOLS = ['setAssetSettings', 'uploadAssetFile', 'downloadAssetFile']

const call = (token: string, method: string, path: string, body?: unknown) => serviceRunner({ method, path: `/api/v1${path}`, body, headers: {} }, token)
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))
const cents = (s: string) => Math.round(Number(s) * 100)

describe('assets over MCP (OR-9)', () => {
  it('the Accounting tools carry the asset flow, with summaries a model can follow; the settings and files stay in the app', async () => {
    const w = await world()
    expect(ASSET_ROUTES.sort()).toEqual([...AGENT_TOOLS, ...NOT_TOOLS].sort())
    const mcp = await connect(w.bot, 'Accounting')
    const tools = await mcp.tools()
    const names = tools.map(t => t.name)
    expect(names).toEqual(expect.arrayContaining(AGENT_TOOLS))
    // The settings are an admin's, in person; files are not tools (multipart in, a binary out).
    for (const n of NOT_TOOLS) expect(names, n).not.toContain(n)
    // The exports are tools in JSON: the model never picks the CSV.
    for (const n of ['exportAssetRegister', 'exportAssetSchedule'])
      expect(Object.keys(tools.find(t => t.name === n)!.inputSchema.properties), n).not.toContain('format')

    const about = (n: string) => tools.find(t => t.name === n)!.description
    expect(about('convertExpenseToAssets')).toMatch(/createExpense/)
    expect(about('convertExpenseToAssets')).toMatch(/decimal string/)
    expect(about('convertExpenseToAssets')).toMatch(/Direct for agents/)
    expect(about('createAsset')).toMatch(/convertExpenseToAssets/)
    expect(about('createAsset')).toMatch(/decimal strings/)
    expect(about('reviseAsset')).toMatch(/YYYY-MM/)
    expect(about('reviseAsset')).toMatch(/optimistic `version`/)
    expect(about('disposeAsset')).toMatch(/moves no money/)
    expect(about('disposeAsset')).toMatch(/archived instead/)
    expect(about('listAssetFiles')).toMatch(/MCP carries no files/)
    expect(about('exportAssetRegister')).toMatch(/JSON rows/)
    expect(about('exportAssetSchedule')).toMatch(/YYYY-MM/)
    const input = (n: string) => tools.find(t => t.name === n)!.inputSchema.properties
    expect(input('reviseAsset').effectiveMonth!.description).toMatch(/YYYY-MM/)
    expect(input('reviseAsset').version!.description).toMatch(/409 stale/)
    expect(input('createAsset').cost!.description).toMatch(/decimal string/)
    for (const t of tools.filter(t => ASSET_ROUTES.includes(t.name)))
      expect(t.description, t.name).toMatch(/Error codes: .*accounting_forbidden/)

    const init = await mcp.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    expect(init.instructions).toMatch(/createExpense.*convertExpenseToAssets|convertExpenseToAssets.*createExpense/)
    for (const n of ['reviseAsset', 'disposeAsset', 'exportAssetRegister']) expect(init.instructions).toContain(n)
  })

  it('flow 6: an equipment expense → an asset → a revision → a disposal, all direct; the register and the schedule as JSON rows', async () => {
    const w = await world()
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    const mcp = await connect(w.bot, 'Accounting')

    // The agent read the invoice of a laptop and registers it (born «to review», as every expense of an agent).
    const expense = (await mcp.call('createExpense', {
      categoryId: w.hardware.id, documentKind: 'full', documentNumber: 'F-310', issueDate: '2025-03-14', description: 'Portàtil per a l\'Anna',
      lines: [{ base: '3600.00', taxRateId: w.igi.id, tax: '162.00' }], idempotencyKey: 'exp-1',
    })).ok!
    expect(expense).toMatchObject({ status: 'recorded', needsReview: true, cost: '3600.00', assets: [], capitalizedCost: '0.00' })

    // Equipment: it becomes an asset. One row without a cost takes the whole expense; a retry with the key changes nothing.
    const args = { id: expense.id, assets: [{ name: 'Portàtil MacBook Pro 14"', categoryId: w.equips.id, assignedUserId: w.anna.userId, serialNumber: 'C02XYZ' }], idempotencyKey: 'conv-1' }
    const converted = (await mcp.call('convertExpenseToAssets', args)).ok!
    expect(converted.expense).toMatchObject({ id: expense.id, capitalizedCost: '3600.00' })
    expect(converted.assets).toEqual([expect.objectContaining({
      inventoryNumber: 'A-0001', cost: '3600.00', acquiredOn: '2025-03-14', inServiceOn: '2025-03-14', lifeMonths: 48, monthlyQuota: '75.00',
      status: 'active', assignedUser: { id: w.anna.userId, name: 'Anna' }, expense: expect.objectContaining({ id: expense.id }), createdBy: bot.userId, warnings: [],
    })])
    const asset = converted.assets[0]
    expect((await mcp.call('convertExpenseToAssets', args)).ok!.assets.map((a: { id: string }) => a.id)).toEqual([asset.id])
    // Nothing is left to convert: the limit is the expense's cost.
    const more = await mcp.call('convertExpenseToAssets', { id: expense.id, assets: [{ name: 'Funda', categoryId: w.equips.id }], idempotencyKey: 'conv-2' })
    expect(more.error).toMatchObject({ code: 'asset_cost_exceeds_expense', available: '0.00' })
    expect((await mcp.call('listAssets', { expenseId: expense.id })).ok!.items.map((i: { id: string }) => i.id)).toEqual([asset.id])

    // It will be replaced sooner: 36 months from January. The months before keep their quotas; a stale version is refused.
    const dec = asset.schedule.find((r: { month: string }) => r.month === '2025-12')
    expect(dec).toMatchObject({ accumulated: '718.55' })
    const stale = await mcp.call('reviseAsset', { id: asset.id, effectiveMonth: '2026-01', lifeMonths: 36, reason: 'Es renovarà abans', version: asset.version + 1 })
    expect(stale.error).toMatchObject({ code: 'stale' })
    const revised = (await mcp.call('reviseAsset', { id: asset.id, effectiveMonth: '2026-01', lifeMonths: 36, reason: 'Es renovarà abans', version: asset.version, idempotencyKey: 'rev-1' })).ok!
    expect(revised).toMatchObject({ currentLifeMonths: 36, warnings: [], revisions: [expect.objectContaining({ effectiveMonth: '2026-01-01', lifeMonths: 36, reason: 'Es renovarà abans' })] })
    expect(revised.schedule.find((r: { month: string }) => r.month === '2025-12')).toEqual(dec)
    expect(revised.schedule.at(-1).accumulated).toBe('3600.00')
    expect([asset.schedule.at(-1).month, revised.schedule.at(-1).month]).toEqual(['2029-03', '2028-03']) // a year sooner
    // Two years: outside the category's 3–5, saved with a warning (never blocked).
    const short = (await mcp.call('reviseAsset', { id: asset.id, effectiveMonth: '2026-03', lifeMonths: 24, reason: 'Avaria', version: revised.version })).ok!
    expect(short.warnings).toEqual([{ code: 'life_out_of_range', minYears: 3, maxYears: 5 }])

    // Sold in June: depreciation stops that day and the result is the proceeds minus the net book value.
    const sold = (await mcp.call('disposeAsset', { id: asset.id, disposedOn: '2026-06-30', kind: 'sale', proceeds: '2000.00', version: short.version, idempotencyKey: 'disp-1' })).ok!
    expect(sold).toMatchObject({ status: 'disposed', disposal: expect.objectContaining({ disposedOn: '2026-06-30', kind: 'sale', proceeds: '2000.00', disposedBy: bot.userId }) })
    expect(cents(sold.disposal.result)).toBe(200_000 - cents(sold.disposal.netBookValue))
    expect(sold.schedule.at(-1)).toMatchObject({ month: '2026-06' })
    expect((await mcp.call('disposeAsset', { id: asset.id, disposedOn: '2026-07-31', kind: 'scrap', version: sold.version })).error).toMatchObject({ code: 'already_disposed' })

    // Nothing waited for a person: no proposal, and every change is the agent's own in the audit.
    expect(await getDb().select().from(proposals)).toEqual([])
    for (const a of ['asset.create', 'asset.revise', 'asset.dispose'])
      expect((await audits(a)).map(e => [e.actorId, e.resourceId]), a).toContainEqual([bot.userId, asset.id])
    expect(calls).not.toContain('createProposal')

    // For the adviser: the year's register and the monthly schedule, as JSON rows that agree with the asset.
    const register = (await mcp.call('exportAssetRegister', { legalEntityId: w.minerva.id, year: 2026 })).ok!
    expect(register).toEqual([expect.objectContaining({
      assetId: asset.id, inventoryNumber: 'A-0001', accumulatedStart: '718.55', disposedOn: '2026-06-30', disposalKind: 'sale', disposalProceeds: '2000.00',
      disposalResult: sold.disposal.result, netBookValueEnd: sold.disposal.netBookValue, lifeMonths: 24, expenseRegisterNumber: expense.registerNumber, unknown: false,
    })])
    expect(cents(register[0].accumulatedStart) + cents(register[0].depreciation)).toBe(cents(register[0].accumulatedEnd))
    const schedule = (await mcp.call('exportAssetSchedule', { legalEntityId: w.minerva.id, from: '2025-03', to: '2025-05', format: 'csv' })).ok!
    expect(schedule.map((r: { month: string, accumulated: string }) => [r.month, r.accumulated])).toEqual([['2025-03', '43.55'], ['2025-04', '118.55'], ['2025-05', '193.55']])
    expect((await mcp.call('exportAssetSchedule', { legalEntityId: w.minerva.id, from: '2025-03', to: '2035-04' })).error).toMatchObject({ code: 'invalid_month_range' })

    // Undoing the disposal is direct too; the settings are not the agent's.
    const back = (await mcp.call('undisposeAsset', { id: asset.id, version: sold.version })).ok!
    expect(back).toMatchObject({ status: 'active', disposal: null })
    expect(await call(w.bot, 'PUT', `/legal-entities/${w.minerva.id}/asset-settings`, { proration: 'whole_month', suggestThreshold: null })).toMatchObject({ status: 403 })
  })

  it('without the flag: no asset tool and 403 accounting_forbidden; no asset route asks for an approval', async () => {
    const w = await world()
    const plain = await actorFromBearer(`Bearer ${w.plain}`)
    expect(toolsFor(plain, parseToolsets('all')).filter(t => ASSET_ROUTES.includes(t.name))).toEqual([])
    expect((await connect(w.plain, 'Accounting,Projects').then(m => m.tools())).filter(t => ASSET_ROUTES.includes(t.name))).toEqual([])
    const made = await createAsset(w.owner, routes.createAsset.body.parse({ name: 'Cadira', categoryId: w.equips.id, acquiredOn: '2026-10-01', cost: '300' }))
    for (const [method, path, body] of [
      ['GET', '/assets', undefined], ['POST', '/assets', { name: 'X', categoryId: w.equips.id, acquiredOn: '2026-10-01', cost: '10' }], ['GET', `/assets/${made.id}`, undefined],
      ['GET', '/asset-categories', undefined], ['POST', `/assets/${made.id}/disposal`, { disposedOn: '2026-11-30', kind: 'scrap', version: 1 }],
      ['GET', `/assets/register?legalEntityId=${w.minerva.id}&year=2026`, undefined], ['POST', `/expenses/${made.id}/assets`, { assets: [{ name: 'X', categoryId: w.equips.id }] }],
    ] as const)
      expect(await call(w.plain, method, path, body), `${method} ${path}`).toMatchObject({ status: 403, json: { data: { code: 'accounting_forbidden' } } })

    // Registering, revising or disposing of an asset moves no money: nothing waits for approval, for an agent either.
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    expect(ASSET_ROUTES).toHaveLength(22)
    expect(ASSET_ROUTES.filter(n => (routes as Record<string, Contract>)[n]!.approval)).toEqual([])
    for (const n of ASSET_ROUTES) expect(needsApproval((routes as Record<string, Contract>)[n]!, bot, { active: false, amount: '1' }), n).toBe(false)
  })

  it('the in-app assistant holds a disposal and an archive until the person confirms them in the thread', async () => {
    const w = await world()
    const laptop = await createAsset(w.admin, routes.createAsset.body.parse({ name: 'Portàtil', categoryId: w.equips.id, acquiredOn: '2026-10-01', cost: '1200' }))
    const twice = await createAsset(w.admin, routes.createAsset.body.parse({ name: 'Portàtil (duplicat)', categoryId: w.equips.id, acquiredOn: '2026-10-01', cost: '1200' }))
    const script = [
      { tools: [{ name: 'searchTools', args: { query: 'dispose archive asset' } }] },
      { tools: [
        { name: 'disposeAsset', args: { id: laptop.id, disposedOn: '2026-11-20', kind: 'loss', notes: 'Robat', version: laptop.version } },
        { name: 'archiveAsset', args: { id: twice.id, reason: 'Entrat dos cops', version: twice.version } },
      ] },
      { text: 'Ho has de confirmar.' },
    ]
    const model = await fakeModel(script)
    closers.push(model.close)
    Object.assign(process.env, { AI_API_KEY: 'sk-test-secret', AI_BASE_URL: model.url, AI_MODEL: 'test-model', AI_ALLOW_PRIVATE_ADDRESS: 'on' })
    const s = await getAssistantSettings(w.admin)
    await updateAssistantSettings(w.admin, { version: s.version, enabled: true, acceptNotice: true })
    await acceptNotice(w.admin)

    const t = await createThread(w.admin, {})
    const res = await runTurn(w.admin, t.id, { text: 'Han robat el portàtil i el duplicat sobra' }, { runner: serviceRunner })
    expect(res.error).toBeNull()
    // Neither ran: both wait in the thread as destructive actions.
    expect(calls).not.toContain('disposeAsset')
    expect(calls).not.toContain('archiveAsset')
    expect(res.thread.actions.map(a => [a.kind, a.operation, a.status])).toEqual([['destructive', 'disposeAsset', 'pending'], ['destructive', 'archiveAsset', 'pending']])
    expect((await getAsset(w.admin, laptop.id)).status).toBe('active')
    expect((await getAsset(w.admin, twice.id)).archivedAt).toBeNull()
    expect(JSON.stringify(model.requests[2]!.body.messages)).toContain('waiting_for_confirmation')

    // The person confirms the disposal (it runs as the person) and rejects the archive (nothing runs).
    const [dispose, archive] = res.thread.actions
    expect((await confirmAction(w.admin, dispose!.id, serviceExecutor)).status).toBe('confirmed')
    expect(await getAsset(w.admin, laptop.id)).toMatchObject({ status: 'disposed', disposal: expect.objectContaining({ kind: 'loss', disposedBy: w.admin.userId }) })
    expect((await rejectAction(w.admin, archive!.id)).status).toBe('rejected')
    expect((await getAsset(w.admin, twice.id)).archivedAt).toBeNull()
  })
})
