<script setup lang="ts">
// A period's goals in words (quick-list-goals 08): «2 assolits · 1 parcial · 1 per tancar», only what is not zero.
export interface Counts { achieved: number, partial: number, missed: number, dropped: number, toClose: number, open: number }
const props = defineProps<{ counts: Counts, total: number }>()
const { t } = useI18n()
const parts = computed(() => (['achieved', 'partial', 'missed', 'dropped', 'toClose', 'open'] as const).filter(k => props.counts[k]).map(k => t(`goals.summaryCount.${k}`, { n: props.counts[k] }, props.counts[k])))
</script>

<template>
  <span>{{ total ? parts.join(' · ') : t('goals.summaryNoGoals') }}</span>
</template>
