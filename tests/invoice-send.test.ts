// v0.26.0 accounting-invoicing OR-7: sending an invoice and signed links to its PDF (behaviours 7, 8 and 15). With SMTP,
// the mail is queued with the PDF stored at issue attached; without it, 409 mail_unavailable and nothing changes
// («mark as sent» still works). A signed link opens the stored PDF without a session until it expires or is revoked; its
// token is shown once and only its hash is kept; unknown, expired and revoked tokens get the same 404; limited per IP.
import { createHash } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import { eq, sql } from 'drizzle-orm'
import { createApp, createRouter, toWebHandler } from 'h3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, clientAccounts, emailOutbox, files, internalMemberships, invoices, shareLinks } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createInvoice, getInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { invoicePdf } from '../server/services/accounting/pdf'
import { getInvoiceMailDraft, sendInvoice } from '../server/services/accounting/send'
import { createShareLink, listShareLinks, revokeShareLink, serveShareLink, SHARE_LINK_RATE_PER_MINUTE } from '../server/services/accounting/share-links'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { processOutbox, type MailMessage } from '../server/services/mail'
import { approveProposal, createProposal, type Executor } from '../server/services/proposals'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

const SMTP = { SMTP_HOST: 'smtp.test', SMTP_PORT: '2525', SMTP_FROM: 'Factures <no-reply@example.test>' }
const withSmtp = () => Object.assign(process.env, SMTP)
afterEach(() => { for (const k of Object.keys(SMTP)) delete process.env[k] })
beforeEach(resetDb)

const fiscal = { legalName: 'Minerva Data Solutions SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella' }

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
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', email: 'hola@botiga.test', billingEmail: 'factures@botiga.test' })
  const s = (await listNumberSeries(admin, minerva.id)).find(x => x.kind === 'invoice')!
  await updateNumberSeries(admin, s.id, { pattern: s.pattern, nextNumber: 400, resetYearly: false, version: s.version })
  return { admin, accountant, financeOnly, minerva, client }
}
type World = Awaited<ReturnType<typeof world>>

const draft = (w: World, clientId = w.client.id) => createInvoice(w.accountant, routes.createInvoice.body.parse({ clientId, lines: [{ description: 'Feina', quantity: '1', unitPrice: '100' }] }))
async function issued(w: World, clientId?: string) {
  const d = await draft(w, clientId)
  return issueInvoice(w.accountant, d.id, { version: d.version })
}
const send = (actor: Actor, id: string, body: Record<string, unknown> = {}, key?: string) => sendInvoice(actor, id, routes.sendInvoice.body.parse(body), key)

const sent: MailMessage[] = []
const transport = { sendMail: async (m: MailMessage) => { sent.push(m) } }
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))

