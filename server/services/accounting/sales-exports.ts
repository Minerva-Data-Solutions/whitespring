// Sales exports (accounting-treasury OR-6, spec «Exportacions»): what the tax adviser needs about a company's sales
// without retyping it. Amounts are decimal strings in each document's currency (nothing is converted); the JSON adds
// them up per currency. CSV by default (`toCsv` neutralises formulas), JSON with `format=json`; as MCP or assistant
// tools, always JSON. Anyone with the accounting flag, agents included, reads them. A range of civil dates, `from`–`to`,
// at most 366 days (else 400 invalid_date_range).
//
//   invoices  the register of issued invoices and credit notes whose invoice date is in the range (drafts never; a
//             cancelled invoice stays, marked `cancelled`, and its credit notes too): one row per tax group of each
//             document (a rate and its percentage, or a «no tax» reason), as the document shows them; the document's
//             total and, for an invoice, what is paid and pending today go on its first row only, so a column adds up.
//             Client name and tax id are the ones frozen when it was issued. Invoices first, then credit notes, each
//             in number order.
//   payments  the payments received with a payment date in the range (of invoices of the company): date, invoice,
//             client, amount, currency, method and account; oldest first.
//
// Each one reads in a single read-only REPEATABLE READ transaction (`snapshot`), so a payment or a credit note committed
// meanwhile never shows in one row and not in another.
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { type DbOrTx } from '../../database'
import { bankAccounts, invoiceLines, invoicePayments, invoices, legalEntities, taxExemptions, taxRates } from '../../database/schema'
import type { Actor } from '../access/actor'
import { fail, notFound } from '../errors'
import { toCsv } from '../exports'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, id } from '../../utils/schemas'
import { requireAccounting } from './access'
import { today } from './documents'
import { snapshot } from './expense-exports'
import { paymentState } from './payments'

const format = z.enum(['csv', 'json']).optional().meta({ description: 'csv (default, a file) or json' })
/** Longest range: a whole leap year. */
export const MAX_RANGE_DAYS = 366
const range = {
  legalEntityId: id.meta({ description: 'The issuing company' }),
  from: dateOnly.meta({ description: 'First day, YYYY-MM-DD' }),
  to: dateOnly.meta({ description: 'Last day, YYYY-MM-DD (on or after `from`, at most 366 days counting both: else 400 invalid_date_range)' }),
}
export const InvoiceRegisterQuery = z.object({ ...range, format })
export const PaymentRegisterQuery = z.object({ ...range, format })
type Range = Omit<z.output<typeof InvoiceRegisterQuery>, 'format'>

const dayIndex = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000
function checkRange(q: Range) {
  const days = dayIndex(q.to) - dayIndex(q.from) + 1
  if (!(days >= 1 && days <= MAX_RANGE_DAYS)) fail(400, 'invalid_date_range')
}

async function companyOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  return e ?? notFound()
}

const m = (c: bigint | null) => (c === null ? null : fromCents(c))
const plus = (sum: bigint, v: string | null) => (v === null ? sum : sum + toCents(v))

// ---- the register of issued invoices

export async function invoiceRegister(actor: Actor, q: Range) {
  requireAccounting(actor)
  checkRange(q)
  return snapshot(db => invoiceRows(db, q))
}

type GroupKey = { kind: 'rate', taxRateId: string, percent: string } | { kind: 'exempt', taxExemptionId: string | null }
const keyOf = (g: GroupKey) => (g.kind === 'rate' ? `r:${g.taxRateId}:${g.percent}` : `e:${g.taxExemptionId}`)

