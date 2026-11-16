<script setup lang="ts">
// A due date the way people say it: "avui", "demà", "dv., 20 nov.". Past dates of open work are flagged with an icon
// and the word, never only with colour. Presentation only: the date itself is the API's.
const props = defineProps<{ date: string | null | undefined, closed?: boolean }>()
const { t, locale } = useI18n()
const tz = useTz()
const today = computed(() => todayInTz(tz.value))
const delta = computed(() => (props.date ? daysUntil(props.date, today.value) : null))
const late = computed(() => !props.closed && delta.value !== null && delta.value < 0)
const text = computed(() => {
  if (!props.date) return '—'
  if (delta.value === 0) return t('due.today')
  if (delta.value === 1) return t('due.tomorrow')
  if (delta.value === -1) return t('due.yesterday')
  return formatDay(props.date, locale.value, today.value)
})
</script>

<template>
  <time v-if="date" :datetime="date" class="inline-flex items-center gap-1.5 whitespace-nowrap num" :class="late ? 'font-bold text-[var(--late)]' : delta === 0 && !closed ? 'font-bold' : ''" :title="formatLongDay(date, locale)">
    <AppIcon v-if="late" name="warn" :size="14" /><span v-if="late" class="sr-only">{{ t('due.overdue') }}: </span>{{ text }}
  </time>
  <span v-else class="muted">—</span>
</template>
