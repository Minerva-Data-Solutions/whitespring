<script setup lang="ts">
// Economia → «Tancament» (month close): pick a month and see, per client × issuing company × currency, what should be
// invoiced, its state and what stops closing it. Opening a row shows the group in detail below the table.
import type { GroupKey } from './MonthCloseGroup.vue'

interface Ref { id: string, name: string }
interface Row {
  key: GroupKey, client: Ref, legalEntity: Ref | null, currency: string, status: 'draft' | 'closed' | 'sent', id: string | null, total: string, complete: boolean, canClose: boolean
  blockers: { needsReview: number, timerRunning: number, unpriced: number, hiddenProjects: number }
}
interface MonthList { month: string, groups: Row[], withoutClient: { project: Ref, currency: string, billableSeconds: number, rebillableCosts: string }[] }

const { t, locale } = useI18n()
const { money } = useFormat()
const tz = useTz()
const route = useRoute()
const router = useRouter()
const detail = ref<{ focus: () => void } | null>(null)

const asked = typeof route.query.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(route.query.month) ? route.query.month : null
// By default the month that just ended: the one to close.
const month = ref(asked ?? addMonths(todayInTz(tz.value).slice(0, 7), -1))
watch(month, m => router.replace({ query: { ...route.query, month: m } }))
/** «octubre del 2026» inside a sentence; the heading capitalises it. */
const label = (m: string) => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`))
const heading = (m: string) => { const s = label(m); return s.charAt(0).toLocaleUpperCase(locale.value) + s.slice(1) }

const { data, refresh, error } = await useFetch<MonthList>('/api/v1/month-closes', { query: computed(() => ({ month: month.value })) })
const selected = ref<GroupKey | null>(null)
const keyOf = (k: GroupKey) => `${k.clientId}|${k.legalEntityId ?? ''}|${k.currency}`
watch(month, () => { selected.value = null })
function open(r: Row) {
  if (selected.value && keyOf(selected.value) === keyOf(r.key)) detail.value?.focus()
  else selected.value = r.key // the detail takes the focus once it has loaded
}
/** Closing the detail removes the button that had the focus: it goes back to the row's «Revisa». */
async function closeDetail() {
  const k = selected.value ? keyOf(selected.value) : ''
  selected.value = null
  await nextTick()
  document.querySelector<HTMLElement>(`[data-review="${CSS.escape(k)}"]`)?.focus()
}
function blocked(r: Row) {
  return (['needsReview', 'timerRunning', 'unpriced', 'hiddenProjects'] as const).filter(k => r.blockers[k]).map(k => t(`monthClose.blocked.${k}`, { n: r.blockers[k] }, r.blockers[k]))
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="btn btn-sm btn-ghost btn-circle" :aria-label="t('monthClose.previous')" @click="month = addMonths(month, -1)"><AppIcon name="left" :size="18" /></button>
      <h2 class="section-title min-w-44 text-center" aria-live="polite">{{ heading(month) }}</h2>
      <button type="button" class="btn btn-sm btn-ghost btn-circle" :aria-label="t('monthClose.next')" @click="month = addMonths(month, 1)"><AppIcon name="right" :size="18" /></button>
    </div>
    <p class="text-sm muted -mt-2">{{ t('monthClose.help') }}</p>

    <div class="card bg-base-100 overflow-x-auto">
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data?.groups.length" icon="money" :title="t('monthClose.emptyTitle')" :text="t('monthClose.emptyText')" />
      <table v-else class="table">
        <caption class="sr-only">{{ t('monthClose.tab') }} · {{ label(month) }}</caption>
        <thead><tr><th>{{ t('monthClose.client') }}</th><th>{{ t('monthClose.legalEntity') }}</th><th class="text-right">{{ t('monthClose.total') }}</th><th>{{ t('monthClose.state') }}</th><th><span class="sr-only">{{ t('monthClose.review') }}</span></th></tr></thead>
        <tbody>
          <tr v-for="r in data?.groups" :key="keyOf(r.key)" :class="{ 'bg-base-200': selected && keyOf(selected) === keyOf(r.key) }">
            <td class="font-semibold min-w-40">{{ r.client.name }}</td>
            <td>{{ r.legalEntity?.name ?? t('monthClose.noEntity') }} <span class="muted">· {{ r.currency }}</span></td>
            <td class="text-right num whitespace-nowrap font-semibold">{{ money(r.total, r.currency) }}<div v-if="!r.complete" class="muted text-meta font-normal font-sans">{{ t('monthClose.incomplete') }}</div></td>
            <td class="min-w-44">
              <span class="badge badge-sm" :class="{ 'badge-success': r.status === 'sent', 'badge-info': r.status === 'closed' }">{{ t(`monthClose.status.${r.status}`) }}</span>
              <div v-if="r.status === 'draft'" class="text-meta mt-0.5" :class="blocked(r).length ? '' : 'muted'">
                <template v-if="blocked(r).length"><AppIcon name="warn" :size="12" class="inline align-[-1px]" /> {{ blocked(r).join(' · ') }}</template>
                <template v-else>{{ r.canClose ? t('monthClose.ready') : t('monthClose.nothingYet') }}</template>
              </div>
            </td>
            <td class="text-right"><button type="button" class="btn btn-sm" :data-review="keyOf(r.key)" :aria-label="`${t('monthClose.review')}: ${r.client.name} · ${r.legalEntity?.name ?? t('monthClose.noEntity')} · ${r.currency}`" @click="open(r)">{{ t('monthClose.review') }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <MonthCloseGroup v-if="selected" :key="`${month}-${keyOf(selected)}`" ref="detail" :month="month" :month-label="label(month)" :group-key="selected" @changed="refresh()" @close="closeDetail" />

    <section v-if="data?.withoutClient.length" class="card bg-base-100" aria-labelledby="mc-without">
      <div class="card-body gap-2">
        <h2 id="mc-without" class="card-title">{{ t('monthClose.withoutClient') }}</h2>
        <p class="text-sm muted">{{ t('monthClose.withoutClientHelp') }}</p>
        <ul class="rows">
          <li v-for="w in data.withoutClient" :key="w.project.id" class="flex flex-wrap gap-x-4 py-1 text-sm">
            <NuxtLink :to="{ path: `/projects/${w.project.id}`, query: { tab: 'details' } }" class="link link-hover flex-1 min-w-40 font-semibold">{{ w.project.name }}</NuxtLink>
            <span class="num">{{ formatDuration(w.billableSeconds) }}</span>
            <span v-if="w.rebillableCosts !== '0.00'" class="num">{{ money(w.rebillableCosts, w.currency) }}</span>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>
