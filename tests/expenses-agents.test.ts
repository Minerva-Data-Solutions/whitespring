// v0.27.0 accounting-expenses OR-9, flow 1 and behaviour 9, over MCP: an external agent with a token and the accounting
// flag reads a ticket itself (no OCR here), creates the supplier and the expense (born «to review»), asks for a one-time
// upload link for the person's photo, the link takes one file over the public /u/ route, and a person marks the expense
// reviewed. Reviewing and closing the period stay with people; without the flag nothing is offered and the routes answer
// 403 accounting_forbidden; registering moves no money, so no expense route asks for an approval. The in-app assistant
// acts as its person: what it registers is not «to review», and it cannot review either.
import { eq } from 'drizzle-orm'
import { createApp, createRouter, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, needsApproval } from '../server/contracts/authorize'
import { routes, type Contract } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships } from '../server/database/schema'
import { parseToolsets, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor } from '../server/services/access/actor'
import { issueTurnToken } from '../server/services/access/tokens'
import { createExpenseCategory } from '../server/services/accounting/expense-categories'
import { listExpenseFiles } from '../server/services/accounting/expense-files'
import { archiveExpense, createExpense, listExpenses, reviewExpense } from '../server/services/accounting/expenses'
import { setExpensesPeriod } from '../server/services/accounting/expenses-period'
import { createWithholdingType } from '../server/services/accounting/withholdings'
import { createTaxRate } from '../server/services/accounting/taxes'
import { receiveUpload, serveUploadPage } from '../server/services/accounting/upload-links'
import { createAgent, updateAgent } from '../server/services/agents'
import { createThread } from '../server/services/assistant/threads'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'
import { serviceRunner } from './route-runner'

beforeEach(resetDb)

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const owner = await makeUser('member', 'Pol')
  await getDb().update(internalMemberships).set({ canManageAccounting: true }).where(eq(internalMemberships.userId, owner.userId))
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD' })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const attentions = await createExpenseCategory(admin, { name: 'Atencions a clients', kind: 'entertainment', taxDeductiblePercent: '0' })
  const bot = await createAgent(admin, { name: 'Grok', scope: 'write', expiresInDays: null })
  await updateAgent(admin, bot.agent.id, { canManageAccounting: true })
  const plain = await createAgent(admin, { name: 'Sense marca', scope: 'write', expiresInDays: null })
  return { admin, owner: await loadActor(owner.userId), minerva, igi, attentions, bot: bot.token!, plain: plain.token! }
}

/** Every route of the expenses phase (OR-1…OR-9): categories, suppliers, withholdings, the period, expenses and exports. */
const EXPENSE_ROUTES = (Object.entries(routes) as [string, Contract][])
  .filter(([, c]) => /^\/(expense|expenses|suppliers|recurring-expenses|withholding-types|accounting\/(projects|expense-preview))\b|\/(withholding-types|expenses-period)$/.test(c.path))
  .map(([n]) => n)

// The public link routes, as Nitro mounts them (server/routes/u/).
const linkApp = toWebHandler(createApp().use(createRouter().get('/u/:token', serveUploadPage).post('/u/:token', receiveUpload)))
const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9])
function linkUpload(url: string) {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(JPEG)], { type: 'image/jpeg' }), 'tiquet.jpg')
  return linkApp(new Request(`http://localhost${new URL(url).pathname}`, { method: 'POST', body: form, headers: { 'x-forwarded-for': '10.7.0.1' } }))
}
const call = (token: string, method: string, path: string, body?: unknown) => serviceRunner({ method, path: `/api/v1${path}`, body, headers: {} }, token)
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

