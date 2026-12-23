<script setup lang="ts">
// «L'equip avui» on Today (v0.31.0, admin): each person's planned hours against their workday on one shared scale
// (Unovis, in the browser only), and in words who is over, who has time unplanned and who is not available. Folded on a
// phone. Loaded on its own: a failure never hides Today.
export interface TeamPerson { userId: string, name: string, plannedMinutes: number, workdayMinutes: number | null, absent: boolean, holiday: boolean, state: 'off' | 'unknown' | 'over' | 'free' | 'ok' }
defineProps<{ today: string }>()
const { t } = useI18n()
const { data, error, refresh } = useRead<{ date: string, people: TeamPerson[], overloaded: number }>('/api/v1/today/team', { key: 'today-team' })
const open = ref(true)
onMounted(() => { if (!window.matchMedia('(min-width: 640px)').matches) open.value = false })
const notes = computed(() => (data.value?.people ?? []).filter(p => p.state !== 'ok').map(p => ({ id: p.userId, state: p.state, text: line(p) })))
function line(p: TeamPerson) {
  if (p.state === 'off') return t('today.team.off', { name: p.name })
  if (p.state === 'unknown') return t('today.team.unknown', { name: p.name, h: hoursLabel(p.plannedMinutes) })
  if (p.state === 'over') return t('today.team.over', { name: p.name, x: hoursLabel(p.plannedMinutes - p.workdayMinutes!) })
  if (p.state === 'free') return t('today.team.free', { name: p.name, x: hoursLabel(p.workdayMinutes! - p.plannedMinutes) })
  return t('today.team.ok', { name: p.name })
}
const full = (p: TeamPerson) => (p.workdayMinutes != null && p.state !== 'off' ? `${t('today.team.of', { name: p.name, h: hoursLabel(p.plannedMinutes), w: hoursLabel(p.workdayMinutes) })} ${line(p)}` : line(p))
const glyph = { off: '—', unknown: '?', over: '⚠', free: '○', ok: '✓' } as const
const ready = ref(false)
const painted = useAfterPaint()
const height = computed(() => Math.max(60, (data.value?.people.length ?? 1) * 30 + 24))
</script>

<template>
  <details class="card today-card today-fold" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary class="flex items-center justify-between gap-2 min-h-8 cursor-pointer list-none">
      <h2 id="h-team" class="font-bold">{{ t('today.team.title') }} <span v-if="data?.overloaded" class="text-xs font-normal">· {{ t('today.team.overloaded', { n: data.overloaded }, data.overloaded) }}</span></h2>
      <span class="badge badge-outline badge-sm" aria-hidden="true">{{ open ? t('today.team.hide') : t('today.team.show') }}</span>
    </summary>
    <LoadError v-if="error" compact class="mt-2" @retry="refresh()" />
    <template v-else-if="data">
      <p v-if="!data.people.length" class="text-sm muted mt-2">{{ t('today.team.none') }}</p>
      <template v-else>
        <div class="relative mt-2" :style="{ height: `${height}px` }" aria-hidden="true">
          <div v-if="!ready" class="today-chart-ph absolute inset-0" />
          <LazyTodayTeamPlot v-if="open && painted" :people="data.people" :height="height" class="absolute inset-0" @ready="ready = true" />
        </div>
        <p v-if="notes.length" class="text-xs mt-2 flex flex-wrap gap-x-3 gap-y-1" aria-hidden="true">
          <span v-for="n in notes" :key="n.id" :class="{ 'font-semibold': n.state === 'over' }">{{ glyph[n.state] }} {{ n.text }}</span>
        </p>
        <ul class="sr-only"><li v-for="p in data.people" :key="p.userId">{{ full(p) }}</li></ul>
        <p class="text-xs muted mt-2">{{ t('today.team.scale') }} <NuxtLink to="/planning?view=capacity" class="link">{{ t('today.team.capacity') }}</NuxtLink></p>
      </template>
    </template>
  </details>
</template>
