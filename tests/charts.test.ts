// v0.29.0 accounting-treasury OR-5a: what the chart components compute before drawing — amounts (decimal strings) only
// become numbers to draw, unknown stays a gap (never 0), totals and peaks are exact (cents), months read «gen.» and
// carry the year when the range crosses one, narrow charts label every month by its letter (or every other month), a long
// interval draws a 12-month window, the amounts' axis has round ticks with 0 (and below it when a month is negative), and
// each chart leads with one takeaway (UI review rounds 1 and 4).
import { describe, expect, it } from 'vitest'
import {
  chartMonthLabels, chartMonthTicks, chartNumber, chartPeak, chartSortItems, chartMonthAxis, chartTotal, chartYTicks, monthlyChartSummary,
  monthlyTakeaway, chartTone, chartWindowStart,
} from '../app/utils/charts'

describe('chart amounts', () => {
  it('draws decimal strings as numbers and keeps unknown as a gap', () => {
    expect(chartNumber('1234.50')).toBe(1234.5)
    expect(chartNumber('-20.05')).toBe(-20.05)
    expect(chartNumber('0.00')).toBe(0)
    expect(chartNumber(null)).toBeNull()
    expect(chartNumber(undefined)).toBeNull()
    expect(chartNumber('')).toBeNull()
  })
  it('totals in cents; unknown values are counted, not summed as 0; all unknown is unknown', () => {
    expect(chartTotal(['0.10', '0.20', '-0.05'])).toEqual({ total: '0.25', unknown: 0 })
    expect(chartTotal(['10.00', null, '5.55'])).toEqual({ total: '15.55', unknown: 1 })
    expect(chartTotal([null, null])).toEqual({ total: null, unknown: 2 })
    expect(chartTotal([])).toEqual({ total: null, unknown: 0 })
  })
  it('finds the highest value (first one on a tie), skipping unknown', () => {
    expect(chartPeak(['1.00', '3.10', null, '3.10'])).toBe(1)
    expect(chartPeak(['-5.00', '-1.00'])).toBe(1)
    expect(chartPeak([null])).toBeNull()
  })
})

