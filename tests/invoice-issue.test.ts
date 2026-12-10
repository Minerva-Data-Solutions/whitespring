// v0.26.0 accounting-invoicing OR-4: issuing and rectifying invoices (behaviours 2, 3, 6, 7 and 9). Issuing takes the
// next number of the series in one transaction; an issued invoice never changes; credit notes correct it and, when
// they leave nothing of it, cancel it. Agents and the in-app assistant propose issuing; whoever has the accounting flag
// approves it.
import { and, eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, invoices, numberSeries } from '../server/database/schema'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { issueTurnToken } from '../server/services/access/tokens'
import { today } from '../server/services/accounting/documents'
import { createInvoice, deleteInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { afterIssue, createCreditNote, issueInvoice, previewCreditNote } from '../server/services/accounting/issue'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createTaxExemption, createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { proposeForPerson } from '../server/services/assistant/hold'
import { createThread, getThread } from '../server/services/assistant/threads'
import { saveClient } from '../server/services/clients'
import { approveProposal, createProposal, getProposal, type Executor } from '../server/services/proposals'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => { afterIssue.length = 0 })

async function flagged(role: 'member' | 'admin', name: string, flags: { canManageAccounting?: boolean, canViewFinance?: boolean }) {
  const u = await makeUser(role, name)
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, u.userId))
  return loadActor(u.userId)
}

const fiscal = { legalName: 'Exemple Serveis SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', registryText: 'Registre de Societats 1234' }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await flagged('member', 'Mia', { canManageAccounting: true })
  const financeOnly = await flagged('member', 'Fina', { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI general', percent: '4.5', isDefault: true })
  await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Client de fora', legalText: 'Operació no subjecta.', isForeignDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', dueDays: 15 })
  const series = await listNumberSeries(admin, minerva.id)
  const invoiceSeries = series.find(s => s.kind === 'invoice')!
  await updateNumberSeries(admin, invoiceSeries.id, { pattern: invoiceSeries.pattern, nextNumber: 400, resetYearly: false, version: invoiceSeries.version })
  return { admin, accountant, financeOnly, minerva, igi, client }
}
type World = Awaited<ReturnType<typeof world>>

const draft = (w: World, extra: Record<string, unknown> = {}) => createInvoice(w.accountant, routes.createInvoice.body.parse({
  clientId: w.client.id, issueDate: '2026-11-20', lines: [{ description: 'Disseny web', quantity: '10', unitPrice: '50' }, { description: 'Allotjament', quantity: '1', unitPrice: '100' }], ...extra,
}))
const issue = (actor: Actor, inv: { id: string, version: number }, key?: string) => issueInvoice(actor, inv.id, { version: inv.version }, key)
const seriesOf = async (kind: 'invoice' | 'credit_note') => (await getDb().select().from(numberSeries).where(eq(numberSeries.kind, kind)))[0]!

