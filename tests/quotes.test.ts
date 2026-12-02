// v0.26.0 accounting-invoicing OR-8: quotes and billing milestones (behaviours 11 and 12). A quote is revised, never
// rewritten once sent: the earlier revision stays read only and the number (taken from the quote series on the first
// sending) is kept. Accepting can win the linked planned project with the quote's net, all or nothing. A billing plan
// adds up to 100 % or the net; invoicing every milestone gives exactly the quote's bases (the last one takes the
// rounding cents); what was invoiced and what is pending count issued invoices minus credit notes.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { createApp, createRouter, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, budgetRevisions, internalMemberships, numberSeries, plannedProjects, projects } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { calculate, deleteInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { acceptQuote, getQuoteMailDraft, quotePdf, rejectQuote, sendQuote } from '../server/services/accounting/quote-actions'
import { createQuoteInvoice, previewBillingPlan, setBillingPlan } from '../server/services/accounting/quote-billing'
import { createQuote, deleteQuote, getQuote, listQuoteRevisions, listQuotes, milestoneNets, updateQuote } from '../server/services/accounting/quotes'
import { listNumberSeries, updateNumberSeries } from '../server/services/accounting/series'
import { createShareLink, listShareLinks, serveShareLink } from '../server/services/accounting/share-links'
import { createTaxExemption, createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea, listAreas, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { saveClient } from '../server/services/clients'
import { createPlanned } from '../server/services/pipeline/planned-projects'
import { approveProposal, createProposal, type Executor } from '../server/services/proposals'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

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
  const manager = await flagged('member', 'Pere', { canManageAccounting: true, canViewFinance: true })
  const financeOnly = await flagged('member', 'Fina', { canViewFinance: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const exempt = await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Fora', legalText: 'Operació no subjecta.' })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', billingEmail: 'factures@botiga.test' })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  for (const p of [admin, manager]) await setAreaMember(admin, area.id, p.userId, true)
  const planned = await createPlanned(admin, client.id, { name: 'Web nova', description: 'Proposta: web i manteniment', estimatedMinutes: 6000, currency: 'EUR' })
  return { admin, accountant, manager, financeOnly, minerva, igi, exempt, client, area, planned }
}
type World = Awaited<ReturnType<typeof world>>

const body = (b: Record<string, unknown>) => routes.createQuote.body.parse(b)
const draft = (w: World, extra: Record<string, unknown> = {}, actor: Actor = w.accountant) => createQuote(actor, body({
  clientId: w.client.id, plannedProjectId: w.planned.id, issueDate: '2026-11-20',
  lines: [{ description: 'Disseny', quantity: '10', unitPrice: '65' }], ...extra,
}))
/** Sends with the quote's current `version` unless the body brings one (as the UI and an approved proposal do). */
const send = async (actor: Actor, id: string, b: Record<string, unknown> = { sentManually: true }, key?: string) =>
  sendQuote(actor, id, routes.sendQuote.body.parse({ version: (await getQuote(actor, id)).version, ...b }), key)
const patch = (actor: Actor, id: string, b: Record<string, unknown>) => updateQuote(actor, id, routes.updateQuote.body.parse(b))
const plan = (actor: Actor, id: string, b: Record<string, unknown>) => setBillingPlan(actor, id, routes.setQuoteBillingPlan.body.parse(b))
const invoiceFrom = (actor: Actor, id: string, b: Record<string, unknown> = {}) => createQuoteInvoice(actor, id, routes.createQuoteInvoice.body.parse(b))
const accept = (actor: Actor, id: string, b: Record<string, unknown>) => acceptQuote(actor, id, routes.acceptQuote.body.parse(b))
const audits = (action: string) => getDb().select().from(auditEvents).where(eq(auditEvents.action, action))
const sumCents = (xs: string[]) => xs.reduce((a, x) => a + BigInt(x.replace('.', '')), 0n)

async function sentQuote(w: World, extra: Record<string, unknown> = {}) {
  const q = await draft(w, extra)
  return send(w.accountant, q.id)
}
async function accepted(w: World, extra: Record<string, unknown> = {}) {
  const q = await sentQuote(w, extra)
  return accept(w.accountant, q.id, { version: q.version })
}

