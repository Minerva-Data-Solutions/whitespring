// Expenses (accounting-expenses OR-2, accounting 11 and 16): supplier invoices, tickets, subscriptions, trips and
// attentions in one entity, with 1..N tax lines, one withholding and the original currency. Everything a person or an
// agent sends is resolved here (category and withholding defaults, tax rates, the company's rate for reverse charge) and
// the totals are the server's (`expense-totals.ts`); the UI never computes, it calls POST /accounting/expense-preview.
// A recorded expense takes the next register number of its company's `expense` series in the same transaction that
// holds the series row (consecutive, never lost). Anyone with the accounting flag, agents included, registers directly
// (registering moves no money); what an agent registers is born «to review» until a person marks it reviewed (OR-9).
// Archived, never deleted.
// Paying (OR-3) is a date and a method on the expense itself (no partial payments); the payment state is derived when
// reading: paid ⇔ `paid_on`; overdue = unpaid and its due date before today (installation time zone).
// Receipts (OR-4) live in `expense-files.ts`; `hasReceipt` is derived (a receipt that was not withdrawn).
// A project (OR-5) makes the expense that project's direct cost, kept in step in every write (`expense-direct-costs.ts`).
// A recurring expense (OR-6, `recurring.ts`) makes `to_confirm` expenses: no number, no direct cost, outside the totals,
// until a person confirms them (POST /expenses/{id}/confirm) with the real amounts.
// A closed period (OR-7, `expenses-period.ts`) locks what the tax adviser has filed: creating, confirming, archiving or
// restoring an expense dated in it, or changing its fiscal fields, is 409 period_closed; payment, notes, review and
// receipts are not fiscal. Every write reads the company row `FOR SHARE`, so it serialises with a change of the period.
import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, type DbOrTx, type Tx } from '../../database'
import {
  bankAccounts, EXPENSE_DOCUMENT_KINDS, EXPENSE_STATUSES, expenseCategories, expenses, expenseTaxLines, legalEntities, PAYMENT_METHODS, projects, RATE_SOURCES,
  suppliers, TAX_REGIMES, taxRates, withholdingTypes, type ExpenseStatus,
} from '../../database/schema'
import { actsAsAssistant, requirePerson, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound, pgCode } from '../errors'
import { onceByKey } from '../idempotency'
import { fromCents, toCents } from '../../../shared/utils/money'
import { csvList, dateOnly, flag, id, money, optText } from '../../utils/schemas'
import { requireAccounting } from './access'
import { afterCursor, Currency, dec2, dec3, inForce, pageOf, Percent, pickEntity, today } from './documents'
import { assetsOfExpense, capitalizedCents, capitalizedSql } from './asset-links'
import { checkExpenseProject, expenseProjectView, projectInCompany, projectNameFor, syncExpenseDirectCost } from './expense-direct-costs'
import { hasReceiptSql } from './expense-files'
import { computeExpenseTotals, ExpenseTotalsError, type ExpenseLineIn, type ExpenseTotals } from './expense-totals'
import { assertPeriodOpen, closedUntilOf, companyForShare } from './expenses-period'
import { seriesOf, takeNumber } from './series'
import { scaled, unscaled } from './totals'

// ---- inputs

const DeductiblePercent = z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/).refine(v => scaled(v, 2) <= 10_000n, { message: 'at most 100' })
  .meta({ description: 'Share of this line\'s tax that is deductible, 0–100 with up to 2 decimals; default the category\'s' })
const ExchangeRate = z.string().trim().regex(/^\d{1,10}(\.\d{1,8})?$/).refine(v => scaled(v, 8) > 0n, { message: 'more than 0' })
  .meta({ description: 'What 1 unit of the document currency is worth in the company\'s currency, up to 8 decimals (e.g. "0.92")' })

export const ExpenseLineInput = z.object({
  base: money.meta({ description: 'Taxable base in the document currency (decimal string)' }),
  regime: z.enum(TAX_REGIMES).default('normal').meta({ description: 'normal (default) · reverse_charge (the tax is self-assessed: computed, not paid to the supplier, deductible) · exempt · not_subject (no tax)' }),
  taxRateId: id.nullish().meta({ description: 'A tax rate of the company (GET /legal-entities/{id}/tax-rates), in force on the document date' }),
  percent: Percent.nullish().meta({ description: 'A free percentage instead of a company rate. Reverse charge without either takes the company\'s default rate' }),
  tax: money.nullish().meta({ description: 'The tax as printed on the document; omitted = round(base × percent). Kept if within 0.02 of that, else 400 tax_mismatch' }),
  deductiblePercent: DeductiblePercent.nullish(),
}).refine(l => !(l.taxRateId && l.percent), { message: 'a tax rate or a percentage, not both', path: ['percent'] })
type LineInput = z.output<typeof ExpenseLineInput>

const fields = {
  supplierId: id.nullable().meta({ description: 'Supplier (GET /suppliers); null = none (e.g. a ticket of an unknown shop)' }),
  categoryId: id.meta({ description: 'Expense category (GET /expense-categories); default the supplier\'s' }),
  description: optText(500).meta({ description: 'What it is, e.g. «Dinar amb el client X»' }),
  documentKind: z.enum(EXPENSE_DOCUMENT_KINDS).meta({ description: 'full (invoice) · simplified_qualified (simplified invoice with the buyer\'s tax id) · simplified · ticket · none. Only full, simplified_qualified and reverse-charge lines deduct tax' }),
  documentNumber: optText(100).meta({ description: 'The number printed on the document. Same supplier and number twice → 409 duplicate_expense' }),
  issueDate: dateOnly.meta({ description: 'Date of the document' }),
  operationDate: dateOnly.nullable().meta({ description: 'When the operation happened, if different' }),
  dueDate: dateOnly.nullable().meta({ description: 'When it has to be paid' }),
  notes: optText(5000).meta({ description: 'Internal notes' }),
  currency: Currency.meta({ description: 'Currency of the document; default the company\'s' }),
  exchangeRate: ExchangeRate.nullable().meta({ description: 'Needed when the currency is not the company\'s: without it the expense is saved incomplete (no amounts in the company\'s currency, outside the totals). Ignored in the company\'s currency' }),
  rateSource: z.enum(RATE_SOURCES).nullable().meta({ description: 'Where the rate comes from: ecb · central_bank · customs · bank · manual (default manual)' }),
  rateDate: dateOnly.nullable().meta({ description: 'Day of the rate' }),
  withholdingTypeId: id.nullable().meta({ description: 'Withholding type of the company (GET /legal-entities/{id}/withholding-types); on a new expense, default the supplier\'s if it is of this company; null = none' }),
  withholdingBase: money.nullable().meta({ description: 'Base of the withholding in the document currency; default the sum of the line bases' }),
}
const lines = z.array(ExpenseLineInput).min(1).max(50)
/** The project the expense is charged to (OR-5): not part of the totals, so not in the preview. */
const projectFields = {
  projectId: id.nullable().meta({ description: 'Project it is charged to (GET /accounting/projects), in the company\'s currency (else 409 currency_mismatch): a recorded, complete expense becomes that project\'s direct cost (its cost, on the document date), kept in step with every change. null = none' }),
  rebillable: z.boolean().meta({ description: 'Passed on to the client at cost: the direct cost enters the month close of its month. Only with a project (false without one)' }),
}

