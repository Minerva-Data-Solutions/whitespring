<script setup lang="ts">
// «Els meus propers passos amb clients» on Avui (visual-redesign 02, OR-8): the late and today's steps fixed at the
// top, the coming days (up to 14) in their own zone, as the tasks column beside it. From GET /today (`stepDays`).
import type { NextStep } from '~/components/NextStepItem.vue'
/** `total` / `aheadTotal`: how many there are in all (`steps` is the server's sample, at most 50 per group). */
const props = defineProps<{ steps: NextStep[], today: string, people: { id: string, name: string }[], total: number, aheadTotal: number, lateTotal: number }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const late = computed(() => props.steps.filter(s => s.dueDate < props.today))
const now = computed(() => props.steps.filter(s => s.dueDate === props.today))
const ahead = computed(() => {
  const by = new Map<string, NextStep[]>()
  for (const s of props.steps) if (s.dueDate > props.today) by.set(s.dueDate, [...(by.get(s.dueDate) ?? []), s])
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({ date, items }))
})
</script>

<template>
  <section class="card today-card" aria-labelledby="h-steps">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="h-steps" class="font-bold">{{ t('nextStep.mine') }} <span v-if="total" class="num font-normal text-sm">· {{ total }}</span></h2>
      <NuxtLink :to="{ path: '/clients', query: { view: 'steps', who: 'me' } }" class="link text-xs">{{ t('today.stepsAll') }}</NuxtLink>
    </div>
    <p v-if="!steps.length" class="muted text-sm mt-2">{{ t('nextStep.noneMine') }}</p>
    <template v-for="g in [{ key: 'late', items: late, n: Math.max(late.length, lateTotal) }, { key: 'today', items: now, n: Math.max(now.length, total - lateTotal - aheadTotal) }]" :key="g.key">
      <div v-if="g.items.length" class="mt-2">
        <h3 class="text-sm font-bold inline-flex items-center gap-1.5" :class="g.key === 'late' ? 'text-[var(--late)]' : ''">
          <AppIcon v-if="g.key === 'late'" name="warn" :size="14" />{{ t(`today.ahead.steps_${g.key}`) }} <span class="num font-normal muted">· {{ g.n }}</span>
        </h3>
        <ul class="rows mt-1">
          <NextStepItem v-for="s in g.items" :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client mine @changed="emit('changed')" />
        </ul>
      </div>
    </template>
    <TodayAhead :days="ahead" :today="today" noun="steps" :all-to="{ path: '/clients', query: { view: 'steps', who: 'me' } }" :unloaded="Math.max(0, aheadTotal - ahead.reduce((n, d) => n + d.items.length, 0))">
      <template #item="{ item: s }">
        <ul class="rows"><NextStepItem :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client mine @changed="emit('changed')" /></ul>
      </template>
    </TodayAhead>
  </section>
</template>