describe('revisions and number (behaviour 11)', () => {
  it('a draft changes in place; sending numbers it; editing a sent quote needs revise, keeps the revision and the number', async () => {
    const w = await world()
    const q = await draft(w)
    expect(q).toMatchObject({ status: 'draft', number: null, revision: 1, previousRevisions: 0, netTotal: '650.00', taxTotal: '29.25', total: '679.25', plannedProject: { id: w.planned.id, name: 'Web nova' } })
    const edited = await patch(w.accountant, q.id, { validUntil: '2026-12-31', version: q.version })
    expect(edited).toMatchObject({ revision: 1, validUntil: '2026-12-31', version: q.version + 1 })
    expect(await listQuoteRevisions(w.accountant, q.id)).toEqual([])

    const sent = await send(w.accountant, q.id)
    expect(sent).toMatchObject({ status: 'sent', number: 'P-2026-0001', issueDate: '2026-11-20', revision: 1, sentVia: 'manual', expired: false })
    expect(sent.pdfSha256).toMatch(/^[0-9a-f]{64}$/)
    await expectFail(patch(w.accountant, q.id, { notes: 'x', version: sent.version }), 409, 'revise_required')

    const rev2 = await patch(w.accountant, q.id, { revise: true, version: sent.version, lines: [{ id: sent.lines[0]!.id, description: 'Disseny', quantity: '12', unitPrice: '65' }] })
    expect(rev2).toMatchObject({ status: 'draft', number: 'P-2026-0001', revision: 2, previousRevisions: 1, netTotal: '780.00', sentAt: null, pdfSha256: null, issueDate: null })
    const [r1] = await listQuoteRevisions(w.accountant, q.id)
    expect(r1).toMatchObject({ revision: 1, number: 'P-2026-0001', status: 'sent', netTotal: '650.00', total: '679.25', sentVia: 'manual', pdfSha256: sent.pdfSha256 })
    expect(r1!.lines).toEqual([expect.objectContaining({ description: 'Disseny', quantity: '10.000', base: '650.00' })])
    const [ev] = await audits('quote.revise')
    expect(ev).toMatchObject({ resourceId: q.id, changes: { number: 'P-2026-0001', from: 1, to: 2 } })

    // The revision is sent with the same number; the series only moved once.
    const sent2 = await send(w.accountant, q.id)
    expect(sent2).toMatchObject({ status: 'sent', number: 'P-2026-0001', revision: 2 })
    expect(sent2.pdfSha256).not.toBe(sent.pdfSha256)
    const other = await sentQuote(w)
    expect(other.number).toBe('P-2026-0002')
    const [series] = await getDb().select().from(numberSeries).where(and(eq(numberSeries.legalEntityId, w.minerva.id), eq(numberSeries.kind, 'quote')))
    expect(series).toMatchObject({ nextNumber: 3, issuedCount: 2 })
    // The stored PDF is the revision's: always the same bytes.
    const pdf = await quotePdf(w.accountant, q.id)
    expect(pdf.stored && pdf.name).toBe('P-2026-0001-v2.pdf')
    expect(pdf.stored && createHash('sha256').update(readFileSync(pdf.path)).digest('hex')).toBe(sent2.pdfSha256)
  })

  it('sending checks the version: what was reviewed is what goes out (409 stale, nothing sent, no number used)', async () => {
    const w = await world()
    const q = await draft(w)
    const reviewed = q.version
    // Someone edits the draft after the send was reviewed (e.g. an agent after proposing it).
    await patch(w.accountant, q.id, { version: q.version, lines: [{ description: 'Disseny', quantity: '20', unitPrice: '65' }] })
    await expectFail(send(w.accountant, q.id, { sentManually: true, version: reviewed }), 409, 'stale')
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ status: 'draft', number: null, netTotal: '1300.00' })
    expect(await audits('quote.send')).toHaveLength(0)
  })

  it('with a yearly counter, a quote dated in an earlier year than the last one sent is refused and the counter stays', async () => {
    const w = await world()
    const s = (await listNumberSeries(w.admin, w.minerva.id)).find(x => x.kind === 'quote')!
    await updateNumberSeries(w.admin, s.id, { pattern: s.pattern, nextNumber: 1, resetYearly: true, version: s.version })
    expect((await send(w.accountant, (await draft(w, { issueDate: '2027-01-10', validUntil: '2027-02-10' })).id)).number).toBe('P-2027-0001')
    const older = await draft(w, { issueDate: '2026-12-20', validUntil: '2027-01-20' })
    await expectFail(send(w.accountant, older.id), 409, 'date_before_last')
    expect((await getQuote(w.accountant, older.id))).toMatchObject({ status: 'draft', number: null })
    expect((await send(w.accountant, (await draft(w, { issueDate: '2027-01-12', validUntil: '2027-02-12' })).id)).number).toBe('P-2027-0002')
  })

  it('sending checks the lines: no tax or no lines → 409 and no number is used', async () => {
    const w = await world()
    const q = await draft(w, { lines: [{ description: 'Sense impost', quantity: '1', unitPrice: '10', taxRateId: null, taxExemptionId: null }] })
    await expectFail(send(w.accountant, q.id), 409, 'tax_required')
    const empty = await draft(w, { lines: [] })
    await expectFail(send(w.accountant, empty.id), 409, 'no_lines')
    expect((await getQuote(w.accountant, q.id)).number).toBeNull()
    expect((await sentQuote(w)).number).toBe('P-2026-0001')
  })

  it('states: accept and reject only from sent; decided quotes are locked; only never-sent drafts are deleted; expired is derived', async () => {
    const w = await world()
    const q = await draft(w)
    await expectFail(accept(w.accountant, q.id, { version: q.version }), 409, 'not_sent')
    await expectFail(rejectQuote(w.accountant, q.id, { version: q.version }), 409, 'not_sent')
    const sent = await send(w.accountant, q.id)
    const rejected = await rejectQuote(w.accountant, q.id, { version: sent.version, reason: 'Massa car' })
    expect(rejected).toMatchObject({ status: 'rejected', rejectReason: 'Massa car' })
    expect(rejected.decidedAt).toBeInstanceOf(Date)
    await expectFail(patch(w.accountant, q.id, { revise: true, version: rejected.version }), 409, 'quote_locked')
    await expectFail(send(w.accountant, q.id), 409, 'quote_locked')
    await expectFail(accept(w.accountant, q.id, { version: rejected.version }), 409, 'not_sent')
    await expectFail(deleteQuote(w.accountant, q.id), 409, 'quote_locked')

    const revised = await sentQuote(w)
    const back = await patch(w.accountant, revised.id, { revise: true, version: revised.version })
    await expectFail(deleteQuote(w.accountant, revised.id), 409, 'quote_locked') // numbered: it stays
    expect(back.status).toBe('draft')
    const fresh = await draft(w)
    await expectFail(deleteQuote(w.accountant, fresh.id, fresh.version + 1), 409, 'stale')
    await deleteQuote(w.accountant, fresh.id, fresh.version)
    await expectFail(getQuote(w.accountant, fresh.id), 404)

    const old = await sentQuote(w, { issueDate: '2026-01-02', validUntil: '2026-01-31' })
    expect(old.expired).toBe(true)
    const valid = await sentQuote(w, { validUntil: '2099-01-31' })
    expect(valid.expired).toBe(false)
    expect((await listQuotes(w.accountant, { status: ['expired'] })).items.map(i => i.id)).toEqual([old.id])
    expect((await listQuotes(w.accountant, {})).items.find(i => i.id === old.id)).toMatchObject({ firstLine: expect.any(String), lineCount: expect.any(Number) })
    expect((await listQuotes(w.accountant, { plannedProjectId: w.planned.id, status: ['rejected'] })).items.map(i => i.id)).toEqual([q.id])
    // An expired quote can still be accepted.
    expect((await accept(w.accountant, old.id, { version: old.version })).status).toBe('accepted')
    await expectFail(patch(w.accountant, old.id, { notes: 'x', version: old.version + 1 }), 409, 'quote_locked')
  })

  it('the planned project and project must be the quote\'s client\'s', async () => {
    const w = await world()
    const other = await saveClient(w.admin, { name: 'Altre', locale: 'ca', status: 'active' })
    await expectFail(draft(w, { clientId: other.id }), 400, 'invalid_planned_project')
    const q = await draft(w)
    await expectFail(patch(w.accountant, q.id, { clientId: other.id, version: q.version }), 400, 'invalid_planned_project')
    await expectFail(draft(w, { issueDate: '2026-11-20', validUntil: '2026-11-01' }), 400, 'invalid_interval')
  })

  it('a project in a personal area is never linked nor shown: a quote only names business projects', async () => {
    const w = await world()
    const personal = (await listAreas(w.admin)).find(a => a.kind === 'personal')!
    const mine = await createProject(w.admin, { areaId: personal.id, clientId: w.client.id, name: 'Projecte privat', currency: 'EUR' })
    await expectFail(draft(w, { projectId: mine.id }), 400, 'invalid_project')
    const shared = await createProject(w.admin, { areaId: w.area.id, clientId: w.client.id, name: 'Web', currency: 'EUR' })
    const q = await draft(w, { projectId: shared.id })
    expect(q.project).toEqual({ id: shared.id, name: 'Web' })
    // Moved later to a personal area: the quote keeps the link but no longer names it to anyone.
    await getDb().update(projects).set({ areaId: personal.id }).where(eq(projects.id, shared.id))
    expect((await getQuote(w.manager, q.id)).project).toBeNull()
  })

  it('the calculation of a saved quote keeps its lines\' tax', async () => {
    const w = await world()
    const q = await draft(w, { lines: [{ description: 'Fora', quantity: '1', unitPrice: '100', taxExemptionId: w.exempt.id }] })
    const calc = await calculate(w.accountant, routes.calculateDocument.body.parse({ quoteId: q.id, lines: [{ id: q.lines[0]!.id, description: 'Fora', quantity: '2', unitPrice: '100' }] }))
    expect(calc).toMatchObject({ netTotal: '200.00', taxTotal: '0.00', lines: [{ taxExemptionId: w.exempt.id }] })
  })
})

