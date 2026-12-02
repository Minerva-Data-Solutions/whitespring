<script setup lang="ts">
// A goal's progress by its measure (quick-list-goals 04): «2 / 3», «1 de 2» or «Fet», with a bar; nothing to measure
// yet reads «sense mesura», never 0 %. The text carries the meaning; the bar only repeats it — on a light track, so its
// length reads — and a done / not done goal has no bar at all (ui-review v0.24.0).
export interface Progress { done: number, total: number }
const props = defineProps<{ measure: 'counter' | 'items' | 'binary', progress: Progress | null, compact?: boolean }>()
const { t } = useI18n()
const pct = computed(() => (props.progress && props.measure !== 'binary' ? Math.min(100, Math.round(props.progress.done / props.progress.total * 100)) : null))
const label = computed(() => {
  const p = props.progress
  if (!p) return t('goals.noMeasure')
  if (props.measure === 'binary') return p.done ? t('goals.doneLabel') : t('goals.notDone')
  return props.measure === 'counter' ? t('goals.countOf', { done: p.done, total: p.total }) : t('goals.itemsOf', { done: p.done, total: p.total })
})
</script>

<template>
  <div class="flex items-center gap-2" :class="compact ? 'text-meta' : 'text-sm'">
    <div v-if="pct !== null" class="h-2 flex-1 min-w-12 rounded-full bg-[var(--line)] overflow-hidden" aria-hidden="true">
      <div class="h-full bg-base-content" :style="{ width: `${pct}%` }" />
    </div>
    <span class="num font-semibold whitespace-nowrap" :class="{ muted: !progress }">{{ label }}</span>
  </div>
</template>
