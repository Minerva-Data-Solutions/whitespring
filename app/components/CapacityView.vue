<script setup lang="ts">
// Planificació → «Capacitat» (capacity 04): per person and week, the hours committed against the hours available, and
// a state in words. Opening a cell shows that person's week day by day. Every number comes from the API.
type State = 'unknown' | 'unavailable' | 'free' | 'full' | 'over'
interface Week { weekStart: string, availableSeconds: number | null, committedSeconds: number, blockSeconds: number, estimateSeconds: number, state: State, overSeconds: number }
interface Person { userId: string, name: string, noDue: number, noEstimate: number, weeks: Week[] }
interface Item { taskId?: string, taskTitle?: string, projectName?: string, seconds: number }
interface Day { date: string, scheduledSeconds: number | null, availableSeconds: number | null, holiday: string | null, absent: boolean, blocks: Item[], estimates: Item[] }

const { t, locale } = useI18n()
const { sheetLink } = useTaskSheet()
const weeks = usePersistedRef<4 | 6 | 8>('capacity.weeks', 6)
const { data, error, refresh } = await useFetch<{ weeks: string[], people: Person[] }>('/api/v1/capacity', { query: computed(() => ({ weeks: weeks.value })) })
const selected = ref<{ userId: string, name: string, week: string } | null>(null)
const detailHeading = ref<HTMLElement>()
const { data: detail, error: detailError, refresh: refreshDetail } = await useFetch<{ days: Day[] }>(() => `/api/v1/capacity/${selected.value?.userId ?? ''}`, {
  query: computed(() => ({ week: selected.value?.week })), immediate: false, watch: false,
})
async function open(p: Person, w: Week) {
  selected.value = { userId: p.userId, name: p.name, week: w.weekStart }
  await refreshDetail()
  await nextTick()
  detailHeading.value?.focus()
}
const weekLabel = (w: string) => t('capacity.view.weekOf', { date: new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${w}T00:00:00Z`)) })
const h = (s: number) => formatDuration(s)
const state = (w: Week) => w.state === 'over' ? t('capacity.view.state.over', { hours: h(w.overSeconds) }) : t(`capacity.view.state.${w.state}`)
const tone = (s: State) => ({ over: 'bg-[var(--tone-rose)]', full: 'bg-[var(--tone-sand)]', free: '', unavailable: 'opacity-70', unknown: 'opacity-70' })[s]
const dayLabel = (d: string) => formatLongDay(d, locale.value)
const itemName = (i: Item) => (i.taskTitle ? `${i.taskTitle} · ${i.projectName}` : t('capacity.view.otherWork'))
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <p class="text-sm flex-1 min-w-60">{{ t('capacity.view.help') }}</p>
      <label class="form-control"><span class="label text-xs">{{ t('capacity.view.weeks') }}</span>
        <select v-model.number="weeks" class="select select-sm"><option v-for="n in [4, 6, 8]" :key="n" :value="n">{{ t('capacity.view.nWeeks', { n }) }}</option></select>
      </label>
    </div>
    <div class="card bg-base-100">
      <LoadError v-if="error" @retry="refresh()" />
      <div v-else-if="data" class="overflow-x-auto" tabindex="0" role="region" :aria-label="t('capacity.view.title')">
        <table class="table table-sm">
          <caption class="sr-only">{{ t('capacity.view.title') }}</caption>
          <thead><tr><th scope="col">{{ t('planning.person') }}</th><th v-for="w in data.weeks" :key="w" scope="col" class="min-w-32">{{ weekLabel(w) }}</th></tr></thead>
          <tbody>
            <tr v-for="p in data.people" :key="p.userId">
              <th scope="row" class="min-w-36 align-top">
                <span class="block">{{ p.name }}</span>
                <span v-if="p.noDue || p.noEstimate" class="block text-meta muted font-normal">{{ [p.noDue ? t('capacity.view.noDue', { n: p.noDue }, p.noDue) : '', p.noEstimate ? t('capacity.view.noEstimate', { n: p.noEstimate }, p.noEstimate) : ''].filter(Boolean).join(' · ') }}</span>
              </th>
              <td v-for="w in p.weeks" :key="w.weekStart" class="align-top p-1">
                <!-- The name is the visible text with who and which week before it (a screen reader hears the same words). -->
                <button type="button" class="w-full text-left rounded-field border border-(--edge) px-2 py-1.5 hover:bg-base-200" :class="tone(w.state)" @click="open(p, w)">
                  <span class="sr-only">{{ p.name }}, {{ weekLabel(w.weekStart) }}: </span>
                  <span class="block text-xs font-bold">{{ state(w) }}</span>
                  <span class="block num text-xs">{{ h(w.committedSeconds) }} / {{ w.availableSeconds == null ? '—' : h(w.availableSeconds) }}</span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <section v-if="selected" class="card bg-base-100" aria-labelledby="capacity-week-title">
      <div class="card-body gap-3">
        <header class="flex flex-wrap items-start gap-2">
          <h2 id="capacity-week-title" ref="detailHeading" tabindex="-1" class="section-title flex-1">{{ selected.name }} · {{ weekLabel(selected.week) }}</h2>
          <button type="button" class="btn btn-ghost btn-sm" @click="selected = null">{{ t('monthClose.detail.close') }}</button>
        </header>
        <LoadError v-if="detailError" compact @retry="refreshDetail()" />
        <ul v-else-if="detail" class="rows">
          <li v-for="d in detail.days" :key="d.date" class="py-2 flex flex-col gap-1 text-sm">
            <span class="flex flex-wrap gap-x-3">
              <span class="font-semibold">{{ dayLabel(d.date) }}</span>
              <span class="muted">
                <template v-if="d.holiday">{{ t('capacity.view.holiday', { name: d.holiday }) }}</template>
                <template v-else-if="d.availableSeconds == null">{{ t('capacity.view.state.unknown') }}</template>
                <template v-else-if="d.absent && d.availableSeconds === 0">{{ t('capacity.view.state.unavailable') }}</template>
                <template v-else>{{ t('capacity.view.available', { hours: h(d.availableSeconds) }) }}<template v-if="d.absent"> · {{ t('capacity.view.absent') }}</template></template>
              </span>
            </span>
            <ul v-if="d.blocks.length || d.estimates.length" class="pl-4 list-disc">
              <li v-for="(i, k) in d.blocks" :key="`b${k}`">{{ t('capacity.view.block') }}: <NuxtLink v-if="i.taskId" :to="sheetLink(i.taskId)" class="link">{{ itemName(i) }}</NuxtLink><template v-else>{{ itemName(i) }}</template> · <span class="num">{{ h(i.seconds) }}</span></li>
              <li v-for="(i, k) in d.estimates" :key="`e${k}`">{{ t('capacity.view.estimate') }}: <NuxtLink v-if="i.taskId" :to="sheetLink(i.taskId)" class="link">{{ itemName(i) }}</NuxtLink><template v-else>{{ itemName(i) }}</template> · <span class="num">{{ h(i.seconds) }}</span></li>
            </ul>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