describe('accepting and winning the planned project, all or nothing (behaviour 11)', () => {
  it('winPlanned creates the project with the quote\'s net as agreed amount and links it', async () => {
    const w = await world()
    const q = await sentQuote(w, { discount: { kind: 'percent', value: '10' } }) // net 585.00, total with tax 611.33
    const done = await acceptQuote(w.manager, q.id, routes.acceptQuote.body.parse({ version: q.version, winPlanned: true, areaId: w.area.id }), 'k-1')
    expect(done).toMatchObject({ status: 'accepted', netTotal: '585.00' })
    const [planned] = await getDb().select().from(plannedProjects).where(eq(plannedProjects.id, w.planned.id))
    expect(planned).toMatchObject({ status: 'won' })
    expect(done.project).toEqual({ id: planned!.projectId, name: 'Web nova' })
    const [budget] = await getDb().select().from(budgetRevisions).where(eq(budgetRevisions.projectId, planned!.projectId!))
    expect(budget).toMatchObject({ agreedAmount: '585.00', budgetMinutes: 6000 })
    const [ev] = await audits('quote.accept')
    expect(ev!.changes).toMatchObject({ number: q.number, wonPlannedProjectId: w.planned.id, projectId: planned!.projectId })
    // Repeating with the same key answers the same, without a second project.
    await acceptQuote(w.manager, q.id, routes.acceptQuote.body.parse({ version: q.version, winPlanned: true, areaId: w.area.id }), 'k-1')
    expect(await getDb().select().from(projects)).toHaveLength(1)
  })

  it('when winning fails nothing changes: no finance permission, closed planned project, other currency, bad area, no planned project', async () => {
    const w = await world()
    const q = await sentQuote(w)
    const b = { version: q.version, winPlanned: true, areaId: w.area.id }
    expect(() => routes.acceptQuote.body.parse({ version: 1, winPlanned: true })).toThrow() // the area is required
    await expectFail(accept(w.accountant, q.id, b), 403, 'finance_forbidden')
    const hidden = await createArea(w.admin, { name: 'Oculta', visibility: 'members' })
    await expectFail(accept(w.manager, q.id, { ...b, areaId: hidden.id }), 400, 'invalid_area')
    const usd = await createPlanned(w.admin, w.client.id, { name: 'En dòlars', currency: 'USD' })
    const qUsd = await sentQuote(w, { plannedProjectId: usd.id })
    await expectFail(accept(w.manager, qUsd.id, { version: qUsd.version, winPlanned: true, areaId: w.area.id }), 409, 'currency_mismatch')
    const loose = await sentQuote(w, { plannedProjectId: null })
    await expectFail(accept(w.manager, loose.id, { version: loose.version, winPlanned: true, areaId: w.area.id }), 409, 'no_planned_project')
    expect((await getQuote(w.accountant, q.id)).status).toBe('sent')
    const [planned] = await getDb().select().from(plannedProjects).where(eq(plannedProjects.id, w.planned.id))
    expect(planned).toMatchObject({ status: 'idea', projectId: null })
    expect(await getDb().select().from(projects)).toEqual([])
    expect(await audits('quote.accept')).toEqual([])
    // Accepting without winning needs no finance permission.
    expect((await accept(w.accountant, q.id, { version: q.version })).status).toBe('accepted')
  })
})

