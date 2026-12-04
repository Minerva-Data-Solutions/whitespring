<script setup lang="ts">
// Bars per month for one to three series (income and expenses, cash in and out), side by side, and an optional line
// (result, net) on the same scale (accounting-treasury OR-5a). Data in, nothing fetched: one value per month as the API's
// decimal string, `null` when unknown (no bar, a gap in the line, «—» in the table: never 0). The frame, the summary, the
// legend and the table are rendered here (also on the server); the drawing is `ChartMonthlyBarsPlot`, client-only and
// loaded apart with the chart library, so the library only reaches the pages that draw a chart. It leads with one
// takeaway (the line's best and worst months, `monthlyTakeaway`); the sentence with every total is in «Mostra les dades».
import { amountSign } from '~/utils/dashboard'
import { chartMonthLabels, chartTone, monthlyChartSummary, monthlyTakeaway, type ChartLegendItem, type ChartSeries } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** Months in order (`YYYY-MM`); every series has one value per month, in the same order. */
  months: string[]
  /** One to three series drawn as bars. */
  bars: ChartSeries[]
  /** A series drawn as a line over the bars (result, net). */
  line?: ChartSeries | null
  currency: string
  /** Replaces the sentence worked out from the data. */
  summary?: string
  height?: number
  headingLevel?: 2 | 3 | 4
}>(), { line: null, summary: undefined, height: 280, headingLevel: 2 })
const { t, locale } = useI18n()
const { money } = useFormat()
const ready = ref(false)

const bars = computed(() => props.bars.slice(0, 3).map((s, i) => ({ ...s, tone: chartTone(i, s.tone) })))
const all = computed(() => [...bars.value, ...(props.line ? [props.line] : [])])
const empty = computed(() => !props.months.length || all.value.every(s => s.values.every(v => v == null || v === '')))
const legend = computed<ChartLegendItem[]>(() => [
  ...bars.value.map(s => ({ label: s.label, tone: s.tone, mark: 'bar' as const })),
  ...(props.line ? [{ label: props.line.label, tone: 'ink' as const, mark: 'line' as const }] : []),
])
const labels = computed(() => chartMonthLabels(props.months, locale.value))
const names = computed(() => props.months.map(m => formatMonth(m, locale.value, true)))

// Month names in a sentence: «novembre» when the period is one year, «novembre del 2025» when it crosses one.
const oneYear = computed(() => new Set(props.months.map(m => m.slice(0, 4))).size <= 1)
const monthWord = (m: string) => (oneYear.value ? new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`)) : formatMonth(m, locale.value))
const signed = (a: string) => (amountSign(a) > 0 ? `+${money(a, props.currency)}` : money(a, props.currency))
const takeaway = computed(() => {
  if (props.summary) return props.summary
  if (empty.value) return t('charts.empty')
  const k = monthlyTakeaway(props.months, bars.value, props.line)
  if (!k) return t('charts.empty')
  if (k.kind === 'range') return t('charts.takeaway.range', { label: k.label, high: monthWord(k.high.month), highAmount: signed(k.high.amount), low: monthWord(k.low.month), lowAmount: signed(k.low.amount) })
  if (k.kind === 'one') return t('charts.takeaway.one', { label: k.label, month: monthWord(k.month), amount: signed(k.amount) })
  return t('charts.takeaway.peak', { label: k.label, month: monthWord(k.month), amount: money(k.amount, props.currency) })
})
const sentence = computed(() => {
  if (empty.value) return undefined
  const s = monthlyChartSummary(props.months, bars.value, props.line)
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
const totals = computed(() => monthlyChartSummary(props.months, bars.value, props.line).series.map(s => s.total))
</script>

<template>
  <ChartCard :title="title" :summary="takeaway" :details="sentence" :legend="legend" :height="height" :ready="ready" :empty="empty" :heading-level="headingLevel">
    <LazyChartMonthlyBarsPlot
      :months="months" :labels="labels" :names="names" :bars="bars" :line="line" :currency="currency" :height="height"
      @ready="ready = true"
    />
    <template #table>
      <table class="table table-sm">
        <caption class="sr-only">{{ title }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('charts.month') }}</th>
            <th v-for="s in all" :key="s.label" scope="col" class="text-right">{{ s.label }}</th>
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
