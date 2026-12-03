// v0.29.0 accounting-treasury OR-6: the sales registers for the tax adviser (behaviour 8). The register of a quarter
// has the issued invoices and credit notes of the quarter (drafts never; a cancelled invoice marked), one row per tax
// group with base and tax after discounts, and paid and pending today; the payments register has the payments of the
// quarter. JSON and CSV say the same, formulas are neutralised, the range is limited, everything is read in one
// snapshot, another company's documents are never in it. Only with the accounting flag; agents read them as MCP tools.
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { getDb, type Tx } from '../server/database'
import { internalMemberships, invoiceLines, invoicePayments } from '../server/database/schema'
import { inputSchemaFor, toolsFor } from '../server/mcp/tools'
import { actorFromBearer, loadActor, type Actor } from '../server/services/access/actor'
import { createBankAccount } from '../server/services/accounting/config'
import { createInvoice, updateInvoice } from '../server/services/accounting/invoices'
import { createCreditNote, issueInvoice } from '../server/services/accounting/issue'
import { createInvoicePayment } from '../server/services/accounting/payments'
import { invoiceRegister, invoiceRegisterCsv, paymentRegister, paymentRegisterCsv } from '../server/services/accounting/sales-exports'
import { createTaxExemption, createTaxRate } from '../server/services/accounting/taxes'
import { createAgent, updateAgent } from '../server/services/agents'
import { saveClient } from '../server/services/clients'
import { saveLegalEntity } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'
import { connect } from './mcp-client'

beforeEach(async () => {
  await resetDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

async function setFlags(userId: string, flags: Partial<typeof internalMemberships.$inferInsert>) {
  await getDb().update(internalMemberships).set(flags).where(eq(internalMemberships.userId, userId))
  return loadActor(userId)
}

const fiscal = { taxId: 'L-123456-A', addressLine1: 'Av. Meritxell 1', postalCode: 'AD500', city: 'Andorra la Vella', country: 'AD', active: true }
const Q4 = { from: '2026-10-01', to: '2026-12-31' }

async function world() {
  const admin = await makeUser('admin', 'Admin')
  const accountant = await setFlags((await makeUser('member', 'Comptable')).userId, { canManageAccounting: true })
  const minerva = await saveLegalEntity(admin, { name: 'Minerva', legalName: 'Minerva Data Solutions SL', currency: 'EUR', ...fiscal })
  const other = await saveLegalEntity(admin, { name: 'Altra', legalName: 'Altra SL', currency: 'EUR', ...fiscal })
  const igi = await createTaxRate(admin, minerva.id, { name: 'IGI general', percent: '4.5', isDefault: true })
  const reduced = await createTaxRate(admin, minerva.id, { name: 'IGI reduït', percent: '1' })
  const exempt = await createTaxExemption(admin, minerva.id, { code: 'export', label: 'Exportació', legalText: 'Exempt per exportació' })
  const otherIgi = await createTaxRate(admin, other.id, { name: 'IGI', percent: '4.5', isDefault: true })
  const client = await saveClient(admin, { name: 'Botiga', legalName: 'Botiga Central SA', taxId: 'A-700000-B', addressLine1: 'Carrer Major 3', postalCode: 'AD700', city: 'Escaldes', country: 'AD', locale: 'ca', status: 'active', dueDays: 15 })
  const formula = await saveClient(admin, { name: '=CMD()', legalName: '=CMD() SL', taxId: '+34 B1', addressLine1: 'Carrer 1', postalCode: 'AD100', city: 'Canillo', country: 'AD', locale: 'ca', status: 'active' })
  const bank = await createBankAccount(admin, minerva.id, routes.createBankAccount.body.parse({ name: 'Compte principal', iban: 'AD1200012030200359100100', currency: 'EUR' }))
  return { admin, accountant, minerva, other, igi, reduced, exempt, otherIgi, client, formula, bank }
}
type World = Awaited<ReturnType<typeof world>>

async function issued(w: World, input: Record<string, unknown>) {
  const d = await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.minerva.id, clientId: w.client.id, ...input }))
  return issueInvoice(w.accountant, d.id, { version: d.version })
}
const line = (unitPrice: string, tax: Record<string, string>) => ({ description: 'Feina', quantity: '1', unitPrice, ...tax })
const pay = (w: World, invoiceId: string, amount: string, paidOn: string, extra: Record<string, unknown> = {}) =>
  createInvoicePayment(w.accountant, invoiceId, routes.createInvoicePayment.body.parse({ amount, paidOn, method: 'transfer', ...extra }))

