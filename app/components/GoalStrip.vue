<script setup lang="ts">
// The goals that matter to me today, on Today (quick-list-goals 05; compact rows since ui-review v0.24.0): title,
// progress and the one-tap action, the ones to close first, with a direct way to them; folded on a phone. Nothing when
// there are none. Loaded on its own, so a failure never hides Today.
import type { GoalItem } from './GoalCard.vue'
const { t } = useI18n()
const { data, refresh, error } = useFetch<GoalItem[]>('/api/v1/goals/active', { default: () => [] })
const toClose = computed(() => data.value.filter(g => g.state === 'to_close').length)
// One to close goes straight to it; several, to the goals page where they are listed first.
const toCloseLink = computed(() => { const c = data.value.filter(g => g.state === 'to_close'); return c.length === 1 ? `/goals/${c[0]!.id}` : '/goals' })
const sorted = computed(() => [...data.value].sort((a, b) => Number(b.state === 'to_close') - Number(a.state === 'to_close')))
// Always open on a wide screen; on a phone folded until asked, following the breakpoint as it changes.
const wide = ref(true)
const unfolded = ref(false)
let mq: MediaQueryList | undefined
const onWidth = () => { wide.value = !!mq?.matches }
onMounted(() => { mq = window.matchMedia('(min-width: 640px)'); onWidth(); mq.addEventListener('change', onWidth) })
onBeforeUnmount(() => mq?.removeEventListener('change', onWidth))
const shown = computed(() => wide.value || unfolded.value)
</script>

<template>
  <section v-if="error || data.length" class="card bg-base-100" aria-labelledby="h-goals-strip">
    <div class="card-body gap-2">
      <!-- A phone: the fold button takes the first row, «to close» and «all» the second, together. -->
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="h-goals-strip" class="card-title mr-auto max-sm:basis-full">
          <button v-if="!wide" type="button" class="inline-flex items-center gap-2 min-h-9 cursor-pointer" :aria-expanded="unfolded" aria-controls="goals-strip-list" @click="unfolded = !unfolded">
            <span class="inline-block transition-transform text-base" :class="{ 'rotate-90': unfolded }" aria-hidden="true">▸</span>{{ t('goals.active') }} <span class="badge badge-sm num">{{ data.length }}</span>
          </button>
          <template v-else>{{ t('goals.active') }} <span class="badge badge-sm num">{{ data.length }}</span></template>
        </h2>
        <div class="flex items-center gap-2">
          <NuxtLink v-if="toClose" :to="toCloseLink" class="badge badge-warning min-h-9 px-3 link-hover num">{{ t('goals.toCloseCount', { n: toClose }, toClose) }}</NuxtLink>
          <NuxtLink to="/goals" class="btn btn-ghost btn-sm">{{ t('goals.all') }}</NuxtLink>
        </div>
      </div>
      <LoadError v-if="error" @retry="refresh()" />
      <ul v-else v-show="shown" id="goals-strip-list" class="rows">
        <GoalCard v-for="g in sorted" :key="g.id" :goal="g" row @changed="refresh()" />
      </ul>
    </div>
  </section>
</template>