describe('issuing', () => {
  it('numbers the draft from its series, freezes issuer and client, and moves the series on', async () => {
    const w = await world()
    const inv = await draft(w)
    const preview = await issueInvoice(w.accountant, inv.id, { version: inv.version, preview: true })
    expect([preview.status, preview.number, preview.issueDate, preview.dueDate, preview.total, preview.rectifiesAfter]).toEqual(['draft', 'F-2026-0400', '2026-11-20', '2026-12-05', '627.00', null])
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ status: 'draft', number: null, issuer: null })

    const done = await issue(w.accountant, inv)
    expect([done.status, done.number, done.issueDate, done.dueDate, done.issuedBy, done.total]).toEqual(['issued', 'F-2026-0400', '2026-11-20', '2026-12-05', w.accountant.userId, '627.00'])
    expect(done.issuer).toEqual({ name: 'Minerva', ...fiscal, addressLine2: null, region: null, country: 'AD' })
    expect(done.customer).toEqual({ name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', addressLine2: null, postalCode: 'AD700', city: 'Escaldes', region: null, country: 'AD', isBusiness: true })
    expect([done.creditedTotal, done.remainingTotal, done.creditNotes]).toEqual(['0.00', '627.00', []])
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 401, issuedCount: 1, lastYear: 2026 })
    // Later edits of the client do not change what was issued.
    await saveClient(w.admin, { name: 'Botiga', legalName: 'Botiga Nova SA', locale: 'ca', status: 'active' }, w.client.id)
    expect((await getInvoice(w.accountant, inv.id)).customer!.legalName).toBe('Botiga Central SA')
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.issue'))
    expect(ev).toMatchObject({ resourceId: inv.id, changes: { kind: 'invoice', number: 'F-2026-0400', legalEntityId: w.minerva.id } })
    expect((await listInvoices(w.accountant, { q: '0400' })).items.map(i => [i.number, i.status])).toEqual([['F-2026-0400', 'issued']])
  })

  it('an empty issue date becomes today (installation time zone) and the due date follows it', async () => {
    const w = await world()
    const inv = await draft(w, { issueDate: null })
    const day = await today(getDb())
    const done = await issue(w.accountant, inv)
    expect(done.issueDate).toBe(day)
    expect(done.dueDate).toBe(new Date(Date.parse(`${day}T00:00:00Z`) + 15 * 86_400_000).toISOString().slice(0, 10))
  })

  it('two issues at once on the same series get consecutive numbers; the same draft twice is issued once', async () => {
    const w = await world()
    const drafts = await Promise.all(Array.from({ length: 4 }, () => draft(w)))
    const done = await Promise.all(drafts.map(d => issue(w.accountant, d)))
    expect(done.map(d => d.number).sort()).toEqual(['F-2026-0400', 'F-2026-0401', 'F-2026-0402', 'F-2026-0403'])
    const again = await draft(w)
    const results = await Promise.allSettled([issue(w.accountant, again), issue(w.accountant, again)])
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect((results.find(r => r.status === 'rejected') as PromiseRejectedResult).reason.data.code).toBe('not_draft')
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 405, issuedCount: 5 })
  })

  it('a failure while issuing does not use the number', async () => {
    const w = await world()
    const inv = await draft(w)
    afterIssue.push(async () => { throw new Error('disk full') })
    await expect(issue(w.accountant, inv)).rejects.toThrow('disk full')
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ status: 'draft', number: null, version: inv.version })
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 400, issuedCount: 0 })
    afterIssue.length = 0
    expect((await issue(w.accountant, inv)).number).toBe('F-2026-0400')
  })

  it('the same Idempotency-Key returns the same issued invoice', async () => {
    const w = await world()
    const inv = await draft(w)
    const a = await issue(w.accountant, inv, 'k1')
    const b = await issue(w.accountant, inv, 'k1')
    expect(b).toEqual(JSON.parse(JSON.stringify(a)))
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 401 })
  })

  it('without the fiscal data of the company or the client it fails with the list of what is missing (behaviour 6)', async () => {
    const w = await world()
    await saveLegalEntity(w.admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal, taxId: null, city: null }, w.minerva.id)
    const bare = await saveClient(w.admin, { name: 'Particular', locale: 'ca', status: 'active', country: 'AD', isBusiness: false })
    const inv = await draft(w, { clientId: bare.id })
    const err = await issue(w.accountant, inv).catch((e: { statusCode: number, data: { code: string, missing: string[] } }) => e)
    expect([err.statusCode, err.data.code, err.data.missing]).toEqual([409, 'fiscal_data_missing', ['legalEntity.taxId', 'legalEntity.city', 'client.addressLine1', 'client.postalCode', 'client.city']])
    // A business client also needs its legal name and tax id.
    await saveClient(w.admin, { name: 'Particular', locale: 'ca', status: 'active', isBusiness: true }, bare.id)
    const again = await issue(w.accountant, inv).catch((e: { data: { missing: string[] } }) => e.data.missing)
    expect(again).toEqual(expect.arrayContaining(['client.legalName', 'client.taxId']))
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 400, issuedCount: 0 })
  })

  it('needs lines, every one with a tax or a «no tax» reason, and the current version', async () => {
    const w = await world()
    await expectFail(issue(w.accountant, await draft(w, { lines: [] })), 409, 'no_lines')
    const incomplete = await draft(w, { lines: [{ description: 'A', quantity: '1', unitPrice: '1' }, { description: 'B', quantity: '1', unitPrice: '1', taxRateId: null, taxExemptionId: null }] })
    const err = await issue(w.accountant, incomplete).catch((e: { data: { code: string, positions: number[] } }) => e.data)
    expect(err).toMatchObject({ code: 'tax_required', positions: [1] })
    const inv = await draft(w)
    await expectFail(issueInvoice(w.accountant, inv.id, { version: inv.version + 1 }), 409, 'stale')
  })

  it('any issue date is accepted, also one before the series\' last issued invoice: numbers stay consecutive in issue order', async () => {
    const w = await world()
    expect((await issue(w.accountant, await draft(w, { issueDate: '2026-12-17' }))).number).toBe('F-2026-0400')
    const earlier = await issue(w.accountant, await draft(w, { issueDate: '2026-12-12' }))
    expect(earlier).toMatchObject({ number: 'F-2026-0401', issueDate: '2026-12-12' })
    expect((await issue(w.accountant, await draft(w, { issueDate: '2026-12-15' }))).number).toBe('F-2026-0402')
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 403, issuedCount: 3 })
  })

  it('a yearly series starts again at 1 in a new year', async () => {
    const w = await world()
    const s = (await listNumberSeries(w.admin, w.minerva.id)).find(x => x.kind === 'invoice')!
    await updateNumberSeries(w.admin, s.id, { pattern: 'F-{YY}/{N:3}', nextNumber: 7, resetYearly: true, version: s.version })
    expect((await issue(w.accountant, await draft(w, { issueDate: '2026-12-30' }))).number).toBe('F-26/007')
    expect((await issue(w.accountant, await draft(w, { issueDate: '2027-01-02' }))).number).toBe('F-27/001')
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 2, lastYear: 2027, issuedCount: 2 })
  })
})