/** A company's sales around the fourth quarter of 2026, with every case the registers handle. */
async function sales(w: World) {
  const rate = { taxRateId: w.igi.id }
  const a = await issued(w, { issueDate: '2026-09-20', lines: [line('100', rate)] }) // Q3: out of the register
  // Three tax groups and a 10 % global discount: bases 900 / 180 / 270, taxes 40.50 / 1.80 / none.
  const b = await issued(w, { issueDate: '2026-10-01', discount: { kind: 'percent', value: '10' }, lines: [line('1000', rate), line('200', { taxRateId: w.reduced.id }), line('300', { taxExemptionId: w.exempt.id })] })
  const c = await issued(w, { issueDate: '2026-10-15', lines: [line('200', rate)] })
  const d = await issued(w, { issueDate: '2026-11-20', dueDate: '2026-11-25', clientId: w.formula.id, lines: [line('50', rate)] })
  const e = await issued(w, { issueDate: '2026-11-25', currency: 'USD', lines: [line('100', { taxExemptionId: w.exempt.id })] })
  // A draft dated in the quarter: never in it.
  await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.minerva.id, clientId: w.client.id, issueDate: '2026-11-30', lines: [line('70', rate)] }))
  // C is cancelled by a full credit note on 10 November.
  const cnDraft = await createCreditNote(w.accountant, c.id, { reason: 'Error', full: true })
  const cnDated = await updateInvoice(w.accountant, cnDraft.id, routes.updateInvoice.body.parse({ issueDate: '2026-11-10', version: cnDraft.version }))
  const cn = await issueInvoice(w.accountant, cnDated.id, { version: cnDated.version })
  // Another company, same quarter: never in it.
  const od = await createInvoice(w.accountant, routes.createInvoice.body.parse({ legalEntityId: w.other.id, clientId: w.client.id, issueDate: '2026-10-10', lines: [line('999', { taxRateId: w.otherIgi.id })] }))
  const o = await issueInvoice(w.accountant, od.id, { version: od.version })
  await pay(w, a.id, '4.50', '2026-09-25') // Q3
  await pay(w, a.id, '100.00', '2026-10-05')
  await pay(w, b.id, '500.00', '2026-11-02', { bankAccountId: w.bank.id })
  await pay(w, e.id, '100.00', '2026-12-01', { method: 'cash' })
  await pay(w, o.id, '10.00', '2026-10-12')
  return { a, b, c, d, e, cn, o }
}

