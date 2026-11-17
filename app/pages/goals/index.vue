<script setup lang="ts">
// Goals (quick-list-goals 04–05): this week's or this month's goals with arrows to move through periods, a filter by
// company / personal, the ones to close from earlier periods, and «New goal». Everything comes from /api/v1/goals.
import type { GoalDraft } from '~/components/GoalFields.vue'
import type { GoalItem } from '~/components/GoalCard.vue'
const { t, locale } = useI18n()
useHead({ title: t('goals.title') })
const tz = useTz()
const toasts = useToasts()
const today = computed(() => todayInTz(tz.value))
const period = usePersistedRef<'week' | 'month'>('goals.period', 'week')
const scope = usePersistedRef<'' | 'company' | 'personal'>('goals.scope', '')
const route = useRoute()
const start = ref('')
const startOf = (p: 'week' | 'month', d: string) => (p === 'week' ? mondayOf(d) : `${d.slice(0, 7)}-01`)
// A link from Today's summary opens that period (?period=week&start=…).
if (route.query.period === 'week' || route.query.period === 'month') period.value = route.query.period
watch(period, p => (start.value = startOf(p, typeof route.query.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.start) && start.value === '' ? route.query.start : today.value)), { immediate: true })
function shift(dir: -1 | 1) {
  if (period.value === 'week') start.value = addDays(start.value, 7 * dir)
  else { const [y, m] = start.value.split('-').map(Number) as [number, number]; start.value = new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10) }
}
const isCurrent = computed(() => start.value === startOf(period.value, today.value))
const isPast = computed(() => start.value < startOf(period.value, today.value))
const label = computed(() => (period.value === 'week'
  ? formatDayRange(start.value, addDays(start.value, 6), locale.value)
  : new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${start.value}T00:00:00Z`))))
const { data, refresh, error } = await useFetch<GoalItem[]>('/api/v1/goals', { query: computed(() => ({ period: period.value, start: start.value, scope: scope.value || undefined })), default: () => [] })
const { data: pending, refresh: refreshPending } = await useFetch<GoalItem[]>('/api/v1/goals', { query: { state: 'to_close' }, default: () => [] })
const earlier = computed(() => pending.value.filter(g => g.startsOn !== start.value || g.period !== period.value))
async function reload() { await Promise.all([refresh(), refreshPending()]) }

const me = useMe()
const creating = ref(false)
const blank = (): GoalDraft => ({ scope: 'company', period: period.value, startsOn: start.value, title: '', description: '', measure: 'counter', target: '', ownerId: me.value?.id ?? '', repeats: false })
const draft = reactive<GoalDraft>(blank())
function openNew() { Object.assign(draft, blank()); creating.value = true }
async function create() {
  try {
    const g = await $fetch<{ id: string }>('/api/v1/goals' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: {
      scope: draft.scope, period: draft.period, startsOn: draft.startsOn, title: draft.title, description: draft.description || null, measure: draft.measure,
      target: draft.measure === 'counter' ? Number(draft.target) : null, ownerId: draft.scope === 'company' ? draft.ownerId || null : null, repeats: draft.repeats,
    } })
    creating.value = false
    toasts.success(t('goals.created'))
    await navigateTo(`/goals/${g.id}`)
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('goals.title')" :subtitle="t('goals.subtitle')">
      <template #actions><button type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="creating" aria-controls="new-goal" @click="creating ? (creating = false) : openNew()"><AppIcon name="plus" :size="16" />{{ t('goals.new') }}</button></template>
    </PageHeader>

    <form v-if="creating" id="new-goal" class="card bg-base-100" @submit.prevent="create">
      <div class="card-body gap-4">
        <h2 class="card-title">{{ t('goals.new') }}</h2>
        <GoalFields v-model="draft" :today="today" />
        <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="creating = false">{{ t('common.cancel') }}</button></div>
      </div>
    </form>

    <section v-if="earlier.length" class="flex flex-col gap-2" aria-labelledby="h-to-close">
      <h2 id="h-to-close" class="font-semibold">{{ t('goals.toCloseTitle') }} <span class="badge badge-sm badge-warning num">{{ earlier.length }}</span></h2>
      <p class="text-meta muted">{{ t('goals.toCloseHelp') }}</p>
      <div class="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3"><GoalCard v-for="g in earlier" :key="`${g.id}-${g.version}`" :goal="g" @changed="reload" /></div>
    </section>

    <div class="flex flex-wrap items-center gap-3">
      <div class="join" role="group" :aria-label="t('goals.period')">
        <button type="button" class="btn btn-sm join-item" :aria-pressed="period === 'week'" :class="{ 'btn-active': period === 'week' }" @click="period = 'week'">{{ t('goals.week') }}</button>
        <button type="button" class="btn btn-sm join-item" :aria-pressed="period === 'month'" :class="{ 'btn-active': period === 'month' }" @click="period = 'month'">{{ t('goals.month') }}</button>
      </div>
      <div class="flex flex-wrap items-center gap-1 min-w-0">
        <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t(period === 'week' ? 'goals.prevWeek' : 'goals.prevMonth')" @click="shift(-1)"><AppIcon name="left" :size="16" /></button>
        <h2 class="font-semibold text-center" aria-live="polite">{{ label }}</h2>
        <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t(period === 'week' ? 'goals.nextWeekArrow' : 'goals.nextMonthArrow')" @click="shift(1)"><AppIcon name="right" :size="16" /></button>
        <button v-if="!isCurrent" type="button" class="btn btn-ghost btn-sm" @click="start = startOf(period, today)">{{ t(period === 'week' ? 'goals.thisWeek' : 'goals.thisMonth') }}</button>
      </div>
      <label class="form-control ml-auto"><span class="sr-only">{{ t('goals.scope') }}</span>
        <select v-model="scope" class="select select-sm w-auto" :aria-label="t('goals.scope')"><option value="">{{ t('goals.allScopes') }}</option><option value="company">{{ t('goals.scopeCompany') }}</option><option value="personal">{{ t('goals.scopePersonal') }}</option></select>
      </label>
    </div>

    <PeriodSummary v-if="isPast" :key="`${period}-${start}`" :period="period" :start="start" />
    <LoadError v-if="error" @retry="refresh()" />
    <EmptyState v-else-if="!data.length" icon="check" :title="t('goals.emptyTitle')" :text="t('goals.emptyText')" />
    <div v-else class="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
      <GoalCard v-for="g in data" :key="`${g.id}-${g.version}`" :goal="g" @changed="reload" />
    </div>
  </div>
</template>