describe('billing plan and milestone invoices (behaviour 12)', () => {
  // Two tax groups and a global discount: IGI on 1,000.00, «no tax» on 333.33; 5 % off (66.67) → bases 949.99 + 316.67.
  const mixed = (w: World) => ({
    discount: { kind: 'percent', value: '5' },
    lines: [{ description: 'Desenvolupament', quantity: '10', unitPrice: '100' }, { description: 'Llicència', quantity: '1', unitPrice: '333.33', taxExemptionId: w.exempt.id }],
  })

  it('the plan is all percentages or all amounts and adds up to 100 % or the net', async () => {
    const w = await world()
    const q = await draft(w)
    await expectFail(plan(w.accountant, q.id, { version: q.version, milestones: [{ label: 'A', percent: '50' }, { label: 'B', amount: '325' }] }), 400, 'plan_mixed')
    await expectFail(plan(w.accountant, q.id, { version: q.version, milestones: [{ label: 'A', percent: '50' }, { label: 'B', percent: '40' }] }), 409, 'plan_mismatch')
    await expectFail(plan(w.accountant, q.id, { version: q.version, milestones: [{ label: 'A', amount: '600' }] }), 409, 'plan_mismatch')
    const byAmount = await plan(w.accountant, q.id, { version: q.version, milestones: [{ label: 'Inici', amount: '200' }, { label: 'Final', amount: '450', expectedOn: '2027-02-01' }] })
    expect(byAmount.billingPlan).toMatchObject({ kind: 'amount', matches: true, milestones: [{ label: 'Inici', net: '200.00', position: 0 }, { label: 'Final', net: '450.00', expectedOn: '2027-02-01' }] })
    // Revising the lines can leave an amount plan short: it says so, and invoicing a milestone refuses until it is fixed.
    const more = await patch(w.accountant, q.id, { lines: [{ description: 'Disseny', quantity: '11', unitPrice: '65' }], version: byAmount.version })
    expect(more.billingPlan).toMatchObject({ matches: false, milestones: [{ net: null }, { net: null }] })
    const cleared = await plan(w.accountant, q.id, { version: more.version, milestones: [] })
    expect(cleared.billingPlan).toEqual({ kind: null, matches: true, milestones: [] })
    expect(milestoneNets([{ percent: '33.333', amount: null }, { percent: '33.333', amount: null }, { percent: '33.334', amount: null }], 10_000n)).toEqual([3333n, 3333n, 3334n])
    // A milestone of nothing is a validation error (400), never a database error.
    const valid = (m: Record<string, string>) => routes.setQuoteBillingPlan.body.safeParse({ version: 1, milestones: [{ label: 'A', ...m }] }).success
    expect([valid({ percent: '0' }), valid({ percent: '0.000' }), valid({ amount: '0' }), valid({ amount: '0.00' })]).toEqual([false, false, false, false])
    expect([valid({ percent: '0.001' }), valid({ amount: '0.01' })]).toEqual([true, true])
  })

  it('the preview of a plan being edited says what is assigned, what is missing and what each milestone invoices', async () => {
    const w = await world()
    const q = await draft(w) // net 650.00
    const preview = (b: Record<string, unknown>) => previewBillingPlan(w.accountant, q.id, routes.previewQuoteBillingPlan.body.parse(b))
    // 90 % with one milestone still empty: 10 points (65.00) missing; the empty one invoices nothing yet.
    expect(await preview({ kind: 'percent', shares: ['40', '50', null] })).toEqual({
      quoteId: q.id, version: q.version, kind: 'percent', currency: 'EUR', netTotal: '650.00', assigned: '90.000', remaining: '10.000',
      assignedNet: '585.00', remainingNet: '65.00', matches: false, nets: ['260.00', '325.00', null], issues: [],
    })
    // Adding up: the last one takes the rounding cents, as when invoicing.
    expect(await preview({ kind: 'percent', shares: ['33.333', '33.333', '33.334'] })).toMatchObject({ remaining: '0.000', remainingNet: '0.00', matches: true, nets: ['216.66', '216.66', '216.68'] })
    // Over the net: a negative remainder.
    expect(await preview({ kind: 'amount', shares: ['400', '300'] })).toMatchObject({ assigned: '700.00', remaining: '-50.00', remainingNet: '-50.00', matches: false, nets: ['400.00', '300.00'] })
    expect(await preview({ kind: 'amount', shares: [] })).toMatchObject({ assigned: '0.00', remaining: '650.00', matches: false, nets: [] })
    // Nothing is saved, and the shares are validated like the plan's.
    expect((await getQuote(w.accountant, q.id)).billingPlan.milestones).toEqual([])
    expect(routes.previewQuoteBillingPlan.body.safeParse({ kind: 'percent', shares: ['120'] }).success).toBe(false)
    expect(routes.previewQuoteBillingPlan.body.safeParse({ kind: 'amount', shares: ['1.234'] }).success).toBe(false)
    await expectFail(previewBillingPlan(w.financeOnly, q.id, { kind: 'percent', shares: [] }), 403, 'accounting_forbidden')
    expect(routes.previewQuoteBillingPlan.body.safeParse({ kind: 'percent', shares: ['50', '50'], ids: [null] }).success).toBe(false)
  })

  it('with the milestone ids, the preview says what saving would refuse: an unknown id, an invoiced milestone left out or changed', async () => {
    const w = await world()
    const a = await accepted(w) // net 650.00
    const p = await plan(w.accountant, a.id, { version: a.version, milestones: [{ label: 'Inici', percent: '40' }, { label: 'Final', percent: '60' }] })
    const [first, second] = p.billingPlan.milestones
    await invoiceFrom(w.accountant, a.id, { milestoneId: first!.id })
    const preview = (b: Record<string, unknown>) => previewBillingPlan(w.accountant, a.id, routes.previewQuoteBillingPlan.body.parse(b))
    // Kept with its share: nothing to say, and the version it was checked against.
    const now = await getQuote(w.accountant, a.id)
    expect(await preview({ kind: 'percent', shares: ['40', '30', '30'], ids: [first!.id, second!.id, null] })).toMatchObject({ version: now.version, matches: true, issues: [] })
    // Its share changed, an unknown id, and the invoiced one left out.
    const other = '00000000-0000-4000-8000-000000000000'
    expect((await preview({ kind: 'percent', shares: ['50', '50'], ids: [first!.id, other] })).issues).toEqual([
      { code: 'invalid_milestone', milestoneId: other, index: 1 }, { code: 'milestone_invoiced', milestoneId: first!.id, index: 0 },
    ])
    expect((await preview({ kind: 'percent', shares: ['100'], ids: [second!.id] })).issues).toEqual([{ code: 'milestone_invoiced', milestoneId: first!.id, index: null }])
    // In amounts: the invoiced one in percentages is not the same share.
    expect((await preview({ kind: 'amount', shares: ['260.00', '390.00'], ids: [first!.id, second!.id] })).issues).toEqual([{ code: 'milestone_invoiced', milestoneId: first!.id, index: 0 }])
    // The same plan saved is refused with the same code.
    await expectFail(plan(w.accountant, a.id, { version: now.version, milestones: [{ id: first!.id, label: 'Inici', percent: '50' }, { id: second!.id, label: 'Final', percent: '50' }] }), 409, 'milestone_invoiced')
  })

  it('invoicing every milestone gives exactly the quote\'s bases; the last one takes the rounding cents', async () => {
    const w = await world()
    const q0 = await draft(w, mixed(w))
    expect(q0).toMatchObject({ netTotal: '1266.66', taxTotal: '42.75', total: '1309.41', taxGroups: [{ kind: 'rate', base: '949.99' }, { kind: 'exempt', base: '316.67' }] })
    const p = await plan(w.accountant, q0.id, { version: q0.version, milestones: [{ label: 'Inici', percent: '33.333' }, { label: 'Entrega', percent: '33.333' }, { label: 'Tancament', percent: '33.334' }] })
    const sent = await send(w.accountant, p.id)
    await expectFail(invoiceFrom(w.accountant, sent.id, { milestoneId: p.billingPlan.milestones[0]!.id }), 409, 'not_accepted')
    const q = await accept(w.accountant, sent.id, { version: sent.version })
    const invs = []
    for (const m of q.billingPlan.milestones) invs.push(await invoiceFrom(w.accountant, q.id, { milestoneId: m.id }))
    expect(invs.map(i => i.netTotal)).toEqual(['422.22', '422.22', '422.22'])
    expect(invs[0]).toMatchObject({ status: 'draft', quote: { id: q.id, number: q.number, milestoneId: q.billingPlan.milestones[0]!.id }, client: { id: w.client.id } })
    expect(invs[0]!.lines.map(l => [l.description, l.quantity, l.unitPrice, l.taxRateId, l.taxExemptionId])).toEqual([
      [`Inici · pressupost ${q.number}`, '1.000', '316.67', w.igi.id, null],
      [`Inici · pressupost ${q.number}`, '1.000', '105.55', null, w.exempt.id],
    ])
    // The last milestone takes what the rounding left in each tax group.
    expect(invs[2]!.lines.map(l => l.unitPrice)).toEqual(['316.65', '105.57'])
    // Per tax group and in total, the bases add up to the quote's to the cent.
    expect(sumCents(invs.map(i => i.netTotal))).toBe(sumCents([q.netTotal]))
    for (const [gi, g] of q.taxGroups.entries()) expect(sumCents(invs.map(i => i.taxGroups[gi]!.base))).toBe(sumCents([g.base]))
    expect(sumCents(invs.map(i => i.total!))).toBe(sumCents([q.total!]))

    await expectFail(invoiceFrom(w.accountant, q.id, { milestoneId: q.billingPlan.milestones[1]!.id }), 409, 'already_invoiced')
    const view = await getQuote(w.accountant, q.id)
    expect(view).toMatchObject({ invoiced: '0.00', pending: '1266.66' }) // drafts do not count yet
    expect(view.billingPlan.milestones.map(m => m.invoice?.id)).toEqual(invs.map(i => i.id))
    for (const inv of invs) await issueInvoice(w.accountant, inv.id, { version: inv.version })
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ invoiced: '1266.66', pending: '0.00' })
    // The plan can no longer change an invoiced milestone's share; its label can.
    const now = await getQuote(w.accountant, q.id)
    const ms = now.billingPlan.milestones.map(m => ({ id: m.id, label: m.label, percent: m.percent! }))
    await expectFail(plan(w.accountant, q.id, { version: now.version, milestones: [{ ...ms[0]!, percent: '50' }, { ...ms[1]!, percent: '16.666' }, ms[2]] }), 409, 'milestone_invoiced')
    await expectFail(plan(w.accountant, q.id, { version: now.version, milestones: [{ ...ms[0]!, percent: '66.666' }, ms[2]] }), 409, 'milestone_invoiced')
    expect((await plan(w.accountant, q.id, { version: now.version, milestones: [{ ...ms[0]!, label: 'Inici del projecte' }, ms[1], ms[2]] })).billingPlan.milestones[0]!.invoice).not.toBeNull()
  })

  it('credit notes lower what was invoiced; a cancelled milestone can be invoiced again; the rest is invoiced once', async () => {
    const w = await world()
    const d = await draft(w, mixed(w))
    const p = await plan(w.accountant, d.id, { version: d.version, milestones: [{ label: 'Meitat', percent: '50' }, { label: 'Final', percent: '50' }] })
    const s = await send(w.accountant, p.id)
    const q = await accept(w.accountant, s.id, { version: s.version })
    const [m1] = q.billingPlan.milestones
    const i1 = await invoiceFrom(w.accountant, q.id, { milestoneId: m1!.id })
    const issued = await issueInvoice(w.accountant, i1.id, { version: i1.version })
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ invoiced: '633.33', pending: '633.33' })

    // Cancelling the milestone's invoice in full frees the milestone.
    const full = await createCreditNote(w.accountant, issued.id, { reason: 'Anul·lació', full: true })
    await issueInvoice(w.accountant, full.id, { version: full.version })
    expect((await getInvoice(w.accountant, issued.id)).status).toBe('cancelled')
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ invoiced: '0.00', pending: '1266.66', billingPlan: { milestones: [{ invoice: null }, { invoice: null }] } })
    const again = await invoiceFrom(w.accountant, q.id, { milestoneId: m1!.id })
    const reissued = await issueInvoice(w.accountant, again.id, { version: again.version })
    expect(reissued.netTotal).toBe('633.33')

    // A partial credit note (−100.00 on the IGI line) takes it off what was invoiced.
    const cn = await createCreditNote(w.accountant, reissued.id, { reason: 'Descompte' })
    const cnDraft = await updateInvoice(w.accountant, cn.id, routes.updateInvoice.body.parse({ version: cn.version, lines: [{ description: 'Descompte', quantity: '-1', unitPrice: '100', taxRateId: w.igi.id }] }))
    await issueInvoice(w.accountant, cnDraft.id, { version: cnDraft.version })
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ invoiced: '533.33', pending: '733.33' })

    // `remaining` takes what is left per tax group (the credited 100.00 comes back), once.
    const rest = await invoiceFrom(w.accountant, q.id, { remaining: true })
    expect(rest).toMatchObject({ netTotal: '733.33', quote: { id: q.id, milestoneId: null } })
    // The list says where each one comes from: the quote (and its milestone), or the invoice a credit note corrects.
    const listed = new Map((await listInvoices(w.accountant, {})).items.map(i => [i.id, i]))
    expect(listed.get(rest.id)).toMatchObject({ quote: { id: q.id, number: q.number, milestone: null }, rectifies: null, monthClose: null, lineCount: 2, firstLine: `Pendent del pressupost ${q.number}` })
    expect(listed.get(again.id)).toMatchObject({ quote: { id: q.id, number: q.number, milestone: 'Meitat' } })
    expect(listed.get(cn.id)).toMatchObject({ quote: null, rectifies: { id: reissued.id, number: reissued.number }, firstLine: 'Descompte', lineCount: 1 })
    expect(rest.lines.map(l => [l.description, l.unitPrice])).toEqual([[`Pendent del pressupost ${q.number}`, '574.99'], [`Pendent del pressupost ${q.number}`, '158.34']])
    await expectFail(invoiceFrom(w.accountant, q.id, { remaining: true }), 409, 'nothing_pending')
    await deleteInvoice(w.accountant, rest.id)
    expect((await invoiceFrom(w.accountant, q.id, { remaining: true })).netTotal).toBe('733.33')
  })

  it('a milestone never takes more than what is left: after invoicing the rest, the other milestone is refused', async () => {
    const w = await world()
    const d = await draft(w)
    const p = await plan(w.accountant, d.id, { version: d.version, milestones: [{ label: 'Meitat', percent: '50' }, { label: 'Final', percent: '50' }] })
    const s = await send(w.accountant, p.id)
    const q = await accept(w.accountant, s.id, { version: s.version })
    const [m1, m2] = q.billingPlan.milestones
    expect((await invoiceFrom(w.accountant, q.id, { milestoneId: m1!.id })).netTotal).toBe('325.00')
    expect((await invoiceFrom(w.accountant, q.id, { remaining: true })).netTotal).toBe('325.00')
    await expectFail(invoiceFrom(w.accountant, q.id, { milestoneId: m2!.id }), 409, 'exceeds_pending')
  })

  it('an invoice made from a quote keeps the quote\'s client and currency (400 linked_invoice_fixed)', async () => {
    const w = await world()
    const q = await accepted(w)
    const inv = await invoiceFrom(w.accountant, q.id)
    await expectFail(updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: inv.version, currency: 'USD' })), 400, 'linked_invoice_fixed')
    const other = await saveClient(w.admin, { name: 'Altra', locale: 'ca', status: 'active' })
    await expectFail(updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: inv.version, clientId: other.id })), 400, 'linked_invoice_fixed')
    expect((await updateInvoice(w.accountant, inv.id, routes.updateInvoice.body.parse({ version: inv.version, notes: 'Gràcies' }))).currency).toBe('EUR')
  })

  it('without a plan, «Factura» copies every line once; with a plan a milestone is needed', async () => {
    const w = await world()
    const q = await accepted(w, mixed(w))
    const inv = await invoiceFrom(w.accountant, q.id)
    expect(inv).toMatchObject({ netTotal: q.netTotal, total: q.total, discount: { kind: 'percent', value: '5.000' }, quote: { id: q.id, milestoneId: null } })
    expect(inv.lines.map(l => l.description)).toEqual(['Desenvolupament', 'Llicència'])
    await expectFail(invoiceFrom(w.accountant, q.id), 409, 'already_invoiced')
    const withPlan = await plan(w.accountant, q.id, { version: q.version, milestones: [{ label: 'Tot', percent: '100' }] })
    await expectFail(invoiceFrom(w.accountant, withPlan.id), 400, 'milestone_required')
  })
})

