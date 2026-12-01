// v0.24.0 accounting-invoicing OR-3: document totals in integer cents (BigInt). Pure functions: no database.
// Rounding is half away from zero at every step, so a document with every amount negated gives every result negated
// (credit notes, OR-4).
import { describe, expect, it } from 'vitest'
import { computeTotals, divRound, TotalsError, type TotalsLine } from '../server/services/accounting/totals'
import { fromCents } from '../shared/utils/money'

const rate = (key: string, percent: string) => ({ kind: 'rate' as const, key, percent })
const exempt = (key: string) => ({ kind: 'exempt' as const, key })
const line = (quantity: string, unitPrice: string, tax: TotalsLine['tax'] = rate('igi', '4.5'), discountPercent?: string): TotalsLine => ({ quantity, unitPrice, tax, discountPercent })

/** Everything as decimal strings, as the API returns it. */
function view(t: ReturnType<typeof computeTotals>) {
  const s = (c: bigint | null) => (c === null ? null : fromCents(c))
  return {
    lines: t.lines.map(l => ({ amount: s(l.amount), net: s(l.net), base: s(l.base), tax: s(l.tax) })),
    groups: t.groups.map(g => ({ kind: g.kind, key: g.key, base: s(g.base), tax: s(g.tax) })),
    subtotal: s(t.subtotal), discount: s(t.discount), net: s(t.net), tax: s(t.tax), total: s(t.total), complete: t.complete,
  }
}

describe('rounding (half away from zero)', () => {
  it('rounds halves away from zero, symmetrically for negatives', () => {
    expect([divRound(5n, 10n), divRound(4n, 10n), divRound(15n, 10n), divRound(-5n, 10n), divRound(-4n, 10n), divRound(-15n, 10n)]).toEqual([1n, 0n, 2n, -1n, 0n, -2n])
    expect(divRound(0n, 7n)).toBe(0n)
  })
})

describe('a line', () => {
  it('quantity × price rounded to the cent (quantity with up to 3 decimals), then the line discount rounded', () => {
    const t = computeTotals([line('1.333', '10.00'), line('2', '19.99', rate('igi', '4.5'), '12.5')])
    // 1.333 × 10.00 = 13.33; 2 × 19.99 = 39.98 − 12.5 % (4.9975 → 5.00) = 34.98
    expect(view(t).lines.map(l => [l.amount, l.net])).toEqual([['13.33', '13.33'], ['39.98', '34.98']])
    // 0.005 × 1.00 = 0.005 → 0.01 (half up)
    expect(view(computeTotals([line('0.005', '1.00')])).lines[0]!.amount).toBe('0.01')
  })
})

describe('tax per rate on the sum of bases', () => {
  it('thirds: three lines of 33.33 at 21 % make one tax of round(99.99 × 21 %) = 21.00, spread over the lines', () => {
    const t = view(computeTotals([line('1', '33.33', rate('iva', '21')), line('1', '33.33', rate('iva', '21')), line('1', '33.33', rate('iva', '21'))]))
    expect(t.groups).toEqual([{ kind: 'rate', key: 'iva', base: '99.99', tax: '21.00' }])
    // Line by line it would be 3 × 7.00 = 21.00 too; the line shares always add up to the group's tax.
    expect(t.lines.map(l => l.tax)).toEqual(['7.00', '7.00', '7.00'])
    expect([t.net, t.tax, t.total, t.complete]).toEqual(['99.99', '21.00', '120.99', true])
  })

  it('the document tax is not the sum of rounded line taxes', () => {
    // 3 × 0.10 at 4.5 %: each line 0.0045 → 0.00, but the sum 0.30 × 4.5 % = 0.0135 → 0.01.
    const t = view(computeTotals([line('1', '0.10'), line('1', '0.10'), line('1', '0.10')]))
    expect([t.tax, t.total]).toEqual(['0.01', '0.31'])
    // The cent that the proportional split leaves goes to the largest line (the first on a tie).
    expect(t.lines.map(l => l.tax)).toEqual(['0.01', '0.00', '0.00'])
  })

  it('two rates make two groups, in the order they first appear', () => {
    const t = view(computeTotals([line('10', '50.00', rate('general', '4.5')), line('1', '200.00', rate('reduit', '1')), line('2', '25.00', rate('general', '4.5'))]))
    expect(t.groups).toEqual([
      { kind: 'rate', key: 'general', base: '550.00', tax: '24.75' },
      { kind: 'rate', key: 'reduit', base: '200.00', tax: '2.00' },
    ])
    expect([t.net, t.tax, t.total]).toEqual(['750.00', '26.75', '776.75'])
  })
})

