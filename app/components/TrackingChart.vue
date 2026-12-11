<script setup lang="ts">
// The weekly accumulation of a project's hours (visual-redesign 03, OR-4): one line of cumulative hours against the
// Avís mark (80 %, dashed) and the budget (solid), with «Avui» and the due date. Own SVG, no chart library; the part of
// the line over the budget changes colour and the data are also a table («Mostra les dades»), so nothing is colour or
// picture only.
interface Week { weekStart: string, minutes: number, cumulativeMinutes: number }
const props = defineProps<{ weeks: Week[], budgetMinutes: number | null, warnMinutes: number | null, dueDate: string | null, today: string }>()
const { t } = useI18n()
const { day } = useFormat()
const uid = useId()

const W = 640
const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 12 }
const plotW = W - PAD.left - PAD.right
const plotH = H - PAD.top - PAD.bottom
const maxY = computed(() => Math.max(60, ...props.weeks.map(w => w.cumulativeMinutes), props.budgetMinutes ?? 0) * 1.08)
const lastDay = computed(() => (props.weeks.length ? addDaysUtc(props.weeks.at(-1)!.weekStart, 6) : props.today))
const firstDay = computed(() => props.weeks[0]?.weekStart ?? props.today)
const span = computed(() => Math.max(1, dayIndex(lastDay.value) - dayIndex(firstDay.value)))
function dayIndex(d: string) { return Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000) }
function addDaysUtc(d: string, n: number) { return new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10) }
const x = (d: string) => PAD.left + ((dayIndex(d) - dayIndex(firstDay.value)) / span.value) * plotW
const y = (m: number) => PAD.top + plotH - (m / maxY.value) * plotH
/** Each week's point sits at its last day (or today, for this week). */
const points = computed(() => props.weeks.map((w, i) => {
  const end = i === props.weeks.length - 1 ? props.today : addDaysUtc(w.weekStart, 6)
  return { x: x(end), y: y(w.cumulativeMinutes), w }
}))
const line = computed(() => points.value.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '))
const dueInside = computed(() => !!props.dueDate && props.dueDate >= firstDay.value && props.dueDate <= lastDay.value)
const summary = computed(() => {
  const used = props.weeks.at(-1)?.cumulativeMinutes ?? 0
  return props.budgetMinutes
    ? t('tracking.chart.summary', { weeks: props.weeks.length, used: formatMinutes(used), budget: formatMinutes(props.budgetMinutes) })
    : t('tracking.chart.summaryNoBudget', { weeks: props.weeks.length, used: formatMinutes(used) })
})
</script>

<template>
  <figure class="flex flex-col gap-2 min-w-0">
    <svg :viewBox="`0 0 ${W} ${H}`" class="w-full h-auto" role="img" :aria-label="summary">
      <defs>
        <clipPath :id="`over-${uid}`"><rect :x="0" :y="0" :width="W" :height="budgetMinutes ? y(budgetMinutes) : 0" /></clipPath>
      </defs>
      <line :x1="PAD.left" :x2="W - PAD.right" :y1="y(0)" :y2="y(0)" stroke="var(--edge)" />
      <template v-if="budgetMinutes && warnMinutes">
        <line :x1="PAD.left" :x2="W - PAD.right" :y1="y(warnMinutes)" :y2="y(warnMinutes)" stroke="currentColor" stroke-dasharray="5 4" opacity=".55" />
        <text :x="PAD.left + 4" :y="y(warnMinutes) - 4" class="text-[11px]" fill="currentColor" opacity=".8">{{ t('tracking.chart.warn', { h: formatMinutes(warnMinutes) }) }}</text>
        <line :x1="PAD.left" :x2="W - PAD.right" :y1="y(budgetMinutes)" :y2="y(budgetMinutes)" stroke="currentColor" stroke-width="1.5" />
        <text :x="PAD.left + 4" :y="y(budgetMinutes) - 4" class="text-[11px] font-semibold" fill="currentColor">{{ t('tracking.chart.budget', { h: formatMinutes(budgetMinutes) }) }}</text>
      </template>
      <template v-if="dueInside">
        <line :x1="x(dueDate!)" :x2="x(dueDate!)" :y1="PAD.top" :y2="y(0)" stroke="currentColor" stroke-dasharray="2 3" opacity=".6" />
        <text :x="x(dueDate!) - 4" :y="H - 6" text-anchor="end" class="text-[11px]" fill="currentColor">{{ t('tracking.chart.due') }}</text>
      </template>
      <line :x1="x(today)" :x2="x(today)" :y1="PAD.top" :y2="y(0)" stroke="var(--edge)" />
      <text :x="x(today)" :y="H - 6" text-anchor="end" class="text-[11px] font-semibold" fill="currentColor">{{ t('tracking.chart.today') }}</text>
      <polyline v-if="points.length > 1" :points="line" fill="none" stroke="var(--bar)" stroke-width="2.5" stroke-linejoin="round" />
      <polyline v-if="points.length > 1 && budgetMinutes" :points="line" fill="none" stroke="var(--late)" stroke-width="3" stroke-linejoin="round" :clip-path="`url(#over-${uid})`" />
      <circle v-for="p in points" :key="p.w.weekStart" :cx="p.x" :cy="p.y" r="3" :fill="budgetMinutes && p.w.cumulativeMinutes >= budgetMinutes ? 'var(--late)' : 'var(--bar)'" />
    </svg>
    <details class="text-sm">
      <summary class="cursor-pointer link link-hover inline-flex items-center min-h-6">{{ t('tracking.chart.data') }}</summary>
      <div class="overflow-x-auto mt-2">
        <table class="table table-sm">
          <thead><tr><th scope="col">{{ t('tracking.chart.week') }}</th><th scope="col" class="text-right">{{ t('tracking.chart.weekHours') }}</th><th scope="col" class="text-right">{{ t('tracking.chart.cumulative') }}</th></tr></thead>
          <tbody>
            <tr v-for="w in weeks" :key="w.weekStart"><td>{{ day(w.weekStart) }}</td><td class="text-right num">{{ formatMinutes(w.minutes) }}</td><td class="text-right num">{{ formatMinutes(w.cumulativeMinutes) }}</td></tr>
          </tbody>
        </table>
      </div>
    </details>
  </figure>
</template>