describe('agents, permissions, mail and links', () => {
  async function agent(admin: Actor) {
    const created = await createAgent(admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(admin, created.agent.id, { canManageAccounting: true })
    return { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
  }
  const executor: Executor = async (op, _c, ctx) => {
    const id = op.params!.id as string
    if (op.operation === 'sendQuote') return { ok: true, response: JSON.parse(JSON.stringify(await sendQuote(ctx.actor, id, routes.sendQuote.body.parse(op.body ?? {}), ctx.idempotencyKey))) }
    if (op.operation === 'acceptQuote') return { ok: true, response: JSON.parse(JSON.stringify(await acceptQuote(ctx.actor, id, routes.acceptQuote.body.parse(op.body), ctx.idempotencyKey))) }
    return { ok: false, httpStatus: 400, code: 'unexpected' }
  }

  it('an agent drafts, plans and invoices directly; sending, answering and sharing are proposed', async () => {
    const w = await world()
    const bot = await agent(w.admin)
    const q = await draft(w, {}, bot)
    expect(q.createdBy).toBe(bot.userId)
    for (const [r, b] of [[routes.createQuote, {}], [routes.updateQuote, {}], [routes.setQuoteBillingPlan, {}], [routes.createQuoteInvoice, {}], [routes.deleteQuote, undefined]] as const) {
      expect(needsApproval(r, bot, b)).toBe(false)
    }
    for (const [r, b] of [[routes.sendQuote, { sentManually: true, version: 1 }], [routes.acceptQuote, {}], [routes.rejectQuote, {}], [routes.createQuoteShareLink, {}]] as const) {
      expect(needsApproval(r, bot, b)).toBe(true)
    }
    expect(routes.deleteQuote.confirm).toBe('destructive')
    const p = await createProposal(bot, { title: 'Envia el pressupost', reason: 'Llest', operations: [{ operation: 'sendQuote', params: { id: q.id }, body: { sentManually: true, version: q.version } }] })
    expect(p).toMatchObject({ status: 'pending', required: ['accounting'] })
    await expectFail(approveProposal(w.financeOnly, p.id, { version: p.version }, executor), 404)
    const done = await approveProposal(w.accountant, p.id, { version: p.version }, executor)
    expect(done.operations.map(o => (o.result as { status: string }).status)).toEqual(['done'])
    expect((await getQuote(bot, q.id)).number).toBe('P-2026-0001')
  })

  it('without the accounting flag every quote route answers 403', async () => {
    const w = await world()
    const q = await draft(w)
    const f = w.financeOnly
    await expectFail(createQuote(f, body({ clientId: w.client.id })), 403, 'accounting_forbidden')
    await expectFail(listQuotes(f), 403, 'accounting_forbidden')
    await expectFail(getQuote(f, q.id), 403, 'accounting_forbidden')
    await expectFail(patch(f, q.id, { version: q.version }), 403, 'accounting_forbidden')
    await expectFail(send(f, q.id), 403, 'accounting_forbidden')
    await expectFail(plan(f, q.id, { version: q.version, milestones: [] }), 403, 'accounting_forbidden')
    await expectFail(invoiceFrom(f, q.id), 403, 'accounting_forbidden')
    await expectFail(quotePdf(f, q.id), 403, 'accounting_forbidden')
    await expectFail(listQuoteRevisions(f, q.id), 403, 'accounting_forbidden')
    await expectFail(deleteQuote(f, q.id), 403, 'accounting_forbidden')
  })

  it('the mail draft carries the number it will take; without SMTP sending by email changes nothing', async () => {
    const w = await world()
    const q = await draft(w)
    expect(await getQuoteMailDraft(w.accountant, q.id)).toMatchObject({ to: ['factures@botiga.test'], subject: 'Minerva: pressupost P-2026-0001', attachmentName: 'P-2026-0001.pdf', mailAvailable: false })
    await expectFail(send(w.accountant, q.id, {}), 409, 'mail_unavailable')
    expect(await getQuote(w.accountant, q.id)).toMatchObject({ status: 'draft', number: null })
    await send(w.accountant, q.id, { sentManually: true, to: ['anna@botiga.test'] })
    const [ev] = await audits('quote.send')
    expect(ev!.changes).toMatchObject({ number: 'P-2026-0001', revision: 1, first: true, via: 'manual', recipients: 1 })
    expect(JSON.stringify(ev!.changes)).not.toContain('@')
  })

  it('a signed link opens the current sent revision\'s PDF; while a revision is a draft it opens nothing', async () => {
    const w = await world()
    const q = await draft(w)
    await expectFail(createShareLink(w.accountant, 'quote', q.id), 409, 'not_sent')
    const sent = await send(w.accountant, q.id)
    const link = await createShareLink(w.accountant, 'quote', q.id, { expiresInDays: 3 })
    expect(await listShareLinks(w.accountant, 'quote', q.id)).toEqual([expect.objectContaining({ id: link.id, resourceType: 'quote', status: 'active' })])
    const app = createApp()
    app.use(createRouter().get('/d/:token', serveShareLink))
    const web = toWebHandler(app)
    const open = () => web(new Request(`http://localhost${new URL(link.url).pathname}`, { headers: { 'x-forwarded-for': '192.0.2.9' } }))
    const res = await open()
    expect(res.status).toBe(200)
    expect(createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex')).toBe(sent.pdfSha256)
    const rev = await patch(w.accountant, q.id, { revise: true, version: sent.version })
    expect(rev.status).toBe('draft')
    expect((await open()).status).toBe(404)
    const sent2 = await send(w.accountant, q.id)
    const res2 = await open()
    expect(res2.status).toBe(200)
    expect(createHash('sha256').update(Buffer.from(await res2.arrayBuffer())).digest('hex')).toBe(sent2.pdfSha256)
    // Once sent, a quote stays with its client: a link given to one client never opens another client's revision.
    const other = await saveClient(w.admin, { name: 'Altra', legalName: 'Altra SL', locale: 'ca', status: 'active' })
    const rev2 = await patch(w.accountant, q.id, { revise: true, version: sent2.version, clientId: other.id }).catch(e => e)
    expect(rev2).toMatchObject({ statusCode: 400, data: { code: 'client_fixed' } })
    expect((await getQuote(w.accountant, q.id))).toMatchObject({ status: 'sent', client: { id: w.client.id } })
    // A draft never sent can still change client.
    const fresh = await draft(w, { plannedProjectId: null })
    expect((await patch(w.accountant, fresh.id, { version: fresh.version, clientId: other.id })).client.id).toBe(other.id)
  })
})
