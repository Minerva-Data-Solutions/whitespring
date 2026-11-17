<script setup lang="ts">
// The goals that matter to me today, on Today (quick-list-goals 05): a compact strip under the timer, the ones to close
// first; folded to one line on a phone. Nothing when there are none. Loaded on its own, so a failure never hides Today.
import type { GoalItem } from './GoalCard.vue'
const { t } = useI18n()
const { data, refresh, error } = useFetch<GoalItem[]>('/api/v1/goals/active', { default: () => [] })
const toClose = computed(() => data.value.filter(g => g.state === 'to_close').length)
const wide = ref(true)
onMounted(() => { wide.value = window.matchMedia('(min-width: 640px)').matches })
</script>

<template>
  <details v-if="error || data.length" :open="wide" class="group" aria-labelledby="h-goals-strip">
    <summary class="flex items-center gap-3 cursor-pointer list-none">
      <h2 id="h-goals-strip" class="font-semibold mr-auto">
        <span class="inline-block transition-transform group-open:rotate-90" aria-hidden="true">▸</span>
        {{ t('goals.active') }} <span class="text-meta muted font-normal">· {{ t('goals.activeCount', { n: data.length }, data.length) }}<template v-if="toClose">, {{ t('goals.toCloseCount', { n: toClose }, toClose) }}</template></span>
      </h2>
      <NuxtLink to="/goals" class="btn btn-ghost btn-sm" @click.stop>{{ t('goals.all') }}</NuxtLink>
    </summary>
    <LoadError v-if="error" class="mt-2" @retry="refresh()" />
    <div v-else class="mt-2 grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
      <GoalCard v-for="g in data" :key="`${g.id}-${g.version}`" :goal="g" compact @changed="refresh()" />
    </div>
  </details>
</template>
