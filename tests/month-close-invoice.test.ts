// v0.24.0 accounting-invoicing OR-9 (behaviour 13): a closed month becomes an invoice draft with one line per frozen
// line, its total exactly the close's; issuing that invoice marks the close «sent» with the number; a close with an
// issued invoice cannot be reopened, and reopening one with a draft removes the draft. Agents propose it.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { needsApproval } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb } from '../server/database'
import { auditEvents, internalMemberships, invoices, monthCloses } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { deleteInvoice, getInvoice, listInvoices, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { invoiceMonthClose } from '../server/services/accounting/month-close-invoice'
import { createTaxExemption, createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { createArea } from '../server/services/areas'
import { saveClient } from '../server/services/clients'
import { createHourlyRate } from '../server/services/hourly'
import { closeGroup, groupDetail, markSent, reopenClose, setFixedAmount, unmarkSent } from '../server/services/month-close'
import { createProject } from '../server/services/projects'
import { approveProposal, createProposal, type Executor } from '../server/services/proposals'
import { addDirectCost } from '../server/services/rates'
import { saveLegalEntity } from '../server/services/settings'
import { createTask } from '../server/services/tasks'
import { createEntry } from '../server/services/time'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

async function flagged(role: 'member' | 'admin', name: string, flags: { canManageAccounting?: boolean, canViewFinance?: boolean }) {
  const u = await makeUser(role, name)
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, u.userId))
  return loadActor(u.userId)
}

const fiscal = { legalName: 'Exemple Serveis SL', taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella' }

/**
 * October for Botiga, issued by Minerva (Andorra, IGI 4.5 % by default): 75 min of support at 60 €/h (15 min), 20 min of
 * maintenance at 50 €/h (by the minute: 16.67 €, which 0.333 h × 50 cannot give), 1,500 € of a fixed-price web and a 120 €
 * rebillable licence. The accountant has the accounting flag only (no finance permission).
 */
async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await flagged('member', 'Mia', { canManageAccounting: true })
  const area = await createArea(admin, { name: 'Estudi', visibility: 'members' })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', currency: 'EUR', country: 'AD', active: true, ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI general', percent: '4.5', isDefault: true })
  await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Client de fora', legalText: 'Operació no subjecta.', isForeignDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active' })
  const support = await createProject(admin, { areaId: area.id, clientId: client.id, legalEntityId: minerva.id, name: 'Suport', status: 'active', contractType: 'hourly', billingIncrementMinutes: 15 })
  const care = await createProject(admin, { areaId: area.id, clientId: client.id, legalEntityId: minerva.id, name: 'Manteniment', status: 'active', contractType: 'hourly', billingIncrementMinutes: 1 })
  const web = await createProject(admin, { areaId: area.id, clientId: client.id, legalEntityId: minerva.id, name: 'Web', status: 'active', agreedAmount: '3000.00' })
  await createHourlyRate(admin, support.id, { hourlyAmount: '60.00', validFrom: '2026-01-01' })
  await createHourlyRate(admin, care.id, { hourlyAmount: '50.00', validFrom: '2026-01-01' })
  const tickets = await createTask(admin, support.id, { title: 'Tiquets' })
  const fixes = await createTask(admin, care.id, { title: 'Revisions' })
  const at = (iso: string, minutes: number) => ({ startedAt: new Date(iso), endedAt: new Date(new Date(iso).getTime() + minutes * 60000) })
  await createEntry(admin, { taskId: tickets.id, ...at('2026-10-05T08:00:00Z', 75) })
  await createEntry(admin, { taskId: fixes.id, ...at('2026-10-06T08:00:00Z', 20) })
  await setFixedAmount(admin, { month: '2026-10', projectId: web.id, amount: '1500.00', reason: 'Primera meitat' })
  await addDirectCost(admin, web.id, { description: 'Llicències', amount: '120.00', currency: 'EUR', incurredOn: '2026-10-10', rebillable: true })
  const key = { clientId: client.id, legalEntityId: minerva.id, currency: 'EUR' }
  const close = await closeGroup(admin, { month: '2026-10', ...key })
  return { admin, accountant, area, minerva, igi, client, support, care, web, key, close }
}

const issue = (actor: Actor, inv: { id: string, version: number }) => issueInvoice(actor, inv.id, { version: inv.version })