export const ExpenseInput = z.object({
  legalEntityId: id.optional().meta({ description: 'Company that receives the expense; default the only active one (400 legal_entity_required when there are several)' }),
  ...fields,
  supplierId: fields.supplierId.optional(), categoryId: fields.categoryId.optional(), operationDate: fields.operationDate.optional(),
  dueDate: fields.dueDate.optional(), currency: fields.currency.optional(), exchangeRate: fields.exchangeRate.optional(),
  rateSource: fields.rateSource.optional(), rateDate: fields.rateDate.optional(), withholdingTypeId: fields.withholdingTypeId.optional(),
  withholdingBase: fields.withholdingBase.optional(),
  projectId: projectFields.projectId.optional(), rebillable: projectFields.rebillable.optional(),
  lines: lines.meta({ description: 'Tax lines in the document currency: one per rate (base, rate or percentage, tax as printed, regime). A ticket without a breakdown is one line with the total as base and no percentage. A foreign supplier\'s invoice without tax (e.g. software from the EU or the US) is usually `regime: reverse_charge`: the server computes the tax you self-assess, which is not paid to the supplier and is deductible' }),
})
export const ExpensePatch = z.object({ ...fields, ...projectFields }).partial().extend({
  lines: lines.optional().meta({ description: 'The full list of tax lines: it replaces the saved ones. Send it again to apply a new category\'s deductible share' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})
export const ExpensePreviewInput = z.object({
  expenseId: id.optional().meta({ description: 'The saved expense being edited: omitted fields come from it, and its archived category, supplier, rates or withholding are still accepted' }),
  legalEntityId: id.optional(),
  ...fields,
}).partial().extend({ lines })
export const ArchiveExpenseInput = z.object({
  version: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500).meta({ description: 'Why it is archived (kept with it)' }),
})
export const PayExpenseInput = z.object({
  paidOn: dateOnly.optional().meta({ description: 'Day it was paid; default today (installation time zone). Never in the future (400 paid_on_future)' }),
  method: z.enum(PAYMENT_METHODS).meta({ description: 'How it was paid' }),
  bankAccountId: id.nullish().meta({ description: 'Account it was paid from: an active account of the company that received the expense (GET /legal-entities/{id}/bank-accounts), else 400 invalid_bank_account' }),
  chargedAmount: money.refine(v => /[1-9]/.test(v), { message: 'must be greater than 0' }).nullish()
    .meta({ description: 'What the bank actually charged, in the company\'s currency (e.g. a foreign-currency invoice with its fees); informative, the totals do not change' }),
  version: z.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }),
})
export const UnpayExpenseQuery = z.object({ version: z.coerce.number().int().positive().meta({ description: 'The current `version`; 409 stale if it changed since' }) })
/** Derived payment state; the list filter takes the same values (`pending` = everything unpaid, overdue included). */
export const EXPENSE_PAYMENT_STATES = ['pending', 'paid', 'overdue'] as const
export type ExpensePaymentState = typeof EXPENSE_PAYMENT_STATES[number]
export const ExpenseListQuery = z.object({
  legalEntityId: id.optional(), supplierId: id.optional(), categoryId: id.optional(), status: csvList(EXPENSE_STATUSES),
  payment: csvList(EXPENSE_PAYMENT_STATES).meta({ description: 'Comma-separated: pending (not paid, overdue ones included) · paid · overdue (not paid and its due date before today)' }),
  projectId: id.optional().meta({ description: 'Only those charged to this project' }),
  needsReview: flag.meta({ description: 'true: only those to review (registered by an agent); false: only reviewed or by a person' }),
  incomplete: flag.meta({ description: 'true: only those in another currency without a rate; false: only complete ones' }),
  noReceipt: flag.meta({ description: 'true: only those without a receipt (none uploaded, or all withdrawn); false: only those with one' }),
  capitalized: flag.meta({ description: 'true: only those turned (in part) into assets; false: only those without assets' }),
  includeArchived: flag.meta({ description: 'true: archived ones too (marked `archivedAt`)' }),
  from: dateOnly.optional().meta({ description: 'Document date on or after' }), to: dateOnly.optional().meta({ description: 'Document date on or before' }),
  q: z.string().max(100).optional().meta({ description: 'Searches the register and document numbers, description, notes and the supplier\'s name and tax id' }),
  limit: z.coerce.number().int().min(1).max(200).optional().meta({ description: 'Page size, 1–200 (default 50)' }),
  cursor: z.string().max(200).optional().meta({ description: '`nextCursor` of the previous page' }),
})

// ---- resolution and calculation

type Expense = typeof expenses.$inferSelect
type Entity = typeof legalEntities.$inferSelect
type StoredLine = typeof expenseTaxLines.$inferSelect

/** Everything an expense is computed from, every field explicit (patch merged over the saved row). */
interface Draft {
  supplierId: string | null
  categoryId: string | undefined
  documentKind: Expense['documentKind']
  issueDate: string
  currency: string
  exchangeRate: string | null
  withholdingTypeId: string | null | undefined
  withholdingBase: string | null | undefined
  lines: LineInput[]
}
/** What a saved expense allows even if it has since been archived (its own category, supplier, rates, withholding). */
interface Saved {
  categoryId: string
  supplierId: string | null
  withholdingTypeId: string | null
  withholdingPercent: string | null
  rates: Map<string, string>
}

interface Resolved {
  category: typeof expenseCategories.$inferSelect
  supplierId: string | null
  exchangeRate: string | null
  withholding: { typeId: string, percent: string, base: string } | null
  lines: (ExpenseLineIn & { taxRateId: string | null })[]
  totals: ExpenseTotals
}

/**
 * Resolve the draft against the company's configuration and compute it. `saved` (when editing) lets the expense keep
 * what it already had; anything new must be active and of this company. `creating` applies the supplier's defaults
 * (category; withholding only when it belongs to this company).
 */
