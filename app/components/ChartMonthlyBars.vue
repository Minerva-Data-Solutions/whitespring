<script setup lang="ts">
// Bars per month for one to three series (income and expenses, cash in and out), side by side, and an optional `line`
// series (result, net) drawn apart as a smaller chart of signed bars under them, with its own small title
// (`lineTitle`: «Resultat mensual»), the same months in the same places (accounting-treasury OR-5a, UI review rounds 2
// and 3: on one axis the result compressed the bars). Data in, nothing fetched:
// one value per month as the API's decimal string, `null` when unknown (no bar, «—» in the table: never 0). The frame,
// the summary, the legend and the table are rendered here (also on the server); the drawing is `ChartMonthlyBarsPlot`,
// client-only and loaded apart with the chart library, so the library only reaches the pages that draw a chart.
// One month is always chosen (the last one with something; a click on the drawing, the month list or «‹ ›» change it,
// and its band and axis label are marked) and one sentence of its own says every series' value for it («Desembre del
// 2026: ingressos 3.510,00 € · despeses 11.403,86 € · resultat −7.893,86 €»), as a polite live region: the values are
// reachable by keyboard and by touch, never only by hovering, and never read as the period's totals. The legend is only
// names and marks. It leads with one takeaway (the line's best and worst months, `monthlyTakeaway`); the sentence with
// every total is in «Mostra la taula mensual». `compactLineOnly`: on a narrow chart only the line's bars by default (the
// cash flow's monthly net, with `lineHelp` under its title), and a two-way switch (`compactLabels`: «Entrades i
// sortides | Variació neta») draws only what it names (round 5); the month's sentence and the table have every series
// either way. `active` (one per month, from the server's record counts) says which months had any movement: only those
// are the best or the worst of the takeaway (round 5).
// More than 12 months (UI review round 4): the drawing shows 12 of them (the last ones first), «‹ Gràfic: gener –
// desembre del 2026 ›» moves them, and it always holds the chosen month; the takeaway, the month list and the table
// keep every month of the period.
import { amountSign } from '~/utils/dashboard'
import { chartMonthLabels, chartTone, chartWindowStart, monthlyChartBox, monthlyChartSummary, monthlyTakeaway, type ChartLegendItem, type ChartSeries, type TakeawaySide } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** Months in order (`YYYY-MM`); every series has one value per month, in the same order. */
  months: string[]
  /** One to three series drawn as bars. */
  bars: ChartSeries[]
  /** A series drawn as signed bars under the others (result, net), titled `lineTitle` (and `lineHelp`, what it is). */
  line?: ChartSeries | null
  lineTitle?: string
  lineHelp?: string
  currency: string
  /** Replaces the sentence worked out from the data. */
  summary?: string
  /** Height of the bars' drawing; the line's is `lineHeight`. */
  height?: number
  lineHeight?: number
  compactLineOnly?: boolean
  /** With `compactLineOnly`, the switch's names: the bars only, the line only. */
  compactLabels?: [string, string]
  /** Per month, whether anything moved (records, whatever they add up to). */
  active?: boolean[]
  headingLevel?: 2 | 3 | 4
  bare?: boolean
}>(), { line: null, lineTitle: undefined, lineHelp: undefined, summary: undefined, height: 200, lineHeight: 112, compactLineOnly: false, compactLabels: undefined, active: undefined, headingLevel: 2, bare: false })
const { t, locale } = useI18n()
const { money } = useFormat()
const uid = useId()
const ready = ref(false)

const bars = computed(() => props.bars.slice(0, 3).map((s, i) => ({ ...s, tone: chartTone(i, s.tone) })))
const line = computed(() => (props.line ? { ...props.line, tone: props.line.tone ?? 'sky' as const } : null))
const all = computed(() => [...bars.value, ...(line.value ? [line.value] : [])])
const known = (v: string | null | undefined) => v != null && v !== ''
const empty = computed(() => !props.months.length || all.value.every(s => s.values.every(v => !known(v))))
const boxHeight = computed(() => monthlyChartBox(props.height, props.lineHeight, !!line.value))
const names = computed(() => props.months.map(m => formatMonth(m, locale.value, true)))

// ---- the chosen month: the last one with something, again whenever the months change
const lastMoved = () => {
  for (let i = props.months.length - 1; i >= 0; i--) if (all.value.some(s => amountSign(s.values[i]) !== 0)) return i
  return Math.max(0, props.months.length - 1)
}
const selected = ref(lastMoved())
const step = (d: -1 | 1) => { selected.value = Math.min(props.months.length - 1, Math.max(0, selected.value + d)) }