describe('chart labels', () => {
  it('months in Catalan short form, with the year only when the range crosses one', () => {
    expect(chartMonthLabels(['2026-01', '2026-02', '2026-03'], 'ca')).toEqual(['gen.', 'febr.', 'març'])
    expect(chartMonthLabels(['2025-11', '2025-12', '2026-01', '2026-02'], 'ca')).toEqual(['nov. 2025', 'des.', 'gen. 2026', 'febr.'])
  })
  it('labels every month when they fit, else every other month, quarter or half year; never by a letter (UI review round 5)', () => {
    expect(chartMonthAxis(12, 900)).toBe(1)
    expect(chartMonthAxis(12, 300)).toBe(2) // gen., març, maig, jul., set., nov.
    expect(chartMonthAxis(12, 170)).toBe(3)
    expect(chartMonthAxis(12, 60)).toBe(6)
    expect(chartMonthAxis(0, 300)).toBe(1)
    expect(chartMonthAxis(12, 0)).toBe(1)
    const year = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)
    expect(chartMonthTicks(year, 3)).toEqual([0, 3, 6, 9]) // gen., abr., jul., oct.
    expect(chartMonthTicks(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04'], 3)).toEqual([2, 5])
    expect(chartMonthTicks(['2026-02', '2026-03'], 3)).toEqual([0])
    expect(chartMonthTicks(year, 1)).toHaveLength(12)
    expect(chartMonthTicks(year, 2)).toEqual([0, 2, 4, 6, 8, 10])
    // The chosen month always has its label; a neighbour that would touch it gives way (UI review round 6).
    expect(chartMonthTicks(year, 2, 11)).toEqual([0, 2, 4, 6, 8, 11]) // des., not nov.
    expect(chartMonthTicks(year, 3, 4)).toEqual([0, 4, 9]) // maig; abr. and jul. give way
    expect(chartMonthTicks(year, 2, 6)).toEqual([0, 2, 4, 6, 8, 10]) // already labelled
    expect(chartMonthTicks(year, 1, 11)).toHaveLength(12)
  })
  it('a long interval draws a 12-month window that always holds the chosen month (UI review round 4)', () => {
    expect(chartWindowStart(12, 12, 5, 3)).toBe(0) // everything fits
    expect(chartWindowStart(24, 12, 12, 23)).toBe(12) // the last twelve
    expect(chartWindowStart(24, 12, 12, 4)).toBe(4) // moved back to the chosen month
    expect(chartWindowStart(24, 12, 0, 15)).toBe(4) // moved forward to it
    expect(chartWindowStart(24, 12, -12, 0)).toBe(0) // never before the first
    expect(chartWindowStart(24, 12, 24, 23)).toBe(12) // nor past the last
  })
  it('gives the amounts\' axis round ticks with 0, and ticks below it for negative months', () => {
    expect(chartYTicks([6692.05, 1200, null])).toEqual([0, 2000, 4000, 6000, 8000])
    expect(chartYTicks([5634.62, -1667.43])).toEqual([-2000, 0, 2000, 4000, 6000])
    expect(chartYTicks([-10.5, -3])).toEqual([-12, -10, -8, -6, -4, -2, 0])
    expect(chartYTicks([11000, -10490.52])).toEqual([-15000, -10000, -5000, 0, 5000, 10000, 15000])
    expect(chartYTicks([11000, -10490.52], 4)).toEqual([-15000, -10000, -5000, 0, 5000, 10000, 15000])
    expect(chartYTicks([])).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(chartYTicks([0, 0])).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    // the monthly result's axis: a regular round step with 0, at most four ticks (UI review round 4)
    expect(chartYTicks([3510, -7893.86], 3, 4)).toEqual([-10000, -5000, 0, 5000])
    expect(chartYTicks([1200, 800], 3, 4)).toEqual([0, 500, 1000, 1500])
  })
  it('sorts categories by amount, largest first, exactly (cents), then by name', () => {
    const items = [
      { label: 'B', amount: '10.01' }, { label: 'A', amount: '10.01' }, { label: 'C', amount: '100.00' }, { label: 'D', amount: '9.99' },
    ]
    expect(chartSortItems(items).map(i => i.label)).toEqual(['C', 'A', 'B', 'D'])
    expect(items[0]!.label).toBe('B') // the input is not changed
  })
  it('gives each series a tone of the palette in order, or the one asked for', () => {
    expect([0, 1, 2, 6].map(i => chartTone(i))).toEqual(['sky', 'rose', 'sand', 'sky'])
    expect(chartTone(0, 'teal')).toBe('teal')
  })
})

describe('chart summaries', () => {
  it('monthly: range, and per series its total, unknown months and best month', () => {
    const s = monthlyChartSummary(['2026-01', '2026-02', '2026-03'], [
      { label: 'Ingressos', values: ['100.00', '250.50', null] },
      { label: 'Despeses', values: [null, null, null] },
    ], { label: 'Resultat', values: ['20.00', '-10.00', null] })
    expect(s).toEqual({
      from: '2026-01', to: '2026-03',
      series: [
        { label: 'Ingressos', total: '350.50', unknown: 1, peak: { month: '2026-02', amount: '250.50' } },
        { label: 'Despeses', total: null, unknown: 3, peak: null },
        { label: 'Resultat', total: '10.00', unknown: 1, peak: { month: '2026-01', amount: '20.00' } },
      ],
    })
    expect(monthlyChartSummary([], [{ label: 'X', values: [] }])).toEqual({ from: null, to: null, series: [{ label: 'X', total: null, unknown: 0, peak: null }] })
  })
  it('leads with the line\'s best and worst months; one month; or the first series\' highest when the line is unknown', () => {
    const months = ['2026-01', '2026-02', '2026-03']
    const bars = [{ label: 'Ingressos', values: ['100.00', '250.50', '10.00'] }]
    expect(monthlyTakeaway(months, bars, { label: 'Resultat', values: ['20.00', '-10.00', null] }))
      .toEqual({ kind: 'range', label: 'Resultat', high: { months: ['2026-01'], amount: '20.00' }, low: { months: ['2026-02'], amount: '-10.00' } })
    expect(monthlyTakeaway(months, bars, { label: 'Resultat', values: [null, '5.00', null] }))
      .toEqual({ kind: 'one', label: 'Resultat', month: '2026-02', amount: '5.00' })
    expect(monthlyTakeaway(months, bars, { label: 'Resultat', values: [null, null, null] }))
      .toEqual({ kind: 'peak', label: 'Ingressos', month: '2026-02', amount: '250.50' })
    expect(monthlyTakeaway(months, [{ label: 'X', values: [null, null, null] }])).toBeNull()
  })
  it('months without movement are never the best nor the worst; ties are said as several months (UI review round 5)', () => {
    const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05']
    const flow = [{ label: 'Entrades', values: ['0.00', '0.00', '500.00', '0.00', '300.00'] }, { label: 'Sortides', values: ['0.00', '0.00', '0.00', '0.00', '300.00'] }]
    const net = { label: 'Variació', values: ['0.00', '0.00', '500.00', '0.00', '0.00'] }
    // January, February and April had nothing; May moved and netted 0: it is the worst, not January.
    expect(monthlyTakeaway(months, flow, net)).toEqual({ kind: 'range', label: 'Variació', high: { months: ['2026-03'], amount: '500.00' }, low: { months: ['2026-05'], amount: '0.00' } })
    // The server's record counts decide: a month whose records add up to 0 counts too, even with every amount 0.
    const counts = [false, true, true, false, true]
    expect(monthlyTakeaway(months, flow, net, counts)).toEqual({ kind: 'range', label: 'Variació', high: { months: ['2026-03'], amount: '500.00' }, low: { months: ['2026-02', '2026-05'], amount: '0.00' } })
    // One month with movement; the same amount in every month that moved.
    expect(monthlyTakeaway(months, flow, net, [false, false, true, false, false])).toEqual({ kind: 'one', label: 'Variació', month: '2026-03', amount: '500.00' })
    expect(monthlyTakeaway(months, flow, { label: 'Variació', values: ['0.00', '0.00', '7.00', '7.00', '0.00'] }, [false, false, true, true, false]))
      .toEqual({ kind: 'flat', label: 'Variació', months: ['2026-03', '2026-04'], amount: '7.00' })
    expect(monthlyTakeaway(months, flow, net, [false, false, false, false, false])).toBeNull()
  })
})
