<script setup lang="ts">
// A month-by-month flow (accounting-home-glance OR-2, after Akaunting's cash flow): what comes in as bars going up,
// what goes out as bars going down and the result (in − out) as a line, on one axis, with the period's totals beside
// it, «Entrades − Sortides = Resultat» (`totals`, the server's), at the right of the drawing on a wide chart and in one
// line under it on a narrow one; the totals are also the chart's key (a mark for each series). Data in, nothing
// fetched: one value per month as the API's decimal string, `null` when unknown (no bar, «—» in the table: never 0).
// The frame, the readout, the totals and the table are rendered here (also on the server); the drawing is
// `ChartMonthlyBarsPlot`, client-only and loaded apart with the chart library.
// One month is always chosen (the last one with something; a click on the drawing, the month list or «‹ ›» change it,
// and its band and axis label are marked) and one sentence of its own says its values («Desembre del 2026: entrades
// 202,35 € · sortides 1.057,43 € · resultat −855,08 €»), as a polite live region: the values are reachable by
// keyboard and by touch, never only by hovering, and never read as the period's totals. It leads with one takeaway
// (the line's best and worst months, `monthlyTakeaway`; only months with movement, `active`, from the server's record
// counts). More than 12 months (or 6 or 3 when the drawing is narrow in text units: large text on a phone): the drawing shows that many (the last ones first), «‹ Gràfic: gener – desembre del
// 2026 ›» moves them, and it always holds the chosen month; the takeaway, the month list and the table keep every month.
import { amountSign } from '~/utils/dashboard'
import { chartFill, chartMonthLabels, chartNumber, chartWindowStart, monthlyChartSummary, monthlyTakeaway, type ChartLegendItem, type ChartSeries, type ChartTone, type TakeawaySide } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** Quiet text after the title (the period). */
  meta?: string
  /** Months in order (`YYYY-MM`); every series has one value per month, in the same order. */
  months: string[]
  /** Drawn up and down, as positive amounts. */
  inflow: ChartSeries
  outflow: ChartSeries
  /** The result, drawn as a line. */
  line: ChartSeries
  /** How to read the drawing (said under it): «Entrades cap amunt i sortides cap avall…». */
  how: string
  /** The period's totals, the server's: in, out and the result (`null`: unknown, «—»). */
  totals: { in: string | null, out: string | null, net: string | null }
  currency: string
  /** Per month, whether anything moved (records, whatever they add up to). */
  active?: boolean[]
  /** Income can go below 0 (accrual: credit notes): the bars always in pairs from zero, what goes out dashed, so one
   *  exceptional month never changes how the whole chart reads (round 8). Without it, pairs only if a month is below 0. */
  signed?: boolean
  height?: number
  headingLevel?: 2 | 3 | 4
  bare?: boolean
}>(), { meta: undefined, active: undefined, signed: false, height: 240, headingLevel: 2, bare: false })
const { t, locale } = useI18n()
const { money } = useFormat()
const uid = useId()
const ready = ref(false)
const painted = useAfterPaint()

const inflow = computed(() => ({ ...props.inflow, tone: (props.inflow.tone ?? 'sage') as ChartTone }))
const outflow = computed(() => ({ ...props.outflow, tone: (props.outflow.tone ?? 'rose') as ChartTone }))
const all = computed(() => [inflow.value, outflow.value, props.line])
const known = (v: string | null | undefined) => v != null && v !== ''
// Months known but none with movement (`active`): no drawing of zeros, one line instead (round 12).
const still = computed(() => !!props.active && props.months.length > 0 && !props.active.some(Boolean))
const empty = computed(() => !props.months.length || still.value || all.value.every(s => s.values.every(v => !known(v))))
const names = computed(() => props.months.map(m => formatMonth(m, locale.value, true)))

// ---- the chosen month: the last one with something, again whenever the months change
const lastMoved = () => {
  for (let i = props.months.length - 1; i >= 0; i--) if (all.value.some(s => amountSign(s.values[i]) !== 0)) return i
  return Math.max(0, props.months.length - 1)
}
const selected = ref(lastMoved())
const step = (d: -1 | 1) => { selected.value = Math.min(props.months.length - 1, Math.max(0, selected.value + d)) }

