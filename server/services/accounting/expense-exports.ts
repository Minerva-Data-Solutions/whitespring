// Expense exports and summary (accounting-expenses OR-8, spec «Exportacions», asset 15 §4): what the tax adviser needs
// without retyping it. Only `recorded` expenses (one «to confirm» is not in any book yet), of one company, by document
// date; archived ones only when asked (marked `archived`). Amounts are decimal strings in the company's currency, each
// tax line converted at the expense's rate exactly as its stored totals were (`computeExpenseTotals`); an expense in
// another currency without a rate is `incomplete`: its company-currency amounts are empty, never 0. CSV by default
// (`toCsv` neutralises formulas), JSON with `format=json`. Anyone with the accounting flag, agents included, reads them.
//
//   register     the purchase ledger: one row per tax line (base, rate, tax, regime, deductible part); the withholding
//                and the total belong to the expense and go on its first line only, so a column adds up.
//   withholdings per payee (supplier) and withholding type and percent, for a quarter or a year: base, percent, amount.
//   summary      per category: base, deductible and non-deductible tax, cost; the year's total of `entertainment`
//                categories (the 1 % limit is the adviser's to apply); how many are incomplete and how many to confirm.
//                Assets (accounting-assets OR-4): the part of an expense turned into assets is an investment, not a
//                cost — the costs leave it out and `investments` adds it up; `depreciation` is what the company's assets
//                depreciate in the months the period touches (until the current month when `to` is omitted).
//                Payrolls (v0.41.0, payroll-dividends 10): `personnel` adds up the payrolls of the months the period
//                touches (gross, employer CASS and their sum, the cost); they are no expense record, so they are never in
//                `categories`, `totals`, the register or the withholdings (no tax: out of the IGI).
//
// Each one reads in a single read-only REPEATABLE READ transaction (`snapshot`): its queries see the same moment, so an
// edit committed meanwhile never mixes an expense's old totals with its new tax lines (or one count with another).
import { and, asc, eq, inArray, isNotNull, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { snapshot, type DbOrTx } from '../../database'
import { assets, expenseCategories, expenses, expenseTaxLines, legalEntities, payrolls, suppliers, withholdingTypes } from '../../database/schema'
import type { Actor } from '../access/actor'
import { notFound } from '../errors'
import { csvOf } from '../exports'
import { fromCents, toCents } from '../../../shared/utils/money'
import { dateOnly, exportFormat as format, id } from '../../utils/schemas'
import { requireAccounting } from './access'
import { capitalizedSql } from './asset-links'
import { monthOf } from './asset-schedule'
import { depreciationOf } from './assets'
import { today } from './documents'
import { computeExpenseTotals } from './expense-totals'
import { divRound, scaled } from './totals'

const flag = z.enum(['true', 'false']).optional().transform(v => v === 'true')

export const ExpenseRegisterQuery = z.object({
  legalEntityId: id.meta({ description: 'The company whose purchase ledger it is' }),
  from: dateOnly.optional().meta({ description: 'Document date on or after' }),
  to: dateOnly.optional().meta({ description: 'Document date on or before' }),
  includeArchived: flag.meta({ description: 'true: archived expenses too, marked `archived`' }),
  format,
})
export const ExpenseWithholdingsQuery = z.object({
  legalEntityId: id,
  year: z.coerce.number().int().min(2000).max(2100).meta({ description: 'Year of the document dates' }),
  quarter: z.coerce.number().int().min(1).max(4).optional().meta({ description: '1–4; omitted = the whole year' }),
  format,
})
export const ExpenseSummaryQuery = z.object({
  legalEntityId: id,
  from: dateOnly.optional().meta({ description: 'Document date on or after' }),
  to: dateOnly.optional().meta({ description: 'Document date on or before; its year (default this year) is the year of the entertainment total' }),
})

async function companyOf(db: DbOrTx, legalEntityId: string) {
  const [e] = await db.select({ id: legalEntities.id, currency: legalEntities.currency }).from(legalEntities).where(eq(legalEntities.id, legalEntityId))
  return e ?? notFound()
}

const between = (from?: string, to?: string) => and(
  from ? sql`${expenses.issueDate} >= ${from}::date` : undefined,
  to ? sql`${expenses.issueDate} <= ${to}::date` : undefined,
)
const m = (c: bigint | null) => (c === null ? null : fromCents(c))

// ---- the purchase ledger

export async function expenseRegister(actor: Actor, q: Omit<z.output<typeof ExpenseRegisterQuery>, 'format'>) {
  requireAccounting(actor)
  return snapshot(db => registerRows(db, q))
}

async function registerRows(db: DbOrTx, q: Omit<z.output<typeof ExpenseRegisterQuery>, 'format'>) {
  const company = await companyOf(db, q.legalEntityId)
  const rows = await db.select({
    e: expenses, supplierName: suppliers.name, supplierTaxId: suppliers.taxId, supplierCountry: suppliers.country, category: expenseCategories.name,
    withholdingName: withholdingTypes.name,
  }).from(expenses).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .leftJoin(withholdingTypes, eq(withholdingTypes.id, expenses.withholdingTypeId))
    .where(and(
      eq(expenses.legalEntityId, company.id), eq(expenses.status, 'recorded'), q.includeArchived ? undefined : isNull(expenses.archivedAt), between(q.from, q.to),
    ))
    // The ledger's order: the register number (order of entry), then the lines.
    .orderBy(sql`${expenses.registerNumber} collate "C"`, asc(expenses.id))
  const lines = rows.length
    ? await db.select().from(expenseTaxLines).where(inArray(expenseTaxLines.expenseId, rows.map(r => r.e.id))).orderBy(asc(expenseTaxLines.expenseId), asc(expenseTaxLines.position))
    : []
  const byExpense = new Map<string, typeof lines>()
  for (const l of lines) byExpense.set(l.expenseId, [...byExpense.get(l.expenseId) ?? [], l])
  return rows.flatMap(({ e, ...r }) => {
    const stored = byExpense.get(e.id) ?? []
    // The same computation as the expense's own totals: each line converted to the cent at its rate.
    const t = computeExpenseTotals({
      documentKind: e.documentKind, exchangeRate: e.exchangeRate, foreign: e.currency !== company.currency, withholding: null,
      lines: stored.map(l => ({ base: toCents(l.base), regime: l.regime, percent: l.percent, tax: toCents(l.tax), deductiblePercent: l.deductiblePercent })),
    })
    return stored.map((l, i) => {
      const c = t.lines[i]!.converted
      const first = i === 0
      return {
        registerNumber: e.registerNumber!, issueDate: e.issueDate, operationDate: e.operationDate,
        supplierName: r.supplierName, supplierTaxId: r.supplierTaxId, supplierCountry: r.supplierCountry,
        documentNumber: e.documentNumber, documentKind: e.documentKind, category: r.category, line: i + 1,
        regime: l.regime, percent: l.percent,
        base: m(c?.base ?? null), tax: m(c?.tax ?? null), deductibleTax: m(c?.deductible ?? null), nonDeductibleTax: m(c?.nonDeductible ?? null),
        withholdingType: r.withholdingName, withholdingPercent: e.withholdingPercent,
        withholdingAmount: first && e.withholdingTypeId ? e.withholdingAmount : null, total: first ? e.total : null,
        currency: company.currency, documentCurrency: e.currency, documentBase: l.base, documentTax: l.tax,
        exchangeRate: e.exchangeRate, rateSource: e.rateSource, rateDate: e.rateDate,
        incomplete: e.total === null, archived: e.archivedAt !== null,
      }
    })
  })
}

const REGISTER_COLUMNS = [
  ['register_number', 'registerNumber'], ['issue_date', 'issueDate'], ['operation_date', 'operationDate'], ['supplier_name', 'supplierName'],
  ['supplier_tax_id', 'supplierTaxId'], ['supplier_country', 'supplierCountry'], ['document_number', 'documentNumber'], ['document_kind', 'documentKind'],
  ['category', 'category'], ['line', 'line'], ['regime', 'regime'], ['tax_percent', 'percent'], ['base', 'base'], ['tax', 'tax'],
  ['deductible_tax', 'deductibleTax'], ['non_deductible_tax', 'nonDeductibleTax'], ['withholding_type', 'withholdingType'],
  ['withholding_percent', 'withholdingPercent'], ['withholding_amount', 'withholdingAmount'], ['total', 'total'], ['currency', 'currency'],
  ['document_currency', 'documentCurrency'], ['document_base', 'documentBase'], ['document_tax', 'documentTax'], ['exchange_rate', 'exchangeRate'],
  ['rate_source', 'rateSource'], ['rate_date', 'rateDate'], ['incomplete', 'incomplete'], ['archived', 'archived'],
] as const

export const expenseRegisterCsv = (rows: Awaited<ReturnType<typeof expenseRegister>>) =>
  csvOf(REGISTER_COLUMNS, rows)

// ---- withholdings by payee

const quarterRange = (year: number, quarter?: number) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  if (!quarter) return { from: `${year}-01-01`, to: `${year}-12-31` }
  const last = quarter * 3
  return { from: `${year}-${pad(last - 2)}-01`, to: `${year}-${pad(last)}-${last === 6 || last === 9 ? '30' : '31'}` }
}

