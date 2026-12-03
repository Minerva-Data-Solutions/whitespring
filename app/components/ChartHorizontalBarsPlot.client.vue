<script setup lang="ts">
// The drawing of `ChartHorizontalBars` (accounting-treasury OR-5a), with Unovis: client-only and loaded apart, like
// `ChartMonthlyBarsPlot` (same rules). One bar per item, the first at the top; names cut to fit the width (shorter on a
// phone), the full name in the tooltip. Amounts become numbers here only to be drawn.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar, { VisGroupedBarSelectors } from '@unovis/vue/components/grouped-bar'
import VisAxis from '@unovis/vue/components/axis'
import VisTooltip from '@unovis/vue/components/tooltip'
import { chartNumber, chartTruncate, type ChartItem, type ChartTone } from '~/utils/charts'

const props = defineProps<{ items: ChartItem[], tone: ChartTone, currency: string, height: number }>()
const emit = defineEmits<{ ready: [] }>()
const { money } = useFormat()
const { root, width, duration, axisAmount, tooltip } = useChartPlot(() => props.currency)

interface Row { i: number, value: number }
const rows = computed<Row[]>(() => props.items.map((item, i) => ({ i, value: chartNumber(item.amount) ?? 0 })))
const x = (d: Row) => d.i
const y = (d: Row) => d.value
const color = computed(() => `var(--tone-${props.tone})`)
const ticks = computed(() => props.items.map((_, i) => i))
const maxChars = computed(() => (width.value < 480 ? 14 : 26))
const tickLabel = (v: number | Date) => chartTruncate(props.items[Number(v)]?.label ?? '', maxChars.value)
const triggers = computed(() => ({
  [VisGroupedBarSelectors.bar]: (d: Row) => tooltip(props.items[d.i]?.label ?? '', [money(props.items[d.i]?.amount, props.currency)]),
}))

// The placeholder goes once the drawing has its width (and so is on the page).
watch(width, w => { if (w) emit('ready') }, { once: true })
</script>

<template>
  <div ref="root" class="chart-plot absolute inset-0">
    <VisXYContainer v-if="width" :data="rows" :height="height" :duration="duration" y-direction="south" :padding="{ right: 12 }">
      <VisGroupedBar
        :x="x" :y="[y]" :color="color" orientation="horizontal" :group-padding="0.3" :rounded-corners="3" :group-max-width="22"
        :duration="duration"
      />
      <VisAxis type="y" :tick-values="ticks" :tick-format="tickLabel" :grid-line="false" :tick-line="false" :duration="duration" />
      <VisAxis type="x" :num-ticks="width < 480 ? 3 : 5" :tick-format="axisAmount" :tick-line="false" :domain-line="false" :duration="duration" />
      <VisTooltip :triggers="triggers" />
    </VisXYContainer>
  </div>
</template>