async function invoiceRows(db: DbOrTx, q: Range) {
  const company = await companyOf(db, q.legalEntityId)
  const original = alias(invoices, 'original')
  const docs = await db.select({ inv: invoices, rectifiesNumber: original.number, ...paymentState(await today(db)) })
    .from(invoices).leftJoin(original, eq(original.id, invoices.rectifiesInvoiceId))
    .where(and(
      eq(invoices.legalEntityId, company.id), inArray(invoices.status, ['issued', 'cancelled']),
      sql`${invoices.issueDate} between ${q.from}::date and ${q.to}::date`,
    ))
    .orderBy(sql`case ${invoices.kind} when 'invoice' then 0 else 1 end`, sql`${invoices.number} collate "C"`, asc(invoices.id))
  const lines = docs.length
    ? await db.select({ invoiceId: invoiceLines.invoiceId, taxRateId: invoiceLines.taxRateId, taxPercent: invoiceLines.taxPercent, taxExemptionId: invoiceLines.taxExemptionId, base: invoiceLines.base, tax: invoiceLines.tax })
      .from(invoiceLines).where(inArray(invoiceLines.invoiceId, docs.map(d => d.inv.id))).orderBy(asc(invoiceLines.invoiceId), asc(invoiceLines.position))
    : []
  const rateIds = [...new Set(lines.flatMap(l => (l.taxRateId ? [l.taxRateId] : [])))]
  const exemptionIds = [...new Set(lines.flatMap(l => (l.taxExemptionId ? [l.taxExemptionId] : [])))]
  const rates = new Map((rateIds.length ? await db.select({ id: taxRates.id, name: taxRates.name }).from(taxRates).where(inArray(taxRates.id, rateIds)) : []).map(r => [r.id, r.name]))
  const exemptions = new Map((exemptionIds.length ? await db.select({ id: taxExemptions.id, code: taxExemptions.code, label: taxExemptions.label }).from(taxExemptions).where(inArray(taxExemptions.id, exemptionIds)) : []).map(e => [e.id, e]))

  // The tax groups of each document, in the order they first appear (as the document shows them): the stored line
  // amounts already carry the global discount and the rate's tax spread over its lines, so their sums are the groups.
  const groupsOf = new Map<string, Map<string, { key: GroupKey, base: bigint, tax: bigint | null }>>()
  for (const l of lines) {
    const doc = groupsOf.get(l.invoiceId) ?? new Map()
    groupsOf.set(l.invoiceId, doc)
    const key: GroupKey = l.taxRateId ? { kind: 'rate', taxRateId: l.taxRateId, percent: l.taxPercent! } : { kind: 'exempt', taxExemptionId: l.taxExemptionId }
    const g = doc.get(keyOf(key)) ?? { key, base: 0n, tax: key.kind === 'rate' ? 0n : null }
    doc.set(keyOf(key), g)
    g.base += toCents(l.base)
    if (g.tax !== null) g.tax += toCents(l.tax ?? '0')
  }

  const rows = docs.flatMap(({ inv, rectifiesNumber, paidTotal, pendingTotal, paymentStatus, overdue }) => {
    const customer = inv.clientSnapshot!
    return [...(groupsOf.get(inv.id)?.values() ?? [])].map((g, i) => {
      const first = i === 0
      const exemption = g.key.kind === 'exempt' && g.key.taxExemptionId ? exemptions.get(g.key.taxExemptionId) : undefined
      return {
        invoiceId: inv.id, number: inv.number!, kind: inv.kind, status: inv.status as 'issued' | 'cancelled', cancelled: inv.status === 'cancelled',
        issueDate: inv.issueDate!, operationDate: inv.operationDate, dueDate: inv.dueDate, rectifiesNumber,
        clientName: customer.name, clientLegalName: customer.legalName, clientTaxId: customer.taxId, clientCountry: customer.country,
        currency: inv.currency, line: i + 1, taxKind: g.key.kind,
        taxName: g.key.kind === 'rate' ? rates.get(g.key.taxRateId) ?? null : exemption?.label ?? null,
        taxPercent: g.key.kind === 'rate' ? g.key.percent : null, exemptionCode: exemption?.code ?? null,
        base: fromCents(g.base), tax: m(g.tax),
        total: first ? inv.total : null, paidTotal: first ? paidTotal : null, pendingTotal: first ? pendingTotal : null,
        paymentStatus, overdue,
      }
    })
  })

  // Per currency: the columns added up, and the bases and taxes of each rate or reason across the documents.
  const totals = new Map<string, { documents: number, base: bigint, tax: bigint, total: bigint, paid: bigint, pending: bigint, groups: Map<string, { taxKind: 'rate' | 'exempt', taxName: string | null, taxPercent: string | null, exemptionCode: string | null, base: bigint, tax: bigint | null }> }>()
  for (const r of rows) {
    const t = totals.get(r.currency) ?? { documents: 0, base: 0n, tax: 0n, total: 0n, paid: 0n, pending: 0n, groups: new Map() }
    totals.set(r.currency, t)
    if (r.line === 1) t.documents++
    t.base += toCents(r.base)
    t.tax = plus(t.tax, r.tax)
    t.total = plus(t.total, r.total)
    t.paid = plus(t.paid, r.paidTotal)
    t.pending = plus(t.pending, r.pendingTotal)
    const gk = [r.taxKind, r.taxName, r.taxPercent, r.exemptionCode].join('\u0000')
    const g = t.groups.get(gk) ?? { taxKind: r.taxKind, taxName: r.taxName, taxPercent: r.taxPercent, exemptionCode: r.exemptionCode, base: 0n, tax: r.taxKind === 'rate' ? 0n : null }
    t.groups.set(gk, g)
    g.base += toCents(r.base)
    if (g.tax !== null) g.tax = plus(g.tax, r.tax)
  }
  return {
    legalEntityId: company.id, from: q.from, to: q.to,
    rows,
    totals: [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, t]) => ({
      currency, documents: t.documents, base: fromCents(t.base), tax: fromCents(t.tax), total: fromCents(t.total), paid: fromCents(t.paid), pending: fromCents(t.pending),
      taxGroups: [...t.groups.values()].map(g => ({ ...g, base: fromCents(g.base), tax: m(g.tax) })),
    })),
  }
}