async function resolve(db: DbOrTx, entity: Entity, d: Draft, saved: Saved | null, creating: boolean): Promise<Resolved> {
  let supplier: typeof suppliers.$inferSelect | undefined
  if (d.supplierId) {
    [supplier] = await db.select().from(suppliers).where(eq(suppliers.id, d.supplierId))
    if (!supplier || (!supplier.active && saved?.supplierId !== d.supplierId)) fail(400, 'invalid_supplier')
  }
  const categoryId = d.categoryId ?? (creating ? supplier?.defaultCategoryId : undefined) ?? fail(400, 'category_required')
  const [category] = await db.select().from(expenseCategories).where(eq(expenseCategories.id, categoryId))
  if (!category || (!category.active && saved?.categoryId !== categoryId)) fail(400, 'invalid_category')

  let withholdingTypeId = d.withholdingTypeId
  if (withholdingTypeId === undefined) {
    withholdingTypeId = null
    // The supplier's default applies only if it is a withholding of this company (it may be of another one).
    if (creating && supplier?.defaultWithholdingTypeId) {
      const [w] = await db.select().from(withholdingTypes).where(eq(withholdingTypes.id, supplier.defaultWithholdingTypeId))
      if (w?.active && w.legalEntityId === entity.id) withholdingTypeId = w.id
    }
  }
  let withholdingPercent: string | null = null
  if (withholdingTypeId && saved?.withholdingTypeId === withholdingTypeId) withholdingPercent = saved.withholdingPercent
  else if (withholdingTypeId) {
    const [w] = await db.select().from(withholdingTypes).where(eq(withholdingTypes.id, withholdingTypeId))
    if (!w || !w.active || w.legalEntityId !== entity.id) fail(400, 'invalid_withholding_type')
    withholdingPercent = w!.percent
  }

  // Tax rates: those sent (of this company, in force on the document date) and the default for reverse charge.
  const rateIds = new Set(d.lines.map(l => l.taxRateId).filter((v): v is string => !!v && !saved?.rates.has(v)))
  const needsDefault = d.lines.some(l => l.regime === 'reverse_charge' && !l.taxRateId && !l.percent)
  if (needsDefault && entity.defaultTaxRateId) rateIds.add(entity.defaultTaxRateId)
  const rates = rateIds.size ? await db.select().from(taxRates).where(inArray(taxRates.id, [...rateIds])) : []
  const rate = new Map(rates.map(r => [r.id, r]))
  const defaultRate = entity.defaultTaxRateId ? rate.get(entity.defaultTaxRateId) : undefined

  const resolvedLines = d.lines.map((l) => {
    let taxRateId: string | null = null
    let percent: string | null = null
    if (l.regime === 'exempt' || l.regime === 'not_subject') {
      if (l.taxRateId) fail(400, 'invalid_tax_rate', { taxRateId: l.taxRateId })
    }
    else if (l.taxRateId) {
      const kept = saved?.rates.get(l.taxRateId)
      const r = rate.get(l.taxRateId)
      if (kept !== undefined) percent = kept
      else if (r && r.legalEntityId === entity.id && inForce(r, d.issueDate)) percent = r.percent
      else fail(400, 'invalid_tax_rate', { taxRateId: l.taxRateId })
      taxRateId = l.taxRateId
    }
    else if (l.percent) percent = l.percent
    else if (l.regime === 'reverse_charge' && defaultRate && defaultRate.legalEntityId === entity.id && inForce(defaultRate, d.issueDate)) {
      taxRateId = defaultRate.id
      percent = defaultRate.percent
    }
    return {
      taxRateId, base: toCents(l.base), regime: l.regime, percent: percent === null ? null : dec3(percent),
      tax: l.tax === undefined || l.tax === null ? null : toCents(l.tax), deductiblePercent: dec2(l.deductiblePercent ?? category!.taxDeductiblePercent),
    }
  })

  const foreign = d.currency !== entity.currency
  const exchangeRate = foreign && d.exchangeRate ? unscaled(scaled(d.exchangeRate, 8), 8) : null
  const sumOfBases = resolvedLines.reduce((a, l) => a + l.base, 0n)
  const withholding = withholdingTypeId
    ? { typeId: withholdingTypeId, percent: dec3(withholdingPercent!), base: d.withholdingBase ? dec2(d.withholdingBase) : fromCents(sumOfBases) }
    : null
  let totals: ExpenseTotals
  try {
    totals = computeExpenseTotals({
      documentKind: d.documentKind, lines: resolvedLines, exchangeRate, foreign,
      withholding: withholding ? { percent: withholding.percent, base: toCents(withholding.base) } : null,
    })
  }
  catch (err) {
    if (err instanceof ExpenseTotalsError) fail(err.status, err.code, err.data)
    throw err
  }
  return { category: category!, supplierId: d.supplierId, exchangeRate, withholding, lines: resolvedLines, totals }
}

const s = (c: bigint | null) => (c === null ? null : fromCents(c))
/** The totals in the company's currency, as stored and answered (null while incomplete). */
const companyAmounts = (t: ExpenseTotals) => ({
  baseTotal: s(t.baseTotal), taxTotal: s(t.taxTotal), selfAssessedTax: s(t.selfAssessedTax), deductibleTax: s(t.deductibleTax),
  nonDeductibleTax: s(t.nonDeductibleTax), withholdingAmount: s(t.withholdingAmount), total: s(t.total), payable: s(t.payable), cost: s(t.cost),
})

/** The stored columns of the computed totals. */
function storedTotals(r: Resolved) {
  return {
    exchangeRate: r.exchangeRate, documentTotal: fromCents(r.totals.documentTotal), ...companyAmounts(r.totals),
    withholdingTypeId: r.withholding?.typeId ?? null, withholdingPercent: r.withholding?.percent ?? null, withholdingBase: r.withholding?.base ?? null,
  }
}

/** The stored rows of the computed lines. */
const lineRows = (expenseId: string, r: Resolved) => r.lines.map((l, i) => {
  const o = r.totals.lines[i]!
  return {
    expenseId, position: i, base: fromCents(l.base), taxRateId: l.taxRateId, percent: o.percent === null ? null : dec3(o.percent),
    tax: fromCents(o.tax), regime: l.regime, deductiblePercent: l.deductiblePercent, deductible: fromCents(o.deductible),
  }
})

async function writeLines(tx: DbOrTx, expenseId: string, r: Resolved) {
  await tx.delete(expenseTaxLines).where(eq(expenseTaxLines.expenseId, expenseId))
  await tx.insert(expenseTaxLines).values(lineRows(expenseId, r))
}

/**
 * The fiscal fields of an expense (OR-7): what the purchase ledger and the deductible tax are made of. A closed period
 * locks them; the payment, the due date, the description, the notes and the review are not among them.
 */
const FISCAL_FIELDS = [
  'supplierId', 'categoryId', 'documentKind', 'documentNumber', 'issueDate', 'operationDate', 'currency', 'exchangeRate', 'rateSource', 'rateDate',
  'projectId', 'rebillable', 'withholdingTypeId', 'withholdingPercent', 'withholdingBase', 'documentTotal', 'baseTotal', 'taxTotal', 'selfAssessedTax',
  'deductibleTax', 'nonDeductibleTax', 'withholdingAmount', 'total', 'payable', 'cost',
] as const satisfies readonly (keyof Expense)[]
const LINE_FIELDS = ['base', 'taxRateId', 'percent', 'tax', 'regime', 'deductiblePercent', 'deductible'] as const

/** Whether `next` (computed from a patch) changes a fiscal field or a tax line of `cur`: sending the same values does not. */
function fiscalChange(cur: Expense, next: Pick<Expense, typeof FISCAL_FIELDS[number]>, stored: StoredLine[], r: Resolved) {
  if (FISCAL_FIELDS.some(k => next[k] !== cur[k])) return true
  const rows = lineRows(cur.id, r)
  return rows.length !== stored.length || rows.some((l, i) => LINE_FIELDS.some(k => l[k] !== stored[i]![k]))
}