// ---- the drawing's window: twelve months at most, the last ones first, always holding the chosen month
const WINDOW = 12
const windowed = computed(() => props.months.length > WINDOW)
const start = ref(chartWindowStart(props.months.length, WINDOW, props.months.length - WINDOW, selected.value))
watch(() => props.months.join(), () => {
  selected.value = lastMoved()
  start.value = chartWindowStart(props.months.length, WINDOW, props.months.length - WINDOW, selected.value)
})
watch(selected, (i) => { start.value = chartWindowStart(props.months.length, WINDOW, start.value, i) })
/** «‹ ›» of the window: twelve months back or forward; the chosen month goes along (the nearest one in the window). */
const move = (d: -1 | 1) => {
  const s = Math.min(Math.max(0, start.value + d * WINDOW), props.months.length - WINDOW)
  start.value = s
  selected.value = Math.min(Math.max(selected.value, s), s + WINDOW - 1)
}
const end = computed(() => (windowed.value ? start.value + WINDOW : props.months.length))
const slice = <T,>(list: T[]) => (windowed.value ? list.slice(start.value, end.value) : list)
const wMonths = computed(() => slice(props.months))
const wLabels = computed(() => chartMonthLabels(wMonths.value, locale.value))
const wNames = computed(() => slice(names.value))
const wBars = computed(() => bars.value.map(s => ({ ...s, values: slice(s.values) })))
const wLine = computed(() => (line.value ? { ...line.value, values: slice(line.value.values) } : null))
/** «gener – desembre del 2026», «febrer del 2025 – gener del 2026». */
const windowText = computed(() => {
  const from = wMonths.value[0]
  const to = wMonths.value.at(-1)
  if (!from || !to) return ''
  const first = from.slice(0, 4) === to.slice(0, 4) ? new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${from}-01T00:00:00Z`)) : formatMonth(from, locale.value)
  return t('charts.window', { range: `${first} – ${formatMonth(to, locale.value)}` })
})

// ---- a narrow cash flow: only its monthly net, or every series
const view = ref<'net' | 'all'>('net')
const lineOnly = computed(() => props.compactLineOnly && !!line.value && view.value === 'net')
const barsOnly = computed(() => props.compactLineOnly && !!line.value && view.value === 'all')

const signed = (a: string) => (amountSign(a) > 0 ? `+${money(a, props.currency)}` : money(a, props.currency))
// The line's key is beside its own title, in the drawing.
const legend = computed<ChartLegendItem[]>(() => bars.value.map(s => ({ label: s.label, tone: s.tone, strong: s.strong, mark: 'bar' as const, wideOnly: lineOnly.value })))
const word = (s: ChartSeries) => s.short ?? s.label.toLocaleLowerCase(locale.value)
/** «Desembre del 2026: ingressos 3.510,00 € · despeses 11.403,86 € · resultat −7.893,86 €». */
const readout = computed(() => t('charts.readout', {
  month: names.value[selected.value] ?? '',
  values: [
    ...bars.value.map(s => `${word(s)} ${money(s.values[selected.value], props.currency)}`),
    ...(line.value ? [`${word(line.value)} ${known(line.value.values[selected.value]) ? signed(line.value.values[selected.value]!) : money(null, props.currency)}`] : []),
  ].join(' · '),
}))

// Month names in a sentence: «novembre» when the period is one year, «novembre del 2025» when it crosses one.
const oneYear = computed(() => new Set(props.months.map(m => m.slice(0, 4))).size <= 1)
const monthWord = (m: string) => (oneYear.value ? new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`)) : formatMonth(m, locale.value))
const takeaway = computed(() => {
  if (props.summary) return props.summary
  if (empty.value) return t('charts.empty')
  const k = monthlyTakeaway(props.months, bars.value, line.value, props.active)
  if (!k) return t('charts.takeaway.none')
  /** «novembre (+5.616,62 €)», or on a tie «3 mesos amb 0,00 €». */
  const side = (x: TakeawaySide) => (x.months.length === 1
    ? t('charts.takeaway.month', { month: monthWord(x.months[0]!), amount: signed(x.amount) })
    : t('charts.takeaway.months', { n: x.months.length, amount: signed(x.amount) }))
  if (k.kind === 'range') return t('charts.takeaway.range', { label: k.label, high: side(k.high), low: side(k.low) })
  if (k.kind === 'flat') return t('charts.takeaway.flat', { label: k.label, n: k.months.length, amount: signed(k.amount) })
  if (k.kind === 'one') return t('charts.takeaway.one', { label: k.label.toLocaleLowerCase(locale.value), month: monthWord(k.month), amount: signed(k.amount) })
  return t('charts.takeaway.peak', { label: k.label, month: monthWord(k.month), amount: money(k.amount, props.currency) })
})
const sentence = computed(() => {
  if (empty.value) return undefined
  const s = monthlyChartSummary(props.months, bars.value, line.value)
  const parts = s.series.map((p) => {
    const base = p.total === null
      ? t('charts.monthly.partNone', { label: p.label })
      : p.peak && props.months.length > 1
        ? t('charts.monthly.partPeak', { label: p.label, total: money(p.total, props.currency), month: formatMonth(p.peak.month, locale.value), amount: money(p.peak.amount, props.currency) })
        : t('charts.monthly.part', { label: p.label, total: money(p.total, props.currency) })
    return p.unknown && p.total !== null ? `${base} (${t('charts.monthly.unknown', { n: p.unknown }, p.unknown)})` : base
  }).join('; ')
  return s.from === s.to
    ? t('charts.monthly.summaryOne', { month: formatMonth(s.from!, locale.value), parts })
    : t('charts.monthly.summary', { from: formatMonth(s.from!, locale.value), to: formatMonth(s.to!, locale.value), parts })
})
const totals = computed(() => monthlyChartSummary(props.months, bars.value, line.value).series.map(s => s.total))
</script>

