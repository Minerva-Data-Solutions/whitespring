// Charts (accounting-treasury OR-5a): what the chart components work out before drawing. Presentation only: the
// amounts are the API's decimal strings, they become numbers just to draw (never to add up: totals are cents), and an
// unknown value stays unknown (a gap in the chart, «—» in the table), never 0.
import { fromCents, toCents } from '#shared/utils/money'
import { monthIndex } from '#shared/utils/tz'

/** The six category tones of the house palette (`--tone-*` in main.css), in the order series take them. */
export const CHART_TONES = ['sky', 'rose', 'sand', 'sage', 'lilac', 'teal'] as const
export type ChartTone = typeof CHART_TONES[number]

/** A series of a monthly chart: one value per month (same order as the months), `null` when unknown. */
/** A series of a chart: its name, one value per month (`null` unknown), its tone; `short`, its word in the chosen month's
 *  readout («ingressos»; by default the name in lower case). */
export interface ChartSeries { label: string, values: (string | null)[], tone?: ChartTone, strong?: boolean, short?: string }
/** A row of a breakdown (a category, a client): its amount and, if any, where its list is. */
/** A row of a breakdown: `to` opens its list, and `linkLabel` says what it opens («Mostra les despeses de Lloguer»). */
export interface ChartItem { label: string, amount: string, to?: string, linkLabel?: string }

/** A key of a chart's legend: the series' name and its mark (a tone of the palette, or the ink of a line); `wideOnly`,
 *  only on a wide chart (a narrow one leaves that series out of the drawing). */
export interface ChartLegendItem { label: string, tone: ChartTone | 'ink', strong?: boolean, mark?: 'bar' | 'line', wideOnly?: boolean }

/** The monthly chart's drawing: the bars (`height`), then, for a `line` series, a gap, its small title and its own
 *  signed bars (`lineHeight`). The frame keeps this height before the drawing comes (UI review round 3). */
export const CHART_GAP = 12
export const CHART_SUBTITLE = 24
export const monthlyChartBox = (height: number, lineHeight: number, line: boolean) => (line ? height + CHART_GAP + CHART_SUBTITLE + lineHeight : height)

/** The CSS fill of a tone: the palette's, or (`strong`) the tone mixed with the ink, so two series side by side differ
 *  in lightness and not only in hue, in light and in dark (the ink is dark on paper and light on the dark theme). */
export const chartFill = (tone: ChartTone | 'ink', strong = false) => (tone === 'ink'
  ? 'var(--color-base-content)'
  : strong ? `color-mix(in oklab, var(--tone-${tone}) 58%, var(--color-base-content))` : `var(--tone-${tone})`)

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

/** How many months apart the axis labels go (UI review rounds 4 and 5): every month when each has `minPx`, otherwise
 *  every other month, quarter or half year (the calendar's: «gen., març, maig…»), never an ambiguous letter. Every
 *  month keeps its bar. */
export function chartMonthAxis(count: number, width: number, minPx = 40): 1 | 2 | 3 | 6 {
  if (count <= 0 || width <= 0) return 1
  const per = width / count
  return ([1, 2, 3] as const).find(step => per * step >= minPx) ?? 6
}

/** A chart of more months than it draws shows a window of `size` (UI review round 4): its first month, `start` moved the
 *  least so the chosen month (`selected`) is in it, and never past either end; 0 when every month fits. */
export function chartWindowStart(count: number, size: number, start: number, selected: number): number {
  if (count <= size) return 0
  let s = start
  if (selected < s) s = selected
  else if (selected >= s + size) s = selected - size + 1
  return Math.min(Math.max(0, s), count - size)
}

/** The indexes of the months (`YYYY-MM`) that carry a label with `step`: those that start a quarter, a half year or a
 *  year in the calendar (not counted from the first month), or the first one when none does. The chosen month
 *  (`selected`, an index) always has its label, and a label closer to it than `step` is dropped so they never collide
 *  (UI review round 6). */