/** The computed part of a response: lines in the document currency, withholding and totals. */
function totalsView(r: Pick<Resolved, 'lines' | 'withholding' | 'totals'>) {
  const t = r.totals
  return {
    lines: r.lines.map((l, i) => {
      const o = t.lines[i]!
      return {
        position: i, base: fromCents(l.base), regime: l.regime, taxRateId: l.taxRateId, percent: o.percent === null ? null : dec3(o.percent),
        tax: fromCents(o.tax), deductiblePercent: l.deductiblePercent, deductibleTax: fromCents(o.deductible), nonDeductibleTax: fromCents(o.nonDeductible),
        deductibleReason: o.deductibleReason,
      }
    }),
    withholding: r.withholding ? { ...r.withholding, amount: fromCents(t.withholdingDocument) } : null,
    documentTotal: fromCents(t.documentTotal), complete: t.complete, ...companyAmounts(t),
  }
}

// ---- reading

/** The payment state of a row on the day `on` (YYYY-MM-DD, installation time zone). */
export const paymentStatusOf = (e: Pick<Expense, 'paidOn' | 'dueDate'>, on: string): ExpensePaymentState =>
  e.paidOn ? 'paid' : e.dueDate && e.dueDate < on ? 'overdue' : 'pending'
/** The same, as SQL: one definition for the list, its filter and the overdue notices. */
const unpaid = sql`${expenses.paidOn} is null`
export const overdueOn = (on: string) => sql`(${unpaid} and ${expenses.dueDate} < ${on}::date)`
const paymentStatusSql = (on: string) => sql<ExpensePaymentState>`case when ${expenses.paidOn} is not null then 'paid' when ${overdueOn(on)} then 'overdue' else 'pending' end`
function paymentFilter(on: string, values: readonly ExpensePaymentState[] | undefined) {
  if (!values?.length) return undefined
  return or(...values.map(v => (v === 'paid' ? isNotNull(expenses.paidOn) : v === 'pending' ? unpaid : overdueOn(on))))
}

async function linesOf(db: DbOrTx, expenseId: string) {
  return db.select().from(expenseTaxLines).where(eq(expenseTaxLines.expenseId, expenseId)).orderBy(asc(expenseTaxLines.position))
}

/** Stored lines as input again (their tax as printed, their own percent and deductible share). */
const lineInputsOf = (stored: StoredLine[]): LineInput[] => stored.map(l => ({
  base: l.base, regime: l.regime, taxRateId: l.taxRateId, percent: l.taxRateId ? null : l.percent, tax: l.tax, deductiblePercent: l.deductiblePercent,
}))
const savedOf = (e: Expense, stored: StoredLine[]): Saved => ({
  categoryId: e.categoryId, supplierId: e.supplierId, withholdingTypeId: e.withholdingTypeId, withholdingPercent: e.withholdingPercent,
  rates: new Map(stored.filter(l => l.taxRateId).map(l => [l.taxRateId!, l.percent!])),
})

/** The row (`lock`: held `FOR UPDATE`), 404 otherwise. */
async function load(db: DbOrTx, expenseId: string, lock = false) {
  const q = db.select().from(expenses).where(eq(expenses.id, expenseId))
  return (lock ? await q.for('update') : await q)[0] ?? notFound()
}

/** The full expense: header, supplier and category projections, lines, withholding and totals. */
async function view(db: DbOrTx, actor: Actor, e: Expense) {
  const [p] = await db.select({
    entityName: legalEntities.name, entityCurrency: legalEntities.currency, supplierName: suppliers.name, supplierTaxId: suppliers.taxId,
    categoryName: expenseCategories.name, categoryKind: expenseCategories.kind, bankAccountName: bankAccounts.name, hasReceipt: hasReceiptSql, projectName: projectNameFor(actor), projectInCompany,
    closedUntil: legalEntities.expensesClosedUntil, suggestThreshold: legalEntities.assetSuggestThreshold,
  }).from(expenses).innerJoin(legalEntities, eq(legalEntities.id, expenses.legalEntityId)).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, expenses.supplierId)).leftJoin(bankAccounts, eq(bankAccounts.id, expenses.bankAccountId))
    .leftJoin(projects, eq(projects.id, expenses.projectId)).where(eq(expenses.id, e.id))
  const stored = await linesOf(db, e.id)
  const lines = stored.map(l => ({ taxRateId: l.taxRateId, base: toCents(l.base), regime: l.regime, percent: l.percent, tax: toCents(l.tax), deductiblePercent: l.deductiblePercent }))
  const withholding = e.withholdingTypeId ? { typeId: e.withholdingTypeId, percent: e.withholdingPercent!, base: e.withholdingBase! } : null
  const totals = computeExpenseTotals({
    documentKind: e.documentKind, lines, exchangeRate: e.exchangeRate, foreign: e.currency !== p!.entityCurrency,
    withholding: withholding ? { percent: withholding.percent, base: toCents(withholding.base) } : null,
  })
  // The assets made from it (OR-4) and what it suggests: a recorded, complete, active expense without a project nor
  // assets whose cost reaches the company's threshold is probably an investment.
  const linked = await assetsOfExpense(db, e.id)
  const capitalized = await capitalizedCents(db, e.id)
  const threshold = p!.suggestThreshold
  const assetSuggested = threshold !== null && e.status === 'recorded' && !e.archivedAt && e.cost !== null && !e.projectId && !linked.length
    && toCents(e.cost) >= toCents(threshold)
  return {
    id: e.id, registerNumber: e.registerNumber, status: e.status,
    legalEntity: { id: e.legalEntityId, name: p!.entityName }, companyCurrency: p!.entityCurrency,
    supplier: e.supplierId ? { id: e.supplierId, name: p!.supplierName!, taxId: p!.supplierTaxId } : null,
    category: { id: e.categoryId, name: p!.categoryName, kind: p!.categoryKind },
    description: e.description, documentKind: e.documentKind, documentNumber: e.documentNumber, issueDate: e.issueDate,
    operationDate: e.operationDate, dueDate: e.dueDate, notes: e.notes,
    currency: e.currency, exchangeRate: e.exchangeRate, rateSource: e.rateSource, rateDate: e.rateDate,
    ...totalsView({ lines, withholding, totals }),
    paymentStatus: paymentStatusOf(e, await today(db)), paidOn: e.paidOn, paymentMethod: e.paymentMethod,
    bankAccount: e.bankAccountId ? { id: e.bankAccountId, name: p!.bankAccountName! } : null, chargedAmount: e.chargedAmount,
    hasReceipt: p!.hasReceipt,
    project: expenseProjectView(e.projectId, p!.projectName, p!.projectInCompany), rebillable: e.rebillable, directCostId: e.directCostId,
    needsReview: e.needsReview, reviewedBy: e.reviewedBy, reviewedAt: e.reviewedAt,
    archivedAt: e.archivedAt, archivedBy: e.archivedBy, archiveReason: e.archiveReason,
    periodClosedUntil: p!.closedUntil && e.issueDate <= p!.closedUntil ? p!.closedUntil : null,
    assets: linked, capitalizedCost: fromCents(capitalized), assetSuggested,
    createdBy: e.createdBy, version: e.version, createdAt: e.createdAt, updatedAt: e.updatedAt,
  }
}

export { view as expenseView }

export async function getExpense(actor: Actor, expenseId: string) {
  requireAccounting(actor)
  const db = getDb()
  return view(db, actor, await load(db, expenseId))
}