describe('invoice from a month close (behaviour 13)', () => {
  it('a closed month gives a draft with one line per frozen line, the close\'s total exactly, and the proposed tax', async () => {
    const w = await world()
    expect(w.close).toMatchObject({ status: 'closed', total: '1711.67', invoice: null })
    const inv = await invoiceMonthClose(w.accountant, w.close.id!)
    expect(inv).toMatchObject({
      status: 'draft', kind: 'invoice', client: { id: w.client.id }, legalEntity: { id: w.minerva.id }, currency: 'EUR',
      operationDate: '2026-10-31', netTotal: '1711.67', monthClose: { id: w.close.id, month: '2026-10' },
    })
    expect(inv.lines.map(l => [l.description, l.quantity, l.unit, l.unitPrice, l.amount])).toEqual([
      ['Manteniment · 0,33 h a 50,00 EUR/h (octubre del 2026)', '1.000', 'unit', '16.67', '16.67'],
      ['Suport · hores (octubre del 2026)', '1.250', 'hour', '60.00', '75.00'],
      ['Web · Primera meitat', '1.000', 'unit', '1500.00', '1500.00'],
      ['Web · Llicències', '1.000', 'unit', '120.00', '120.00'],
    ])
    // The usual rule: same country as the company → its default rate.
    expect(inv.lines.every(l => l.taxRateId === w.igi.id && l.taxPercent === '4.500')).toBe(true)
    expect([inv.taxTotal, inv.total]).toEqual(['77.03', '1788.70'])
    expect((await listInvoices(w.accountant, {})).items.find(i => i.id === inv.id)).toMatchObject({
      monthClose: { id: w.close.id, month: '2026-10' }, quote: null, firstLine: 'Manteniment · 0,33 h a 50,00 EUR/h (octubre del 2026)', lineCount: 4,
    })
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.invoice).toEqual({ id: inv.id, number: null, status: 'draft' })
    expect(g.version).toBe(w.close.version! + 1)
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.create'))
    expect(ev).toMatchObject({ resourceId: inv.id, changes: expect.objectContaining({ monthCloseId: w.close.id }) })
  })

  it('only a closed month without a live invoice; a sent one or one without issuing company is refused', async () => {
    const w = await world()
    const inv = await invoiceMonthClose(w.accountant, w.close.id!)
    await expectFail(invoiceMonthClose(w.accountant, w.close.id!), 409, 'already_invoiced')
    // Deleting the draft by hand frees the close.
    await deleteInvoice(w.accountant, inv.id)
    expect((await groupDetail(w.admin, '2026-10', w.key)).invoice).toBeNull()
    const again = await invoiceMonthClose(w.accountant, w.close.id!)
    await deleteInvoice(w.accountant, again.id)
    // Sent by hand (invoiced elsewhere): not again.
    const g = await groupDetail(w.admin, '2026-10', w.key)
    await markSent(w.admin, g.id!, { version: g.version!, externalRef: 'AK-1' })
    await expectFail(invoiceMonthClose(w.accountant, w.close.id!), 409, 'close_sent')
    // A group without an issuing company has nobody to issue it.
    const loose = await createProject(w.admin, { areaId: w.area.id, clientId: w.client.id, name: 'Formació', status: 'active', contractType: 'hourly' })
    await createHourlyRate(w.admin, loose.id, { hourlyAmount: '40.00', validFrom: '2026-01-01' })
    const t = await createTask(w.admin, loose.id, { title: 'Sessió' })
    await createEntry(w.admin, { taskId: t.id, startedAt: new Date('2026-10-07T08:00:00Z'), endedAt: new Date('2026-10-07T09:00:00Z') })
    const bare = await closeGroup(w.admin, { month: '2026-10', clientId: w.client.id, legalEntityId: null, currency: 'EUR' })
    await expectFail(invoiceMonthClose(w.accountant, bare.id!), 409, 'close_without_legal_entity')
    await expectFail(invoiceMonthClose(w.accountant, '00000000-0000-4000-8000-000000000000'), 404)
  })

  it('needs the accounting flag; the finance permission alone is not enough', async () => {
    const w = await world()
    const fina = await flagged('member', 'Fina', { canViewFinance: true })
    await expectFail(invoiceMonthClose(fina, w.close.id!), 403, 'accounting_forbidden')
  })

  it('issuing the invoice marks the close sent with its number and date; reopening and unsending are then refused', async () => {
    const w = await world()
    const inv = await invoiceMonthClose(w.accountant, w.close.id!)
    const done = await issue(w.accountant, inv)
    expect(done.status).toBe('issued')
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g).toMatchObject({ status: 'sent', externalRef: done.number, externalDate: done.issueDate, invoice: { id: inv.id, number: done.number, status: 'issued' } })
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'month_close.sent'))
    expect(ev).toMatchObject({ resourceId: w.close.id, actorId: w.accountant.userId, changes: expect.objectContaining({ externalRef: done.number, invoiceId: inv.id }) })
    await expectFail(reopenClose(w.admin, g.id!, { version: g.version!, reason: 'Error' }), 409, 'has_invoice')
    await expectFail(unmarkSent(w.admin, g.id!, { version: g.version! }), 409, 'has_invoice')
    await expectFail(markSent(w.admin, g.id!, { version: g.version!, externalRef: 'AK-9' }), 409, 'has_invoice')

    // Cancelling it with a full credit note does not reopen the close; once unsent, it can be invoiced again.
    const cn = await createCreditNote(w.accountant, inv.id, { reason: 'Client equivocat', full: true })
    await issue(w.accountant, cn)
    let after = await groupDetail(w.admin, '2026-10', w.key)
    expect(after).toMatchObject({ status: 'sent', invoice: { id: inv.id, status: 'cancelled' } })
    after = await unmarkSent(w.admin, after.id!, { version: after.version! })
    const second = await invoiceMonthClose(w.accountant, w.close.id!)
    expect(second.netTotal).toBe('1711.67')
    expect((await groupDetail(w.admin, '2026-10', w.key)).invoice).toEqual({ id: second.id, number: null, status: 'draft' })
  })

  it('reopening a close with a draft removes the draft (audited) and the month changes again', async () => {
    const w = await world()
    const inv = await invoiceMonthClose(w.accountant, w.close.id!)
    const g = await groupDetail(w.admin, '2026-10', w.key)
    const r = await reopenClose(w.admin, g.id!, { version: g.version!, reason: 'Faltava una sessió' })
    expect(r).toMatchObject({ status: 'draft', id: null })
    expect(await getDb().select().from(invoices).where(eq(invoices.id, inv.id))).toEqual([])
    const [ev] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'invoice.delete'))
    expect(ev).toMatchObject({ resourceId: inv.id, actorId: w.admin.userId, changes: expect.objectContaining({ monthCloseId: w.close.id, reason: 'month_close.reopen' }) })
    expect(await getDb().select().from(monthCloses)).toEqual([])
  })

  it('a draft edited by hand still marks the close sent when issued', async () => {
    const w = await world()
    const inv = await invoiceMonthClose(w.accountant, w.close.id!)
    const edited = await updateInvoice(w.accountant, inv.id, { version: inv.version, issueDate: '2026-11-03' })
    const done = await issue(w.accountant, edited)
    expect(await groupDetail(w.admin, '2026-10', w.key)).toMatchObject({ status: 'sent', externalRef: done.number, externalDate: '2026-11-03' })
    expect((await getInvoice(w.accountant, inv.id)).monthClose).toEqual({ id: w.close.id, month: '2026-10' })
  })
})