describe('0 % and «no tax» are different', () => {
  it('a 0 % rate is a rate group with tax 0.00; «no tax» is grouped by its reason and has no tax at all', () => {
    const t = view(computeTotals([line('1', '100.00', rate('zero', '0')), line('1', '40.00', exempt('export')), line('1', '60.00', exempt('export')), line('1', '5.00', exempt('other'))]))
    expect(t.groups).toEqual([
      { kind: 'rate', key: 'zero', base: '100.00', tax: '0.00' },
      { kind: 'exempt', key: 'export', base: '100.00', tax: null },
      { kind: 'exempt', key: 'other', base: '5.00', tax: null },
    ])
    expect(t.lines.map(l => l.tax)).toEqual(['0.00', null, null, null])
    expect([t.tax, t.total, t.complete]).toEqual(['0.00', '205.00', true])
  })
})

describe('incomplete', () => {
  it('a line with neither a rate nor a reason leaves the document incomplete: tax and total unknown, never 0', () => {
    const t = view(computeTotals([line('1', '100.00', rate('igi', '4.5')), line('1', '50.00', null)]))
    expect(t.complete).toBe(false)
    expect([t.net, t.tax, t.total]).toEqual(['150.00', null, null])
    expect(t.groups).toEqual([{ kind: 'rate', key: 'igi', base: '100.00', tax: '4.50' }, { kind: 'missing', key: null, base: '50.00', tax: null }])
    expect(t.lines.map(l => l.tax)).toEqual(['4.50', null])
  })

  it('a document without lines is all zeros and complete', () => {
    const t = view(computeTotals([]))
    expect([t.net, t.tax, t.total, t.complete]).toEqual(['0.00', '0.00', '0.00', true])
  })
})

describe('global discount, before taxes, spread over the lines by their base', () => {
  it('a percentage: round(subtotal × %) spread proportionally; the leftover cent goes to the largest line', () => {
    // subtotal 100.01; 10 % = 10.001 → 10.00. Shares: 33.33 → 3.33, 33.34 → 3.33, 33.34 → 3.33, leftover 0.01 → line 2 (first largest).
    const t = view(computeTotals([line('1', '33.33'), line('1', '33.34'), line('1', '33.34')], { kind: 'percent', value: '10' }))
    expect([t.subtotal, t.discount, t.net]).toEqual(['100.01', '10.00', '90.01'])
    expect(t.lines.map(l => l.base)).toEqual(['30.00', '30.00', '30.01'])
  })

  it('an amount, spread over lines of different rates: each rate is taxed on its discounted base', () => {
    const t = view(computeTotals([line('1', '300.00', rate('general', '21')), line('1', '100.00', rate('reduit', '10'))], { kind: 'amount', value: '40' }))
    expect(t.lines.map(l => l.base)).toEqual(['270.00', '90.00'])
    expect(t.groups).toEqual([{ kind: 'rate', key: 'general', base: '270.00', tax: '56.70' }, { kind: 'rate', key: 'reduit', base: '90.00', tax: '9.00' }])
    expect([t.subtotal, t.discount, t.net, t.tax, t.total]).toEqual(['400.00', '40.00', '360.00', '65.70', '425.70'])
  })

  it('an amount that does not divide evenly keeps the sum exact', () => {
    const t = view(computeTotals([line('1', '10.00'), line('1', '10.00'), line('1', '10.00')], { kind: 'amount', value: '10' }))
    // 10.00 / 3 = 3.33 each, the leftover cent to the first of the equal lines.
    expect(t.lines.map(l => l.base)).toEqual(['6.66', '6.67', '6.67'])
    expect(t.net).toBe('20.00')
  })

  it('an amount larger than the subtotal is refused', () => {
    expect(() => computeTotals([line('1', '10.00')], { kind: 'amount', value: '10.01' })).toThrow(TotalsError)
    expect(() => computeTotals([], { kind: 'amount', value: '1' })).toThrow(TotalsError)
    expect(view(computeTotals([line('1', '10.00')], { kind: 'amount', value: '10' })).total).toBe('0.00')
  })
})

describe('negatives behave symmetrically (credit notes)', () => {
  it('negating every quantity negates every result', () => {
    const lines = [line('3', '33.33', rate('iva', '21'), '5'), line('1.5', '19.99', rate('igi', '4.5')), line('1', '12.34', exempt('export'))]
    const discount = { kind: 'amount' as const, value: '7.77' }
    const pos = view(computeTotals(lines, discount))
    const neg = view(computeTotals(lines.map(l => ({ ...l, quantity: `-${l.quantity}` })), discount))
    const negate = (s: string | null) => (s === null ? null : s === '0.00' ? s : s.startsWith('-') ? s.slice(1) : `-${s}`)
    expect(neg.lines).toEqual(pos.lines.map(l => ({ amount: negate(l.amount), net: negate(l.net), base: negate(l.base), tax: negate(l.tax) })))
    expect(neg.groups).toEqual(pos.groups.map(g => ({ ...g, base: negate(g.base), tax: negate(g.tax) })))
    expect([neg.subtotal, neg.discount, neg.net, neg.tax, neg.total]).toEqual([pos.subtotal, pos.discount, pos.net, pos.tax, pos.total].map(negate))
  })
})
