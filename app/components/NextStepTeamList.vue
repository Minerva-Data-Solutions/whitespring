<script setup lang="ts">
// Every open next step of the team (clients-pipeline 04), overdue first, filterable by person and date range. Shown on
// demand (a view of Clients), so it fetches without suspending.
import type { NextStep } from './NextStepItem.vue'
const { t } = useI18n()
const who = usePersistedRef('nextSteps.who', '')
const from = ref('')
const to = ref('')
// A link from Today (`?who=me&to=…`) opens exactly my steps up to that date, over what was left here last time.
const route = useRoute()
const me = useMe()
useLinkFilters(() => {
  if (route.query.who === 'me' && me.value?.id) who.value = me.value.id
  if (typeof route.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.to)) to.value = route.query.to
})
const { data: people } = useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const { data: steps, refresh, error } = useFetch<NextStep[]>('/api/v1/next-steps', {
  query: computed(() => ({ assigneeId: who.value || undefined, from: from.value || undefined, to: to.value || undefined })), default: () => [],
})
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-team-steps">
    <div class="card-body gap-4">
      <h2 id="h-team-steps" class="card-title">{{ t('nextStep.team') }}</h2>
      <div class="flex flex-wrap gap-3 items-end">
        <label class="form-control"><span class="label">{{ t('nextStep.who') }}</span>
          <select v-model="who" class="select select-sm w-auto"><option value="">{{ t('common.all') }}</option><option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        </label>
        <label class="form-control"><span class="label">{{ t('nextStep.from') }}</span><input v-model="from" type="date" class="input input-sm"></label>
        <label class="form-control"><span class="label">{{ t('nextStep.to') }}</span><input v-model="to" type="date" class="input input-sm"></label>
      </div>
      <LoadError v-if="error" @retry="refresh()" />
      <p v-else-if="!steps.length" class="text-sm muted">{{ t('nextStep.noneOpen') }}</p>
      <ul v-else class="rows">
        <NextStepItem v-for="s in steps" :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client @changed="refresh()" />
      </ul>
    </div>
  </section>
</template>
