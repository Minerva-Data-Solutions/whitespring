<script setup lang="ts">
// The «Done» history of my quick list (quick-list-goals 03, 07): newest first, grouped by the day each item was done
// (or was due, for a missed repetition), filterable by dates; an item can be reopened from here.
import type { Item } from '~/components/QuickItem.vue'
const { t, locale } = useI18n()
useHead({ title: t('quickList.historyTitle') })
const toasts = useToasts()
const from = ref('')
const to = ref('')
const { data, refresh, error } = await useFetch<Item[]>('/api/v1/quick-items', { query: computed(() => ({ status: 'done,missed', from: from.value || undefined, to: to.value || undefined })), default: () => [] })
const groups = computed(() => {
  const out: { day: string, items: Item[] }[] = []
  for (const it of data.value) {
    const last = out.at(-1)
    const day = it.doneOn ?? it.occurrenceOn ?? it.day!
    if (last?.day === day) last.items.push(it)
    else out.push({ day, items: [it] })
  }
  return out
})
async function reopen(it: Item) {
  try {
    await $fetch(`/api/v1/quick-items/${it.id}/undo` as string, { method: 'POST', body: { version: it.version } })
    toasts.success(t('quickList.reopened', { title: it.title }))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('quickList.historyTitle')" :subtitle="t('quickList.historyHelp')">
      <template #actions>
        <a href="/api/v1/exports/quick-list.csv" class="btn btn-ghost btn-sm gap-2" download><AppIcon name="download" :size="16" />CSV</a>
        <a href="/api/v1/exports/quick-list.json" class="btn btn-ghost btn-sm gap-2" download :aria-label="t('quickList.exportJson')"><AppIcon name="download" :size="16" />JSON</a>
        <NuxtLink to="/today" class="btn btn-sm gap-2"><AppIcon name="back" :size="16" />{{ t('quickList.backToday') }}</NuxtLink>
      </template>
    </PageHeader>
    <div class="flex flex-wrap gap-3 items-end">
      <label class="form-control"><span class="label">{{ t('nextStep.from') }}</span><input v-model="from" type="date" class="input input-sm"></label>
      <label class="form-control"><span class="label">{{ t('nextStep.to') }}</span><input v-model="to" type="date" class="input input-sm"></label>
    </div>
    <div class="card bg-base-100">
      <div class="card-body gap-4">
        <LoadError v-if="error" @retry="refresh()" />
        <p v-else-if="!groups.length" class="text-sm muted">{{ t('quickList.historyEmpty') }}</p>
        <section v-for="g in groups" v-else :key="g.day" :aria-labelledby="`done-${g.day}`">
          <h2 :id="`done-${g.day}`" class="font-semibold">{{ formatLongDay(g.day, locale) }}</h2>
          <ul class="rows">
            <li v-for="it in g.items" :key="it.id" class="flex items-center gap-3 py-2">
              <span class="flex-1 min-w-0 break-words" :class="it.status === 'done' ? 'line-through muted' : ''">{{ it.title }}</span>
              <span v-if="it.status === 'missed'" class="badge badge-sm">{{ t('quickList.missed') }}</span>
              <span v-if="it.client" class="text-meta muted max-sm:hidden">{{ it.client.name }}</span>
              <button type="button" class="btn btn-ghost btn-xs" :aria-label="`${t('quickList.undo')}: ${it.title}`" @click="reopen(it)">{{ t('quickList.undo') }}</button>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>