describe('sending by email (behaviour 15)', () => {
  it('queues the mail with the PDF stored at issue attached; the worker sends exactly those bytes', async () => {
    withSmtp()
    const w = await world()
    const inv = await issued(w)
    const draftMail = await getInvoiceMailDraft(w.accountant, inv.id)
    expect(draftMail).toEqual({
      to: ['factures@botiga.test'], cc: [], subject: 'Minerva: factura F-2026-0400', message: expect.stringContaining('factura F-2026-0400'),
      attachmentName: 'F-2026-0400.pdf', mailAvailable: true,
    })
    const after = await send(w.accountant, inv.id)
    expect(after).toMatchObject({ sentTo: ['factures@botiga.test'], sentVia: 'email', version: inv.version })
    expect(after.sentAt).toBeInstanceOf(Date)
    const [row] = await getDb().select().from(emailOutbox)
    expect(row).toMatchObject({ kind: 'invoice', to: 'factures@botiga.test', cc: null, subject: 'Minerva: factura F-2026-0400', attachmentName: 'F-2026-0400.pdf', status: 'pending' })
    const [stored] = await getDb().select().from(invoices).where(eq(invoices.id, inv.id))
    expect(row!.attachmentFileId).toBe(stored!.pdfFileId)

    sent.length = 0
    expect(await processOutbox(transport)).toBe(1)
    const mail = sent[0]!
    expect(mail).toMatchObject({ from: SMTP.SMTP_FROM, to: 'factures@botiga.test', subject: 'Minerva: factura F-2026-0400' })
    expect(mail.text).toBe(`${draftMail.message}\n\n— Whitespring\n`)
    expect(mail.attachments).toHaveLength(1)
    expect(mail.attachments![0]).toMatchObject({ filename: 'F-2026-0400.pdf', contentType: 'application/pdf' })
    const bytes = readFileSync(mail.attachments![0]!.path)
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(inv.pdfSha256)
    const pdf = await invoicePdf(w.accountant, inv.id)
    expect(pdf.stored && readFileSync(pdf.path).equals(bytes)).toBe(true)
  })

  it('recipients, copy, subject and text are the person\'s; the audit counts addresses and never stores them', async () => {
    withSmtp()
    const w = await world()
    const inv = await issued(w)
    await send(w.accountant, inv.id, { to: ['anna@botiga.test', 'ANNA@botiga.test'], cc: ['gestor@botiga.test', 'anna@botiga.test'], subject: 'La vostra factura', message: 'Bon dia,\n\nAquí la teniu.' })
    sent.length = 0
    await processOutbox(transport)
    expect(sent[0]).toMatchObject({ to: 'anna@botiga.test', cc: 'gestor@botiga.test', subject: 'La vostra factura', text: 'Bon dia,\n\nAquí la teniu.\n\n— Whitespring\n' })
    expect((await getInvoice(w.accountant, inv.id)).sentTo).toEqual(['anna@botiga.test', 'gestor@botiga.test'])
    const [ev] = await audits('invoice.send')
    expect(ev).toMatchObject({ resourceType: 'invoice', resourceId: inv.id, changes: { number: 'F-2026-0400', via: 'email', recipients: 1, cc: 1 } })
    expect(JSON.stringify(ev!.changes)).not.toContain('@')
    // Header injection and bad addresses never reach the outbox.
    expect(() => routes.sendInvoice.body.parse({ subject: 'Hola\r\nBcc: x@y.test' })).toThrow()
    expect(() => routes.sendInvoice.body.parse({ to: ['no és un correu'] })).toThrow()
  })

  it('without SMTP: 409 mail_unavailable and nothing changes; «mark as sent» works without a mail', async () => {
    const w = await world()
    const inv = await issued(w)
    expect((await getInvoiceMailDraft(w.accountant, inv.id)).mailAvailable).toBe(false)
    await expectFail(send(w.accountant, inv.id), 409, 'mail_unavailable')
    expect(await getDb().select().from(emailOutbox)).toEqual([])
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ sentAt: null, sentTo: null, sentVia: null })
    expect(await audits('invoice.send')).toEqual([])

    const marked = await send(w.accountant, inv.id, { sentManually: true })
    expect(marked).toMatchObject({ sentVia: 'manual', sentTo: [] })
    const handed = await send(w.accountant, inv.id, { sentManually: true, to: ['gestor@botiga.test'] })
    expect(handed.sentTo).toEqual(['gestor@botiga.test'])
    expect(await getDb().select().from(emailOutbox)).toEqual([])
    expect((await audits('invoice.send')).map(e => (e.changes as { via: string }).via)).toEqual(['manual', 'manual'])
  })

  it('only an issued document goes out; a client without any email needs recipients; same key, one mail', async () => {
    withSmtp()
    const w = await world()
    const d = await draft(w)
    await expectFail(send(w.accountant, d.id), 409, 'not_issued')
    await expectFail(getInvoiceMailDraft(w.accountant, d.id), 409, 'not_issued')
    await expectFail(send(w.accountant, d.id, { sentManually: true }), 409, 'not_issued')

    const quiet = await saveClient(w.admin, { name: 'Sense correu', legalName: 'Sense Correu SL', taxId: 'A-1', addressLine1: 'C/ 1', postalCode: 'AD100', city: 'Canillo', country: 'AD', locale: 'ca', status: 'active' })
    const inv = await issued(w, quiet.id)
    expect((await getInvoiceMailDraft(w.accountant, inv.id)).to).toEqual([])
    await expectFail(send(w.accountant, inv.id), 400, 'recipients_required')
    await getDb().update(clientAccounts).set({ email: 'info@quiet.test' }).where(eq(clientAccounts.id, quiet.id))
    expect((await getInvoiceMailDraft(w.accountant, inv.id)).to).toEqual(['info@quiet.test']) // no billing email: the general one

    const a = await send(w.accountant, inv.id, {}, 'k-send')
    const b = await send(w.accountant, inv.id, {}, 'k-send')
    expect(JSON.parse(JSON.stringify(b))).toEqual(JSON.parse(JSON.stringify(a)))
    expect(await getDb().select().from(emailOutbox)).toHaveLength(1)

    // A credit note goes out too; once it cancels the invoice, the invoice does not.
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Error', full: true })
    const cnIssued = await issueInvoice(w.accountant, cn.id, { version: cn.version })
    expect((await getInvoiceMailDraft(w.accountant, cnIssued.id)).subject).toBe('Minerva: factura rectificativa R-2026-0001')
    expect((await getInvoiceMailDraft(w.accountant, cnIssued.id)).message).toContain('F-2026-0400')
    await send(w.accountant, cnIssued.id)
    await expectFail(send(w.accountant, inv.id), 409, 'not_issued')
  })

  it('a mail whose attachment is gone fails at once (attachment_missing), without retrying or sending it bare', async () => {
    withSmtp()
    const w = await world()
    const inv = await issued(w)
    await send(w.accountant, inv.id)
    const pdf = await invoicePdf(w.accountant, inv.id)
    rmSync(pdf.stored ? pdf.path : '')
    sent.length = 0
    expect(await processOutbox(transport)).toBe(0)
    expect(sent).toEqual([])
    const [row] = await getDb().select().from(emailOutbox)
    expect(row).toMatchObject({ status: 'failed', lastError: 'attachment_missing', attempts: 1 })
  })
})

