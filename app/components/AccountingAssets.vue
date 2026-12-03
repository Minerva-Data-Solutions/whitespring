<script setup lang="ts">
// Accounting → Actius (accounting-assets OR-3): every asset, newest first, with «Carrega'n més» (the API's cursor).
// «Nou actiu» opens the form; the search (name, inventory or serial number) is always there and the rest of the filters
// (category, status, person, company, archived ones) sit behind «Filtres». Each row: inventory number and name, category
// and person, the status as text, the start of use and the net book value today with this month's quota. The footer
// adds up what is still owned among everything that matches (all pages) in each company's currency, as the server
// summed it, and says how many are left out because their value today is unknown — never counted as 0.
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
watch(query, () => { generation++ })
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
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-assets">
    <div class="card-body doc-list gap-4">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-assets" class="section-title">{{ t('accounting.tabs.assets') }}</h2>
        <NuxtLink to="/accounting/assets/new" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.assets.new') }}</NuxtLink>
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
                <div class="num font-semibold"><span class="sr-only">{{ t('accounting.assets.netBookValue') }}: </span>{{ value(i.netBookValue, i.currency) }}</div>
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