<template>
  <ChartCard
    :title="title" :summary="takeaway" :details="sentence" :legend="legend" :height="boxHeight" :ready="ready"
    :empty="empty" :heading-level="headingLevel" :bare="bare"
  >
    <LazyChartMonthlyBarsPlot
      :months="wMonths" :labels="wLabels" :names="wNames" :bars="wBars" :line="wLine" :line-title="lineTitle" :line-help="lineHelp" :currency="currency"
      :height="height" :line-height="lineHeight" :compact-line-only="lineOnly" :compact-bars-only="barsOnly" :selected="selected - (windowed ? start : 0)"
      @ready="ready = true" @select="i => (selected = i + (windowed ? start : 0))"
    />
    <template #readout>
      <div class="flex flex-col gap-1.5">
        <fieldset v-if="compactLineOnly && line && compactLabels" class="seg-switch inline-flex self-start @min-[30rem]:hidden">
          <legend class="sr-only">{{ t('charts.view') }}</legend>
          <label v-for="(k, i) in (['all', 'net'] as const)" :key="k" class="seg-opt">
            <input v-model="view" type="radio" :name="`${uid}-view`" :value="k" class="sr-only">
            <span>{{ compactLabels[i] }}</span>
          </label>
        </fieldset>
        <div v-if="months.length > 1" class="flex items-center gap-1" role="group" :aria-label="t('charts.pickMonth')">
          <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="selected <= 0" :aria-label="t('charts.prevMonth')" @click="step(-1)"><AppIcon name="left" :size="16" /></button>
          <label :for="`${uid}-month`" class="sr-only">{{ t('charts.month') }}</label>
          <select :id="`${uid}-month`" v-model.number="selected" class="select select-sm w-auto min-w-0 font-semibold">
            <option v-for="(n, i) in names" :key="months[i]" :value="i">{{ n }}</option>
          </select>
          <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="selected >= months.length - 1" :aria-label="t('charts.nextMonth')" @click="step(1)"><AppIcon name="right" :size="16" /></button>
        </div>
        <p class="text-sm num chart-readout" aria-live="polite" aria-atomic="true">{{ readout }}</p>
        <div v-if="windowed" class="flex items-center gap-1 text-meta" role="group" :aria-label="t('charts.windowGroup')">
          <button type="button" class="btn btn-ghost btn-xs btn-square" :disabled="start <= 0" :aria-label="t('charts.windowPrev')" @click="move(-1)"><AppIcon name="left" :size="14" /></button>
          <span class="font-semibold" aria-live="polite">{{ windowText }}</span>
          <button type="button" class="btn btn-ghost btn-xs btn-square" :disabled="start >= months.length - WINDOW" :aria-label="t('charts.windowNext')" @click="move(1)"><AppIcon name="right" :size="14" /></button>
        </div>
      </div>
    </template>
    <template #table>
      <table class="table table-sm">
        <caption class="sr-only">{{ t('charts.tableCaption', { title, currency }) }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('charts.month') }}</th>
            <th v-for="s in all" :key="s.label" scope="col" class="text-right">{{ s.label }} ({{ currency }})</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(m, i) in months" :key="m">
            <th scope="row" class="font-normal whitespace-nowrap">{{ names[i] }}</th>
            <td v-for="s in all" :key="s.label" class="num text-right whitespace-nowrap">{{ money(s.values[i], currency) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{{ t('charts.total') }}</th>
            <td v-for="(total, k) in totals" :key="k" class="num text-right whitespace-nowrap">{{ money(total, currency) }}</td>
          </tr>
        </tfoot>
      </table>
    </template>
  </ChartCard>
</template>

<style scoped>
/* The narrow cash flow's switch: two segments, the chosen one filled in ink; the focus ring on the segment. */
.seg-switch { border: 1.5px solid var(--color-base-content); border-radius: var(--radius-field); overflow: hidden; }
.seg-opt { position: relative; cursor: pointer; padding: 0.25rem 0.75rem; font-size: 0.8125rem; font-weight: 600; }
.seg-opt + .seg-opt { border-left: 1.5px solid var(--color-base-content); }
.seg-opt:has(input:checked) { background: var(--color-base-content); color: var(--color-base-100); }
.seg-opt:not(:has(input:checked)):hover { background: var(--hover); }
.seg-opt:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: -3px; }
</style>