// The public route, as Nitro mounts it (server/routes/d/[token].get.ts).
const app = createApp().use(createRouter().get('/d/:token', serveShareLink))
const handle = toWebHandler(app)
let ipSeq = 0
const nextIp = () => `10.0.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`
const open = (url: string, ip = nextIp()) => handle(new Request(`http://localhost${new URL(url).pathname}`, { headers: { 'x-forwarded-for': ip } }))
const tokenOf = (url: string) => new URL(url).pathname.split('/').pop()!

describe('signed links (behaviour 8)', () => {
  it('the token appears once, in the create response; only its hash is stored', async () => {
    const w = await world()
    const inv = await issued(w)
    const link = await createShareLink(w.accountant, 'invoice', inv.id, routes.createInvoiceShareLink.body.parse(undefined))
    expect(link.url).toMatch(/^http:\/\/localhost:3000\/d\/[\w-]{43}$/)
    const token = tokenOf(link.url)
    expect(link).toMatchObject({ resourceType: 'invoice', resourceId: inv.id, status: 'active', uses: 0, createdBy: w.accountant.userId, revokedAt: null })
    const days = (link.expiresAt.getTime() - link.createdAt.getTime()) / 86_400_000
    expect(days).toBeCloseTo(7, 3)
    const [row] = await getDb().select().from(shareLinks)
    expect(row!.tokenHash).toBe(createHash('sha256').update(token).digest('hex'))
    // Nowhere else: not in the list, not in the audit trail, not in any table.
    const list = await listShareLinks(w.accountant, 'invoice', inv.id)
    expect(list).toHaveLength(1)
    expect(JSON.stringify(list)).not.toContain(token)
    expect(list[0]).not.toHaveProperty('url')
    const [ev] = await audits('share_link.create')
    expect(ev).toMatchObject({ resourceType: 'invoice', resourceId: inv.id, changes: expect.objectContaining({ linkId: link.id, number: 'F-2026-0400' }) })
    const { rows } = await getDb().execute<{ hit: boolean }>(sql`select exists (select 1 from audit_events where changes::text like ${`%${token}%`}) or exists (select 1 from idempotency_keys where response::text like ${`%${token}%`}) as hit`)
    expect(rows[0]!.hit).toBe(false)
    // 1–30 days.
    expect(() => routes.createInvoiceShareLink.body.parse({ expiresInDays: 31 })).toThrow()
    expect(() => routes.createInvoiceShareLink.body.parse({ expiresInDays: 0 })).toThrow()
    const short = await createShareLink(w.accountant, 'invoice', inv.id, { expiresInDays: 1 })
    expect((short.expiresAt.getTime() - short.createdAt.getTime()) / 86_400_000).toBeCloseTo(1, 3)
  })

  it('opens the stored PDF without a session, inline, uncached, unindexed, without referrer; it counts the uses', async () => {
    const w = await world()
    const inv = await issued(w)
    const link = await createShareLink(w.accountant, 'invoice', inv.id)
    const res = await open(link.url)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toMatch(/^inline; filename="F-2026-0400\.pdf"/)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    const bytes = Buffer.from(await res.arrayBuffer())
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(inv.pdfSha256)
    expect(res.headers.get('content-length')).toBe(String(bytes.length))
    await open(link.url)
    const [l] = await listShareLinks(w.accountant, 'invoice', inv.id)
    expect(l).toMatchObject({ uses: 2, status: 'active' })
    expect(l!.lastUsedAt).toBeInstanceOf(Date)
  })

  it('unknown, expired and revoked tokens all get the same 404, and do not count', async () => {
    const w = await world()
    const inv = await issued(w)
    const expired = await createShareLink(w.accountant, 'invoice', inv.id)
    await getDb().update(shareLinks).set({ createdAt: new Date(Date.now() - 10 * 86_400_000), expiresAt: new Date(Date.now() - 1000) }).where(eq(shareLinks.id, expired.id))
    const revoked = await createShareLink(w.accountant, 'invoice', inv.id)
    await revokeShareLink(w.accountant, revoked.id)
    await revokeShareLink(w.accountant, revoked.id) // twice: fine, audited once
    const answers = await Promise.all([
      open('http://x/d/unknown-token-unknown-token-unknown-token-123'), open('http://x/d/%27%3B--'), open(expired.url), open(revoked.url),
    ].map(async p => { const r = await p; return [r.status, r.headers.get('content-type'), await r.text()] }))
    expect(answers[0]![0]).toBe(404)
    for (const a of answers) expect(a).toEqual(answers[0])
    const byId = new Map((await listShareLinks(w.accountant, 'invoice', inv.id)).map(l => [l.id, l]))
    expect(byId.get(expired.id)).toMatchObject({ status: 'expired', uses: 0 })
    expect(byId.get(revoked.id)).toMatchObject({ status: 'revoked', uses: 0, revokedBy: w.accountant.userId })
    expect(await audits('share_link.revoke')).toHaveLength(1)
    await expectFail(revokeShareLink(w.accountant, '00000000-0000-4000-8000-000000000000'), 404, 'not_found')
  })

  it('a draft cannot be shared; a cancelled invoice still can', async () => {
    const w = await world()
    const d = await draft(w)
    await expectFail(createShareLink(w.accountant, 'invoice', d.id), 409, 'not_issued')
    const inv = await issued(w)
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Error', full: true })
    await issueInvoice(w.accountant, cn.id, { version: cn.version })
    expect((await getInvoice(w.accountant, inv.id)).status).toBe('cancelled')
    const link = await createShareLink(w.accountant, 'invoice', inv.id)
    expect((await open(link.url)).status).toBe(200)
  })

  it(`more than ${SHARE_LINK_RATE_PER_MINUTE} requests a minute from one IP get 429, whatever the token; other IPs do not`, async () => {
    const w = await world()
    const inv = await issued(w)
    const link = await createShareLink(w.accountant, 'invoice', inv.id)
    const ip = '192.0.2.77'
    for (let i = 0; i < SHARE_LINK_RATE_PER_MINUTE; i++) await open(`http://x/d/guess-${i}-aaaaaaaaaaaaaaaaaaaaaaaaaaaa`, ip)
    expect((await open(link.url, ip)).status).toBe(429)
    expect((await open(link.url, '192.0.2.78')).status).toBe(200)
  })
})

