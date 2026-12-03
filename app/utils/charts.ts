// Charts (accounting-treasury OR-5a): what the chart components work out before drawing. Presentation only: the
// amounts are the API's decimal strings, they become numbers just to draw (never to add up: totals are cents), and an
// unknown value stays unknown (a gap in the chart, «—» in the table), never 0.
import { fromCents, toCents } from '#shared/utils/money'

/** The six category tones of the house palette (`--tone-*` in main.css), in the order series take them. */
export const CHART_TONES = ['sky', 'rose', 'sand', 'sage', 'lilac', 'teal'] as const
export type ChartTone = typeof CHART_TONES[number]

/** A series of a monthly chart: one value per month (same order as the months), `null` when unknown. */
export interface ChartSeries { label: string, values: (string | null)[], tone?: ChartTone }
/** A bar of a horizontal chart (a category, a client): its amount and, if any, where its list is. */
export interface ChartItem { label: string, amount: string, to?: string }

/** A key of a chart's legend: the series' name and its mark (a tone of the palette, or the ink of a line). */
export interface ChartLegendItem { label: string, tone: ChartTone | 'ink', mark?: 'bar' | 'line' }

/** The tone of the `i`-th series: the one asked for, or the palette's in order. */
export const chartTone = (i: number, tone?: ChartTone): ChartTone => tone ?? CHART_TONES[i % CHART_TONES.length]!

/** API amount → number, only to draw it. Unknown (`null`, empty) stays `null`: a gap, not 0. */
export function chartNumber(amount: string | null | undefined): number | null {
  if (amount == null || amount === '') return null
  const n = Number(amount)
  return Number.isFinite(n) ? n : null
}

/** Exact total of a series (cents) and how many values are unknown; nothing known → `null`. */
export function chartTotal(values: (string | null)[]): { total: string | null, unknown: number } {
  let sum = 0n
  let known = 0
  for (const v of values) if (v != null && v !== '') { sum += toCents(v); known++ }
  return { total: known ? fromCents(sum) : null, unknown: values.length - known }
}

/** Index of the highest known value (the first on a tie), or `null` when none is known. */
export function chartPeak(values: (string | null)[]): number | null {
  let best: number | null = null
  let bestCents = 0n
  values.forEach((v, i) => {
    if (v == null || v === '') return
    const c = toCents(v)
    if (best === null || c > bestCents) { best = i; bestCents = c }
  })
  return best
}

/** Months (`YYYY-MM`) as axis labels: «gen.», «febr.»…; when the range crosses a year, the first month and each January
 *  carry it («nov. 2025», «des.», «gen. 2026»). */
export function chartMonthLabels(months: string[], locale: string): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const years = new Set(months.map(m => m.slice(0, 4)))
  return months.map((m, i) => {
    const label = fmt.format(new Date(`${m}-01T00:00:00Z`))
    return years.size > 1 && (i === 0 || m.endsWith('-01')) ? `${label} ${m.slice(0, 4)}` : label
  })
}

/** Show every `step`-th tick so labels keep `minPx` each: all of them when they fit, fewer on a phone. */
export function chartTickStep(count: number, width: number, minPx = 44): number {
  if (count <= 0 || width <= 0) return 1
  const fit = Math.max(1, Math.floor(width / minPx))
  return Math.max(1, Math.ceil(count / fit))
}

/** A label cut to `max` characters with «…» (the full text stays in the tooltip and the table). */
export function chartTruncate(label: string, max: number): string {
  const chars = Array.from(label)
  return chars.length <= max ? label : `${chars.slice(0, Math.max(1, max - 1)).join('').trimEnd()}…`
}

/** Items by amount, largest first (exact, in cents), then by label. A new array: the input stays as it was. */
export function chartSortItems<T extends ChartItem>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const d = toCents(b.amount) - toCents(a.amount)
    return d > 0n ? 1 : d < 0n ? -1 : a.label.localeCompare(b.label)
  })
}

export interface MonthlySummary {
  from: string | null, to: string | null
  series: { label: string, total: string | null, unknown: number, peak: { month: string, amount: string } | null }[]
}

/** What the one-sentence summary of a monthly chart says: the range and, per series (bars, then the line), its total,
 *  how many months are unknown and its highest month. */
export function monthlyChartSummary(months: string[], bars: ChartSeries[], line?: ChartSeries | null): MonthlySummary {
  const series = [...bars, ...(line ? [line] : [])].map((s) => {
    const peak = chartPeak(s.values)
    return { label: s.label, ...chartTotal(s.values), peak: peak === null ? null : { month: months[peak]!, amount: s.values[peak]! } }
  })
  return { from: months[0] ?? null, to: months.at(-1) ?? null, series }
}

/** What the summary of a horizontal chart says: how many items, their total and the largest. */
export function horizontalChartSummary(items: ChartItem[]): { count: number, total: string | null, top: { label: string, amount: string } | null } {
  const top = chartSortItems(items)[0]
  return { count: items.length, total: chartTotal(items.map(i => i.amount)).total, top: top ? { label: top.label, amount: top.amount } : null }
}
