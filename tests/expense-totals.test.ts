// v0.27.0 accounting-expenses OR-2: expense totals in integer cents (BigInt). Pure functions: no database.
// Deductible only with a full or qualified simplified document or reverse charge; reverse charge is computed, not paid
// and deducted; per-line conversion rounded to the cent; withholding lowers what is payable, never the cost.
import { describe, expect, it } from 'vitest'
import { computeExpenseTotals, ExpenseTotalsError, type ExpenseLineIn, type ExpenseTotalsIn } from '../server/services/accounting/expense-totals'
import { fromCents, toCents } from '../shared/utils/money'

const line = (base: string, percent: string | null, o: Partial<Omit<ExpenseLineIn, 'base' | 'percent'>> & { tax?: string } = {}): ExpenseLineIn => ({
  base: toCents(base), percent, regime: o.regime ?? 'normal', tax: o.tax !== undefined ? toCents(o.tax) : null, deductiblePercent: o.deductiblePercent ?? '100',
})
const run = (o: Partial<ExpenseTotalsIn> & { lines: ExpenseLineIn[] }) => {
  const t = computeExpenseTotals({ documentKind: 'full', exchangeRate: null, foreign: false, withholding: null, ...o })
  const s = (c: bigint | null) => (c === null ? null : fromCents(c))
  return {
    lines: t.lines.map(l => ({ tax: s(l.tax), deductible: s(l.deductible), nonDeductible: s(l.nonDeductible), reason: l.deductibleReason, converted: l.converted && s(l.converted.base) })),
    documentTotal: s(t.documentTotal), complete: t.complete,
    baseTotal: s(t.baseTotal), taxTotal: s(t.taxTotal), selfAssessedTax: s(t.selfAssessedTax), deductibleTax: s(t.deductibleTax),
    nonDeductibleTax: s(t.nonDeductibleTax), withholdingAmount: s(t.withholdingAmount), total: s(t.total), payable: s(t.payable), cost: s(t.cost),
  }
}
const refused = (fn: () => unknown) => {
  try { fn() }
  catch (e) { if (e instanceof ExpenseTotalsError) return { status: e.status, code: e.code, data: e.data } }
  return null
}

describe('deductible tax depends on the document', () => {
  it('a full invoice with two rates deducts each line\'s tax at the category\'s share', () => {
    const t = run({ lines: [line('100.00', '21'), line('50.00', '10', { deductiblePercent: '50' })] })
    expect(t.lines.map(l => [l.tax, l.deductible, l.nonDeductible])).toEqual([['21.00', '21.00', '0.00'], ['5.00', '2.50', '2.50']])
    expect([t.baseTotal, t.taxTotal, t.deductibleTax, t.nonDeductibleTax, t.total, t.payable, t.cost]).toEqual(['150.00', '26.00', '23.50', '2.50', '176.00', '176.00', '152.50'])
  })

  it('a ticket or a plain simplified invoice deducts nothing, and says why', () => {
    for (const documentKind of ['ticket', 'simplified', 'none'] as const) {
      const t = run({ documentKind, lines: [line('40.00', '4.5')] })
      expect(t.lines[0]).toMatchObject({ tax: '1.80', deductible: '0.00', nonDeductible: '1.80', reason: 'document_kind' })
      expect([t.deductibleTax, t.nonDeductibleTax, t.total, t.cost]).toEqual(['0.00', '1.80', '41.80', '41.80'])
    }
  })

  it('a qualified simplified invoice deducts like a full one', () => {
    const t = run({ documentKind: 'simplified_qualified', lines: [line('40.00', '4.5')] })
    expect([t.deductibleTax, t.lines[0]!.reason]).toEqual(['1.80', null])
  })

  it('client attentions (0 % deductible by category) keep all the tax as cost', () => {
    const t = run({ lines: [line('80.00', '10', { deductiblePercent: '0' })] })
    expect([t.deductibleTax, t.nonDeductibleTax, t.cost]).toEqual(['0.00', '8.00', '88.00'])
  })
})