const INVOICE_COLUMNS = [
  ['number', 'number'], ['kind', 'kind'], ['status', 'status'], ['issue_date', 'issueDate'], ['operation_date', 'operationDate'], ['due_date', 'dueDate'],
  ['rectifies_number', 'rectifiesNumber'], ['client_name', 'clientName'], ['client_legal_name', 'clientLegalName'], ['client_tax_id', 'clientTaxId'],
  ['client_country', 'clientCountry'], ['currency', 'currency'], ['line', 'line'], ['tax_kind', 'taxKind'], ['tax_name', 'taxName'],
  ['tax_percent', 'taxPercent'], ['exemption_code', 'exemptionCode'], ['base', 'base'], ['tax', 'tax'], ['total', 'total'], ['paid', 'paidTotal'],
  ['pending', 'pendingTotal'], ['payment_status', 'paymentStatus'], ['overdue', 'overdue'], ['cancelled', 'cancelled'],
] as const

export const invoiceRegisterCsv = (r: Awaited<ReturnType<typeof invoiceRegister>>) =>
  toCsv(INVOICE_COLUMNS.map(([h]) => h), r.rows.map(row => INVOICE_COLUMNS.map(([, k]) => row[k])))

// ---- the register of payments received

export async function paymentRegister(actor: Actor, q: Range) {
  requireAccounting(actor)
  checkRange(q)
  return snapshot(db => paymentRows(db, q))
}

async function paymentRows(db: DbOrTx, q: Range) {
  const company = await companyOf(db, q.legalEntityId)
  const found = await db.select({
    paymentId: invoicePayments.id, paidOn: invoicePayments.paidOn, invoiceId: invoices.id, invoiceNumber: invoices.number, customer: invoices.clientSnapshot,
    amount: invoicePayments.amount, currency: invoices.currency, method: invoicePayments.method, bankAccountId: invoicePayments.bankAccountId, bankAccountName: bankAccounts.name,
  }).from(invoicePayments).innerJoin(invoices, eq(invoices.id, invoicePayments.invoiceId)).leftJoin(bankAccounts, eq(bankAccounts.id, invoicePayments.bankAccountId))
    .where(and(eq(invoices.legalEntityId, company.id), sql`${invoicePayments.paidOn} between ${q.from}::date and ${q.to}::date`))
    .orderBy(asc(invoicePayments.paidOn), asc(invoicePayments.createdAt), asc(invoicePayments.id))
  const rows = found.map(({ customer, ...p }) => ({
    paymentId: p.paymentId, paidOn: p.paidOn, invoiceId: p.invoiceId, invoiceNumber: p.invoiceNumber!,
    clientName: customer!.name, clientTaxId: customer!.taxId, amount: p.amount, currency: p.currency, method: p.method,
    bankAccountId: p.bankAccountId, bankAccountName: p.bankAccountName,
  }))
  const totals = new Map<string, { count: number, amount: bigint }>()
  for (const r of rows) {
    const t = totals.get(r.currency) ?? { count: 0, amount: 0n }
    totals.set(r.currency, t)
    t.count++
    t.amount += toCents(r.amount)
  }
  return {
    legalEntityId: company.id, from: q.from, to: q.to, rows,
    totals: [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([currency, t]) => ({ currency, count: t.count, amount: fromCents(t.amount) })),
  }
}

const PAYMENT_COLUMNS = [
  ['paid_on', 'paidOn'], ['invoice_number', 'invoiceNumber'], ['client_name', 'clientName'], ['client_tax_id', 'clientTaxId'], ['amount', 'amount'],
  ['currency', 'currency'], ['method', 'method'], ['account', 'bankAccountName'],
] as const

export const paymentRegisterCsv = (r: Awaited<ReturnType<typeof paymentRegister>>) =>
  toCsv(PAYMENT_COLUMNS.map(([h]) => h), r.rows.map(row => PAYMENT_COLUMNS.map(([, k]) => row[k])))