describe('the register of issued invoices (behaviour 8)', () => {
  it('a quarter: its issued invoices and credit notes, one row per tax group, paid and pending today, totals per currency', async () => {
    const w = await world()
    const s = await sales(w)
    const r = await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 })
    expect(r).toMatchObject({ legalEntityId: w.minerva.id, ...Q4 })
    // Invoices in number order, then credit notes; no draft, nothing of Q3 nor of the other company.
    expect(r.rows.map(x => [x.number, x.line])).toEqual([[s.b.number, 1], [s.b.number, 2], [s.b.number, 3], [s.c.number, 1], [s.d.number, 1], [s.e.number, 1], [s.cn.number, 1]])
    const common = { kind: 'invoice', status: 'issued', cancelled: false, clientName: 'Botiga', clientLegalName: 'Botiga Central SA', clientTaxId: 'A-700000-B', clientCountry: 'AD', currency: 'EUR', rectifiesNumber: null }
    expect(r.rows[0]).toEqual({
      ...common, invoiceId: s.b.id, number: s.b.number, issueDate: '2026-10-01', operationDate: null, dueDate: '2026-10-16',
      line: 1, taxKind: 'rate', taxName: 'IGI general', taxPercent: '4.500', exemptionCode: null, base: '900.00', tax: '40.50',
      total: '1392.30', paidTotal: '500.00', pendingTotal: '892.30', paymentStatus: 'partial', overdue: true,
    })
    // The document's amounts on its first row only; the state on every row.
    expect(r.rows[1]).toMatchObject({ line: 2, taxKind: 'rate', taxName: 'IGI reduït', taxPercent: '1.000', base: '180.00', tax: '1.80', total: null, paidTotal: null, pendingTotal: null, paymentStatus: 'partial', overdue: true })
    expect(r.rows[2]).toMatchObject({ line: 3, taxKind: 'exempt', taxName: 'Exportació', taxPercent: null, exemptionCode: 'export', base: '270.00', tax: null, total: null })
    // Cancelled by its credit note: still in the register, marked, nothing pending.
    expect(r.rows[3]).toMatchObject({ number: s.c.number, status: 'cancelled', cancelled: true, base: '200.00', tax: '9.00', total: '209.00', paidTotal: '0.00', pendingTotal: '0.00', paymentStatus: null, overdue: false })
    expect(r.rows[4]).toMatchObject({ clientName: '=CMD()', base: '50.00', tax: '2.25', total: '52.25', paidTotal: '0.00', pendingTotal: '52.25', paymentStatus: 'unpaid', overdue: true })
    expect(r.rows[5]).toMatchObject({ currency: 'USD', taxKind: 'exempt', base: '100.00', tax: null, total: '100.00', paidTotal: '100.00', pendingTotal: '0.00', paymentStatus: 'paid', overdue: false })
    expect(r.rows[6]).toMatchObject({
      kind: 'credit_note', status: 'issued', cancelled: false, issueDate: '2026-11-10', rectifiesNumber: s.c.number,
      base: '-200.00', tax: '-9.00', total: '-209.00', paidTotal: null, pendingTotal: null, paymentStatus: null, overdue: false,
    })
    // Per currency, the columns added up (the credit note subtracts) and each rate or reason across the documents.
    expect(r.totals).toEqual([
      {
        currency: 'EUR', documents: 4, base: '1400.00', tax: '44.55', total: '1444.55', paid: '500.00', pending: '944.55',
        taxGroups: [
          { taxKind: 'rate', taxName: 'IGI general', taxPercent: '4.500', exemptionCode: null, base: '950.00', tax: '42.75' },
          { taxKind: 'rate', taxName: 'IGI reduït', taxPercent: '1.000', exemptionCode: null, base: '180.00', tax: '1.80' },
          { taxKind: 'exempt', taxName: 'Exportació', taxPercent: null, exemptionCode: 'export', base: '270.00', tax: null },
        ],
      },
      { currency: 'USD', documents: 1, base: '100.00', tax: '0.00', total: '100.00', paid: '100.00', pending: '0.00', taxGroups: [{ taxKind: 'exempt', taxName: 'Exportació', taxPercent: null, exemptionCode: 'export', base: '100.00', tax: null }] },
    ])
    // The groups are the document's own: base and tax per group are what the invoice shows.
    expect(s.b.taxGroups.map(g => [g.base, g.tax])).toEqual(r.rows.slice(0, 3).map(x => [x.base, x.tax]))
    // The third quarter has A only; a range with nothing is empty.
    expect((await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, from: '2026-07-01', to: '2026-09-30' })).rows.map(x => x.number)).toEqual([s.a.number])
    expect(await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, from: '2025-01-01', to: '2025-12-31' })).toEqual({ legalEntityId: w.minerva.id, from: '2025-01-01', to: '2025-12-31', rows: [], totals: [] })
    // The other company's register has its own invoice only.
    expect((await invoiceRegister(w.accountant, { legalEntityId: w.other.id, ...Q4 })).rows.map(x => x.number)).toEqual([s.o.number])
  })

  it('CSV and JSON say the same, snake_case headers, formulas neutralised, negative amounts stay numbers', async () => {
    const w = await world()
    const s = await sales(w)
    const r = await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 })
    const lines = invoiceRegisterCsv(r).replace(/^﻿/, '').split('\r\n')
    expect(lines[0]).toBe('number,kind,status,issue_date,operation_date,due_date,rectifies_number,client_name,client_legal_name,client_tax_id,client_country,currency,line,tax_kind,tax_name,tax_percent,exemption_code,base,tax,total,paid,pending,payment_status,overdue,cancelled')
    expect(lines).toHaveLength(r.rows.length + 2) // header, rows, trailing newline
    expect(lines[1]).toBe(`${s.b.number},invoice,issued,2026-10-01,,2026-10-16,,Botiga,Botiga Central SA,A-700000-B,AD,EUR,1,rate,IGI general,4.500,,900.00,40.50,1392.30,500.00,892.30,partial,true,false`)
    expect(lines[5]).toBe(`${s.d.number},invoice,issued,2026-11-20,,2026-11-25,,'=CMD(),'=CMD() SL,'+34 B1,AD,EUR,1,rate,IGI general,4.500,,50.00,2.25,52.25,0.00,52.25,unpaid,true,false`)
    expect(lines[7]).toBe(`${s.cn.number},credit_note,issued,2026-11-10,,${s.cn.dueDate ?? ''},${s.c.number},Botiga,Botiga Central SA,A-700000-B,AD,EUR,1,rate,IGI general,4.500,,-200.00,-9.00,-209.00,,,,false,false`)
    // Every row: the number, base and tax columns are the JSON's.
    const cells = lines.slice(1, -1).map(l => l.split(','))
    expect(cells.map(c => [c[0], c[17], c[18]])).toEqual(r.rows.map(x => [x.number, x.base, x.tax ?? '']))
  })

  it('one consistent read: a change committed during the export never shows in it', async () => {
    const w = await world()
    const s = await sales(w)
    const before = await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 })
    let result!: ReturnType<typeof invoiceRegister>
    await getDb().transaction(async (tx: Tx) => {
      // The export reads the documents, then waits on their lines while this one changes lines and payments.
      await tx.execute(sql.raw('lock table invoice_lines in access exclusive mode'))
      result = invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 })
      result.catch(() => {})
      for (let i = 0; ; i++) {
        const { rows } = await getDb().execute<{ n: number }>(sql`select count(*)::int as n from pg_locks where not granted and relation = 'invoice_lines'::regclass`)
        if (rows[0]!.n > 0) break
        if (i > 500) throw new Error('the export never waited')
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      await tx.update(invoiceLines).set({ base: '1.00' }).where(eq(invoiceLines.invoiceId, s.b.id))
      await tx.insert(invoicePayments).values({ invoiceId: s.d.id, paidOn: '2026-12-02', amount: '52.25', method: 'cash', createdBy: w.admin.userId })
    })
    expect(await result).toEqual(before)
  })
})