describe('an issued invoice never changes (behaviour 3)', () => {
  it('PATCH and DELETE answer 409 invoice_locked; the database refuses a number on a draft', async () => {
    const w = await world()
    const done = await issue(w.accountant, await draft(w))
    await expectFail(updateInvoice(w.accountant, done.id, { version: done.version, notes: 'x' }), 409, 'invoice_locked')
    await expectFail(deleteInvoice(w.accountant, done.id), 409, 'invoice_locked')
    await expectFail(issue(w.accountant, done), 409, 'not_draft')
    const other = await draft(w)
    await expect(getDb().update(invoices).set({ number: 'F-X' }).where(eq(invoices.id, other.id))).rejects.toThrow()
    // Two documents of the same company and kind never share a number.
    await expect(getDb().update(invoices).set({ status: 'issued', number: done.number }).where(eq(invoices.id, other.id))).rejects.toThrow()
  })
})

describe('credit notes (behaviour 9)', () => {
  it('a full credit note copies the lines negated, takes its own series and cancels the invoice', async () => {
    const w = await world()
    const inv = await issue(w.accountant, await draft(w, { discount: { kind: 'amount', value: '25' } }))
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Encàrrec anul·lat', full: true })
    expect([cn.kind, cn.status, cn.number, cn.rectifyReason, cn.rectifies]).toEqual(['credit_note', 'draft', null, 'Encàrrec anul·lat', { id: inv.id, number: 'F-2026-0400', issueDate: '2026-11-20', total: inv.total }])
    expect(cn.lines.map(l => l.quantity)).toEqual(['-10.000', '-1.000'])
    expect([cn.netTotal, cn.taxTotal, cn.total]).toEqual([`-${inv.netTotal}`, `-${inv.taxTotal}`, `-${inv.total}`])
    expect(cn.warnings).toEqual([])
    // Still a draft: the invoice is untouched.
    expect((await getInvoice(w.accountant, inv.id)).creditNotes).toEqual([{ id: cn.id, number: null, status: 'draft', issueDate: null, total: cn.total }])
    const done = await issueInvoice(w.accountant, cn.id, { version: cn.version })
    expect([done.status, done.number]).toEqual(['issued', 'R-2026-0001'])
    const original = await getInvoice(w.accountant, inv.id)
    expect([original.status, original.creditedTotal, original.remainingTotal]).toEqual(['cancelled', inv.total, '0.00'])
    expect(await seriesOf('invoice')).toMatchObject({ nextNumber: 401 })
    expect(await seriesOf('credit_note')).toMatchObject({ nextNumber: 2, issuedCount: 1 })
    const events = await getDb().select().from(auditEvents).where(and(eq(auditEvents.resourceId, inv.id), eq(auditEvents.action, 'invoice.cancel')))
    expect(events[0]).toMatchObject({ changes: { creditNoteId: cn.id, creditNoteNumber: 'R-2026-0001' } })
    // A cancelled invoice cannot be corrected again.
    await expectFail(createCreditNote(w.accountant, inv.id, { reason: 'x', full: true }), 409, 'not_creditable')
  })

  it('a partial credit note starts empty and reduces what is left; it cannot take off more than that', async () => {
    const w = await world()
    const inv = await issue(w.accountant, await draft(w)) // 627.00
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Descompte pactat' })
    expect([cn.lines, cn.total]).toEqual([[], '0.00'])
    const edited = await updateInvoice(w.accountant, cn.id, routes.updateInvoice.body.parse({ version: cn.version, lines: [{ description: 'Descompte', quantity: '-1', unitPrice: '100' }] }))
    expect([edited.total, edited.lines[0]!.taxRateId]).toEqual(['-104.50', w.igi.id])
    // The preview says what the credit note leaves of the invoice (the issue confirmation shows it); an invoice's has none.
    const preview = await issueInvoice(w.accountant, cn.id, { version: edited.version, preview: true })
    expect([preview.number, preview.total, preview.rectifiesAfter]).toEqual(['R-2026-0001', '-104.50', { remainingBefore: '627.00', remainingAfter: '522.50', cancels: false }])
    await issueInvoice(w.accountant, cn.id, { version: edited.version })
    const original = await getInvoice(w.accountant, inv.id)
    expect([original.status, original.creditedTotal, original.remainingTotal]).toEqual(['issued', '104.50', '522.50'])
    // A full one is no longer possible; a partial one above what is left is refused when issued.
    const err = await createCreditNote(w.accountant, inv.id, { reason: 'x', full: true }).catch((e: { data: { code: string, remainingTotal: string } }) => e.data)
    expect(err).toMatchObject({ code: 'credit_exceeds_invoice', remainingTotal: '522.50' })
    const big = await createCreditNote(w.accountant, inv.id, { reason: 'Massa' })
    const bigLines = await updateInvoice(w.accountant, big.id, routes.updateInvoice.body.parse({ version: big.version, lines: [{ description: 'X', quantity: '-6', unitPrice: '100' }] }))
    await expectFail(issueInvoice(w.accountant, big.id, { version: bigLines.version }), 409, 'credit_exceeds_invoice')
    // A credit note must take something off; its client and currency are the invoice's.
    const plus = await updateInvoice(w.accountant, big.id, routes.updateInvoice.body.parse({ version: bigLines.version, lines: [{ description: 'X', quantity: '1', unitPrice: '1' }] }))
    await expectFail(issueInvoice(w.accountant, big.id, { version: plus.version }), 409, 'credit_note_not_negative')
    const other = await saveClient(w.admin, { name: 'Altre', locale: 'ca', status: 'active' })
    await expectFail(updateInvoice(w.accountant, big.id, { version: plus.version, clientId: other.id }), 400, 'credit_note_fixed')
    // The rest exactly: the invoice is cancelled.
    const rest = await updateInvoice(w.accountant, big.id, routes.updateInvoice.body.parse({ version: plus.version, lines: [{ description: 'Resta', quantity: '-5', unitPrice: '100' }] }))
    expect(rest.total).toBe('-522.50')
    expect((await issueInvoice(w.accountant, big.id, { version: rest.version, preview: true })).rectifiesAfter).toEqual({ remainingBefore: '522.50', remainingAfter: '0.00', cancels: true })
    await issueInvoice(w.accountant, big.id, { version: rest.version })
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ status: 'cancelled', remainingTotal: '0.00' })
  })

  it('a guided partial credit note takes amounts off chosen lines, with their text and tax; the server previews it first', async () => {
    const w = await world()
    // 10 × 50 at IGI 4.5 % and 1 × 100 «no tax»: 500 + 22.50 + 100 = 622.50.
    const ex = (await createTaxExemption(w.admin, w.minerva.id, { code: 'intra', label: 'Exempt', legalText: 'Exempt.' }))
    const inv = await issue(w.accountant, await draft(w, { lines: [{ description: 'Disseny web', quantity: '10', unitPrice: '50', discountPercent: '10' }, { description: 'Allotjament', quantity: '1', unitPrice: '100', taxExemptionId: ex.id }] }))
    expect(inv.total).toBe('570.25') // 450 + 20.25 + 100
    const [design, hosting] = inv.lines
    const body = { lines: [{ invoiceLineId: design!.id!, reduceBy: '50' }, { invoiceLineId: hosting!.id!, reduceBy: '20.5' }] }
    const preview = await previewCreditNote(w.accountant, inv.id, routes.previewCreditNote.body.parse(body))
    expect([preview.netTotal, preview.taxTotal, preview.total, preview.reduction, preview.remainingBefore, preview.remainingAfter, preview.cancels])
      .toEqual(['-70.50', '-2.25', '-72.75', '72.75', '570.25', '497.50', false])
    expect(preview.lines.map(l => [l.id, l.description, l.quantity, l.unit, l.unitPrice, l.discountPercent, l.taxRateId, l.taxExemptionId, l.base]))
      .toEqual([[null, 'Disseny web', '-1.000', 'unit', '50.00', null, w.igi.id, null, '-50.00'], [null, 'Allotjament', '-1.000', 'unit', '20.50', null, null, ex.id, '-20.50']])
    expect((await getInvoice(w.accountant, inv.id)).creditNotes).toEqual([]) // the preview writes nothing

    // Creating it gives exactly the preview, as an editable draft; issuing it reduces what is left.
    const cn = await createCreditNote(w.accountant, inv.id, routes.createCreditNote.body.parse({ reason: 'Hores de menys', ...body }))
    expect([cn.status, cn.total, cn.lines.map(l => l.base)]).toEqual(['draft', '-72.75', ['-50.00', '-20.50']])
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.credit_note')))[0]).toMatchObject({ changes: { full: false, lines: 2 } })
    const edited = await updateInvoice(w.accountant, cn.id, routes.updateInvoice.body.parse({ version: cn.version, lines: cn.lines.slice(0, 1).map(l => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice })) }))
    expect(edited.total).toBe('-52.25')
    await issueInvoice(w.accountant, cn.id, { version: edited.version })
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ status: 'issued', remainingTotal: '518.00' })

    // Limits: a line's base (450 left of the design line), what is left of the invoice, lines of this invoice only, once each.
    const tooMuch = await previewCreditNote(w.accountant, inv.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '450.01' }] }).catch((e: { data: Record<string, unknown> }) => e.data)
    expect(tooMuch).toMatchObject({ code: 'credit_exceeds_line', invoiceLineId: design!.id, lineBase: '450.00' })
    await expectFail(createCreditNote(w.accountant, inv.id, { reason: 'x', lines: [{ invoiceLineId: design!.id!, reduceBy: '451' }] }), 409, 'credit_exceeds_line')
    const left = await previewCreditNote(w.accountant, inv.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '450' }, { invoiceLineId: hosting!.id!, reduceBy: '100' }] }).catch((e: { data: Record<string, unknown> }) => e.data)
    expect(left).toMatchObject({ code: 'credit_exceeds_invoice', remainingTotal: '518.00' })
    const other = await issue(w.accountant, await draft(w))
    await expectFail(previewCreditNote(w.accountant, inv.id, { lines: [{ invoiceLineId: other.lines[0]!.id!, reduceBy: '1' }] }), 400, 'invalid_line')
    await expectFail(previewCreditNote(w.accountant, inv.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '1' }, { invoiceLineId: design!.id!, reduceBy: '1' }] }), 400, 'invalid_line')
    expect(routes.createCreditNote.body.safeParse({ reason: 'x', full: true, lines: body.lines }).success).toBe(false)
    expect(routes.previewCreditNote.body.safeParse({ lines: [{ invoiceLineId: design!.id!, reduceBy: '0' }] }).success).toBe(false)
    expect(routes.previewCreditNote.body.safeParse({ lines: [] }).success).toBe(false)
    // Everything that is left, line by line: it cancels the invoice when issued.
    const rest = await previewCreditNote(w.accountant, inv.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '400' }, { invoiceLineId: hosting!.id!, reduceBy: '100' }] })
    expect([rest.reduction, rest.remainingAfter, rest.cancels]).toEqual(['518.00', '0.00', true])
    await expectFail(previewCreditNote(w.accountant, cn.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '1' }] }), 409, 'not_creditable')
    await expectFail(previewCreditNote(w.financeOnly, inv.id, { lines: [{ invoiceLineId: design!.id!, reduceBy: '1' }] }), 403, 'accounting_forbidden')
  })

  it('only an issued invoice can be corrected; past 3 years it warns, without blocking', async () => {
    const w = await world()
    const d = await draft(w)
    await expectFail(createCreditNote(w.accountant, d.id, { reason: 'x' }), 409, 'not_creditable')
    const old = await issue(w.accountant, await draft(w, { issueDate: '2023-01-10' }))
    const cn = await createCreditNote(w.accountant, old.id, { reason: 'Error', full: true })
    expect(cn.warnings).toEqual(['original_older_than_3_years'])
    await expectFail(createCreditNote(w.accountant, cn.id, { reason: 'x' }), 409, 'not_creditable')
    expect((await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.credit_note')))[0]).toMatchObject({ resourceId: cn.id, changes: { rectifiesInvoiceId: old.id, full: true } })
  })
})