export function chartMonthTicks(months: string[], step: number, selected = -1): number[] {
  let ticks = months.map((m, i) => (monthIndex(m) % step === 0 ? i : -1)).filter(i => i >= 0)
  if (selected >= 0 && selected < months.length && !ticks.includes(selected)) {
    ticks = [...ticks.filter(i => Math.abs(i - selected) >= step), selected].sort((x, y) => x - y)
  }
  return ticks.length ? ticks : months.length ? [0] : []
}

/** Round values for the amounts' axis: `count` or so ticks from below the lowest value (0 if none is negative) to above
 *  the highest, at a round step (1, 2, 2.5 or 5 × 10ⁿ), so 0 is always one of them and negative months have ticks; at
 *  most `max` of them (by default seven, or two more than asked). */
export function chartYTicks(values: (number | null)[], count = 5, max = Math.max(count + 2, 7)): number[] {
  const known = values.filter((v): v is number => v !== null && Number.isFinite(v))
  const lo = Math.min(0, ...known)
  let hi = Math.max(0, ...known)
  if (lo === hi) hi = 1
  const raw = (hi - lo) / Math.max(1, count - 1)
  const mag = 10 ** Math.floor(Math.log10(raw))
  // The finest round step that needs at most seven ticks (or two more than asked): the axis hugs the data (−15 k…15 k,
  // not ±20 k).
  const span = (s: number) => [Math.floor(lo / s + 1e-9), Math.ceil(hi / s - 1e-9)] as const
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50].map(f => f * mag).find((s) => { const [a, b] = span(s); return b - a + 1 <= max })!
  const [first, last] = span(step)
  const ticks: number[] = []
  for (let k = first; k <= last; k++) ticks.push(Number((k * step).toPrecision(12)))
  return ticks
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

/** One side of a takeaway: the month (or, on a tie, the months) and the amount. */
export interface TakeawaySide { months: string[], amount: string }
export type MonthlyTakeaway =
  | { kind: 'range', label: string, high: TakeawaySide, low: TakeawaySide }
  | { kind: 'flat', label: string, months: string[], amount: string }
  | { kind: 'one' | 'peak', label: string, month: string, amount: string }

/**
 * The one sentence a monthly chart leads with (UI review rounds 1 and 5): the line's best and worst months (result,
 * net), each one month or, on a tie, several; the same amount in every month, said once; a single month with movement,
 * that month; when the line is unknown, the highest month of the first series. Only months with movement count
 * (`active`: the server's record counts; by default, a month with a known amount other than 0), so a month where
 * nothing happened is never «the worst». Exact (cents); `null`: nothing moved.
 */
export function monthlyTakeaway(months: string[], bars: ChartSeries[], line?: ChartSeries | null, active?: boolean[]): MonthlyTakeaway | null {
  const all = [...bars, ...(line ? [line] : [])]
  const moved = (i: number) => active?.[i] ?? all.some(s => s.values[i] != null && s.values[i] !== '' && toCents(s.values[i]!) !== 0n)
  if (line) {
    const known = line.values.map((v, i) => [v, i] as const).filter((e): e is readonly [string, number] => e[0] != null && e[0] !== '' && moved(e[1]))
    if (known.length === 1) return { kind: 'one', label: line.label, month: months[known[0]![1]]!, amount: known[0]![0] }
    if (known.length > 1) {
      const cents = known.map(([v]) => toCents(v))
      const hi = cents.reduce((a, b) => (b > a ? b : a))
      const lo = cents.reduce((a, b) => (b < a ? b : a))
      const side = (c: bigint): TakeawaySide => ({ months: known.filter((_, k) => cents[k] === c).map(([, i]) => months[i]!), amount: known[cents.indexOf(c)]![0] })
      if (hi === lo) return { kind: 'flat', label: line.label, ...side(hi) }
      return { kind: 'range', label: line.label, high: side(hi), low: side(lo) }
    }
  }
  const first = bars[0]
  const peak = first ? chartPeak(first.values.map((v, i) => (moved(i) ? v : null))) : null
  return first && peak !== null ? { kind: 'peak', label: first.label, month: months[peak]!, amount: first.values[peak]! } : null
}