// ---- duplicates

type Warning = { code: 'possible_duplicate', expenseId: string }

/** The active expense with this supplier and document number (the partial unique index), if any. */
async function sameDocument(db: DbOrTx, legalEntityId: string, supplierId: string | null, documentNumber: string | null, selfId: string | null) {
  if (!supplierId || !documentNumber) return undefined
  const [row] = await db.select({ id: expenses.id }).from(expenses).where(and(
    eq(expenses.legalEntityId, legalEntityId), eq(expenses.supplierId, supplierId), sql`lower(${expenses.documentNumber}) = lower(${documentNumber})`,
    isNull(expenses.archivedAt), selfId ? ne(expenses.id, selfId) : undefined,
  ))
  return row?.id
}

/** Without a document number: same company, supplier (or none), date and total → a warning each, never a block. */
async function duplicateWarnings(db: DbOrTx, e: Pick<Expense, 'id' | 'legalEntityId' | 'supplierId' | 'documentNumber' | 'issueDate' | 'currency' | 'documentTotal'>): Promise<Warning[]> {
  if (e.documentNumber) return []
  const rows = await db.select({ id: expenses.id }).from(expenses).where(and(
    eq(expenses.legalEntityId, e.legalEntityId), sql`${expenses.supplierId} is not distinct from ${e.supplierId}`, eq(expenses.issueDate, e.issueDate),
    eq(expenses.currency, e.currency), eq(expenses.documentTotal, e.documentTotal), isNull(expenses.archivedAt), ne(expenses.id, e.id),
  )).orderBy(asc(expenses.createdAt), asc(expenses.id)).limit(10)
  return rows.map(r => ({ code: 'possible_duplicate' as const, expenseId: r.id }))
}

const constraintOf = (err: unknown) => {
  const e = err as { constraint?: unknown, cause?: { constraint?: unknown } }
  return e?.cause?.constraint ?? e?.constraint
}

/**
 * Run a write that may hit the duplicates index inside a savepoint: a race lost to another expense with the same
 * supplier and number becomes 409 duplicate_expense with that expense's id.
 */
async function guarded<T>(tx: Tx, e: { legalEntityId: string, supplierId: string | null, documentNumber: string | null, id: string | null }, write: (sp: Tx) => Promise<T>) {
  const existing = await sameDocument(tx, e.legalEntityId, e.supplierId, e.documentNumber, e.id)
  if (existing) fail(409, 'duplicate_expense', { expenseId: existing })
  try {
    return await tx.transaction(write)
  }
  catch (err) {
    if (pgCode(err) === '23505' && constraintOf(err) === 'expenses_duplicate') {
      fail(409, 'duplicate_expense', { expenseId: await sameDocument(tx, e.legalEntityId, e.supplierId, e.documentNumber, e.id) })
    }
    throw err
  }
}

// ---- writing

/** Agents (and assistants acting through OAuth) register expenses «to review»; the in-app assistant acts as its person. */
const needsReviewFor = (actor: Actor) => actor.kind === 'agent' || !!actor.oauth

export async function createExpense(actor: Actor, input: z.output<typeof ExpenseInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'expenses.create', tx => insertExpense(tx, actor, input))
}

/**
 * A new expense. `recorded` (default) takes the next register number of the company's expense series, holding the series
 * row until the transaction ends; the number's year is the day it is recorded. `to_confirm` (recurring expenses, OR-6)
 * has no number. `recurringExpenseId`: made by the scheduler from that recurring expense's template (`actor` is its
 * creator, for `created_by`; the audit has no actor): its project was checked when the template was saved, and its
 * `issue_date` is the renewal it was made for (`renewal_date`, which never changes afterwards).
 */
export async function insertExpense(tx: Tx, actor: Actor, input: z.output<typeof ExpenseInput>, opts: { status?: ExpenseStatus, recurringExpenseId?: string } = {}) {
  // The company row `FOR SHARE` before its currency and closed period are read: neither moves until this write ends.
  const entity = await companyForShare(tx, (await pickEntity(tx, input.legalEntityId)).id)
  assertPeriodOpen(entity.expensesClosedUntil, input.issueDate)
  const status = opts.status ?? 'recorded'
  const currency = input.currency ?? entity.currency
  const r = await resolve(tx, entity, {
    supplierId: input.supplierId ?? null, categoryId: input.categoryId, documentKind: input.documentKind, issueDate: input.issueDate,
    currency, exchangeRate: input.exchangeRate ?? null, withholdingTypeId: input.withholdingTypeId, withholdingBase: input.withholdingBase, lines: input.lines,
  }, null, true)
  const projectId = input.projectId ?? null
  if (projectId) await checkExpenseProject(tx, opts.recurringExpenseId ? null : actor, projectId, entity.currency)
  let registerNumber: string | null = null
  if (status === 'recorded') registerNumber = await takeNumber(tx, await seriesOf(tx, entity.id, 'expense', true), await today(tx))
  const documentNumber = input.documentNumber ?? null
  const created = await guarded(tx, { legalEntityId: entity.id, supplierId: r.supplierId, documentNumber, id: null }, async (sp) => {
    const [row] = await sp.insert(expenses).values({
      legalEntityId: entity.id, registerNumber, status, supplierId: r.supplierId, categoryId: r.category.id, description: input.description ?? null,
      documentKind: input.documentKind, documentNumber, issueDate: input.issueDate, operationDate: input.operationDate ?? null, dueDate: input.dueDate ?? null,
      notes: input.notes ?? null, currency, ...rateOf(r.exchangeRate, input), ...storedTotals(r),
      projectId, rebillable: !!projectId && !!input.rebillable, needsReview: !opts.recurringExpenseId && needsReviewFor(actor), createdBy: actor.userId,
      recurringExpenseId: opts.recurringExpenseId ?? null, renewalDate: opts.recurringExpenseId ? input.issueDate : null,
    }).returning()
    return row!
  })
  await writeLines(tx, created.id, r)
  const row = await syncExpenseDirectCost(tx, actor, created)
  const warnings = await duplicateWarnings(tx, row)
  await audit(tx, opts.recurringExpenseId ? null : actor, 'expense.create', 'expense', row.id, {
    legalEntityId: entity.id, status, registerNumber, needsReview: row.needsReview, ...(warnings.length ? { warnings: warnings.map(w => w.code) } : {}),
    ...(opts.recurringExpenseId ? { recurringExpenseId: opts.recurringExpenseId } : {}),
  })
  return { ...await view(tx, actor, row), warnings }
}

/** The rate's source and day are kept only with a rate (default source: manual). */
function rateOf(exchangeRate: string | null, input: { rateSource?: string | null, rateDate?: string | null }, cur?: Pick<Expense, 'rateSource' | 'rateDate'>) {
  if (!exchangeRate) return { rateSource: null, rateDate: null }
  const rateSource = (input.rateSource !== undefined ? input.rateSource : cur?.rateSource) ?? 'manual'
  return { rateSource: rateSource as Expense['rateSource'], rateDate: (input.rateDate !== undefined ? input.rateDate : cur?.rateDate) ?? null }
}

