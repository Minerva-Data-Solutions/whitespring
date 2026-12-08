<script setup lang="ts">
// The drawing of `ChartMonthlyBars` (accounting-home-glance OR-2, after Akaunting's cash flow), with Unovis. Client-only
// (`.client.vue`) and used as `LazyChartMonthlyBarsPlot`: the library is a chunk of its own, never imported by the server
// (Nitro would copy its map and graph dependencies into `.output/server`). Only direct subpath imports, never the
// `@unovis/*` barrels. One axis for everything: what comes in as a bar going up (sage), what goes out as a bar going
// down (coral), both with an ink outline (when some month goes against its side, e.g. income below 0, both from zero side
// by side, what goes out dashed), and the result (in − out) as a slate line (straight segments) with a dot per month, around a thick
// ink zero line. The scale runs from the lowest value to the highest, with round ticks that always include 0 (no space
// kept for a side with nothing). A month with nothing on one side has no bar on that side (never a 0 drawn as a value);
// an unknown value has no bar and no dot (a gap in the line). The chosen month (`selected`) has a darker band, thicker
// outlines and a filled dot, and its axis label in bold ink; a click on a month chooses it (`select`). Every month has
// a label when they fit («gen.»; `chartMonthAxis`), otherwise every other month of the calendar, quarter or half year.
// Amounts become numbers here only to be drawn.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisStackedBar from '@unovis/vue/components/stacked-bar'
import VisGroupedBar from '@unovis/vue/components/grouped-bar'
import VisLine from '@unovis/vue/components/line'
import VisScatter from '@unovis/vue/components/scatter'
import VisAxis from '@unovis/vue/components/axis'
import VisPlotline from '@unovis/vue/components/plotline'
import VisPlotband from '@unovis/vue/components/plotband'
import { chartFill, chartMonthAxis, chartMonthTicks, chartNumber, chartYTicks, type ChartSeries, type ChartTone } from '~/utils/charts'

const props = defineProps<{
  /** The months (`YYYY-MM`). */ months: string[]
  /** Axis label per month («gen.»). */ labels: string[]
  /** Up (what comes in) and down (what goes out), as positive amounts. */
  inflow: ChartSeries & { tone: ChartTone }
  outflow: ChartSeries & { tone: ChartTone }
  line?: ChartSeries | null
  currency: string
  height: number
  /** Index of the chosen month. */
  selected: number
  /** Some month goes against its side (income below 0: more credit notes than invoices): side by side from zero. */
  reversed?: boolean
  /** Every value of the whole period (in, −out, line): the scale, so paging a shorter window keeps it (round 10). */
  scaleValues?: (number | null)[]
}>()
const emit = defineEmits<{ ready: [], select: [index: number], space: [rem: number] }>()
const { root, width, boxHeight, duration, axisAmount } = useChartPlot(() => props.currency)

const NARROW = 480

interface Row { i: number, up: number | null, down: number | null, line: number | null }
/** A side with 0 has no bar: `null`. */
const bar = (v: string | null | undefined) => { const n = chartNumber(v); return n === null || n === 0 ? null : n }
const rows = computed<Row[]>(() => props.labels.map((_, i) => {
  const out = bar(props.outflow.values[i])
  return { i, up: bar(props.inflow.values[i]), down: out === null ? null : -out, line: props.line ? chartNumber(props.line.values[i]) : null }
}))

const x = (d: Row) => d.i
const xDomain = computed<[number, number]>(() => [-0.5, Math.max(0, props.labels.length - 1) + 0.5])
const ys = [(d: Row) => d.up ?? undefined, (d: Row) => d.down ?? undefined]
const colors = computed(() => [chartFill(props.inflow.tone, props.inflow.strong), chartFill(props.outflow.tone, props.outflow.strong)])
const barColor = (_: Row, k: number) => colors.value[k]!
// The chosen month's bars have a thicker outline: the month is told by its bars too, not only by the band behind them.
// (A new function for each chosen month: the library redraws when its config changes.)
// Side by side (`reversed`), what goes out has a dashed outline too: the side no longer tells the series apart.
const barStyle = computed(() => {
  const sel = props.selected
  const dash = props.reversed
  return (d: Row, k: number) => {
    if ((k === 0 ? d.up : d.down) == null) return { opacity: 0 }
    return { ...(dash && k === 1 ? { 'stroke-dasharray': '4 2' } : {}), ...(d.i === sel ? { 'stroke-width': '3px' } : {}) }
  }
})
// Slate, whatever the brand's primary: the ink with a touch of sky (dark on paper, light on the dark theme).
const slate = 'var(--chart-result)'
const lineY = (d: Row) => d.line ?? undefined
const dotSize = computed(() => { const sel = props.selected; return (d: Row) => (d.line === null ? 0 : d.i === sel ? 11 : 7) })
const dotFill = computed(() => { const sel = props.selected; return (d: Row) => (d.i === sel ? slate : 'var(--color-base-100)') })
const ink = 'var(--color-base-content)'
const band = 'color-mix(in oklab, var(--color-base-content) 8%, transparent)'
const many = computed(() => props.labels.length > 18)

