// v0.29.0 accounting-treasury OR-5a: what the chart components compute before drawing — amounts (decimal strings) only
// become numbers to draw, unknown stays a gap (never 0), totals and peaks are exact (cents), months read «gen.» and
// carry the year when the range crosses one, narrow charts show fewer ticks, long labels are cut with the full text kept.
import { describe, expect, it } from 'vitest'
import {
  chartMonthLabels, chartNumber, chartPeak, chartSortItems, chartTickStep, chartTotal, chartTruncate, monthlyChartSummary,
  horizontalChartSummary, chartTone,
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
  it('shows every tick when they fit and every nth when the chart is narrow', () => {
    expect(chartTickStep(12, 900)).toBe(1)
    expect(chartTickStep(12, 300)).toBe(2)
    expect(chartTickStep(24, 300)).toBe(4)
    expect(chartTickStep(0, 300)).toBe(1)
    expect(chartTickStep(12, 0)).toBe(1)
  })
  it('cuts long labels with an ellipsis and leaves short ones', () => {
    expect(chartTruncate('Lloguer', 12)).toBe('Lloguer')
    expect(chartTruncate('Serveis professionals independents', 12)).toBe('Serveis pro…')
    expect(chartTruncate('Serveis professionals independents', 12)).toHaveLength(12)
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
  it('horizontal: count, total and the largest item', () => {
    expect(horizontalChartSummary([{ label: 'Lloguer', amount: '50.00' }, { label: 'Programari', amount: '120.25' }]))
      .toEqual({ count: 2, total: '170.25', top: { label: 'Programari', amount: '120.25' } })
    expect(horizontalChartSummary([])).toEqual({ count: 0, total: null, top: null })
  })
})
