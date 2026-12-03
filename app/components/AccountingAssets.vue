<script setup lang="ts">
// Accounting → Actius (accounting-assets OR-3): every asset, newest first, with «Carrega'n més» (the API's cursor).
// «Nou actiu» opens the form; the search (name, inventory or serial number) is always there and the rest of the filters
// (category, status, person, company, archived ones) sit behind «Filtres». Each row: inventory number and name, category
// and person, the status as text, the start of use and the net book value today with this month's quota. The footer
// adds up what is still owned among everything that matches (all pages) in each company's currency, as the server
// summed it, and says how many are left out because their value today is unknown — never counted as 0.
// «Exporta» (OR-8) links to the register of a year and to the schedule of a range of months (CSV) of the filtered
// company (or the only one); with several companies and none filtered it asks to pick one. A range the server would
// refuse (backwards, or more than 120 months) is said in text instead of offering the link.
// On a phone its panel takes the header's width: anchored to the button, it would leave the screen on the left.
import { ASSET_STATUSES, type AssetStatus } from '~/utils/assets'

interface Named { id: string, name: string }
interface Item {
  id: string, inventoryNumber: string, name: string, status: AssetStatus, legalEntity: Named, currency: string, category: Named,
  assignedUser: Named | null, serialNumber: string | null, location: string | null, expense: { id: string, registerNumber: string | null } | null,
  acquiredOn: string, inServiceOn: string, cost: string, accumulated: string | null, netBookValue: string | null, currentMonthDepreciation: string,
  endMonth: string | null, disposedOn: string | null, archivedAt: string | null
}
interface Totals { currency: string, count: number, cost: string, accumulated: string, netBookValue: string, currentMonthDepreciation: string }
interface Page { items: Item[], nextCursor: string | null, summary: { totals: Totals[], unknownCount: number } }

const { t } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()

const blank = { legalEntityId: '', categoryId: '', status: '', assignedUserId: '', includeArchived: '', q: '' }
const filters = usePersistedRef('accounting.assets', { ...blank })
const filtersOpen = ref(false)
const activeFilters = computed(() => (['legalEntityId', 'categoryId', 'status', 'assignedUserId', 'includeArchived'] as const).filter(k => filters.value[k]).length)
function clearFilters(all = false) {
  filters.value = { ...blank, q: all ? '' : filters.value.q }
}
const query = computed(() => Object.fromEntries(Object.entries(filters.value).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v)))

const [entitiesReq, categoriesReq, pageReq] = await Promise.all([
  useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/legal-entities', { default: () => [] }),
  useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/asset-categories', { default: () => [] }),
  useFetch<Page>('/api/v1/assets', { query, default: () => ({ items: [], nextCursor: null, summary: { totals: [], unknownCount: 0 } }) }),
])
const entities = entitiesReq.data
const categories = categoriesReq.data
const { data: page, error, status, refresh } = pageReq

// «Carrega'n més»: each query (filters) is a generation; an answer for an older one is dropped, never appended.
const more = ref<Item[]>([])
const cursor = ref<string | null>(null)
let generation = 0
// A new query drops the pending page and its busy state (its `finally` no longer touches it).
watch(query, () => { generation++; loadingMore.value = false })
watch(page, (p) => { more.value = []; cursor.value = p.nextCursor }, { immediate: true })
const items = computed(() => [...page.value.items, ...more.value])
const loadingMore = ref(false)
async function loadMore() {
  if (!cursor.value) return
  const mine = generation
  loadingMore.value = true
  try {
    const next = await $fetch<Page>('/api/v1/assets' as string, { query: { ...query.value, cursor: cursor.value } })
    if (mine !== generation) return
    more.value.push(...next.items)
    cursor.value = next.nextCursor
  }
  catch (e) { if (mine === generation) toasts.error(e) }
  finally { if (mine === generation) loadingMore.value = false }
}
const filteredPerson = computed(() => (filters.value.assignedUserId ? items.value.find(i => i.assignedUser?.id === filters.value.assignedUserId)?.assignedUser ?? null : null))
const value = (v: string | null, currency: string) => (v == null ? t('accounting.assets.unknownValue') : money(v, currency))

