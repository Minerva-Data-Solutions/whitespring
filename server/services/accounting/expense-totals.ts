// Expense totals (accounting-expenses OR-2, spec «Línies d'impost», «Retenció», «Moneda de la societat»): pure
// functions on integer cents (BigInt), never floats. Rounding is half away from zero at every step (`divRound`).
//
//   line       tax = round(base × percent) unless given; a given tax within 0.02 of that is kept (the receipt rules),
//              further away → tax_mismatch. exempt / not_subject: 0 % and no tax. reverse_charge: the line's percent
//              (the service puts the company's default rate there when the line has none), never paid to the supplier.
//   deductible round(tax × deductible %) only for a `full` or `simplified_qualified` document or a reverse-charge line;
//              otherwise all of the tax is non-deductible (`deductibleReason: 'document_kind'`).
//   currency   every line amount × exchange rate, rounded to the cent; totals are sums of the converted lines. In a
//              foreign currency without a rate the expense is incomplete: no company-currency amounts (null, never 0).
//   withholding round(base × percent) in the document currency, then converted; it lowers `payable`, never `cost`.
//   expense    total = base + tax paid; payable = total − withholding; cost = base + non-deductible tax.
import type { ExpenseDocumentKind, TaxRegime } from '../../database/schema/accounting'
import { fromCents } from '../../../shared/utils/money'
import { divRound, scaled } from './totals'


/** How far a given tax may be from round(base × percent): 2 cents. */
export const TAX_TOLERANCE_CENTS = 2n

export interface ExpenseLineIn {
  /** Cents, document currency. */
  base: bigint
  regime: TaxRegime
  /** Decimal string, up to 3 decimals; null = none given (normal: no tax unless `tax` is given). */
  percent: string | null
  /** Cents, as printed on the document; null = compute it. */
  tax: bigint | null
  /** Decimal string 0–100, up to 2 decimals. */
  deductiblePercent: string
}

export interface ExpenseTotalsIn {
  documentKind: ExpenseDocumentKind
  lines: ExpenseLineIn[]
  /** Decimal string, up to 8 decimals: 1 unit of the document currency in the company's. Null = same currency. */
  exchangeRate: string | null
  /** The document currency is not the company's. With no rate, the expense is incomplete. */
  foreign: boolean
  /** One per expense: percent (decimal string, 3 decimals) of `base` (cents, document currency). */
  withholding: { percent: string, base: bigint } | null
}

export interface ExpenseLineOut {
  base: bigint
  regime: TaxRegime
  /** The percent applied (0 for exempt / not subject); null when a normal line has no percent. */
  percent: string | null
  tax: bigint
  deductible: bigint
  nonDeductible: bigint
  deductibleReason: 'document_kind' | null
  /** Company currency; null while incomplete. */
  converted: { base: bigint, tax: bigint, deductible: bigint, nonDeductible: bigint } | null
}

export interface ExpenseTotals {
  lines: ExpenseLineOut[]
  /** Document currency: Σ base + Σ tax paid to the supplier. */
  documentTotal: bigint
  /** Document currency. */
  withholdingDocument: bigint
  complete: boolean
  // Company currency; null while incomplete.
  baseTotal: bigint | null
  taxTotal: bigint | null
  selfAssessedTax: bigint | null
  deductibleTax: bigint | null
  nonDeductibleTax: bigint | null
  withholdingAmount: bigint | null
  total: bigint | null
  payable: bigint | null
  cost: bigint | null
}

/** A refusal of the input; the service maps it to `status` with this code and data. */
export class ExpenseTotalsError extends Error {
  constructor(readonly status: 400 | 409, readonly code: 'tax_mismatch' | 'tax_rate_required', readonly data: Record<string, unknown>) { super(code) }
}

const abs = (n: bigint) => (n < 0n ? -n : n)
/** amount × percent (up to 3 decimals) / 100, rounded. */
const percentOf = (amount: bigint, percent: string) => divRound(amount * scaled(percent, 3), 100_000n)
/** amount × deductible percent (up to 2 decimals) / 100, rounded. */
const deductibleOf = (amount: bigint, percent: string) => divRound(amount * scaled(percent, 2), 10_000n)
/** amount × rate (up to 8 decimals), rounded to the cent. */
const convert = (amount: bigint, rate: bigint) => divRound(amount * rate, 100_000_000n)

