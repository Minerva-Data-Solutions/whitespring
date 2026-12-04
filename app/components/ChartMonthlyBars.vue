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
// every total is in «Mostra les dades». `compactLineOnly`: on a narrow chart only the line's bars (the cash flow's
// monthly net, with `lineHelp` under its title); the other series stay in the month's sentence and the table.
import { amountSign } from '~/utils/dashboard'
import { chartMonthLabels, chartTone, monthlyChartBox, monthlyChartSummary, monthlyTakeaway, type ChartLegendItem, type ChartSeries } from '~/utils/charts'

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
  headingLevel?: 2 | 3 | 4
  bare?: boolean
}>(), { line: null, lineTitle: undefined, lineHelp: undefined, summary: undefined, height: 200, lineHeight: 112, compactLineOnly: false, headingLevel: 2, bare: false })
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
const labels = computed(() => chartMonthLabels(props.months, locale.value))
const names = computed(() => props.months.map(m => formatMonth(m, locale.value, true)))

// ---- the chosen month: the last one with something, again whenever the months change
const lastMoved = () => {
  for (let i = props.months.length - 1; i >= 0; i--) if (all.value.some(s => amountSign(s.values[i]) !== 0)) return i
  return Math.max(0, props.months.length - 1)
}
const selected = ref(lastMoved())
watch(() => props.months.join(), () => { selected.value = lastMoved() })
const step = (d: -1 | 1) => { selected.value = Math.min(props.months.length - 1, Math.max(0, selected.value + d)) }

const signed = (a: string) => (amountSign(a) > 0 ? `+${money(a, props.currency)}` : money(a, props.currency))
// The line's key is beside its own title, in the drawing.
const legend = computed<ChartLegendItem[]>(() => bars.value.map(s => ({ label: s.label, tone: s.tone, strong: s.strong, mark: 'bar' as const, wideOnly: props.compactLineOnly && !!line.value })))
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
  const k = monthlyTakeaway(props.months, bars.value, line.value)
  if (!k) return t('charts.empty')
  if (k.kind === 'range') return t('charts.takeaway.range', { label: k.label, high: monthWord(k.high.month), highAmount: signed(k.high.amount), low: monthWord(k.low.month), lowAmount: signed(k.low.amount) })
  if (k.kind === 'one') return t('charts.takeaway.one', { label: k.label, month: monthWord(k.month), amount: signed(k.amount) })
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
      :months="months" :labels="labels" :names="names" :bars="bars" :line="line" :line-title="lineTitle" :line-help="lineHelp" :currency="currency"
      :height="height" :line-height="lineHeight" :compact-line-only="compactLineOnly" :selected="selected"
      @ready="ready = true" @select="i => (selected = i)"
    />
    <template #readout>
      <div class="flex flex-col gap-1.5">
        <div v-if="months.length > 1" class="flex items-center gap-1" role="group" :aria-label="t('charts.pickMonth')">
          <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="selected <= 0" :aria-label="t('charts.prevMonth')" @click="step(-1)"><AppIcon name="left" :size="16" /></button>
          <label :for="`${uid}-month`" class="sr-only">{{ t('charts.month') }}</label>
          <select :id="`${uid}-month`" v-model.number="selected" class="select select-sm w-auto min-w-0 font-semibold">
            <option v-for="(n, i) in names" :key="months[i]" :value="i">{{ n }}</option>
          </select>
          <button type="button" class="btn btn-ghost btn-sm btn-square" :disabled="selected >= months.length - 1" :aria-label="t('charts.nextMonth')" @click="step(1)"><AppIcon name="right" :size="16" /></button>
        </div>
        <p class="text-sm num chart-readout" aria-live="polite" aria-atomic="true">{{ readout }}</p>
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
