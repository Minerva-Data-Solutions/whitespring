<script setup lang="ts">
// The drawing of `ChartMonthlyBars` (accounting-treasury OR-5a, UI review rounds 2 to 4), with Unovis. Client-only
// (`.client.vue`) and used as `LazyChartMonthlyBarsPlot`: the library is a chunk of its own, never imported by the server
// (Nitro would copy its map and graph dependencies into `.output/server`). Only direct subpath imports, never the
// `@unovis/*` barrels. Two aligned drawings, the same months in the same places (fixed margins and x domain):
//   on top, the bars (income and expenses, cash in and out), all positive, on their own scale;
//   under it, with its own small title and key («Resultat mensual»), the `line` series (result, net) as signed bars
//   around a thick ink zero line, with regular round ticks (at most four, 0 among them) and the month labels.
// On a narrow chart (< 480 px) with `compactLineOnly`, only the lower drawing, at the full height, its title and
// `lineHelp` on top (the cash flow's monthly net); with `compactBarsOnly`, only the upper one (round 5: the switch of
// the narrow cash flow draws what it names); with both, the lower one takes 40 px more. The chosen month
// (`selected`) has a darker band in both, its bars a thicker outline and its axis label in bold ink; a click on a month
// chooses it (`select`). Every month has a label when they fit («gen.»; `chartMonthAxis`), otherwise every other month
// of the calendar («gen., març, maig…»), quarter or half year; never a letter that could be two months. Many months keep thin bars (narrower gaps), never a sideways scroll. Bars are a tone of the palette with an ink outline (main.css › `.chart-plot`); an unknown month has
// no bar. Amounts become numbers here only to be drawn. The amounts' axes have round ticks that always include 0.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar, { VisGroupedBarSelectors } from '@unovis/vue/components/grouped-bar'
import VisAxis from '@unovis/vue/components/axis'
import VisPlotline from '@unovis/vue/components/plotline'
import VisPlotband from '@unovis/vue/components/plotband'
import VisTooltip from '@unovis/vue/components/tooltip'
import { CHART_GAP, CHART_SUBTITLE, chartFill, chartMonthAxis, chartMonthTicks, chartNumber, chartYTicks, monthlyChartBox, type ChartSeries, type ChartTone } from '~/utils/charts'

const props = defineProps<{
  /** The months (`YYYY-MM`). */ months: string[]
  /** Axis label per month («gen.»). */ labels: string[]
  /** Full name per month, for the tooltip («Gener del 2026»). */ names: string[]
  bars: (ChartSeries & { tone: ChartTone })[]
  line?: (ChartSeries & { tone: ChartTone }) | null
  lineTitle?: string
  lineHelp?: string
  currency: string
  /** Height of the upper drawing; the lower one is `lineHeight`. */
  height: number
  lineHeight: number
  compactLineOnly?: boolean
  compactBarsOnly?: boolean
  /** Index of the chosen month. */
  selected: number
}>()
const emit = defineEmits<{ ready: [], select: [index: number] }>()
const { money } = useFormat()
const { root, width, duration, axisAmount, tooltip } = useChartPlot(() => props.currency)

/** Breakpoint of the narrow chart, the same as the container query of ChartCard's legend (`30rem`). */
const NARROW = 480
const LEFT = 56
/** On a narrow chart the line's title and what it is go on two lines. */
const TITLE_TWO = 44
/** On a narrow chart with both drawings, what the lower one takes from the upper one. */
const SHIFT = 40

interface Row { i: number, bars: (number | null)[], line: number | null }
const rows = computed<Row[]>(() => props.labels.map((_, i) => ({
  i, bars: props.bars.map(s => chartNumber(s.values[i])), line: props.line ? chartNumber(props.line.values[i]) : null,
})))
const hasLine = computed(() => rows.value.some(r => r.line !== null))
const narrow = computed(() => width.value > 0 && width.value < NARROW)
const showBars = computed(() => !(props.compactLineOnly && narrow.value && hasLine.value))
const box = computed(() => monthlyChartBox(props.height, props.lineHeight, !!props.line))
const drawLine = computed(() => hasLine.value && !(props.compactBarsOnly && narrow.value))
const titleHeight = computed(() => (!drawLine.value ? 0 : showBars.value ? CHART_SUBTITLE : TITLE_TWO))
const shift = computed(() => (narrow.value && showBars.value && drawLine.value ? SHIFT : 0))
const topHeight = computed(() => (!showBars.value ? 0 : drawLine.value ? props.height - shift.value : box.value))
const bottomHeight = computed(() => (!drawLine.value ? 0 : showBars.value ? props.lineHeight + shift.value : box.value - TITLE_TWO))

const x = (d: Row) => d.i
const xDomain = computed<[number, number]>(() => [-0.5, Math.max(0, props.labels.length - 1) + 0.5])
const ys = computed(() => props.bars.map((_, k) => (d: Row) => d.bars[k] ?? undefined))
const colors = computed(() => props.bars.map(s => chartFill(s.tone, s.strong)))
const barColor = (_: Row, k: number) => colors.value[k] ?? colors.value[0]!
// An unknown month draws nothing (the library would draw its 2 px minimum bar); the chosen month's bars have a thicker
// outline, so the month is told by its bars too, not only by the band behind them.
const chosen = { 'stroke-width': '3px' }
// (A new function for each chosen month: the library redraws when its config changes.)
const barStyle = computed(() => { const sel = props.selected; return (d: Row, k: number) => (d.bars[k] == null ? { opacity: 0 } : d.i === sel ? chosen : undefined) })
const lineY = [(d: Row) => d.line ?? undefined]
const lineColor = computed(() => chartFill(props.line?.tone ?? 'sky', props.line?.strong))
const lineStyle = computed(() => { const sel = props.selected; return (d: Row) => (d.line == null ? { opacity: 0 } : d.i === sel ? chosen : undefined) })
const ink = 'var(--color-base-content)'
const band = 'color-mix(in oklab, var(--color-base-content) 16%, transparent)'
// Many months: narrower gaps, so a bar keeps some width instead of the gap taking it.
const many = computed(() => props.labels.length > 18)

