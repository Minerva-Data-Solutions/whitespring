<script setup lang="ts">
// The open value of planned projects, per currency and exact (finance permission only: the API sends it only then).
// Unknown amounts are counted apart («N sense import»), never as 0.
const props = defineProps<{ value: { totals: { currency: string, amount: string }[], withoutAmount: number }, inline?: boolean }>()
const { t, locale } = useI18n()
const text = computed(() => [
  ...props.value.totals.map(v => formatMoney(v.amount, v.currency, locale.value)),
  ...(!props.inline && props.value.withoutAmount ? [t('planned.withoutAmount', { n: props.value.withoutAmount }, props.value.withoutAmount)] : []),
].join(' · '))
</script>

<template>
  <span v-if="inline" class="num">{{ text }}</span>
  <p v-else class="text-meta relative"><span class="sr-only">{{ t('planned.value') }}: </span><span class="num">{{ text }}</span></p>
</template>