describe('the register of payments (behaviour 8)', () => {
  it('the payments of a range of the company, oldest first, with invoice, client, method and account; totals per currency', async () => {
    const w = await world()
    const s = await sales(w)
    const r = await paymentRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 })
    expect(r.rows.map(p => [p.paidOn, p.invoiceNumber, p.amount, p.currency, p.method, p.bankAccountName])).toEqual([
      ['2026-10-05', s.a.number, '100.00', 'EUR', 'transfer', null],
      ['2026-11-02', s.b.number, '500.00', 'EUR', 'transfer', 'Compte principal'],
      ['2026-12-01', s.e.number, '100.00', 'USD', 'cash', null],
    ])
    expect(r.rows[1]).toEqual({
      paymentId: expect.any(String), paidOn: '2026-11-02', invoiceId: s.b.id, invoiceNumber: s.b.number, clientName: 'Botiga', clientTaxId: 'A-700000-B',
      amount: '500.00', currency: 'EUR', method: 'transfer', bankAccountId: w.bank.id, bankAccountName: 'Compte principal',
    })
    expect(r.totals).toEqual([{ currency: 'EUR', count: 2, amount: '600.00' }, { currency: 'USD', count: 1, amount: '100.00' }])
    // What the register of invoices says is paid today adds up with the payments of every quarter.
    const q3 = await paymentRegister(w.accountant, { legalEntityId: w.minerva.id, from: '2026-07-01', to: '2026-09-30' })
    expect(q3.rows.map(p => [p.invoiceNumber, p.amount])).toEqual([[s.a.number, '4.50']])
    expect((await paymentRegister(w.accountant, { legalEntityId: w.other.id, ...Q4 })).rows.map(p => p.invoiceNumber)).toEqual([s.o.number])

    const lines = paymentRegisterCsv(r).replace(/^﻿/, '').split('\r\n')
    expect(lines[0]).toBe('paid_on,invoice_number,client_name,client_tax_id,amount,currency,method,account')
    expect(lines.slice(1, -1)).toEqual([
      `2026-10-05,${s.a.number},Botiga,A-700000-B,100.00,EUR,transfer,`,
      `2026-11-02,${s.b.number},Botiga,A-700000-B,500.00,EUR,transfer,Compte principal`,
      `2026-12-01,${s.e.number},Botiga,A-700000-B,100.00,USD,cash,`,
    ])
  })
})

