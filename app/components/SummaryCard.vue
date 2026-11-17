<script setup lang="ts">
// On Today, the Monday after a week and the 1st after a month (quick-list-goals 08): how that period went, company and
// mine apart, until closed (remembered per person and period). Nothing when there is nothing to show.
import type { Counts } from './PeriodCounts.vue'
interface Due { period: 'week' | 'month', startsOn: string, endsOn: string, company: { counts: Counts, goals: number }, personal: { counts: Counts, goals: number, items: { done: number, missed: number, waiting: number } } | null }
const { t, locale } = useI18n()
const toasts = useToasts()
const { data, refresh } = useFetch<Due[]>('/api/v1/goals/summary/due', { default: () => [] })
const label = (s: Due) => (s.period === 'week' ? t('goals.summaryLastWeek', { range: formatDayRange(s.startsOn, s.endsOn, locale.value) }) : t('goals.summaryLastMonth', { month: new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${s.startsOn}T00:00:00Z`)) }))
async function dismiss(s: Due) {
  try {
    await $fetch('/api/v1/goals/summary/dismiss' as string, { method: 'POST', body: { period: s.period, start: s.startsOn } })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section v-for="s in data" :key="`${s.period}-${s.startsOn}`" class="card bg-base-100 border border-base-300" :aria-labelledby="`h-sum-${s.period}`">
    <div class="card-body gap-2 py-4">
      <div class="flex flex-wrap items-center gap-2">
        <h2 :id="`h-sum-${s.period}`" class="font-semibold mr-auto">{{ label(s) }}</h2>
        <NuxtLink :to="{ path: '/goals', query: { period: s.period, start: s.startsOn } }" class="btn btn-ghost btn-sm">{{ t('goals.summaryOpen') }}</NuxtLink>
        <button type="button" class="btn btn-ghost btn-sm" :aria-label="t('goals.summaryClose', { what: label(s) })" @click="dismiss(s)"><AppIcon name="close" :size="16" /></button>
      </div>
      <div class="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-sm">
        <p><span class="font-semibold">{{ t('goals.scopeCompany') }}:</span> <PeriodCounts :counts="s.company.counts" :total="s.company.goals" /></p>
        <p v-if="s.personal"><span class="font-semibold">{{ t('goals.summaryMine') }}:</span> {{ t('goals.summaryItems', { done: s.personal.items.done, missed: s.personal.items.missed }) }}<template v-if="s.personal.goals"> · <PeriodCounts :counts="s.personal.counts" :total="s.personal.goals" /></template></p>
      </div>
    </div>
  </section>
</template>
