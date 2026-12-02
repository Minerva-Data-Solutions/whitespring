<script setup lang="ts">
// Accounting → Pressupostos (OR-8): every quote, newest first, with «Carrega'n més» (the API's cursor). The list comes
// first: «Nou pressupost» reveals the creation form (it creates a draft and opens its editor), the search is always
// there and the rest of the filters sit behind «Filtres». Each row keeps the same places: document, states, dates, amount. The state («Caducat» included) and the totals come from the
// server; an incomplete draft shows «Incomplet», never 0. Under the client, the planned project and the first line (the
// server's summary) tell drafts of the same client apart; one without a date says when it was created (not as its date).
import type { QuoteStatus } from '~/utils/documents'

interface Named { id: string, name: string }
interface Item {
  id: string, status: QuoteStatus, expired: boolean, number: string | null, revision: number, legalEntity: Named, client: Named, plannedProject: Named | null,
  currency: string, issueDate: string | null, validUntil: string | null, total: string | null, netTotal: string, complete: boolean, createdAt: string
  firstLine: string | null, lineCount: number
}
const FILTERS = ['draft', 'sent', 'expired', 'accepted', 'rejected'] as const

const { t } = useI18n()
const { money, day } = useFormat()
const summaryOf = useRowSummary()
const summary = (i: Item) => summaryOf(i, [i.plannedProject?.name ?? ''])
const dateText = (i: Item) => (i.issueDate ? day(i.issueDate) : t('accounting.list.created', { date: day(i.createdAt) }))
const linkName = (i: Item) => [i.number ? `${i.number}${i.revision > 1 ? ` · v${i.revision}` : ''}` : '', i.client.name, summary(i), i.issueDate ? '' : dateText(i)].filter(Boolean).join(' · ')

const filters = usePersistedRef('accounting.quotes', { clientId: '', legalEntityId: '', status: '', q: '' })
const { entities, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, clientError, creating, create, activeFilters, clearFilters } = await useDocumentList<Item>('quotes', filters)
const filtersOpen = ref(false)
// The client of the filter keeps its name in the field: the rows of a filtered list all carry it.
const filteredClient = computed(() => (filters.value.clientId ? items.value.find(i => i.client.id === filters.value.clientId)?.client ?? null : null))

const newOpen = ref(false)
const newButton = ref<HTMLButtonElement>()
function closeNew() {
  newOpen.value = false
  void nextTick(() => newButton.value?.focus())
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-quotes">
    <div class="card-body doc-list gap-4">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-quotes" class="section-title">{{ t('accounting.tabs.quotes') }}</h2>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="newOpen" aria-controls="new-quote" @click="newOpen ? closeNew() : (newOpen = true)"><AppIcon name="plus" :size="16" />{{ t('accounting.quotes.new') }}</button>
        <p class="col-span-2 text-sm muted">{{ t('accounting.quotes.help') }}</p>
      </div>
      <NewDocumentForm
        v-if="newOpen" id="new-quote" v-model:client-id="draft.clientId" v-model:legal-entity-id="draft.legalEntityId" :title="t('accounting.quotes.new')" :help="t('accounting.quotes.newHelp')"
        :entities="activeEntities" :creating="creating" :client-error="clientError" :create="create" @close="closeNew"
      />

      <DocumentListFilters id="quote-filters" v-model:q="filters.q" v-model:open="filtersOpen" :count="activeFilters" :placeholder="t('accounting.quotes.searchPlaceholder')" @clear="clearFilters()">
        <SearchPicker source="clients" v-model="filters.clientId" :label="t('common.client')" :any-label="t('accounting.invoices.anyClient')" :current="filteredClient" field-class="w-full sm:w-60" />
        <label v-if="entities.length > 1" class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.entity') }}</span>
          <select v-model="filters.legalEntityId" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
            <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <label class="form-control w-full sm:w-44"><span class="label">{{ t('common.status') }}</span>
          <select v-model="filters.status" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyStatus') }}</option>
            <option v-for="s in FILTERS" :key="s" :value="s">{{ t(`accounting.quotes.status.${s}`) }}</option>
          </select>
        </label>
      </DocumentListFilters>

      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <div v-else-if="!items.length" class="flex flex-wrap items-center gap-3 text-sm" role="status">
        <span class="muted">{{ Object.keys(query).length ? t('accounting.quotes.noMatch') : t('accounting.quotes.none') }}</span>
        <button v-if="Object.keys(query).length" type="button" class="btn btn-sm" @click="clearFilters(true)">{{ t('accounting.filters.clear') }}</button>
      </div>
      <template v-else>
        <div>
          <div class="doc-row doc-row-head" aria-hidden="true">
            <span>{{ t('accounting.list.document') }}</span><span>{{ t('accounting.list.state') }}</span><span>{{ t('accounting.list.dates') }}</span><span class="text-right">{{ t('accounting.list.amount') }}</span>
          </div>
          <ul class="rows">
            <li v-for="i in items" :key="i.id" class="doc-row">
              <div class="doc-row-id">
                <NuxtLink :to="`/accounting/quotes/${i.id}`" class="link link-hover font-semibold break-words" :aria-label="linkName(i)"><span v-if="i.number" class="num">{{ i.number }}<template v-if="i.revision > 1"> · v{{ i.revision }}</template> · </span>{{ i.client.name }}</NuxtLink>
                <div class="text-meta muted break-words line-clamp-2">{{ summary(i) }}</div>
                <div v-if="entities.length > 1" class="text-meta muted">{{ i.legalEntity.name }}</div>
              </div>
              <div class="doc-row-state"><QuoteStatusBadge :status="i.status" :expired="i.expired" small /></div>
              <div class="doc-row-dates text-meta muted">
                <span>{{ dateText(i) }}</span>
                <span v-if="i.validUntil">{{ t('accounting.quotes.validUntilLine', { date: day(i.validUntil) }) }}</span>
              </div>
              <div class="doc-row-amount">
                <div class="num font-semibold">{{ i.complete ? money(i.total, i.currency) : t('accounting.quotes.incomplete') }}</div>
                <div class="text-meta muted num">{{ t('accounting.document.net') }}: {{ money(i.netTotal, i.currency) }}</div>
              </div>
            </li>
          </ul>
        </div>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" :aria-busy="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </template>
    </div>
  </section>
</template>