describe('regimes', () => {
  it('reverse charge computes the tax, does not pay it to the supplier and deducts it', () => {
    const t = run({ documentKind: 'ticket', lines: [line('200.00', '21', { regime: 'reverse_charge' })] })
    expect(t.lines[0]).toMatchObject({ tax: '42.00', deductible: '42.00', reason: null })
    expect([t.taxTotal, t.selfAssessedTax, t.deductibleTax, t.total, t.cost, t.documentTotal]).toEqual(['0.00', '42.00', '42.00', '200.00', '200.00', '200.00'])
  })

  it('reverse charge without a percent cannot be computed: 409 tax_rate_required', () => {
    expect(refused(() => run({ lines: [line('200.00', null, { regime: 'reverse_charge' })] }))).toEqual({ status: 409, code: 'tax_rate_required', data: { position: 0 } })
  })

  it('exempt and not subject lines have no tax; a tax sent for them is refused', () => {
    const t = run({ lines: [line('30.00', null, { regime: 'exempt' }), line('20.00', '21', { regime: 'not_subject' })] })
    expect([t.taxTotal, t.total]).toEqual(['0.00', '50.00'])
    expect(refused(() => run({ lines: [line('30.00', null, { regime: 'exempt', tax: '1.00' })] }))?.code).toBe('tax_mismatch')
  })

  it('a normal line without a percent takes the printed tax as is, or none', () => {
    expect(run({ lines: [line('10.00', null, { tax: '0.73' })] }).taxTotal).toBe('0.73')
    expect(run({ lines: [line('10.00', null)] }).taxTotal).toBe('0.00')
  })
})

describe('the tax as printed', () => {
  it('is kept within 0.02 of round(base × percent)', () => {
    expect(run({ lines: [line('33.33', '21', { tax: '7.02' })] }).taxTotal).toBe('7.02') // computed 7.00
    expect(run({ lines: [line('33.33', '21', { tax: '6.98' })] }).taxTotal).toBe('6.98')
  })

  it('further away: 400 tax_mismatch with the expected amount', () => {
    expect(refused(() => run({ lines: [line('100.00', '21'), line('33.33', '21', { tax: '7.03' })] }))).toEqual({ status: 400, code: 'tax_mismatch', data: { position: 1, expected: '7.00' } })
  })

  it('rounds half away from zero', () => {
    // 0.10 × 4.5 % = 0.0045 → 0.00; 0.50 × 21 % = 0.105 → 0.11; deductible 0.11 × 50 % = 0.055 → 0.06.
    expect(run({ lines: [line('0.10', '4.5')] }).taxTotal).toBe('0.00')
    const t = run({ lines: [line('0.50', '21', { deductiblePercent: '50' })] })
    expect([t.taxTotal, t.deductibleTax, t.nonDeductibleTax]).toEqual(['0.11', '0.06', '0.05'])
  })
})

describe('currency', () => {
  it('converts every line amount at the rate, rounded to the cent; totals are the sums of the converted lines', () => {
    // 1 USD = 0.92345678 EUR. Line 1: 10.01 → 9.2438… → 9.24; line 2: 10.01 → 9.24 (sum 18.48, not round(20.02 × r) = 18.49).
    const t = run({ foreign: true, exchangeRate: '0.92345678', lines: [line('10.01', '0'), line('10.01', '0')] })
    expect(t.lines.map(l => l.converted)).toEqual(['9.24', '9.24'])
    expect([t.baseTotal, t.total, t.documentTotal, t.complete]).toEqual(['18.48', '18.48', '20.02', true])
  })

  it('USD with reverse charge: self-assessed tax converted, nothing paid', () => {
    const t = run({ foreign: true, exchangeRate: '0.9', lines: [line('100.00', '21', { regime: 'reverse_charge' })] })
    expect([t.baseTotal, t.taxTotal, t.selfAssessedTax, t.deductibleTax, t.total, t.cost, t.documentTotal]).toEqual(['90.00', '0.00', '18.90', '18.90', '90.00', '90.00', '100.00'])
  })

  it('a foreign currency without a rate is incomplete: no company amounts, never 0', () => {
    const t = run({ foreign: true, exchangeRate: null, lines: [line('100.00', '21')] })
    expect(t.complete).toBe(false)
    expect([t.baseTotal, t.taxTotal, t.total, t.payable, t.cost, t.lines[0]!.converted]).toEqual([null, null, null, null, null, null])
    expect(t.documentTotal).toBe('121.00')
  })
})

describe('withholding', () => {
  it('lowers what is payable, not the cost', () => {
    const t = run({ lines: [line('1000.00', '21')], withholding: { percent: '15', base: toCents('1000.00') } })
    expect([t.total, t.withholdingAmount, t.payable, t.cost]).toEqual(['1210.00', '150.00', '1060.00', '1000.00'])
  })

  it('is computed in the document currency and then converted', () => {
    // 333.33 × 15 % = 49.9995 → 50.00; × 0.5 = 25.00.
    const t = run({ foreign: true, exchangeRate: '0.5', lines: [line('333.33', '0')], withholding: { percent: '15', base: toCents('333.33') } })
    expect([t.baseTotal, t.withholdingAmount, t.payable]).toEqual(['166.67', '25.00', '141.67'])
  })
})
