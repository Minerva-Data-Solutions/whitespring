<script setup lang="ts">
// The drawing of `ChartMonthlyBars` (accounting-treasury OR-5a, UI review round 2), with Unovis. Client-only
// (`.client.vue`) and used as `LazyChartMonthlyBarsPlot`: the library is a chunk of its own, never imported by the server
// (Nitro would copy its map and graph dependencies into `.output/server`). Only direct subpath imports, never the
// `@unovis/*` barrels. Two aligned drawings, the same months in the same places (fixed margins and x domain):
//   on top, the bars (income and expenses, cash in and out), all positive, on their own scale;
//   under it, smaller, the `line` series (result, net) as signed bars around an ink zero line, with the month labels.
// On a narrow chart (< 480 px) with `compactLineOnly`, only the lower drawing, at the full height (the cash flow's
// monthly net). The chosen month (`selected`) is shaded in both; a click on a month chooses it (`select`). Bars are a
// tone of the palette with an ink outline (main.css › `.chart-plot`); an unknown month has no bar. Amounts become numbers
// here only to be drawn. The amounts' axes have round ticks that always include 0.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar, { VisGroupedBarSelectors } from '@unovis/vue/components/grouped-bar'
import VisAxis from '@unovis/vue/components/axis'
import VisPlotline from '@unovis/vue/components/plotline'
import VisPlotband from '@unovis/vue/components/plotband'
import VisTooltip from '@unovis/vue/components/tooltip'
import { chartFill, chartMonthTicks, chartNumber, chartTickStep, chartYTicks, type ChartSeries, type ChartTone } from '~/utils/charts'

const props = defineProps<{
  /** The months (`YYYY-MM`). */ months: string[]
  /** Axis label per month («gen.»). */ labels: string[]
  /** Full name per month, for the tooltip («Gener del 2026»). */ names: string[]
  bars: (ChartSeries & { tone: ChartTone })[]
  line?: (ChartSeries & { tone: ChartTone }) | null
  currency: string
  /** Height of the upper drawing; the lower one is `lineHeight`. */
  height: number
  lineHeight: number
  compactLineOnly?: boolean
  /** Index of the chosen month. */
  selected: number
}>()
const emit = defineEmits<{ ready: [], select: [index: number] }>()
const { money } = useFormat()
const { root, width, duration, axisAmount, tooltip } = useChartPlot(() => props.currency)

/** Breakpoint of the narrow chart, the same as the container query of ChartCard's legend (`30rem`). */
const NARROW = 480
const GAP = 16
const LEFT = 56

interface Row { i: number, bars: (number | null)[], line: number | null }
const rows = computed<Row[]>(() => props.labels.map((_, i) => ({
  i, bars: props.bars.map(s => chartNumber(s.values[i])), line: props.line ? chartNumber(props.line.values[i]) : null,
})))
const hasLine = computed(() => rows.value.some(r => r.line !== null))
const narrow = computed(() => width.value > 0 && width.value < NARROW)
const showBars = computed(() => !(props.compactLineOnly && narrow.value && hasLine.value))
const topHeight = computed(() => (!showBars.value ? 0 : hasLine.value ? props.height : props.height + props.lineHeight + GAP))
const bottomHeight = computed(() => (!hasLine.value ? 0 : showBars.value ? props.lineHeight : props.height + props.lineHeight + GAP))

const x = (d: Row) => d.i
const xDomain = computed<[number, number]>(() => [-0.5, Math.max(0, props.labels.length - 1) + 0.5])
const ys = computed(() => props.bars.map((_, k) => (d: Row) => d.bars[k] ?? undefined))
const colors = computed(() => props.bars.map(s => chartFill(s.tone, s.strong)))
const barColor = (_: Row, k: number) => colors.value[k] ?? colors.value[0]!
// An unknown month draws nothing (the library would draw its 2 px minimum bar).
const barStyle = (d: Row, k: number) => (d.bars[k] == null ? { opacity: 0 } : undefined)
const lineY = [(d: Row) => d.line ?? undefined]
const lineColor = computed(() => chartFill(props.line?.tone ?? 'sky', props.line?.strong))
const lineStyle = (d: Row) => (d.line == null ? { opacity: 0 } : undefined)
const ink = 'var(--color-base-content)'
const band = 'color-mix(in oklab, var(--color-base-content) 9%, transparent)'

