<script setup lang="ts">
// The drawing of «L'equip avui» (v0.31.0), with Unovis: one row per person on a shared scale, the workday as a dashed
// frame and the planned hours inside it (rose when over); the numbers at the end («9/8 h»). Client-only, loaded as
// `LazyTodayTeamPlot`, subpath imports only. The words are in TodayTeam.
import VisXYContainer from '@unovis/vue/containers/xy-container'
import VisGroupedBar from '@unovis/vue/components/grouped-bar'
import VisAxis from '@unovis/vue/components/axis'
import VisXYLabels from '@unovis/vue/components/xy-labels'
import type { TeamPerson } from './TodayTeam.vue'
const props = defineProps<{ people: TeamPerson[], height: number }>()
const emit = defineEmits<{ ready: [] }>()
const { t } = useI18n()
onMounted(() => emit('ready'))
interface Row { i: number, planned: number, cap: number | null, over: boolean, end: number, label: string }
const rows = computed<Row[]>(() => props.people.map((p, i) => {
  const cap = p.state === 'off' ? null : p.workdayMinutes == null ? null : p.workdayMinutes / 60
  const planned = p.plannedMinutes / 60
  return { i, planned, cap, over: p.state === 'over', end: Math.max(planned, cap ?? 0), label: p.state === 'off' ? t('today.team.offShort') : cap != null ? `${hoursLabel(p.plannedMinutes)}/${hoursLabel(p.workdayMinutes!)} h` : `${hoursLabel(p.plannedMinutes)} h` }
}))
const max = computed(() => Math.max(1, ...rows.value.map(r => r.end)) * 1.3)
const x = (d: Row) => d.i
const capY = [(d: Row) => d.cap ?? undefined]
const planY = [(d: Row) => d.planned]
const capStyle = () => ({ fill: 'transparent', 'stroke-dasharray': '4 3' })
const planColor = (d: Row) => (d.over ? 'var(--tone-rose)' : 'var(--tone-sky)')
const name = (i: number) => props.people[i]?.name ?? ''
const duration = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : undefined
</script>

<template>
  <div class="chart-plot today-plot">
    <VisXYContainer :data="rows" :height="height" :x-domain="[0, max]" :y-domain="[-0.5, rows.length - 0.5]" :duration="duration" :margin="{ top: 0, bottom: 0, left: 0, right: 8 }" y-direction="south">
      <VisGroupedBar :x="x" :y="capY" color="transparent" :bar-style="capStyle" orientation="horizontal" :group-padding="0.25" :rounded-corners="3" :bar-min-height="0" />
      <VisGroupedBar :x="x" :y="planY" :color="planColor" orientation="horizontal" :group-padding="0.4" :rounded-corners="3" :bar-min-height="0" />
      <VisXYLabels :x="(d: Row) => d.end + max * 0.1" :y="x" :label="(d: Row) => d.label" background-color="transparent" color="var(--color-base-content)" :label-font-size="11" />
      <VisAxis type="y" :tick-format="(v: number | Date) => name(Number(v))" :tick-values="rows.map(r => r.i)" :grid-line="false" :tick-line="false" :domain-line="false" />
    </VisXYContainer>
  </div>
</template>