const axis = computed(() => chartMonthAxis(props.labels.length, (width.value - left.value) / scale.value))
const ticks = computed(() => chartMonthTicks(props.months, axis.value, props.selected))
const yTicks = computed(() => chartYTicks(props.scaleValues ?? rows.value.flatMap(r => [r.up, r.down, r.line]), width.value < NARROW ? 4 : 5))
const yDomain = computed<[number, number]>(() => [yTicks.value[0]!, yTicks.value.at(-1)!])
// The amounts' gutter fits the longest tick label as drawn, its sign included (UI review round 1: «−15 k €» lost its
// minus at 375 px), measured with the axis' font. The axis text is 0.75rem: it grows with the reader's text size
// (round 7), and so do the gutter, the room under the month labels and the space each one needs (`scale`).
let ruler: CanvasRenderingContext2D | null = null
// The frame is `height` px at the default text size, in rem: its measured height says how much the text has grown.
const scale = computed(() => (boxHeight.value && props.height ? boxHeight.value / props.height : 1))
const plotHeight = computed(() => boxHeight.value || props.height)
const left = computed(() => {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (ruler) ruler.font = `${12 * scale.value}px ${getComputedStyle(root.value ?? document.body).fontFamily}`
  const widest = Math.max(...yTicks.value.map(v => (ruler ? ruler.measureText(axisAmount(v)).width : axisAmount(v).length * 7 * scale.value)))
  return Math.ceil(widest) + 14
})
const tickLabel = (v: number | Date) => props.labels[Number(v)] ?? ''

// No hover tooltip (UI review round 2, WCAG 1.4.13): a click (or the month list, by keyboard) chooses a month, and its
// values stay in the readout above the drawing.
// A click anywhere in a month's column chooses it (UI review round 3: a small or empty month is as easy to hit as a
// tall one): one strip per month over the plot, for the pointer only (hidden from assistive technology and out of the
// tab order: the month list is the keyboard's way), with a pointer cursor and a light hover.
const columns = computed(() => {
  const n = props.labels.length
  const w = (width.value - margin.value.left - margin.value.right) / Math.max(1, n)
  return Array.from({ length: n }, (_, i) => ({ i, left: margin.value.left + i * w, width: w }))
})
// Room under the month labels for their descenders («gen.», «juny», «març»).
const margin = computed(() => ({ top: 10, right: 6, bottom: Math.round(30 * scale.value), left: left.value }))

// The chosen month's label on the x axis, in bold ink: its tick (a month's index) gets a class. The x axis' ticks are
// moved along x (`translate(x,0)`); the amounts' ones along y. Again whenever the library redraws.
function markChosen() {
  for (const g of root.value?.querySelectorAll<SVGGElement>('g.tick') ?? []) {
    const along = /^translate\(\s*[-\d.e]+[\s,]+0\s*\)$/.test(g.getAttribute('transform') ?? '')
    g.classList.toggle('tick-chosen', along && (g as unknown as { __data__?: unknown }).__data__ === props.selected)
  }
}
let observer: MutationObserver | undefined
watch(root, (el) => {
  observer?.disconnect()
  if (!el) return
  observer = new MutationObserver(markChosen)
  observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['transform'] })
}, { flush: 'post' })
watch(() => props.selected, () => markChosen(), { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())

// The plotting width, after the amounts' gutter, in text units: the frame picks how many months fit (12, 6 or 3).
const space = computed(() => (width.value ? (width.value - left.value - margin.value.right) / (16 * scale.value) : 0))
watch(space, v => { if (v) emit('space', Math.round(v * 10) / 10) }, { immediate: true })
// The placeholder goes once the drawing has its width (and so is on the page).
watch(width, w => { if (w) emit('ready') }, { once: true })
</script>

<template>
  <div ref="root" class="chart-plot absolute inset-0">
    <VisXYContainer v-if="width" :data="rows" :height="plotHeight" :duration="duration" :auto-margin="false" :margin="margin" :x-domain="xDomain" :y-domain="yDomain">
      <VisPlotband axis="x" :from="selected - 0.5" :to="selected + 0.5" :color="band" :duration="duration" />
      <VisGroupedBar
        v-if="reversed" :x="x" :y="ys" :color="barColor" :bar-style="barStyle" :group-padding="many ? 0.12 : 0.28" :bar-padding="0.08"
        :rounded-corners="many ? 1 : 3" :group-max-width="64" :duration="duration"
      />
      <VisStackedBar
        v-else :x="x" :y="ys" :color="barColor" :bar-style="barStyle" :bar-padding="many ? 0.15 : 0.32" :bar-max-width="44"
        :rounded-corners="many ? 1 : 3" :duration="duration"
      />
      <VisAxis type="x" :tick-values="ticks" :tick-format="tickLabel" :grid-line="false" :tick-line="false" :domain-line="false" :duration="duration" />
      <VisAxis type="y" :tick-values="yTicks" :tick-format="axisAmount" :tick-text-width="left" :tick-line="false" :domain-line="false" :duration="duration" />
      <VisPlotline axis="y" :value="0" :color="ink" :line-width="2" :duration="duration" />
      <template v-if="line">
        <VisLine :x="x" :y="lineY" :color="slate" :line-width="2.5" curve-type="linear" :duration="duration" />
        <VisScatter
          :x="x" :y="lineY" :size="dotSize" :color="dotFill" :stroke-color="slate" :stroke-width="2"
          :duration="duration"
        />
      </template>
    </VisXYContainer>
    <div v-if="width" class="absolute inset-x-0" :style="{ top: `${margin.top}px`, height: `${plotHeight - margin.top - margin.bottom}px` }" aria-hidden="true">
      <div
        v-for="c in columns" :key="c.i" class="month-hit" :class="{ 'is-chosen': c.i === selected }"
        :style="{ left: `${c.left}px`, width: `${c.width}px` }" @click="emit('select', c.i)"
      />
    </div>
  </div>
</template>

<style scoped>
.month-hit { position: absolute; top: 0; bottom: 0; cursor: pointer; border-radius: 4px; }
.month-hit:not(.is-chosen):hover { background: color-mix(in oklab, var(--color-base-content) 6%, transparent); }
</style>