// ---- the drawing's window: twelve months at most (six or three when the drawing itself is narrow in text units: large
// text on a phone, rounds 9 and 10; the drawing reports its plotting width, after the amounts' gutter), the last ones
// first, always holding the chosen month
const plotRem = ref(0)
const WINDOW = computed(() => (!plotRem.value || plotRem.value >= 12 ? 12 : plotRem.value >= 6 ? 6 : 3))
const windowed = computed(() => props.months.length > WINDOW.value)
const start = ref(chartWindowStart(props.months.length, WINDOW.value, props.months.length - WINDOW.value, selected.value))
watch(() => [props.months.join(), WINDOW.value], ([, size], [months]) => {
  if (props.months.join() !== months) selected.value = lastMoved()
  start.value = chartWindowStart(props.months.length, Number(size), props.months.length - Number(size), selected.value)
})
/** «‹ ›» of the window: a window back or forward; the chosen month goes along (the nearest one in the window), and the
 *  one live sentence says the new range first (round 10). */
const rangeNote = ref(false)
let moving = false
const move = (d: -1 | 1) => {
  const w = WINDOW.value
  const s = Math.min(Math.max(0, start.value + d * w), props.months.length - w)
  start.value = s
  const next = Math.min(Math.max(selected.value, s), s + w - 1)
  rangeNote.value = true
  if (next !== selected.value) { moving = true; selected.value = next }
}
// Any other change of month (select, ‹ ›, a click on the drawing) moves the window only if it must, and the live sentence
// says the new range only when the window moved (round 11).
watch(selected, (i) => {
  if (moving) { moving = false; return }
  const s = chartWindowStart(props.months.length, WINDOW.value, start.value, i)
  rangeNote.value = windowed.value && s !== start.value
  start.value = s
}, { flush: 'sync' })
const end = computed(() => (windowed.value ? start.value + WINDOW.value : props.months.length))
const slice = <T,>(list: T[]) => (windowed.value ? list.slice(start.value, end.value) : list)
const wMonths = computed(() => slice(props.months))
const wLabels = computed(() => chartMonthLabels(wMonths.value, locale.value))
const wIn = computed(() => ({ ...inflow.value, values: slice(inflow.value.values) }))
const wOut = computed(() => ({ ...outflow.value, values: slice(outflow.value.values) }))
const wLine = computed(() => ({ ...props.line, values: slice(props.line.values) }))
/** The scale of the whole period, so a shorter window keeps it while paging (round 10). */
const scaleValues = computed(() => [
  ...inflow.value.values.map(chartNumber),
  ...outflow.value.values.map(v => { const n = chartNumber(v); return n === null ? null : -n }),
  ...props.line.values.map(chartNumber),
])
/** «gener – desembre del 2026», «febrer del 2025 – gener del 2026». */
const windowText = computed(() => {
  const from = wMonths.value[0]
  const to = wMonths.value.at(-1)
  if (!from || !to) return ''
  const first = from.slice(0, 4) === to.slice(0, 4) ? new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${from}-01T00:00:00Z`)) : formatMonth(from, locale.value)
  return t('charts.window', { range: `${first} – ${formatMonth(to, locale.value)}` })
})

const signed = (a: string | null | undefined) => (known(a) && amountSign(a) > 0 ? `+${money(a, props.currency)}` : money(a ?? null, props.currency))
const word = (s: ChartSeries) => s.short ?? s.label.toLocaleLowerCase(locale.value)
/** «Desembre del 2026: entrades 202,35 € · sortides 1.057,43 € · resultat −855,08 €». */
const readout = computed(() => t('charts.readout', {
  month: names.value[selected.value] ?? '',
  values: [
    `${word(inflow.value)} ${money(inflow.value.values[selected.value], props.currency)}`,
    `${word(outflow.value)} ${money(outflow.value.values[selected.value], props.currency)}`,
    `${word(props.line)} ${signed(props.line.values[selected.value])}`,
  ].join(' · '),
}))

// Month names in a sentence: «novembre» when the period is one year, «novembre del 2025» when it crosses one.
const oneYear = computed(() => new Set(props.months.map(m => m.slice(0, 4))).size <= 1)
const monthWord = (m: string) => (oneYear.value ? new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`)) : formatMonth(m, locale.value))
const takeaway = computed(() => {
  if (empty.value) return still.value ? t('charts.takeaway.none') : t('charts.empty')
  const k = monthlyTakeaway(props.months, [inflow.value, outflow.value], props.line, props.active)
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
/** The takeaway is the whole period's: said so when the drawing shows only part of it. */
const summary = computed(() => (windowed.value && !empty.value ? t('charts.wholePeriod', { text: takeaway.value }) : takeaway.value))
/** What the drawing shows, for its description when it is a window of the period. */
const rangeText = computed(() => (windowed.value ? `${windowText.value}.` : undefined))
const sentence = computed(() => {
  if (empty.value) return undefined
  const s = monthlyChartSummary(props.months, [inflow.value, outflow.value], props.line)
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
/** Some month goes against its side (income below 0: more credit notes than invoices; never in cash). */
const negative = computed(() => [...inflow.value.values, ...outflow.value.values].some(v => amountSign(v) < 0))
/** Bars in pairs from zero, what goes out dashed: always for a signed chart, or when a month is below 0. */
const reversed = computed(() => props.signed || negative.value)
/** How to read it, said under the drawing: short and visible, the full sentence for a screen reader. */
const howShort = computed(() => (reversed.value ? t('charts.howPaired', { out: outflow.value.label }) : t('charts.howShort', { out: outflow.value.label })))
/** The full sentence of a chart in pairs that was not asked to be (a month below 0): the description. */
const howLong = computed(() => t('charts.howReversed', { in: inflow.value.label, line: word(props.line), inShort: word(inflow.value), outShort: word(outflow.value) }))
const howNote = computed(() => (negative.value ? t('charts.howReversedNote', { inShort: word(inflow.value) }) : undefined))
const cap = (w: string) => `${w.charAt(0).toLocaleUpperCase(locale.value)}${w.slice(1)}`
/** The chosen month's three values, for the narrow readout (the line by its short word: «Variació»). */
const monthValues = computed(() => [
  { key: 'in', label: inflow.value.label, value: money(inflow.value.values[selected.value], props.currency) },
  { key: 'out', label: outflow.value.label, value: money(outflow.value.values[selected.value], props.currency) },
  { key: 'net', label: cap(word(props.line)), value: signed(props.line.values[selected.value]) },
])
const totalCells = computed(() => [props.totals.in, props.totals.out, props.totals.net])
const marks = computed(() => ({ in: chartFill(inflow.value.tone, inflow.value.strong), out: chartFill(outflow.value.tone, outflow.value.strong) }))
/** On a narrow chart the totals go under the drawing: a key above it says which way each series goes (round 1). */
const legend = computed<ChartLegendItem[]>(() => [
  { label: inflow.value.label, tone: inflow.value.tone, dir: reversed.value ? undefined : 'up', narrowOnly: true },
  { label: outflow.value.label, tone: outflow.value.tone, dir: 'down', dashed: reversed.value, narrowOnly: true },
  { label: props.line.label, tone: 'result', mark: 'line', narrowOnly: true },
])
</script>

<template>
  <ChartCard
    :title="title" :meta="meta" :how="[reversed && !signed ? howLong : how, howNote].filter(Boolean).join(' ')" :how-short="howShort" :how-note="howNote" :summary="summary" :range="rangeText" :details="sentence" :legend="legend" :height="height" :ready="ready"
    :empty="empty" :heading-level="headingLevel" :bare="bare"
  >
    <LazyChartMonthlyBarsPlot
      v-if="painted"
      :months="wMonths" :labels="wLabels" :inflow="wIn" :outflow="wOut" :line="wLine" :currency="currency"
      :height="height" :selected="selected - (windowed ? start : 0)" :reversed="reversed" :scale-values="scaleValues"
      @ready="ready = true" @space="v => (plotRem = v)" @select="i => (selected = i + (windowed ? start : 0))"
    />
    <template #readout>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div v-if="months.length > 1" class="month-pick" role="group" :aria-label="t('charts.pickMonthOf', { title })">
          <label :for="`${uid}-month`" class="sr-only">{{ t('charts.monthOf', { title }) }}</label>
          <!-- the native list (keyboard, screen reader, the phone's picker) over a face that shows the whole name and wraps -->
          <span class="month-select month-btn">
            <span class="month-face" aria-hidden="true">{{ names[selected] }}<AppIcon name="right" :size="14" class="shrink-0 rotate-90" /></span>
            <select :id="`${uid}-month`" v-model.number="selected" class="month-native">
              <option v-for="(n, i) in names" :key="months[i]" :value="i">{{ n }}</option>
            </select>
          </span>
          <span class="flex items-center gap-1">
            <button type="button" class="btn btn-ghost btn-sm btn-square month-btn" :disabled="selected <= 0" :aria-label="`${t('charts.prevMonth')} — ${title}`" @click="step(-1)"><AppIcon name="left" :size="16" /></button>
            <button type="button" class="btn btn-ghost btn-sm btn-square month-btn" :disabled="selected >= months.length - 1" :aria-label="`${t('charts.nextMonth')} — ${title}`" @click="step(1)"><AppIcon name="right" :size="16" /></button>
          </span>
        </div>
        <p v-else class="text-sm font-semibold">{{ names[0] }}</p>
        <!-- the chosen month: one sentence for a screen reader (polite); on a narrow chart, three labelled values -->
        <p class="sr-only" aria-live="polite" aria-atomic="true">{{ title }} — <template v-if="rangeNote">{{ windowText }}. </template>{{ readout }}</p>
        <p class="text-sm num chart-readout min-w-0 readout-wide" aria-hidden="true">{{ readout }}</p>
        <dl class="month-vals" aria-hidden="true">
          <div v-for="v in monthValues" :key="v.key"><dt>{{ v.label }}</dt><dd class="num">{{ v.value }}</dd></div>
        </dl>
        <div v-if="windowed" class="flex items-center gap-1 text-meta w-full" role="group" :aria-label="`${t('charts.windowGroup')} — ${title}`">
          <button type="button" class="btn btn-ghost btn-xs btn-square month-btn" :disabled="start <= 0" :aria-label="`${t('charts.windowPrev', { n: WINDOW })} — ${title}`" @click="move(-1)"><AppIcon name="left" :size="14" /></button>
          <span class="font-semibold">{{ windowText }}</span>
          <button type="button" class="btn btn-ghost btn-xs btn-square month-btn" :disabled="start >= months.length - WINDOW" :aria-label="`${t('charts.windowNext', { n: WINDOW })} — ${title}`" @click="move(1)"><AppIcon name="right" :size="14" /></button>
        </div>
      </div>
    </template>
    <!-- the period's totals, the server's: «Entrades − Sortides = Resultat», each with its mark (the chart's key) -->
    <template #aside>
      <div class="flow-box">
        <p :id="`${uid}-totals`" class="flow-head">{{ t('charts.totals') }}</p>
        <ul class="flow-totals" :aria-labelledby="`${uid}-totals`">
          <li class="flow-total">
            <span class="flow-name"><span class="chart-key-bar" :style="{ background: marks.in }" aria-hidden="true" />{{ inflow.label }}<span v-if="!reversed" class="flow-dir" aria-hidden="true">↑</span></span>
            <span class="flow-amount">{{ money(totals.in, currency) }}</span>
          </li>
          <li class="flow-total">
            <span class="flow-name"><span class="flow-op" aria-hidden="true">−</span><span class="sr-only">{{ `${t('charts.minus')} ` }}</span><span class="chart-key-bar" :class="{ 'chart-key-dashed': reversed }" :style="{ background: marks.out }" aria-hidden="true" />{{ outflow.label }}<span class="flow-dir" aria-hidden="true">↓</span></span>
            <span class="flow-amount">{{ money(totals.out, currency) }}</span>
          </li>
          <li class="flow-total flow-result">
            <span class="flow-name"><span class="flow-op" aria-hidden="true">=</span><span class="sr-only">{{ `${t('charts.equals')} ` }}</span><span class="chart-key-line" aria-hidden="true" />{{ line.label }}</span>
            <span class="flow-amount">{{ signed(totals.net) }}</span>
          </li>
        </ul>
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
            <td v-for="(total, k) in totalCells" :key="k" class="num text-right whitespace-nowrap">{{ money(total, currency) }}</td>
          </tr>
        </tfoot>
      </table>
    </template>
  </ChartCard>
</template>

<style scoped>
/* The totals: a column at the right of a wide chart (a rule on its left), three aligned rows under a narrow one; the
   operators read «Entrades − Sortides = Variació» (and say «menys», «igual a» to a screen reader). */
.flow-box { display: flex; flex-direction: column; gap: 0.375rem; }
.flow-head { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.flow-totals { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.875rem; }
.flow-total { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: 0.75rem; }
.flow-name { display: inline-flex; align-items: center; gap: 0.375rem; }
.flow-amount { margin-left: auto; font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
/* The month: its full name first (never cut: the arrows go under it when they do not fit beside it), then «‹ ›». */
.month-pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; max-width: 100%; }
.month-select { position: relative; display: inline-flex; max-width: 100%; min-height: 2rem; border: 1px solid color-mix(in oklab, var(--color-base-content) 35%, transparent); border-radius: var(--radius-field); background: var(--color-base-100); }
.month-select:hover { background: var(--hover); }
.month-select:focus-within { outline: 3px solid var(--focus); outline-offset: 1px; }
.month-face { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.25rem 0.75rem; font-size: 0.875rem; font-weight: 600; line-height: 1.3; }
/* The real select covers the face, invisible: a click or a tap opens its list, the keyboard reaches it as a select. */
.month-native { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 1rem; appearance: none; }
.flow-dir { font-weight: 800; margin-left: -0.125rem; }
.flow-op { font-weight: 800; font-size: 1rem; line-height: 1; width: 0.75rem; text-align: center; }
.flow-total:first-child .flow-name { padding-left: 1.125rem; }
.flow-result { padding-top: 0.375rem; border-top: 1.5px solid var(--edge-ink); }
.flow-result .flow-amount { font-weight: 800; }
.chart-key-line { background: var(--chart-result); }
.chart-key-line::after { border-color: var(--chart-result); }
/* The chosen month: a sentence on a wide chart; on a narrow one three labelled values in a row, or three aligned rows
   below 30rem (large text, long amounts). Each amount stays on one line. */
.readout-wide { display: none; }
.month-vals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
.month-vals dt { font-size: 0.75rem; color: var(--muted); font-weight: 600; }
.month-vals dd { font-size: 0.9375rem; font-weight: 700; white-space: nowrap; }
@container (max-width: 30rem) {
  .month-vals { grid-template-columns: minmax(0, 1fr) auto; gap: 0.125rem 0.75rem; }
  .month-vals > div { display: contents; }
}
@container (max-width: 18rem) {
  .month-vals { grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .month-vals > div { display: block; }
}
@container (min-width: 48rem) { .readout-wide { display: block; } .month-vals { display: none; } }
@media (pointer: coarse) { .month-btn { min-height: 2.75rem; min-width: 2.75rem; } }
@container (min-width: 48rem) {
  .flow-box { gap: 0.75rem; padding-left: 1.5rem; border-left: 1px solid var(--line); }
  .flow-totals { gap: 0.875rem; }
  .flow-total { flex-direction: column; flex-wrap: nowrap; justify-content: flex-start; gap: 0.125rem; }
  .flow-amount { margin-left: 0; }
  .flow-total:first-child .flow-name { padding-left: 0; }
  .flow-name { font-size: 0.8125rem; font-weight: 600; }
  .flow-amount { font-size: 1.25rem; line-height: 1.3; }
  .flow-op { margin-left: -1.125rem; }
  .flow-result { padding-top: 0.75rem; }
  .flow-result .flow-amount { font-size: 1.5rem; }
}
</style>