/**
 * Edit an expense (optimistic `version`). `lines`, when sent, replaces the saved ones; otherwise the saved lines are
 * computed again with the new header (e.g. another document kind). An archived expense does not change (409).
 */
export async function updateExpense(actor: Actor, expenseId: string, patch: z.output<typeof ExpensePatch>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (cur.version !== patch.version) fail(409, 'stale')
    const { row, warnings, fields } = await rewrite(tx, actor, cur, patch, false)
    // Which fields changed, never amounts nor the supplier's data.
    await audit(tx, actor, 'expense.update', 'expense', expenseId, { fields })
    return { ...await view(tx, actor, row), warnings }
  })
}

/**
 * POST /expenses/{id}/confirm (OR-6): an expense made by a recurring expense becomes `recorded` with the real values
 * (same fields as an edit, all optional): it takes its register number, the duplicate checks run and, with a project,
 * its direct cost is born. Only `to_confirm` (409 not_to_confirm); optimistic `version`.
 */
export async function confirmExpense(actor: Actor, expenseId: string, patch: z.output<typeof ExpensePatch>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'expenses.confirm', async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (cur.status !== 'to_confirm') fail(409, 'not_to_confirm')
    if (cur.version !== patch.version) fail(409, 'stale')
    const { row, warnings, fields } = await rewrite(tx, actor, cur, patch, true)
    await audit(tx, actor, 'expense.confirm', 'expense', expenseId, { registerNumber: row.registerNumber, fields, ...(warnings.length ? { warnings: warnings.map(w => w.code) } : {}) })
    return { ...await view(tx, actor, row), warnings }
  })
}

/** Write a patch over the held row `cur` (already checked: not archived, its version); `confirm` also records it. */
async function rewrite(tx: Tx, actor: Actor, cur: Expense, patch: z.output<typeof ExpensePatch>, confirm: boolean) {
  const { version, lines: lineInput, ...set } = patch
  const expenseId = cur.id
  // The company row `FOR SHARE`: its closed period cannot move until this write ends (OR-7).
  const entity = await companyForShare(tx, cur.legalEntityId)
  const stored = await linesOf(tx, expenseId)
  const pick = <K extends keyof typeof set & keyof Expense>(k: K) => (set[k] === undefined ? cur[k] : set[k]) as Expense[K]
  const withholdingTypeId = set.withholdingTypeId === undefined ? cur.withholdingTypeId : set.withholdingTypeId
  // An explicit base is kept until the type or the lines change; null (or a change) goes back to the sum of the bases.
  const withholdingBase = set.withholdingBase !== undefined ? set.withholdingBase
    : withholdingTypeId === cur.withholdingTypeId && !lineInput ? cur.withholdingBase : null
  const r = await resolve(tx, entity, {
    supplierId: pick('supplierId'), categoryId: pick('categoryId'), documentKind: pick('documentKind'), issueDate: pick('issueDate'),
    currency: pick('currency'), exchangeRate: pick('exchangeRate'), withholdingTypeId, withholdingBase, lines: lineInput ?? lineInputsOf(stored),
  }, savedOf(cur, stored), false)
  const documentNumber = pick('documentNumber')
  const projectId = pick('projectId')
  if (projectId && projectId !== cur.projectId) await checkExpenseProject(tx, actor, projectId, entity.currency)
  const fields = {
    supplierId: r.supplierId, categoryId: r.category.id, description: pick('description'), documentKind: pick('documentKind'), documentNumber,
    issueDate: pick('issueDate'), operationDate: pick('operationDate'), dueDate: pick('dueDate'), notes: pick('notes'), currency: pick('currency'),
    ...rateOf(r.exchangeRate, set, cur), ...storedTotals(r), projectId, rebillable: !!projectId && pick('rebillable'),
  }
  // A closed period (OR-7): confirming, or changing a fiscal field, of an expense dated in it (before or after) is
  // refused before the number is taken and before its direct cost moves (so it is never period_locked instead).
  if (confirm || fiscalChange(cur, fields, stored, r)) assertPeriodOpen(entity.expensesClosedUntil, cur.issueDate, fields.issueDate)
  // Assets made from it (OR-4): it takes no project and its cost never drops below what became assets (nor becomes
  // unknown). The row is held `FOR UPDATE`, as by a conversion.
  if (projectId !== cur.projectId || fields.cost !== cur.cost) {
    const capitalized = await capitalizedCents(tx, expenseId)
    if (capitalized > 0n && projectId) fail(409, 'expense_has_assets')
    if (capitalized > 0n && (fields.cost === null || toCents(fields.cost) < capitalized)) fail(409, 'asset_cost_exceeds_expense', { capitalizedCost: fromCents(capitalized) })
  }
  // Confirming records it: the next number of the company's series, as when registering one. What an agent confirms
  // (it read the real amounts) waits for a person's review, as what it registers.
  const recorded = confirm
    ? { status: 'recorded' as const, registerNumber: await takeNumber(tx, await seriesOf(tx, entity.id, 'expense', true), await today(tx)), ...(needsReviewFor(actor) ? { needsReview: true } : {}) }
    : {}
  const next = { ...fields, ...recorded }
  const updated = await guarded(tx, { legalEntityId: cur.legalEntityId, supplierId: r.supplierId, documentNumber, id: expenseId }, async (sp) => {
    const [row] = await sp.update(expenses).set({ ...next, version: version + 1, updatedAt: new Date() }).where(eq(expenses.id, expenseId)).returning()
    return row!
  })
  await writeLines(tx, expenseId, r)
  const row = await syncExpenseDirectCost(tx, actor, updated)
  const watched = ['supplierId', 'documentNumber', 'issueDate', 'currency'] as const
  const warnings = confirm || lineInput || watched.some(k => set[k] !== undefined) ? await duplicateWarnings(tx, row) : []
  return { row, warnings, fields: [...Object.keys(set), ...(lineInput ? ['lines'] : [])] }
}

/**
 * A recurring expense's template (OR-6) resolved as a new expense on `issueDate` would be: the category (default the
 * supplier's) and withholding (default the supplier's, of this company) it takes, and its total in the document
 * currency (the estimate). The same 400s as registering one. `saved`: what the recurring expense already had may stay
 * even if archived since (its category and supplier).
 */
export async function resolveExpenseTemplate(db: DbOrTx, legalEntityId: string | undefined, t: {
  supplierId: string | null, categoryId: string | undefined, documentKind: Expense['documentKind'], issueDate: string, currency: string | undefined,
  withholdingTypeId: string | null | undefined, lines: LineInput[]
}, saved: { categoryId: string, supplierId: string | null } | null) {
  const entity = await pickEntity(db, legalEntityId)
  const r = await resolve(db, entity, { ...t, currency: t.currency ?? entity.currency, exchangeRate: null, withholdingBase: null },
    saved ? { ...saved, withholdingTypeId: null, withholdingPercent: null, rates: new Map() } : null, !saved)
  return { entity, categoryId: r.category.id, withholdingTypeId: r.withholding?.typeId ?? null, documentTotal: fromCents(r.totals.documentTotal) }
}

/**
 * Archiving or restoring a recorded expense dated in a closed period changes the filed ledger: 409 period_closed. One
 * still «to confirm» never counted anywhere, so it can be archived (e.g. a renewal that will not come) or restored.
 */