const step = computed(() => chartTickStep(props.labels.length, width.value - LEFT))
const ticks = computed(() => chartMonthTicks(props.months, step.value))
const yTicks = computed(() => chartYTicks(rows.value.flatMap(r => r.bars), narrow.value ? 4 : 5))
const yDomain = computed<[number, number]>(() => [yTicks.value[0]!, yTicks.value.at(-1)!])
// The small chart under the bars: only its lowest tick, 0 and its highest, so its labels never crowd.
const lineTicks = computed(() => {
  const all = chartYTicks(rows.value.map(r => r.line), showBars.value ? 3 : (narrow.value ? 4 : 5))
  return showBars.value ? [...new Set([all[0]!, 0, all.at(-1)!])] : all
})
const lineDomain = computed<[number, number]>(() => [lineTicks.value[0]!, lineTicks.value.at(-1)!])
const tickLabel = (v: number | Date) => props.labels[Number(v)] ?? ''
const noLabel = () => ''

const tip = (d: Row) => tooltip(props.names[d.i] ?? '', [
  ...props.bars.map(s => `${s.label}: ${money(s.values[d.i], props.currency)}`),
  ...(props.line ? [`${props.line.label}: ${money(props.line.values[d.i], props.currency)}`] : []),
])
const triggers = { [VisGroupedBarSelectors.bar]: tip }
const events = { [VisGroupedBarSelectors.bar]: { click: (d: Row) => emit('select', d.i) } }
const margin = (labels: boolean) => ({ top: 8, right: 4, bottom: labels ? 24 : 4, left: LEFT })

// The placeholder goes once the drawing has its width (and so is on the page).
watch(width, w => { if (w) emit('ready') }, { once: true })
</script>

<template>
  <div ref="root" class="chart-plot absolute inset-0 flex flex-col" :style="{ gap: `${GAP}px` }">
    <template v-if="width">
      <VisXYContainer v-if="topHeight" :data="rows" :height="topHeight" :duration="duration" :auto-margin="false" :margin="margin(!bottomHeight)" :x-domain="xDomain" :y-domain="yDomain">
        <VisPlotband axis="x" :from="selected - 0.5" :to="selected + 0.5" :color="band" :duration="duration" />
        <VisGroupedBar
          :x="x" :y="ys" :color="barColor" :bar-style="barStyle" :group-padding="0.3" :bar-padding="0.12"
          :rounded-corners="3" :group-max-width="72" :duration="duration" :events="events"
        />
        <VisAxis type="x" :tick-values="ticks" :tick-format="bottomHeight ? noLabel : tickLabel" :grid-line="false" :tick-line="false" :duration="duration" />
        <VisAxis type="y" :tick-values="yTicks" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
        <VisPlotline axis="y" :value="0" :color="ink" :line-width="1.5" :duration="duration" />
        <VisTooltip :triggers="triggers" />
      </VisXYContainer>
      <VisXYContainer v-if="bottomHeight" :data="rows" :height="bottomHeight" :duration="duration" :auto-margin="false" :margin="margin(true)" :x-domain="xDomain" :y-domain="lineDomain">
        <VisPlotband axis="x" :from="selected - 0.5" :to="selected + 0.5" :color="band" :duration="duration" />
        <VisGroupedBar
          :x="x" :y="lineY" :color="lineColor" :bar-style="lineStyle" :group-padding="0.45"
          :rounded-corners="2" :group-max-width="40" :duration="duration" :events="events"
        />
        <VisAxis type="x" :tick-values="ticks" :tick-format="tickLabel" :grid-line="false" :tick-line="false" :domain-line="false" :duration="duration" />
        <VisAxis type="y" :tick-values="lineTicks" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
        <VisPlotline axis="y" :value="0" :color="ink" :line-width="1.5" :duration="duration" />
        <VisTooltip :triggers="triggers" />
      </VisXYContainer>
    </template>
  </div>
</template>