export async function expenseWithholdings(actor: Actor, q: Omit<z.output<typeof ExpenseWithholdingsQuery>, 'format'>) {
  requireAccounting(actor)
  return snapshot(db => withholdingRows(db, q))
}

async function withholdingRows(db: DbOrTx, q: Omit<z.output<typeof ExpenseWithholdingsQuery>, 'format'>) {
  const company = await companyOf(db, q.legalEntityId)
  const { from, to } = quarterRange(q.year, q.quarter)
  const rows = await db.select({
    supplierId: expenses.supplierId, supplierName: suppliers.name, supplierTaxId: suppliers.taxId, supplierCountry: suppliers.country,
    withholdingTypeId: expenses.withholdingTypeId, withholdingType: withholdingTypes.name, kind: withholdingTypes.kind, percent: expenses.withholdingPercent,
    base: expenses.withholdingBase, rate: expenses.exchangeRate, amount: expenses.withholdingAmount,
  }).from(expenses).innerJoin(withholdingTypes, eq(withholdingTypes.id, expenses.withholdingTypeId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(eq(expenses.legalEntityId, company.id), eq(expenses.status, 'recorded'), isNull(expenses.archivedAt), isNotNull(expenses.withholdingTypeId), between(from, to)))
  // Grouped here: the base is converted per expense (document currency × its rate), as its amount was.
  const groups = new Map<string, { row: typeof rows[number], count: number, incomplete: number, base: bigint, amount: bigint }>()
  for (const r of rows) {
    const key = [r.supplierId, r.withholdingTypeId, r.percent].join('|')
    const g = groups.get(key) ?? { row: r, count: 0, incomplete: 0, base: 0n, amount: 0n }
    groups.set(key, g)
    if (r.amount === null) { g.incomplete++; continue }
    g.count++
    g.amount += toCents(r.amount)
    g.base += r.rate ? divRound(toCents(r.base!) * scaled(r.rate, 8), 100_000_000n) : toCents(r.base!)
  }
  return [...groups.values()]
    .sort((a, b) => (a.row.supplierName ?? '').localeCompare(b.row.supplierName ?? '') || (a.row.withholdingType).localeCompare(b.row.withholdingType) || a.row.percent!.localeCompare(b.row.percent!))
    .map(({ row: r, count, incomplete, base, amount }) => ({
      supplierId: r.supplierId, supplierName: r.supplierName, supplierTaxId: r.supplierTaxId, supplierCountry: r.supplierCountry,
      withholdingTypeId: r.withholdingTypeId!, withholdingType: r.withholdingType, kind: r.kind, percent: r.percent!,
      base: fromCents(base), amount: fromCents(amount), currency: company.currency, count, incompleteCount: incomplete, from, to,
    }))
}

const WITHHOLDING_COLUMNS = [
  ['supplier_name', 'supplierName'], ['supplier_tax_id', 'supplierTaxId'], ['supplier_country', 'supplierCountry'], ['withholding_type', 'withholdingType'],
  ['kind', 'kind'], ['percent', 'percent'], ['base', 'base'], ['amount', 'amount'], ['currency', 'currency'], ['expenses', 'count'],
  ['incomplete', 'incompleteCount'], ['from', 'from'], ['to', 'to'],
] as const

export const expenseWithholdingsCsv = (rows: Awaited<ReturnType<typeof expenseWithholdings>>) =>
  csvOf(WITHHOLDING_COLUMNS, rows)

// ---- summary by category

/** The sum of a money column or expression as the API's decimal string: 0.00 with no rows. */
export const sumOf = (c: AnyColumn | SQL) => sql<string>`coalesce(sum(${c}), 0)::numeric(18, 2)::text`

/** An expense in the books: recorded (one «to confirm» is in none yet) and not archived (a mistake). */
export const recordedExpense = and(eq(expenses.status, 'recorded'), isNull(expenses.archivedAt))!
/** The recorded expenses of one company, by document date (either end optional). */
export const recordedExpenses = (legalEntityId: string, from?: string, to?: string) =>
  and(eq(expenses.legalEntityId, legalEntityId), recordedExpense, between(from, to))
/**
 * The expenses a summary adds up (shared with the accounting dashboard): recorded, not archived and complete (an
 * incomplete one has no amount in the company's currency: it is counted apart), of one company, by document date.
 */
export const countedExpenses = (legalEntityId: string, from?: string, to?: string) =>
  and(recordedExpenses(legalEntityId, from, to), isNotNull(expenses.total))
/**
 * What a paid expense took out of the company (cash basis: the dashboard and the treasury accounts): what the bank
 * charged, else what was payable; null while it is incomplete (no amount in the company's currency yet).
 */
export const paidAmountSql = sql<string | null>`coalesce(${expenses.chargedAmount}, ${expenses.payable})`
/** The recorded expenses of one company paid in a period (by `paid_on`, both ends included), complete or not. */
export const paidExpenses = (legalEntityId: string, from: string, to: string) =>
  and(eq(expenses.legalEntityId, legalEntityId), recordedExpense, sql`${expenses.paidOn} between ${from}::date and ${to}::date`)
/** An expense's cost without the part turned into assets (accounting-assets OR-4): that part is an investment. */
export const expenseCostSql = sql<string>`(${expenses.cost} - ${capitalizedSql})`
/** The part of the counted expenses of a period turned into assets (not archived): how many assets and their cost. */
export async function investmentsOf(db: DbOrTx, legalEntityId: string, from?: string, to?: string) {
  const [r] = await db.select({ count: sql<number>`count(*)::int`, cost: sumOf(assets.cost) }).from(assets)
    .innerJoin(expenses, eq(expenses.id, assets.expenseId)).where(and(countedExpenses(legalEntityId, from, to), isNull(assets.archivedAt)))
  return r!
}

export async function expenseSummary(actor: Actor, q: z.output<typeof ExpenseSummaryQuery>) {
  requireAccounting(actor)
  return snapshot(db => summaryOf(db, q))
}

async function summaryOf(db: DbOrTx, q: z.output<typeof ExpenseSummaryQuery>) {
  const company = await companyOf(db, q.legalEntityId)
  const day = await today(db)
  const year = Number((q.to ?? day).slice(0, 4))
  const totals = {
    count: sql<number>`count(*)::int`, baseTotal: sumOf(expenses.baseTotal), deductibleTax: sumOf(expenses.deductibleTax),
    nonDeductibleTax: sumOf(expenses.nonDeductibleTax), cost: sql<string>`coalesce(sum(${expenseCostSql}), 0)::numeric(18, 2)::text`,
  }
  const categories = await db.select({ id: expenseCategories.id, name: expenseCategories.name, kind: expenseCategories.kind, ...totals })
    .from(expenses).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .where(countedExpenses(company.id, q.from, q.to))
    .groupBy(expenseCategories.id).orderBy(asc(expenseCategories.position), asc(expenseCategories.name))
  const [all] = await db.select(totals).from(expenses).where(countedExpenses(company.id, q.from, q.to))
  const [entertainment] = await db.select(totals).from(expenses).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .where(and(countedExpenses(company.id, `${year}-01-01`, `${year}-12-31`), eq(expenseCategories.kind, 'entertainment')))
  const countWhere = (where: SQL | undefined) => db.select({ n: sql<number>`count(*)::int` }).from(expenses).where(where).then(r => r[0]!.n)
  const scope = and(eq(expenses.legalEntityId, company.id), isNull(expenses.archivedAt), between(q.from, q.to))
  const investments = await investmentsOf(db, company.id, q.from, q.to)
  const [personnel] = await db.select({
    count: sql<number>`count(*)::int`, gross: sumOf(payrolls.gross), employerCass: sumOf(payrolls.employerCass),
    cost: sumOf(sql`${payrolls.gross} + ${payrolls.employerCass}`),
  }).from(payrolls).where(and(
    eq(payrolls.legalEntityId, company.id),
    q.from ? sql`${payrolls.period} >= date_trunc('month', ${q.from}::date)` : undefined,
    q.to ? sql`${payrolls.period} <= ${q.to}::date` : undefined,
  ))
  return {
    legalEntityId: company.id, currency: company.currency, from: q.from ?? null, to: q.to ?? null,
    categories: categories.map(({ id: categoryId, name, kind, ...t }) => ({ category: { id: categoryId, name, kind }, ...t })),
    totals: all!,
    entertainment: { year, ...entertainment! },
    investments,
    personnel: personnel!,
    depreciation: await depreciationOf(db, company.id, q.from ? monthOf(q.from) : null, monthOf(q.to ?? day)),
    incompleteCount: await countWhere(and(recordedExpenses(company.id, q.from, q.to), isNull(expenses.total))),
    toConfirmCount: await countWhere(and(scope, eq(expenses.status, 'to_confirm'))),
  }
}