// ---- exports: one company (the filtered one, or the only one); the year and months default to this year
const tz = useTz()
const thisYear = Number(todayInTz(tz.value).slice(0, 4))
const exportEntity = computed(() => filters.value.legalEntityId || (entities.value.length === 1 ? entities.value[0]!.id : ''))
const exportYear = ref(thisYear)
const exportFrom = ref(`${thisYear}-01`)
const exportTo = ref(`${thisYear}-12`)
const yearOk = computed(() => Number.isInteger(exportYear.value) && exportYear.value >= 2000 && exportYear.value <= 2100)
const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7))
const rangeOk = computed(() => {
  if (!/^\d{4}-\d{2}$/.test(exportFrom.value) || !/^\d{4}-\d{2}$/.test(exportTo.value)) return false
  const span = monthIndex(exportTo.value) - monthIndex(exportFrom.value)
  return span >= 0 && span < 120
})
const registerHref = computed(() => `/api/v1/assets/register?${new URLSearchParams({ legalEntityId: exportEntity.value, year: String(exportYear.value) })}`)
const scheduleHref = computed(() => `/api/v1/assets/schedule?${new URLSearchParams({ legalEntityId: exportEntity.value, from: exportFrom.value, to: exportTo.value })}`)
/** Esc closes «Exporta» and gives the focus back to its button. */
function closeExports(e: KeyboardEvent) {
  const menu = e.currentTarget as HTMLDetailsElement
  if (!menu.open) return
  menu.open = false
  menu.querySelector('summary')?.focus()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-assets">
    <div class="card-body doc-list gap-4">
      <div class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-assets" class="section-title">{{ t('accounting.tabs.assets') }}</h2>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <details class="sm:relative group" @keydown.esc="closeExports">
            <summary class="btn btn-sm gap-2 list-none [&::-webkit-details-marker]:hidden"><AppIcon name="download" :size="16" />{{ t('accounting.assets.exports.title') }}</summary>
            <div class="absolute inset-x-0 sm:inset-x-auto sm:right-0 z-20 mt-1 sm:w-80 max-w-[calc(100vw-2rem)] max-sm:max-h-[calc(100dvh-14rem)] max-sm:overflow-y-auto rounded-box border-[1.5px] border-base-content bg-base-100 raised p-3 flex flex-col gap-3">
              <template v-if="exportEntity">
                <p class="text-meta muted">{{ t('accounting.assets.exports.scope') }}</p>
                <fieldset class="flex flex-col gap-2">
                  <legend class="text-sm font-semibold">{{ t('accounting.assets.exports.register') }}</legend>
                  <label class="form-control w-32"><span class="label">{{ t('accounting.assets.exports.year') }}</span>
                    <input v-model.number="exportYear" type="number" min="2000" max="2100" step="1" class="input input-sm w-full" :aria-invalid="yearOk ? undefined : 'true'">
                  </label>
                  <a v-if="yearOk" :href="registerHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.assets.exports.registerLink', { year: exportYear }) }}</a>
                  <p v-else class="text-sm" role="status">{{ t('accounting.assets.exports.yearInvalid') }}</p>
                  <p class="text-meta muted">{{ t('accounting.assets.exports.registerHelp') }}</p>
                </fieldset>
                <fieldset class="flex flex-col gap-2 border-t border-[var(--line)] pt-3">
                  <legend class="text-sm font-semibold">{{ t('accounting.assets.exports.schedule') }}</legend>
                  <div class="flex flex-wrap gap-2">
                    <label class="form-control w-36"><span class="label">{{ t('accounting.assets.exports.from') }}</span><input v-model="exportFrom" type="month" class="input input-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'"></label>
                    <label class="form-control w-36"><span class="label">{{ t('accounting.assets.exports.to') }}</span><input v-model="exportTo" type="month" class="input input-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'"></label>
                  </div>
                  <a v-if="rangeOk" :href="scheduleHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.assets.exports.scheduleLink') }}</a>
                  <p v-else class="text-sm" role="status">{{ t('errors.invalid_month_range') }}</p>
                </fieldset>
              </template>
              <p v-else class="text-sm">{{ t('accounting.assets.exports.pickEntity') }}</p>
            </div>
          </details>
          <NuxtLink to="/accounting/assets/new" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.assets.new') }}</NuxtLink>
        </div>
        <p class="col-span-2 text-sm muted">{{ t('accounting.assets.help') }}</p>
      </div>

      <DocumentListFilters id="asset-filters" v-model:q="filters.q" v-model:open="filtersOpen" :count="activeFilters" :placeholder="t('accounting.assets.searchPlaceholder')" @clear="clearFilters()">
        <label class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.assets.category') }}</span>
          <select v-model="filters.categoryId" class="select select-sm w-full">
            <option value="">{{ t('accounting.assets.anyCategory') }}</option>
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.assets.status') }}</span>
          <select v-model="filters.status" class="select select-sm w-full">
            <option value="">{{ t('accounting.assets.anyStatus') }}</option>
            <option v-for="s in ASSET_STATUSES" :key="s" :value="s">{{ t(`accounting.assets.statuses.${s}`) }}</option>
          </select>
        </label>
        <SearchPicker source="people" v-model="filters.assignedUserId" :label="t('accounting.assets.person')" :any-label="t('accounting.assets.anyPerson')" :current="filteredPerson" field-class="w-full sm:w-60" />
        <label v-if="entities.length > 1" class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.entity') }}</span>
          <select v-model="filters.legalEntityId" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
            <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <div class="flex flex-wrap gap-x-4 gap-y-2 w-full">
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.includeArchived" type="checkbox" true-value="true" false-value="" class="checkbox checkbox-sm">{{ t('accounting.assets.includeArchived') }}</label>
        </div>
      </DocumentListFilters>

      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <div v-else-if="!items.length" class="flex flex-wrap items-center gap-3 text-sm" role="status">
        <span class="muted">{{ Object.keys(query).length ? t('accounting.assets.noMatch') : t('accounting.assets.none') }}</span>
        <button v-if="Object.keys(query).length" type="button" class="btn btn-sm" @click="clearFilters(true)">{{ t('accounting.filters.clear') }}</button>
      </div>
      <template v-else>
        <div>
          <div class="doc-row doc-row-head" aria-hidden="true">
            <span>{{ t('accounting.assets.list.asset') }}</span><span>{{ t('accounting.list.state') }}</span><span>{{ t('accounting.assets.list.start') }}</span><span class="text-right">{{ t('accounting.assets.list.value') }}</span>
          </div>
          <ul class="rows">
            <li v-for="i in items" :key="i.id" class="doc-row">
              <div class="doc-row-id">
                <NuxtLink :to="`/accounting/assets/${i.id}`" class="link link-hover font-semibold break-words"><span class="num">{{ i.inventoryNumber }} · </span>{{ i.name }}</NuxtLink>
                <div class="text-meta muted break-words line-clamp-2">{{ [i.category.name, i.assignedUser?.name, i.serialNumber].filter(Boolean).join(' · ') }}</div>
                <div v-if="entities.length > 1" class="text-meta muted">{{ i.legalEntity.name }}</div>
              </div>
              <div class="doc-row-state"><AssetStatusBadge :status="i.status" small /></div>
              <div class="doc-row-dates text-meta muted"><span>{{ t('accounting.assets.list.since', { date: day(i.inServiceOn) }) }}</span><span v-if="i.disposedOn">{{ t('accounting.assets.list.disposedOn', { date: day(i.disposedOn) }) }}</span></div>
              <div class="doc-row-amount">
                <div class="num font-semibold"><span class="block text-meta muted font-normal @min-[52rem]:sr-only">{{ t('accounting.assets.netBookValue') }}<span class="sr-only">:</span></span>{{ value(i.netBookValue, i.currency) }}</div>
                <div v-if="i.currentMonthDepreciation !== '0.00'" class="text-meta muted num">{{ t('accounting.assets.list.quota', { amount: money(i.currentMonthDepreciation, i.currency) }) }}</div>
                <div v-else class="text-meta muted num">{{ t('accounting.assets.list.cost', { amount: money(i.cost, i.currency) }) }}</div>
              </div>
            </li>
          </ul>
        </div>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" :aria-busy="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </template>

      <section v-if="page.summary.totals.length || page.summary.unknownCount" class="border-t border-[var(--line)] pt-3 flex flex-col gap-2" aria-labelledby="h-asset-sum">
        <h3 id="h-asset-sum" class="text-sm font-semibold">{{ t('accounting.assets.summary.title') }}</h3>
        <dl v-for="s in page.summary.totals" :key="s.currency" class="grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-1 text-sm">
          <div><dt class="text-meta muted">{{ t('accounting.assets.summary.count') }}</dt><dd class="num">{{ s.count }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.assets.cost') }}</dt><dd class="num">{{ money(s.cost, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.assets.accumulated') }}</dt><dd class="num">{{ money(s.accumulated, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.assets.netBookValue') }}</dt><dd class="num font-semibold">{{ money(s.netBookValue, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.assets.thisMonth') }}</dt><dd class="num">{{ money(s.currentMonthDepreciation, s.currency) }}</dd></div>
        </dl>
        <p v-if="page.summary.unknownCount" class="text-sm"><AppIcon name="warn" :size="16" class="inline align-text-bottom" /> {{ t('accounting.assets.summary.unknown', { n: page.summary.unknownCount }, page.summary.unknownCount) }}</p>
      </section>
    </div>
  </section>
</template>