describe('approval (behaviour 7)', () => {
  async function agent(admin: Actor) {
    const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(admin, created.agent.id, { canManageAccounting: true })
    return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
  }
  const serviceExecutor: Executor = async (op, _c, ctx) => {
    if (op.operation === 'issueInvoice') return { ok: true, response: await issueInvoice(ctx.actor, op.params!.id as string, routes.issueInvoice.body.parse(op.body), ctx.idempotencyKey) }
    return { ok: false, httpStatus: 400, code: 'unexpected' }
  }

  it('an agent creates drafts and credit-note drafts directly, previews freely, and must propose issuing', async () => {
    const w = await world()
    const bot = await agent(w.admin)
    expect(routes.issueInvoice.approval).toBe('accounting')
    expect(routes.createCreditNote).not.toHaveProperty('approval')
    expect(needsApproval(routes.issueInvoice, bot, { version: 1 })).toBe(true)
    expect(needsApproval(routes.issueInvoice, bot, { version: 1, preview: true })).toBe(false)
    expect(needsApproval(routes.issueInvoice, w.accountant, { version: 1 })).toBe(false)
    const inv = await createInvoice(bot, routes.createInvoice.body.parse({ clientId: w.client.id, issueDate: '2026-11-20', lines: [{ description: 'A', quantity: '1', unitPrice: '10' }] }))
    expect((await issueInvoice(bot, inv.id, { version: inv.version, preview: true })).number).toBe('F-2026-0400')

    const p = await createProposal(bot, { title: 'Emetre la factura de Botiga', reason: 'Feina de novembre', operations: [{ operation: 'issueInvoice', params: { id: inv.id }, body: { version: inv.version } }] })
    expect(p).toMatchObject({ status: 'pending', required: ['accounting'], projectId: null })
    // canViewFinance is not enough to see or approve it; the accounting flag is.
    await expectFail(getProposal(w.financeOnly, p.id), 404)
    await expectFail(approveProposal(w.financeOnly, p.id, { version: p.version }, serviceExecutor), 404)
    expect((await getProposal(w.accountant, p.id)).canApprove).toBe(true)
    const done = await approveProposal(w.accountant, p.id, { version: p.version }, serviceExecutor)
    expect(done).toMatchObject({ status: 'approved', decidedBy: w.accountant.userId })
    expect(await getInvoice(w.accountant, inv.id)).toMatchObject({ status: 'issued', number: 'F-2026-0400', issuedBy: w.accountant.userId })
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.issue'))
    expect(ev).toMatchObject({ actorId: w.accountant.userId, changes: expect.objectContaining({ viaProposal: p.id, proposedBy: bot.userId }) })
    // A credit-note draft is direct for the agent; issuing it is proposed the same way.
    const cn = await createCreditNote(bot, inv.id, { reason: 'Error de preu', full: true })
    expect(cn.createdBy).toBe(bot.userId)
  })

  it('the in-app assistant holds issuing as a proposal of the person, who confirms it', async () => {
    const w = await world()
    const inv = await draft(w)
    const t = await createThread(w.accountant, {})
    const { token } = await issueTurnToken(w.accountant.userId, t.id, 'api')
    const assistant = await actorFromBearer(`Bearer ${token}`)
    expect(needsApproval(routes.issueInvoice, assistant, { version: inv.version })).toBe(true)
    const runner = async (req: { body?: unknown }) => {
      const r = await createProposal(assistant, req.body as Parameters<typeof createProposal>[1])
      return { status: 200, json: r as unknown }
    }
    const held = await proposeForPerson({ threadId: t.id, messageId: null, toolCallId: 'call_1' }, 'issueInvoice', routes.issueInvoice, { id: inv.id, version: inv.version }, { runner, token, key: 'k' })
    expect(held.ok).toBe(true)
    if (!held.ok) return
    expect((await getThread(w.accountant, t.id)).actions).toEqual([expect.objectContaining({ kind: 'approval', operation: 'issueInvoice', status: 'pending', proposalId: held.proposalId })])
    const p = await getProposal(w.accountant, held.proposalId)
    expect(p).toMatchObject({ required: ['accounting'], viaClient: 'assistant', canApprove: true })
    await approveProposal(w.accountant, p.id, { version: p.version }, serviceExecutor)
    expect((await getInvoice(w.accountant, inv.id)).number).toBe('F-2026-0400')
  })

  it('without the accounting flag issuing and correcting answer 403', async () => {
    const w = await world()
    const inv = await draft(w)
    await expectFail(issue(w.financeOnly, inv), 403, 'accounting_forbidden')
    await expectFail(issueInvoice(w.financeOnly, inv.id, { version: inv.version, preview: true }), 403, 'accounting_forbidden')
    const done = await issue(w.accountant, inv)
    await expectFail(createCreditNote(w.financeOnly, done.id, { reason: 'x' }), 403, 'accounting_forbidden')
  })
})
