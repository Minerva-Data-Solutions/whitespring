<script setup lang="ts">
// How a past week or month went, on the Goals page (quick-list-goals 08): the company summary and, apart, mine.
import type { Counts } from './PeriodCounts.vue'
interface Summary { goals: { id: string }[], counts: Counts, items: { done: number, missed: number, waiting: number } | null }
const props = defineProps<{ period: 'week' | 'month', start: string }>()
const { t } = useI18n()
const me = useMe()
const q = (scope: string) => computed(() => ({ period: props.period, start: props.start, scope }))
const { data: company, error } = useFetch<Summary>('/api/v1/goals/summary', { query: q('company') })
const { data: mine } = useFetch<Summary>('/api/v1/goals/summary', { query: q('personal'), immediate: me.value?.kind !== 'agent' })
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-period-summary">
    <div class="card-body gap-3">
      <h2 id="h-period-summary" class="card-title">{{ t(period === 'week' ? 'goals.summaryWeek' : 'goals.summaryMonth') }}</h2>
      <LoadError v-if="error" />
      <div v-else class="grid gap-4 sm:grid-cols-2">
        <div v-if="company">
          <h3 class="font-semibold">{{ t('goals.scopeCompany') }}</h3>
          <p class="text-sm"><PeriodCounts :counts="company.counts" :total="company.goals.length" /></p>
        </div>
        <div v-if="mine">
          <h3 class="font-semibold">{{ t('goals.summaryMine') }} <span class="text-meta muted font-normal">· {{ t('goals.summaryOnlyYou') }}</span></h3>
          <p class="text-sm"><PeriodCounts :counts="mine.counts" :total="mine.goals.length" /></p>
          <p v-if="mine.items" class="text-sm">{{ t('goals.summaryItems', { done: mine.items.done, missed: mine.items.missed }) }}<template v-if="mine.items.waiting"> · {{ t('goals.summaryWaiting', { n: mine.items.waiting }, mine.items.waiting) }}</template></p>
        </div>
      </div>
    </div>
  </section>
</template>