const DEDUCTIBLE_KINDS: ReadonlySet<ExpenseDocumentKind> = new Set(['full', 'simplified_qualified'])

/** One line in the document currency: its tax (computed or the given one, within the tolerance) and deductible part. */
export function computeLine(documentKind: ExpenseDocumentKind, l: ExpenseLineIn, position: number): Omit<ExpenseLineOut, 'converted'> {
  let percent: string | null = l.percent
  let tax: bigint
  if (l.regime === 'exempt' || l.regime === 'not_subject') {
    if (l.tax !== null && l.tax !== 0n) throw new ExpenseTotalsError(400, 'tax_mismatch', { position, expected: '0.00' })
    percent = '0'
    tax = 0n
  }
  else if (percent === null) {
    if (l.regime === 'reverse_charge') throw new ExpenseTotalsError(409, 'tax_rate_required', { position })
    // A normal line without a percent: the tax as printed (no check possible), else none.
    tax = l.tax ?? 0n
  }
  else {
    const computed = percentOf(l.base, percent)
    if (l.tax !== null && abs(l.tax - computed) > TAX_TOLERANCE_CENTS) throw new ExpenseTotalsError(400, 'tax_mismatch', { position, expected: fromCents(computed) })
    tax = l.tax ?? computed
  }
  const deducts = DEDUCTIBLE_KINDS.has(documentKind) || l.regime === 'reverse_charge'
  const deductible = deducts ? deductibleOf(tax, l.deductiblePercent) : 0n
  return {
    base: l.base, regime: l.regime, percent, tax, deductible, nonDeductible: tax - deductible,
    deductibleReason: !deducts && tax !== 0n ? 'document_kind' : null,
  }
}

export function computeExpenseTotals(input: ExpenseTotalsIn): ExpenseTotals {
  const rate = input.foreign ? (input.exchangeRate === null ? null : scaled(input.exchangeRate, 8)) : 100_000_000n
  const complete = rate !== null
  const lines: ExpenseLineOut[] = input.lines.map((l, i) => {
    const out = computeLine(input.documentKind, l, i)
    if (rate === null) return { ...out, converted: null }
    const base = convert(out.base, rate)
    const tax = convert(out.tax, rate)
    const deductible = convert(out.deductible, rate)
    return { ...out, converted: { base, tax, deductible, nonDeductible: tax - deductible } }
  })
  const paid = (l: ExpenseLineOut) => l.regime !== 'reverse_charge'
  const sum = (pick: (l: ExpenseLineOut) => bigint) => lines.reduce((a, l) => a + pick(l), 0n)
  const documentTotal = sum(l => l.base + (paid(l) ? l.tax : 0n))
  const withholdingDocument = input.withholding ? percentOf(input.withholding.base, input.withholding.percent) : 0n
  if (rate === null) {
    return {
      lines, documentTotal, withholdingDocument, complete,
      baseTotal: null, taxTotal: null, selfAssessedTax: null, deductibleTax: null, nonDeductibleTax: null, withholdingAmount: null, total: null, payable: null, cost: null,
    }
  }
  const c = (pick: (x: NonNullable<ExpenseLineOut['converted']>, l: ExpenseLineOut) => bigint) => lines.reduce((a, l) => a + pick(l.converted!, l), 0n)
  const baseTotal = c(x => x.base)
  const taxTotal = c((x, l) => (paid(l) ? x.tax : 0n))
  const selfAssessedTax = c((x, l) => (paid(l) ? 0n : x.tax))
  const deductibleTax = c(x => x.deductible)
  const nonDeductibleTax = c(x => x.nonDeductible)
  const withholdingAmount = convert(withholdingDocument, rate)
  const total = baseTotal + taxTotal
  return {
    lines, documentTotal, withholdingDocument, complete,
    baseTotal, taxTotal, selfAssessedTax, deductibleTax, nonDeductibleTax, withholdingAmount,
    total, payable: total - withholdingAmount, cost: baseTotal + nonDeductibleTax,
  }
}
