// Expenses in the UI (accounting-expenses OR-2): the shapes the API returns and the form's local tax lines. Nothing here
// computes an amount: totals always come from the server (POST /accounting/expense-preview).
import { plainDecimal } from './documents'

export const EXPENSE_DOCUMENT_KINDS = ['full', 'simplified_qualified', 'simplified', 'ticket', 'none'] as const
export type ExpenseDocumentKind = typeof EXPENSE_DOCUMENT_KINDS[number]
export const TAX_REGIMES = ['normal', 'reverse_charge', 'exempt', 'not_subject'] as const
export type TaxRegime = typeof TAX_REGIMES[number]
export const RATE_SOURCES = ['ecb', 'central_bank', 'customs', 'bank', 'manual'] as const
/** The server derives it (OR-3): paid ⇔ a payment day; overdue = unpaid past its due date. */
export const EXPENSE_PAYMENT_STATUSES = ['pending', 'paid', 'overdue'] as const
export type ExpensePaymentStatus = typeof EXPENSE_PAYMENT_STATUSES[number]
export const PAYMENT_METHODS = ['transfer', 'card', 'cash', 'direct_debit', 'other'] as const
export type PaymentMethod = typeof PAYMENT_METHODS[number]

export interface ExpenseTaxLine {
  position: number, base: string, regime: TaxRegime, taxRateId: string | null, percent: string | null, tax: string,
  deductiblePercent: string, deductibleTax: string, nonDeductibleTax: string, deductibleReason: 'document_kind' | null
}
export interface ExpenseTotals {
  lines: ExpenseTaxLine[]
  withholding: { typeId: string, percent: string, base: string, amount: string } | null
  documentTotal: string, complete: boolean
  baseTotal: string | null, taxTotal: string | null, selfAssessedTax: string | null, deductibleTax: string | null, nonDeductibleTax: string | null
  withholdingAmount: string | null, total: string | null, payable: string | null, cost: string | null
}
export interface ExpenseCalculation extends ExpenseTotals { legalEntityId: string, companyCurrency: string, currency: string, categoryId: string }
export interface Expense extends ExpenseTotals {
  id: string, registerNumber: string | null, status: 'to_confirm' | 'recorded', version: number,
  legalEntity: { id: string, name: string }, companyCurrency: string,
  supplier: { id: string, name: string, taxId: string | null } | null, category: { id: string, name: string, kind: 'general' | 'entertainment' },
  description: string | null, documentKind: ExpenseDocumentKind, documentNumber: string | null, issueDate: string, operationDate: string | null,
  dueDate: string | null, notes: string | null, currency: string, exchangeRate: string | null, rateSource: typeof RATE_SOURCES[number] | null, rateDate: string | null,
  needsReview: boolean, reviewedAt: string | null, archivedAt: string | null, archiveReason: string | null, createdAt: string, updatedAt: string
  /** The company's last closed day when the expense is dated in its closed period (OR-7): fiscal fields locked. */
  periodClosedUntil: string | null
  paymentStatus: ExpensePaymentStatus, paidOn: string | null, paymentMethod: PaymentMethod | null, bankAccount: { id: string, name: string } | null, chargedAmount: string | null
  /** At least one receipt that was not withdrawn (OR-4). */
  hasReceipt: boolean
  /** The project it is charged to (OR-5) and the direct cost kept in step with it (null while it has none). */
  /** `name` is null when the project is in a members-only area the viewer is not in (the server hides it). */
  project: { id: string, name: string | null } | null, rebillable: boolean, directCostId: string | null
  /** The assets made from it that are not archived (accounting-assets OR-4), the part of its cost they take and whether converting it is suggested. */
  assets: { id: string, inventoryNumber: string, name: string }[], capitalizedCost: string, assetSuggested: boolean
}
export interface ExpenseSaved extends Expense { warnings: { code: 'possible_duplicate', expenseId: string }[] }

/**
 * A tax line as the form holds it, text only. `rate`: '' (no percentage: the tax as printed, or none; reverse charge
 * takes the company's default), `rate:<id>` (a company rate) or 'free' (a percentage typed in `percent`).
 */
export interface EditTaxLine {
  key: string, base: string, regime: TaxRegime, rate: string, percent: string, tax: string, deductiblePercent: string
}

export const blankTaxLine = (key = newKey()): EditTaxLine => ({ key, base: '', regime: 'normal', rate: '', percent: '', tax: '', deductiblePercent: '' })

/**
 * A saved line in the form. Its key is its position (the same on the server and in the browser, so the page hydrates);
 * its deductible share stays empty (the category's) when it equals the category's.
 */
export function editLineOf(l: ExpenseTaxLine, categoryPercent: string | null): EditTaxLine {
  return {
    key: `saved-${l.position}`, base: l.base, regime: l.regime, rate: l.taxRateId ? `rate:${l.taxRateId}` : l.percent && l.regime !== 'exempt' && l.regime !== 'not_subject' ? 'free' : '',
    percent: l.taxRateId ? '' : plainDecimal(l.regime === 'exempt' || l.regime === 'not_subject' ? null : l.percent), tax: l.tax,
    deductiblePercent: categoryPercent !== null && l.deductiblePercent === categoryPercent ? '' : plainDecimal(l.deductiblePercent),
  }
}

/** The API body of a form line. An amount goes as typed (with a decimal point); an empty one is left to the server. */
export function taxLineBody(l: EditTaxLine) {
  const noTax = l.regime === 'exempt' || l.regime === 'not_subject'
  return {
    base: toApiAmount(l.base), regime: l.regime,
    ...(!noTax && l.rate.startsWith('rate:') ? { taxRateId: l.rate.slice(5) } : {}),
    ...(!noTax && l.rate === 'free' && l.percent.trim() ? { percent: toApiAmount(l.percent) } : {}),
    ...(!noTax && l.tax.trim() ? { tax: toApiAmount(l.tax) } : {}),
    ...(l.deductiblePercent.trim() ? { deductiblePercent: toApiAmount(l.deductiblePercent) } : {}),
  }
}