describe('approval and permissions (behaviour 7)', () => {
  async function agent(admin: Actor) {
    const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(admin, created.agent.id, { canManageAccounting: true })
    return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
  }
  const executor: Executor = async (op, _c, ctx) => {
    const id = op.params!.id as string
    if (op.operation === 'sendInvoice') return { ok: true, response: JSON.parse(JSON.stringify(await sendInvoice(ctx.actor, id, routes.sendInvoice.body.parse(op.body ?? {}), ctx.idempotencyKey))) }
    if (op.operation === 'createInvoiceShareLink') return { ok: true, response: JSON.parse(JSON.stringify(await createShareLink(ctx.actor, 'invoice', id, routes.createInvoiceShareLink.body.parse(op.body)))) }
    return { ok: false, httpStatus: 400, code: 'unexpected' }
  }

  it('an agent proposes sending and sharing; whoever has the accounting flag approves; revoking is direct', async () => {
    withSmtp()
    const w = await world()
    const bot = await agent(w.admin)
    const inv = await issued(w)
    expect(needsApproval(routes.sendInvoice, bot, {})).toBe(true)
    expect(needsApproval(routes.sendInvoice, bot, { sentManually: true })).toBe(true)
    expect(needsApproval(routes.createInvoiceShareLink, bot, {})).toBe(true)
    expect(needsApproval(routes.revokeShareLink, bot, undefined)).toBe(false)
    expect(needsApproval(routes.sendInvoice, w.accountant, {})).toBe(false)
    expect(routes.revokeShareLink.confirm).toBe('destructive')
    expect(await getInvoiceMailDraft(bot, inv.id)).toMatchObject({ to: ['factures@botiga.test'] }) // reading is direct

    const p = await createProposal(bot, { title: 'Envia F-2026-0400', reason: 'Emesa avui', operations: [
      { operation: 'sendInvoice', params: { id: inv.id }, body: {} },
      { operation: 'createInvoiceShareLink', params: { id: inv.id }, body: { expiresInDays: 3 } },
    ] })
    expect(p).toMatchObject({ status: 'pending', required: ['accounting'] })
    await expectFail(approveProposal(w.financeOnly, p.id, { version: p.version }, executor), 404)
    const done = await approveProposal(w.accountant, p.id, { version: p.version }, executor)
    const results = done.operations.map(o => o.result as { status: string, response: { url?: string } })
    expect(results.map(r => r.status)).toEqual(['done', 'done'])
    expect(results[1]!.response.url).toMatch(/\/d\/[\w-]{43}$/) // the agent gets the URL with the approved proposal
    expect(await getDb().select().from(emailOutbox).where(eq(emailOutbox.kind, 'invoice'))).toHaveLength(1)
    const [link] = await listShareLinks(bot, 'invoice', inv.id)
    expect(link).toMatchObject({ createdBy: w.accountant.userId })
    await revokeShareLink(bot, link!.id)
    expect((await open(results[1]!.response.url!)).status).toBe(404)
  })

  it('without the accounting flag every route answers 403', async () => {
    const w = await world()
    const inv = await issued(w)
    const link = await createShareLink(w.accountant, 'invoice', inv.id)
    await expectFail(getInvoiceMailDraft(w.financeOnly, inv.id), 403, 'accounting_forbidden')
    await expectFail(send(w.financeOnly, inv.id, { sentManually: true }), 403, 'accounting_forbidden')
    await expectFail(createShareLink(w.financeOnly, 'invoice', inv.id), 403, 'accounting_forbidden')
    await expectFail(listShareLinks(w.financeOnly, 'invoice', inv.id), 403, 'accounting_forbidden')
    await expectFail(revokeShareLink(w.financeOnly, link.id), 403, 'accounting_forbidden')
    const [f] = await getDb().select().from(files)
    expect(f).toBeDefined()
  })
})