const axis = computed(() => chartMonthAxis(props.labels.length, width.value - LEFT))
const ticks = computed(() => chartMonthTicks(props.months, axis.value, props.selected))
const yTicks = computed(() => chartYTicks(rows.value.flatMap(r => r.bars), narrow.value ? 4 : 5))
const yDomain = computed<[number, number]>(() => [yTicks.value[0]!, yTicks.value.at(-1)!])
// The line's chart: a regular round step with 0 among the ticks, at most four, so its labels never crowd.
const lineTicks = computed(() => chartYTicks(rows.value.map(r => r.line), 3, 4))
const lineDomain = computed<[number, number]>(() => [lineTicks.value[0]!, lineTicks.value.at(-1)!])
const tickLabel = (v: number | Date) => props.labels[Number(v)] ?? ''
const noLabel = () => ''

const tip = (d: Row) => tooltip(props.names[d.i] ?? '', [
  ...props.bars.map(s => `${s.label}: ${money(s.values[d.i], props.currency)}`),
  ...(props.line ? [`${props.line.label}: ${money(props.line.values[d.i], props.currency)}`] : []),
])
const triggers = { [VisGroupedBarSelectors.bar]: tip }
const events = { [VisGroupedBarSelectors.bar]: { click: (d: Row) => emit('select', d.i) } }
// Room under the month labels for their descenders («gen.», «juny», «març»).
const margin = (labels: boolean) => ({ top: 8, right: 4, bottom: labels ? 30 : 4, left: LEFT })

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

// The placeholder goes once the drawing has its width (and so is on the page).
watch(width, w => { if (w) emit('ready') }, { once: true })
</script>

<template>
  <div ref="root" class="chart-plot absolute inset-0 flex flex-col">
    <template v-if="width">
      <VisXYContainer v-if="topHeight" :data="rows" :height="topHeight" :duration="duration" :auto-margin="false" :margin="margin(!bottomHeight)" :x-domain="xDomain" :y-domain="yDomain">
        <VisPlotband axis="x" :from="selected - 0.5" :to="selected + 0.5" :color="band" :duration="duration" />
        <VisGroupedBar
          :x="x" :y="ys" :color="barColor" :bar-style="barStyle" :group-padding="many ? 0.12 : 0.3" :bar-padding="many ? 0.04 : 0.12"
          :rounded-corners="many ? 1 : 3" :group-max-width="72" :duration="duration" :events="events"
        />
        <VisAxis type="x" :tick-values="ticks" :tick-format="bottomHeight ? noLabel : tickLabel" :grid-line="false" :tick-line="false" :duration="duration" />
        <VisAxis type="y" :tick-values="yTicks" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
        <VisPlotline axis="y" :value="0" :color="ink" :line-width="1.5" :duration="duration" />
        <VisTooltip :triggers="triggers" />
      </VisXYContainer>
      <template v-if="bottomHeight">
        <!-- the line's own title and key (drawn: the chart's image is named by the frame, the table says the same); on a
             narrow chart with both drawings, only the title fits its line -->
        <div
          class="flex items-end gap-x-1.5 text-meta overflow-hidden" :class="showBars ? 'flex-wrap' : 'flex-col items-start! justify-end'"
          :style="{ height: `${titleHeight}px`, marginTop: showBars ? `${CHART_GAP}px` : '0', paddingLeft: showBars ? `${LEFT}px` : '0' }" aria-hidden="true"
        >
          <span class="inline-flex items-center gap-1.5 font-semibold"><span class="chart-key-bar" :style="{ background: lineColor }" />{{ lineTitle ?? line?.label }}</span>
          <span v-if="lineHelp && !(showBars && narrow)" class="muted">{{ showBars ? `· ${lineHelp}` : lineHelp }}</span>
        </div>
        <VisXYContainer :data="rows" :height="bottomHeight" :duration="duration" :auto-margin="false" :margin="margin(true)" :x-domain="xDomain" :y-domain="lineDomain">
          <VisPlotband axis="x" :from="selected - 0.5" :to="selected + 0.5" :color="band" :duration="duration" />
          <VisGroupedBar
            :x="x" :y="lineY" :color="lineColor" :bar-style="lineStyle" :group-padding="many ? 0.2 : 0.45"
            :rounded-corners="many ? 1 : 2" :group-max-width="40" :duration="duration" :events="events"
          />
          <VisAxis type="x" :tick-values="ticks" :tick-format="tickLabel" :grid-line="false" :tick-line="false" :domain-line="false" :duration="duration" />
          <VisAxis type="y" :tick-values="lineTicks" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
          <VisPlotline axis="y" :value="0" :color="ink" :line-width="2" :duration="duration" />
          <VisTooltip :triggers="triggers" />
        </VisXYContainer>
      </template>
    </template>
  </div>
</template>
