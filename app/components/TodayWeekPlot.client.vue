<script setup lang="ts">
// The drawing of «La teva setmana» (v0.31.0), with Unovis: client-only, loaded as `LazyTodayWeekPlot`, subpath imports
// only. Each day is a dashed frame (the workday) with the planned bar inside it: a tone with an ink outline, rose when
// over; the numbers on top («6,5/8»). The words and the full list are in TodayWeek, never only here.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar from '@unovis/vue/components/grouped-bar'
import VisAxis from '@unovis/vue/components/axis'
import VisXYLabels from '@unovis/vue/components/xy-labels'
import type { TodayWeekDay } from '~/utils/today'
const props = defineProps<{ days: TodayWeekDay[], today: string }>()
const emit = defineEmits<{ ready: [] }>()
const { locale } = useI18n()
onMounted(() => emit('ready'))
interface Row { i: number, planned: number, cap: number | null, over: boolean, label: string, top: number, today: boolean }
const rows = computed<Row[]>(() => props.days.map((d, i) => {
  const planned = d.plannedMinutes / 60, cap = d.workdayMinutes == null ? null : d.workdayMinutes / 60
  return { i, planned, cap, over: cap != null && planned > cap, today: d.date === props.today, top: Math.max(planned, cap ?? 0), label: cap != null ? `${hoursLabel(d.plannedMinutes)}/${hoursLabel(d.workdayMinutes!)}` : `${hoursLabel(d.plannedMinutes)} h` }
}))
const max = computed(() => Math.max(1, ...rows.value.map(r => r.top)) * 1.25)
const x = (d: Row) => d.i
const capY = [(d: Row) => d.cap ?? undefined]
const planY = [(d: Row) => d.planned]
const capStyle = () => ({ fill: 'transparent', 'stroke-dasharray': '4 3' })
const planColor = (d: Row) => (d.over ? 'var(--tone-rose)' : 'var(--tone-sky)')
const dayName = (i: number) => {
  const d = props.days[i]
  if (!d) return ''
  const s = new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d.date}T00:00:00Z`))
  return d.date === props.today ? `${s} ·` : s
}
const duration = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : undefined
</script>

<template>
  <div class="chart-plot today-plot">
    <VisXYContainer :data="rows" :height="140" :y-domain="[0, max]" :x-domain="[-0.5, rows.length - 0.5]" :duration="duration" :margin="{ top: 4, bottom: 0, left: 0, right: 0 }">
      <VisGroupedBar :x="x" :y="capY" color="transparent" :bar-style="capStyle" :group-padding="0.3" :rounded-corners="3" :bar-min-height="0" />
      <VisGroupedBar :x="x" :y="planY" :color="planColor" :group-padding="0.42" :rounded-corners="3" :bar-min-height="0" />
      <VisXYLabels :x="x" :y="(d: Row) => d.top + max * 0.08" :label="(d: Row) => d.label" background-color="transparent" color="var(--color-base-content)" :label-font-size="11" />
      <VisAxis type="x" :tick-format="(v: number | Date) => dayName(Number(v))" :tick-values="rows.map(r => r.i)" :grid-line="false" :tick-line="false" />
    </VisXYContainer>
  </div>
</template>
