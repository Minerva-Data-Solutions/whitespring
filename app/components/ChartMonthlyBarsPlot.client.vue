<script setup lang="ts">
// The drawing of `ChartMonthlyBars` (accounting-treasury OR-5a), with Unovis. Client-only (`.client.vue`) and used as
// `LazyChartMonthlyBarsPlot`: the library is a chunk of its own, never imported by the server (Nitro would copy its map
// and graph dependencies into `.output/server`). Only direct subpath imports, never the `@unovis/*` barrels. Bars are a
// tone of the palette with an ink outline (main.css › `.chart-plot`), the line ink; an unknown month has no bar and
// leaves a gap in the line. Amounts become numbers here only to be drawn.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar, { VisGroupedBarSelectors } from '@unovis/vue/components/grouped-bar'
import VisLine from '@unovis/vue/components/line'
import VisScatter from '@unovis/vue/components/scatter'
import VisAxis from '@unovis/vue/components/axis'
import VisTooltip from '@unovis/vue/components/tooltip'
import { CurveType } from '@unovis/ts/types/curve'
import { chartNumber, chartTickStep, type ChartSeries, type ChartTone } from '~/utils/charts'

const props = defineProps<{
  /** Axis label per month («gen.»). */ labels: string[]
  /** Full name per month, for the tooltip («Gener del 2026»). */ names: string[]
  bars: (ChartSeries & { tone: ChartTone })[]
  line?: ChartSeries | null
  currency: string
  height: number
}>()
const emit = defineEmits<{ ready: [] }>()
const { money } = useFormat()
const { root, width, duration, axisAmount, tooltip } = useChartPlot(() => props.currency)

interface Row { i: number, bars: (number | null)[], line: number | null }
const rows = computed<Row[]>(() => props.labels.map((_, i) => ({
  i, bars: props.bars.map(s => chartNumber(s.values[i])), line: props.line ? chartNumber(props.line.values[i]) : null,
})))
const x = (d: Row) => d.i
const ys = computed(() => props.bars.map((_, k) => (d: Row) => d.bars[k] ?? undefined))
const colors = computed(() => props.bars.map(s => `var(--tone-${s.tone})`))
const barColor = (_: Row, k: number) => colors.value[k] ?? colors.value[0]!
// An unknown month draws nothing (the library would draw its 2 px minimum bar).
const barStyle = (d: Row, k: number) => (d.bars[k] == null ? { opacity: 0 } : undefined)
const lineY = (d: Row) => d.line ?? undefined
const ink = 'var(--color-base-content)'
const paper = 'var(--color-base-100)'

const step = computed(() => chartTickStep(props.labels.length, width.value - 56))
const ticks = computed(() => props.labels.map((_, i) => i).filter(i => i % step.value === 0))
const tickLabel = (v: number | Date) => props.labels[Number(v)] ?? ''

const triggers = computed(() => ({
  [VisGroupedBarSelectors.bar]: (d: Row) => tooltip(props.names[d.i] ?? '', [
    ...props.bars.map(s => `${s.label}: ${money(s.values[d.i], props.currency)}`),
    ...(props.line ? [`${props.line.label}: ${money(props.line.values[d.i], props.currency)}`] : []),
  ]),
}))

// The placeholder goes once the drawing has its width (and so is on the page).
watch(width, w => { if (w) emit('ready') }, { once: true })
</script>

<template>
  <div ref="root" class="chart-plot absolute inset-0">
    <VisXYContainer v-if="width" :data="rows" :height="height" :duration="duration" :padding="{ top: 8 }">
      <VisGroupedBar
        :x="x" :y="ys" :color="barColor" :bar-style="barStyle" :group-padding="0.3" :bar-padding="0.12"
        :rounded-corners="3" :group-max-width="72" :duration="duration"
      />
      <template v-if="line">
        <VisLine :x="x" :y="lineY" :color="ink" :line-width="2" :curve-type="CurveType.Linear" :duration="duration" />
        <VisScatter :x="x" :y="lineY" :size="7" :color="paper" :stroke-color="ink" :stroke-width="2" :duration="duration" />
      </template>
      <VisAxis type="x" :tick-values="ticks" :tick-format="tickLabel" :grid-line="false" :tick-line="false" :duration="duration" />
      <VisAxis type="y" :num-ticks="width < 480 ? 4 : 5" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
      <VisTooltip :triggers="triggers" />
    </VisXYContainer>
  </div>
</template>