describe('the range', () => {
  it('civil dates, `to` on or after `from`, at most 366 days counting both', async () => {
    const w = await world()
    const q = (from: string, to: string) => ({ legalEntityId: w.minerva.id, from, to })
    for (const fn of [invoiceRegister, paymentRegister]) {
      await expectFail(fn(w.accountant, q('2026-12-31', '2026-10-01')), 400, 'invalid_date_range')
      await expectFail(fn(w.accountant, q('2026-01-01', '2027-01-02')), 400, 'invalid_date_range')
      expect((await fn(w.accountant, q('2024-01-01', '2024-12-31'))).rows).toEqual([]) // a leap year
      expect((await fn(w.accountant, q('2026-01-01', '2027-01-01'))).rows).toEqual([])
      expect((await fn(w.accountant, q('2026-10-01', '2026-10-01'))).rows).toEqual([])
      await expectFail(fn(w.accountant, { ...q('2026-10-01', '2026-12-31'), legalEntityId: '00000000-0000-4000-8000-000000000000' }), 404, 'not_found')
    }
    for (const c of [routes.exportInvoiceRegister, routes.exportPaymentRegister]) {
      expect(c.query.safeParse(q('2026-10', '2026-12-31')).success).toBe(false)
      expect(c.query.safeParse({ from: '2026-10-01', to: '2026-12-31' }).success).toBe(false)
      expect(c.query.parse({ ...q('2026-10-01', '2026-12-31'), format: 'json' })).toMatchObject({ format: 'json' })
    }
  })
})

describe('who reads them', () => {
  it('only with the accounting flag (finance is not enough); agents with the flag, a read token is enough', async () => {
    const w = await world()
    await sales(w)
    const finance = await setFlags((await makeUser('member', 'Economia')).userId, { canViewFinance: true })
    const member = await loadActor((await makeUser('member', 'Membre')).userId)
    for (const who of [finance, member]) {
      await expectFail(invoiceRegister(who, { legalEntityId: w.minerva.id, ...Q4 }), 403, 'accounting_forbidden')
      await expectFail(paymentRegister(who, { legalEntityId: w.minerva.id, ...Q4 }), 403, 'accounting_forbidden')
    }
    const created = await createAgent(w.admin, { name: 'Comptabot', scope: 'read', expiresInDays: null })
    const noFlag: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    await expectFail(invoiceRegister(noFlag, { legalEntityId: w.minerva.id, ...Q4 }), 403, 'accounting_forbidden')
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const agent: Actor = { ...(await loadActor(created.agent.id)), tokenId: created.id, scope: 'read' }
    for (const c of [routes.exportInvoiceRegister, routes.exportPaymentRegister]) expect(() => authorize(c, agent)).not.toThrow()
    expect((await invoiceRegister(agent, { legalEntityId: w.minerva.id, ...Q4 })).rows).toHaveLength(7)
    expect([routes.exportInvoiceRegister.produces, routes.exportPaymentRegister.produces]).toEqual(['text/csv', 'text/csv'])
  })

  it('over MCP: JSON tools without `format`, the same as the service; /invoices/register is not an invoice id', async () => {
    const w = await world()
    await sales(w)
    const created = await createAgent(w.admin, { name: 'Grok', scope: 'write', expiresInDays: null })
    await updateAgent(w.admin, created.agent.id, { canManageAccounting: true })
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    const tools = toolsFor(bot, new Set(['Accounting']))
    for (const n of ['exportInvoiceRegister', 'exportPaymentRegister']) {
      const t = tools.find(t => t.name === n)
      expect(t, n).toBeDefined()
      expect(Object.keys(inputSchemaFor(t!.contract).shape), n).not.toContain('format')
    }
    const mcp = await connect(created.token!, 'Accounting')
    const listed = await mcp.tools()
    expect(Object.keys(listed.find(t => t.name === 'exportInvoiceRegister')!.inputSchema.properties).sort()).toEqual(['from', 'legalEntityId', 'to'])
    const reg = (await mcp.call('exportInvoiceRegister', { legalEntityId: w.minerva.id, ...Q4 })).ok
    expect(reg).toEqual(JSON.parse(JSON.stringify(await invoiceRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 }))))
    const pays = (await mcp.call('exportPaymentRegister', { legalEntityId: w.minerva.id, ...Q4, format: 'csv' })).ok
    expect(pays).toEqual(JSON.parse(JSON.stringify(await paymentRegister(w.accountant, { legalEntityId: w.minerva.id, ...Q4 }))))
    const bad = (await mcp.call('exportInvoiceRegister', { legalEntityId: w.minerva.id, from: '2026-12-31', to: '2026-01-01' })).error
    expect(bad).toMatchObject({ code: 'invalid_date_range' })
  })
})