describe('agents (behaviour 7)', () => {
  const serviceExecutor: Executor = async (op, _c, ctx) => {
    if (op.operation === 'invoiceMonthClose') return { ok: true, response: await invoiceMonthClose(ctx.actor, op.params!.id as string, ctx.idempotencyKey) }
    return { ok: false, httpStatus: 400, code: 'unexpected' }
  }

  it('an agent with the flag proposes it; a person with the flag approves it', async () => {
    const w = await world()
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'write' as const }
    expect(routes.invoiceMonthClose.approval).toBe('accounting')
    expect(needsApproval(routes.invoiceMonthClose, bot, undefined)).toBe(true)
    expect(needsApproval(routes.invoiceMonthClose, w.accountant, undefined)).toBe(false)
    const p = await createProposal(bot, { title: 'Factura d\'octubre de Botiga', reason: 'Mes tancat', operations: [{ operation: 'invoiceMonthClose', params: { id: w.close.id! } }] })
    expect(p).toMatchObject({ status: 'pending', required: ['accounting'] })
    await approveProposal(w.accountant, p.id, { version: p.version }, serviceExecutor)
    const g = await groupDetail(w.admin, '2026-10', w.key)
    expect(g.invoice).toMatchObject({ status: 'draft' })
    expect((await getInvoice(w.accountant, g.invoice!.id)).createdBy).toBe(w.accountant.userId)
  })
})