async function assertLedgerOpen(tx: Tx, cur: Expense) {
  const closedUntil = await closedUntilOf(tx, cur.legalEntityId)
  if (cur.status === 'recorded') assertPeriodOpen(closedUntil, cur.issueDate)
}

/** Archive (with a reason): it leaves the totals and lists; its register number is never given again. */
export async function archiveExpense(actor: Actor, expenseId: string, input: z.output<typeof ArchiveExpenseInput>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (cur.version !== input.version) fail(409, 'stale')
    await assertLedgerOpen(tx, cur)
    // Its assets (OR-4) would be left without the expense they come from: archive them first.
    if (await capitalizedCents(tx, expenseId) > 0n) fail(409, 'expense_has_assets')
    const [archived] = await tx.update(expenses).set({ archivedAt: new Date(), archivedBy: actor.userId, archiveReason: input.reason, version: cur.version + 1, updatedAt: new Date() })
      .where(eq(expenses.id, expenseId)).returning()
    // Its direct cost leaves the project with it (409 period_locked if that month is closed).
    const row = await syncExpenseDirectCost(tx, actor, archived!)
    await audit(tx, actor, 'expense.archive', 'expense', expenseId, { registerNumber: cur.registerNumber })
    return view(tx, actor, row)
  })
}

/** Bring an archived expense back (409 duplicate_expense if another active one now has its supplier and number). */
export async function restoreExpense(actor: Actor, expenseId: string, input: { version: number }) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (!cur.archivedAt) fail(409, 'not_archived')
    if (cur.version !== input.version) fail(409, 'stale')
    await assertLedgerOpen(tx, cur)
    const restored = await guarded(tx, { legalEntityId: cur.legalEntityId, supplierId: cur.supplierId, documentNumber: cur.documentNumber, id: expenseId }, async (sp) => {
      const [row] = await sp.update(expenses).set({ archivedAt: null, archivedBy: null, archiveReason: null, version: cur.version + 1, updatedAt: new Date() })
        .where(eq(expenses.id, expenseId)).returning()
      return row!
    })
    const row = await syncExpenseDirectCost(tx, actor, restored)
    await audit(tx, actor, 'expense.restore', 'expense', expenseId, { registerNumber: cur.registerNumber })
    return view(tx, actor, row)
  })
}

// ---- review (OR-9)

/**
 * POST /expenses/{id}/review: a person checked what an agent registered (against the receipt) and marks it reviewed.
 * People only (the contract is `personOnly`; agents and assistants get 403 here too). Not a fiscal field: allowed with
 * the period closed. Only one «to review» (409 not_needing_review); an archived expense does not change; editing it later
 * never puts it back «to review». Optimistic `version`.
 */
export async function reviewExpense(actor: Actor, expenseId: string, input: { version: number }) {
  requireAccounting(actor)
  requirePerson(actor)
  if (actsAsAssistant(actor)) fail(403, 'assistant_not_allowed')
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (!cur.needsReview) fail(409, 'not_needing_review')
    if (cur.version !== input.version) fail(409, 'stale')
    const [row] = await tx.update(expenses).set({ needsReview: false, reviewedBy: actor.userId, reviewedAt: new Date(), version: cur.version + 1, updatedAt: new Date() })
      .where(eq(expenses.id, expenseId)).returning()
    await audit(tx, actor, 'expense.review', 'expense', expenseId, { registerNumber: cur.registerNumber })
    return view(tx, actor, row!)
  })
}

// ---- payment

/**
 * POST /expenses/{id}/pay: paid on a day (never in the future), with a method and, optionally, the account of the same
 * company it left from and what the bank charged. The row is held `FOR UPDATE`, so two payments at once give one
 * 409 already_paid. Allowed with the period closed (OR-7): paying is not a fiscal field.
 */
export async function payExpense(actor: Actor, expenseId: string, input: z.output<typeof PayExpenseInput>, key?: string) {
  requireAccounting(actor)
  return onceByKey(actor.userId, key, 'expenses.pay', async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (cur.paidOn) fail(409, 'already_paid')
    if (cur.version !== input.version) fail(409, 'stale')
    const day = await today(tx)
    const paidOn = input.paidOn ?? day
    if (paidOn > day) fail(400, 'paid_on_future')
    if (input.bankAccountId) {
      // FOR SHARE: changing the account's currency meanwhile waits (fixed once it has a movement).
      const [b] = await tx.select({ legalEntityId: bankAccounts.legalEntityId, active: bankAccounts.active }).from(bankAccounts).where(eq(bankAccounts.id, input.bankAccountId)).for('share')
      if (!b || b.legalEntityId !== cur.legalEntityId || !b.active) fail(400, 'invalid_bank_account')
    }
    const [row] = await tx.update(expenses).set({
      paidOn, paymentMethod: input.method, bankAccountId: input.bankAccountId ?? null, chargedAmount: input.chargedAmount ? dec2(input.chargedAmount) : null,
      version: cur.version + 1, updatedAt: new Date(),
    }).where(eq(expenses.id, expenseId)).returning()
    // Never amounts: the day, the method and the account.
    await audit(tx, actor, 'expense.pay', 'expense', expenseId, { registerNumber: cur.registerNumber, paidOn, method: input.method, bankAccountId: input.bankAccountId ?? null })
    return view(tx, actor, row!)
  })
}

/** DELETE /expenses/{id}/pay: it was not paid after all (or not that way); pending again, audited with what it was. */
export async function unpayExpense(actor: Actor, expenseId: string, input: z.output<typeof UnpayExpenseQuery>) {
  requireAccounting(actor)
  return getDb().transaction(async (tx) => {
    const cur = await load(tx, expenseId, true)
    if (cur.archivedAt) fail(409, 'expense_archived')
    if (!cur.paidOn) fail(409, 'not_paid')
    if (cur.version !== input.version) fail(409, 'stale')
    const [row] = await tx.update(expenses).set({ paidOn: null, paymentMethod: null, bankAccountId: null, chargedAmount: null, version: cur.version + 1, updatedAt: new Date() })
      .where(eq(expenses.id, expenseId)).returning()
    await audit(tx, actor, 'expense.unpay', 'expense', expenseId, { registerNumber: cur.registerNumber, paidOn: cur.paidOn, method: cur.paymentMethod })
    return view(tx, actor, row!)
  })
}

/**
 * POST /accounting/expense-preview: the totals of an expense that is not saved (yet); nothing is written. With
 * `expenseId`, the saved expense fills what the body omits and keeps what it already had.
 */