describe('expenses over MCP (OR-9)', () => {
  it('the Accounting tools carry the expense flow, with summaries a model can follow; review and the period stay with people', async () => {
    const w = await world()
    const mcp = await connect(w.bot, 'Accounting')
    const tools = await mcp.tools()
    const names = tools.map(t => t.name)
    expect(names).toEqual(expect.arrayContaining([
      'listSuppliers', 'createSupplier', 'updateSupplier', 'listExpenseCategories', 'listAccountingProjects', 'previewExpense', 'createExpense',
      'listExpenses', 'getExpense', 'updateExpense', 'payExpense', 'unpayExpense', 'confirmExpense', 'archiveExpense', 'createExpenseUploadLink',
      'listExpenseFiles', 'detachExpenseFile', 'listRecurringExpenses', 'createRecurringExpense', 'updateRecurringExpense', 'getExpensesPeriod',
      'listWithholdingTypes', 'expenseSummary', 'exportExpenseRegister', 'exportExpenseWithholdings',
    ]))
    // People only (review, the period, withholding types); files are not tools (multipart in, a binary out).
    for (const n of ['reviewExpense', 'setExpensesPeriod', 'createWithholdingType', 'uploadExpenseFile', 'downloadExpenseFile'])
      expect(names, n).not.toContain(n)
    // The two exports are tools in JSON: the model never picks the CSV.
    for (const n of ['exportExpenseRegister', 'exportExpenseWithholdings'])
      expect(Object.keys(tools.find(t => t.name === n)!.inputSchema.properties), n).not.toContain('format')

    const about = (n: string) => tools.find(t => t.name === n)!.description
    // What a model reads before registering: it reads the receipt itself, the expense waits for review, and the photo goes by link.
    expect(about('createExpense')).toMatch(/no OCR/)
    expect(about('createExpense')).toMatch(/review/)
    expect(about('createExpense')).toMatch(/createExpenseUploadLink/)
    expect(about('createExpense')).toMatch(/POST \/expenses\/\{id\}\/files/)
    expect(about('createExpense')).toMatch(/decimal strings/)
    expect(about('createExpenseUploadLink')).toMatch(/30 minutes/)
    expect(about('payExpense')).toMatch(/moves no money/)
    const input = tools.find(t => t.name === 'createExpense')!.inputSchema.properties
    expect(input.documentKind!.description).toMatch(/ticket/)
    expect(input.lines!.description).toMatch(/reverse_charge/)
    expect(input.withholdingTypeId!.description).toMatch(/withholding/i)
    for (const t of tools.filter(t => EXPENSE_ROUTES.includes(t.name)))
      expect(t.description, t.name).toMatch(/Error codes: .*accounting_forbidden/)

    const init = await mcp.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
    expect(init.instructions).toMatch(/createExpense.*createExpenseUploadLink/s)
    expect(init.instructions).toMatch(/exportExpenseRegister/)
  })

  it('the purchase ledger and the withholdings reach an agent as JSON rows, the same the CSV carries', async () => {
    const w = await world()
    const irpf = await createWithholdingType(w.admin, w.minerva.id, { name: 'IRPF professionals', kind: 'professional', percent: '15' })
    const body = routes.createExpense.body.parse({ categoryId: w.attentions.id, documentKind: 'full', documentNumber: 'F-7', issueDate: '2026-11-10', lines: [{ base: '100.00', taxRateId: w.igi.id, tax: '4.50' }], withholdingTypeId: irpf.id })
    const made = await createExpense(w.owner, body)

    const mcp = await connect(w.bot, 'Accounting')
    const ledger = (await mcp.call('exportExpenseRegister', { legalEntityId: w.minerva.id, from: '2026-10-01', to: '2026-12-31' })).ok
    expect(ledger).toEqual([expect.objectContaining({ registerNumber: made.registerNumber, documentNumber: 'F-7', base: '100.00', tax: '4.50', withholdingAmount: '15.00' })])
    const quarter = (await mcp.call('exportExpenseWithholdings', { legalEntityId: w.minerva.id, year: 2026, quarter: 4 })).ok
    expect(quarter).toEqual([expect.objectContaining({ base: '100.00', amount: '15.00' })])
    // Even if a model sends `format: 'csv'`, the tool answers JSON.
    expect(Array.isArray((await mcp.call('exportExpenseRegister', { legalEntityId: w.minerva.id, format: 'csv' })).ok)).toBe(true)
  })

  it('flow 1: ticket → supplier and expense «to review» → upload link → one photo → a person marks it reviewed', async () => {
    const w = await world()
    const mcp = await connect(w.bot, 'Accounting')

    // The agent read the ticket: a restaurant it does not know yet, one line with the IGI.
    expect((await mcp.call('listSuppliers', { q: 'Borda' })).ok).toEqual([])
    const supplier = (await mcp.call('createSupplier', { name: 'Borda del Pi', taxId: 'L-700100-X', country: 'AD', defaultCategoryId: w.attentions.id, idempotencyKey: 'sup-1' })).ok!
    expect(supplier).toMatchObject({ name: 'Borda del Pi', warnings: [] })
    const created = (await mcp.call('createExpense', {
      supplierId: supplier.id, documentKind: 'ticket', documentNumber: 'T-0042', issueDate: '2026-11-28', description: 'Dinar amb Botiga Central',
      lines: [{ base: '57.42', taxRateId: w.igi.id, tax: '2.58' }], idempotencyKey: 'exp-1',
    })).ok!
    // Born to review; a ticket's tax is not deductible; the client attention costs base + tax.
    expect(created).toMatchObject({ status: 'recorded', registerNumber: expect.stringMatching(/^D-\d{4}-0001$/), needsReview: true, reviewedAt: null, category: { id: w.attentions.id }, taxTotal: '2.58', deductibleTax: '0.00', total: '60.00', cost: '60.00', hasReceipt: false })
    expect((await mcp.call('createExpense', { supplierId: supplier.id, documentKind: 'ticket', documentNumber: 'T-0042', issueDate: '2026-11-28', lines: [{ base: '57.42', taxRateId: w.igi.id, tax: '2.58' }], idempotencyKey: 'exp-1' })).ok!.id).toBe(created.id)

    // MCP carries no files: a link for the person's phone.
    const link = (await mcp.call('createExpenseUploadLink', { id: created.id })).ok!
    expect(link.url).toMatch(/^http:\/\/localhost:3000\/u\/[\w-]{43}$/)
    expect((await linkUpload(link.url)).status).toBe(200)
    expect((await linkUpload(link.url)).status).toBe(404) // one file, once
    expect((await listExpenseFiles(w.owner, created.id)).map(f => f.origin)).toEqual(['photo'])
    const seen = (await mcp.call('getExpense', { id: created.id })).ok!
    expect(seen).toMatchObject({ hasReceipt: true, needsReview: true })
    expect((await mcp.call('listExpenses', { needsReview: 'true' })).ok!.items.map((i: { id: string }) => i.id)).toEqual([created.id])

    // The agent cannot review what it registered, nor close the period: not tools, and the routes refuse it.
    const asTool = await mcp.call('reviewExpense', { id: created.id, version: seen.version }).catch((e: Error) => ({ error: { message: e.message } }))
    expect(asTool.error).toBeDefined()
    expect(await call(w.bot, 'POST', `/expenses/${created.id}/review`, { version: seen.version })).toMatchObject({ status: 403, json: { data: { code: 'agent_not_allowed' } } })
    expect(await call(w.bot, 'PUT', `/legal-entities/${w.minerva.id}/expenses-period`, { closedUntil: '2026-11-30', reason: 'Trimestre' })).toMatchObject({ status: 403, json: { data: { code: 'agent_not_allowed' } } })

    // The person checks it against the photo and marks it reviewed.
    await expectFail(reviewExpense(w.owner, created.id, { version: seen.version - 1 }), 409, 'stale')
    const reviewed = await reviewExpense(w.owner, created.id, { version: seen.version })
    expect(reviewed).toMatchObject({ needsReview: false, reviewedBy: w.owner.userId, version: seen.version + 1 })
    expect(reviewed.reviewedAt).toBeInstanceOf(Date)
    await expectFail(reviewExpense(w.owner, created.id, { version: reviewed.version }), 409, 'not_needing_review')
    expect(await audits('expense.review')).toEqual([expect.objectContaining({ actorId: w.owner.userId, resourceType: 'expense', resourceId: created.id, changes: { registerNumber: created.registerNumber } })])
    expect((await listExpenses(w.owner, { needsReview: true })).items).toEqual([])

    // An edit by the agent afterwards does not put it back «to review».
    const edited = (await mcp.call('updateExpense', { id: created.id, version: reviewed.version, notes: 'Amb la Mia' })).ok!
    expect(edited).toMatchObject({ needsReview: false, reviewedBy: w.owner.userId })
  })

  it('without the flag: no Accounting tool and 403 accounting_forbidden; no expense route asks for an approval', async () => {
    const w = await world()
    const plain = await actorFromBearer(`Bearer ${w.plain}`)
    expect(toolsFor(plain, parseToolsets('all')).filter(t => EXPENSE_ROUTES.includes(t.name))).toEqual([])
    expect((await connect(w.plain, 'Accounting,Projects').then(m => m.tools())).filter(t => EXPENSE_ROUTES.includes(t.name))).toEqual([])
    for (const [method, path, body] of [['POST', '/expenses', { documentKind: 'ticket', issueDate: '2026-11-28', lines: [{ base: '10' }] }], ['GET', '/expenses', undefined], ['POST', '/suppliers', { name: 'X' }], ['GET', '/accounting/projects', undefined]] as const)
      expect(await call(w.plain, method, path, body), `${method} ${path}`).toMatchObject({ status: 403, json: { data: { code: 'accounting_forbidden' } } })

    // Registering, paying or confirming an expense moves no money: nothing waits for approval, for an agent either.
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    expect(EXPENSE_ROUTES.length).toBeGreaterThan(30)
    expect(EXPENSE_ROUTES.filter(n => (routes as Record<string, Contract>)[n]!.approval)).toEqual([])
    for (const n of EXPENSE_ROUTES) expect(needsApproval((routes as Record<string, Contract>)[n]!, bot, { active: false, amount: '1' }), n).toBe(false)
  })

  it('review: people only, also in a closed period; not an archived expense; the person\'s own expense needs none', async () => {
    const w = await world()
    const bot = await actorFromBearer(`Bearer ${w.bot}`)
    const body = (n: string) => routes.createExpense.body.parse({ categoryId: w.attentions.id, documentKind: 'ticket', documentNumber: n, issueDate: '2026-11-02', lines: [{ base: '20.00' }] })
    expect(routes.reviewExpense).toMatchObject({ personOnly: true, tag: 'Accounting' })
    expect(() => authorize(routes.reviewExpense, bot)).toThrow(expect.objectContaining({ data: expect.objectContaining({ code: 'agent_not_allowed' }) }))
    await expectFail(reviewExpense(bot, (await createExpense(bot, body('A'))).id, { version: 1 }), 403, 'agent_not_allowed')

    // The quarter is filed: the review still goes through (it is not a fiscal field).
    const filed = await createExpense(bot, body('B'))
    await setExpensesPeriod(w.admin, w.minerva.id, { closedUntil: '2026-11-15', reason: 'Trimestre presentat' })
    expect((await reviewExpense(w.owner, filed.id, { version: filed.version })).needsReview).toBe(false)
    await setExpensesPeriod(w.admin, w.minerva.id, { closedUntil: null, reason: 'Reobert' })

    const archived = await archiveExpense(w.owner, (await createExpense(bot, body('C'))).id, { version: 1, reason: 'Duplicada' })
    await expectFail(reviewExpense(w.owner, archived.id, { version: archived.version }), 409, 'expense_archived')
    const mine = await createExpense(w.owner, body('D'))
    await expectFail(reviewExpense(w.owner, mine.id, { version: mine.version }), 409, 'not_needing_review')
  })

  it('the in-app assistant registers as its person (not «to review») and cannot review', async () => {
    const w = await world()
    const thread = await createThread(w.owner, {})
    const { token } = await issueTurnToken(w.owner.userId, thread.id, 'api')
    const made = await call(token, 'POST', '/expenses', { categoryId: w.attentions.id, documentKind: 'ticket', issueDate: '2026-11-28', lines: [{ base: '12.00' }] })
    expect(made).toMatchObject({ status: 200, json: { needsReview: false, createdBy: w.owner.userId } })
    const e = made.json as { id: string, version: number }
    expect(await call(token, 'POST', `/expenses/${e.id}/review`, { version: e.version })).toMatchObject({ status: 403, json: { data: { code: 'assistant_not_allowed' } } })
  })
})