export async function previewExpense(actor: Actor, input: z.output<typeof ExpensePreviewInput>) {
  requireAccounting(actor)
  const db = getDb()
  const cur = input.expenseId ? await load(db, input.expenseId) : null
  const stored = cur ? await linesOf(db, cur.id) : []
  const entity = cur && (!input.legalEntityId || input.legalEntityId === cur.legalEntityId)
    ? (await db.select().from(legalEntities).where(eq(legalEntities.id, cur.legalEntityId)))[0]!
    : await pickEntity(db, input.legalEntityId)
  const pick = <K extends 'supplierId' | 'categoryId' | 'documentKind' | 'issueDate' | 'currency' | 'exchangeRate' | 'withholdingTypeId'>(k: K) =>
    input[k] !== undefined ? input[k] : cur?.[k]
  const r = await resolve(db, entity, {
    supplierId: pick('supplierId') ?? null, categoryId: pick('categoryId') ?? undefined, documentKind: pick('documentKind') ?? 'full',
    issueDate: pick('issueDate') ?? await today(db), currency: pick('currency') ?? entity.currency, exchangeRate: pick('exchangeRate') ?? null,
    withholdingTypeId: pick('withholdingTypeId'), withholdingBase: input.withholdingBase ?? null, lines: input.lines,
  }, cur ? savedOf(cur, stored) : null, !cur)
  return { legalEntityId: entity.id, companyCurrency: entity.currency, currency: pick('currency') ?? entity.currency, categoryId: r.category.id, ...totalsView(r) }
}

// ---- list

/**
 * Newest first; `nextCursor` continues the list. `summary` adds up the recorded, complete, active expenses that match
 * the filters (all pages), by the company's currency, and counts those left out because they are incomplete.
 */
export async function listExpenses(actor: Actor, f: Partial<z.output<typeof ExpenseListQuery>> = {}) {
  requireAccounting(actor)
  const db = getDb()
  const limit = f.limit ?? 50
  const day = await today(db)
  const q = f.q?.trim().replace(/[\\%_]/g, m => `\\${m}`)
  const where: (SQL | undefined)[] = [
    f.legalEntityId ? eq(expenses.legalEntityId, f.legalEntityId) : undefined,
    f.supplierId ? eq(expenses.supplierId, f.supplierId) : undefined,
    f.categoryId ? eq(expenses.categoryId, f.categoryId) : undefined,
    f.projectId ? eq(expenses.projectId, f.projectId) : undefined,
    f.status?.length ? inArray(expenses.status, f.status) : undefined,
    paymentFilter(day, f.payment),
    f.needsReview === undefined ? undefined : eq(expenses.needsReview, f.needsReview),
    f.incomplete === undefined ? undefined : f.incomplete ? isNull(expenses.total) : isNotNull(expenses.total),
    f.noReceipt === undefined ? undefined : f.noReceipt ? sql`not ${hasReceiptSql}` : hasReceiptSql,
    f.capitalized === undefined ? undefined : f.capitalized ? sql`${capitalizedSql} > 0` : sql`${capitalizedSql} = 0`,
    f.includeArchived ? undefined : isNull(expenses.archivedAt),
    f.from ? sql`${expenses.issueDate} >= ${f.from}::date` : undefined,
    f.to ? sql`${expenses.issueDate} <= ${f.to}::date` : undefined,
    q ? or(
      ilike(expenses.registerNumber, `%${q}%`), ilike(expenses.documentNumber, `%${q}%`), ilike(expenses.description, `%${q}%`), ilike(expenses.notes, `%${q}%`),
      ilike(suppliers.name, `%${q}%`), ilike(suppliers.taxId, `%${q}%`),
    ) : undefined,
  ]
  const rows = await db.select({
    id: expenses.id, registerNumber: expenses.registerNumber, status: expenses.status, legalEntityId: expenses.legalEntityId, entityName: legalEntities.name,
    supplierId: expenses.supplierId, supplierName: suppliers.name, categoryId: expenses.categoryId, categoryName: expenseCategories.name,
    description: expenses.description, documentKind: expenses.documentKind, documentNumber: expenses.documentNumber, issueDate: expenses.issueDate,
    currency: expenses.currency, companyCurrency: legalEntities.currency, documentTotal: expenses.documentTotal, total: expenses.total, payable: expenses.payable,
    cost: expenses.cost, deductibleTax: expenses.deductibleTax, needsReview: expenses.needsReview, archivedAt: expenses.archivedAt,
    dueDate: expenses.dueDate, paidOn: expenses.paidOn, paymentStatus: paymentStatusSql(day), hasReceipt: hasReceiptSql,
    projectId: expenses.projectId, projectName: projectNameFor(actor), projectInCompany, rebillable: expenses.rebillable,
    version: expenses.version, createdAt: expenses.createdAt, updatedAt: expenses.updatedAt, at: sql<string>`${expenses.createdAt}::text`,
  }).from(expenses)
    .innerJoin(legalEntities, eq(legalEntities.id, expenses.legalEntityId)).innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, expenses.supplierId)).leftJoin(projects, eq(projects.id, expenses.projectId))
    .where(and(...where, f.cursor ? afterCursor(expenses.createdAt, expenses.id, f.cursor) : undefined))
    .orderBy(desc(expenses.createdAt), desc(expenses.id)).limit(limit + 1)
  const { page, nextCursor } = pageOf(rows, limit, r => [r.at, r.id])

  // Totals of everything that matches (not only this page): recorded and active; incomplete ones only counted.
  const counted = and(...where, eq(expenses.status, 'recorded'), isNull(expenses.archivedAt))
  const sum = (c: AnyColumn) => sql<string>`coalesce(sum(${c}), 0)::numeric(18, 2)::text`
  const totals = await db.select({
    currency: legalEntities.currency, count: sql<number>`count(*)::int`, baseTotal: sum(expenses.baseTotal), taxTotal: sum(expenses.taxTotal),
    selfAssessedTax: sum(expenses.selfAssessedTax), deductibleTax: sum(expenses.deductibleTax), nonDeductibleTax: sum(expenses.nonDeductibleTax),
    withholdingAmount: sum(expenses.withholdingAmount), total: sum(expenses.total), payable: sum(expenses.payable), cost: sum(expenses.cost),
  }).from(expenses).innerJoin(legalEntities, eq(legalEntities.id, expenses.legalEntityId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(counted, isNotNull(expenses.total))).groupBy(legalEntities.currency).orderBy(asc(legalEntities.currency))
  const [incomplete] = await db.select({ n: sql<number>`count(*)::int` }).from(expenses).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(counted, isNull(expenses.total)))
  return {
    items: page.map(r => ({
      id: r.id, registerNumber: r.registerNumber, status: r.status, legalEntity: { id: r.legalEntityId, name: r.entityName },
      supplier: r.supplierId ? { id: r.supplierId, name: r.supplierName! } : null, category: { id: r.categoryId, name: r.categoryName },
      description: r.description, documentKind: r.documentKind, documentNumber: r.documentNumber, issueDate: r.issueDate,
      currency: r.currency, companyCurrency: r.companyCurrency, documentTotal: r.documentTotal, total: r.total, payable: r.payable, cost: r.cost,
      deductibleTax: r.deductibleTax, complete: r.total !== null, dueDate: r.dueDate, paidOn: r.paidOn, paymentStatus: r.paymentStatus,
      hasReceipt: r.hasReceipt, project: expenseProjectView(r.projectId, r.projectName, r.projectInCompany), rebillable: r.rebillable,
      needsReview: r.needsReview, archivedAt: r.archivedAt,
      version: r.version, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })),
    nextCursor,
    summary: { totals, incompleteCount: incomplete?.n ?? 0 },
  }
}
