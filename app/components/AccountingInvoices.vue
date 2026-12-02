<script setup lang="ts">
// Accounting → Factures (OR-3): every invoice, newest first, with «Carrega'n més» (the API's cursor). The list comes
// first: «Nova factura» reveals the creation form (it creates a draft and opens its editor), the search is always there
// and the rest of the filters sit behind «Filtres». Each row keeps the same places: document, states, dates, amount. Issued ones show their number; credit notes are marked (OR-4). Totals are the ones the server stored; an incomplete draft shows
// «Incompleta», never 0. Issued invoices carry the payment state the server derives (OR-6), filterable here.
// Under the client, what tells drafts of the same client apart: where it comes from and its first line (the server's
// summary); a draft without dates says when it was created (never as an issue date). The link's name carries both.
interface Named { id: string, name: string }
interface Item {
  id: string, kind: 'invoice' | 'credit_note', status: 'draft' | 'issued' | 'cancelled', number: string | null, legalEntity: Named, client: Named, currency: string,
  issueDate: string | null, operationDate: string | null, dueDate: string | null, total: string | null, netTotal: string, complete: boolean, createdAt: string
  pendingTotal: string | null, paymentStatus: 'unpaid' | 'partial' | 'paid' | null, overdue: boolean, firstLine: string | null, lineCount: number
  quote: { id: string, number: string | null, milestone: string | null } | null, monthClose: { id: string, month: string } | null, rectifies: { id: string, number: string | null } | null
}
const STATUSES = ['draft', 'issued', 'cancelled'] as const
const PAYMENT_FILTERS = ['unpaid', 'partial', 'paid', 'overdue'] as const
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const

const { t, locale } = useI18n()
const { money, day } = useFormat()
const summaryOf = useRowSummary()
/** Where it comes from, then its first line: «Del pressupost P-2026-0003 · fita «Inici» · Disseny web i 1 línia més». */
const summary = (i: Item) => summaryOf(i, [
  i.quote ? t('accounting.list.fromQuote', { number: i.quote.number ?? '' }) : '',
  i.quote?.milestone ? t('accounting.list.milestone', { label: i.quote.milestone }) : '',
  i.monthClose ? t('accounting.list.fromMonthClose', { month: formatMonth(i.monthClose.month, locale.value) }) : '',
  i.rectifies?.number ? t('accounting.list.rectifies', { number: i.rectifies.number }) : '',
])
const dated = (i: Item) => i.issueDate ?? i.operationDate
const dateText = (i: Item) => (dated(i) ? day(dated(i)) : t('accounting.list.created', { date: day(i.createdAt) }))
const linkName = (i: Item) => [i.number, i.client.name, summary(i), dated(i) ? '' : dateText(i)].filter(Boolean).join(' · ')

const filters = usePersistedRef('accounting.invoices', { clientId: '', legalEntityId: '', status: '', paymentStatus: '', from: '', to: '', q: '' })
const { entities, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, clientError, creating, create, activeFilters, clearFilters } = await useDocumentList<Item>('invoices', filters)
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
  <section class="card bg-base-100" aria-labelledby="h-invoices">
    <div class="card-body doc-list gap-4">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-invoices" class="section-title">{{ t('accounting.tabs.invoices') }}</h2>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="newOpen" aria-controls="new-invoice" @click="newOpen ? closeNew() : (newOpen = true)"><AppIcon name="plus" :size="16" />{{ t('accounting.invoices.new') }}</button>
        <p class="col-span-2 text-sm muted">{{ t('accounting.invoices.help') }}</p>
      </div>
      <NewDocumentForm
        v-if="newOpen" id="new-invoice" v-model:client-id="draft.clientId" v-model:legal-entity-id="draft.legalEntityId" :title="t('accounting.invoices.new')"
        :entities="activeEntities" :creating="creating" :client-error="clientError" :create="create" @close="closeNew"
      />

      <DocumentListFilters id="invoice-filters" v-model:q="filters.q" v-model:open="filtersOpen" :count="activeFilters" :placeholder="t('accounting.invoices.searchPlaceholder')" @clear="clearFilters()">
        <SearchPicker source="clients" v-model="filters.clientId" :label="t('common.client')" :any-label="t('accounting.invoices.anyClient')" :current="filteredClient" field-class="w-full sm:w-60" />
        <label v-if="entities.length > 1" class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.entity') }}</span>
          <select v-model="filters.legalEntityId" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
            <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <label class="form-control w-[calc(50%-0.375rem)] sm:w-40"><span class="label">{{ t('common.status') }}</span>
          <select v-model="filters.status" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyStatus') }}</option>
            <option v-for="s in STATUSES" :key="s" :value="s">{{ t(`accounting.invoices.status.${s}`) }}</option>
          </select>
        </label>
        <label class="form-control w-[calc(50%-0.375rem)] sm:w-44"><span class="label">{{ t('accounting.payments.filter') }}</span>
          <select v-model="filters.paymentStatus" class="select select-sm w-full">
            <option value="">{{ t('accounting.payments.anyPayment') }}</option>
            <option v-for="s in PAYMENT_FILTERS" :key="s" :value="s">{{ t(`accounting.payments.status.${s}`) }}</option>
          </select>
        </label>
        <fieldset class="form-control w-full sm:w-auto">
          <legend class="label mb-1.5">{{ t('accounting.filters.documentDate') }}</legend>
          <div class="flex items-center gap-2">
            <input v-model="filters.from" type="date" class="input input-sm flex-1 min-w-0 sm:w-40" :aria-label="t('common.from')" :max="filters.to || undefined">
            <span aria-hidden="true" class="muted">–</span>
            <input v-model="filters.to" type="date" class="input input-sm flex-1 min-w-0 sm:w-40" :aria-label="t('common.to')" :min="filters.from || undefined">
          </div>
        </fieldset>
      </DocumentListFilters>

      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <div v-else-if="!items.length" class="flex flex-wrap items-center gap-3 text-sm" role="status">
        <span class="muted">{{ Object.keys(query).length ? t('accounting.invoices.noMatch') : t('accounting.invoices.none') }}</span>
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
                <NuxtLink :to="`/accounting/invoices/${i.id}`" class="link link-hover font-semibold break-words" :aria-label="linkName(i)"><span v-if="i.number" class="num">{{ i.number }} · </span>{{ i.client.name }}</NuxtLink>
                <div class="text-meta muted break-words line-clamp-2">{{ summary(i) }}</div>
                <div v-if="entities.length > 1" class="text-meta muted">{{ i.legalEntity.name }}</div>
              </div>
              <div class="doc-row-state">
                <span class="badge badge-sm status-pill" :class="statusClass[i.status]">{{ t(`accounting.invoices.status.${i.status}`) }}</span>
                <span v-if="i.kind === 'credit_note'" class="badge badge-sm badge-outline">{{ t('accounting.invoices.creditNote') }}</span>
                <PaymentBadge :status="i.paymentStatus" :overdue="i.overdue" small />
              </div>
              <div class="doc-row-dates text-meta muted">
                <span>{{ dateText(i) }}</span>
                <span v-if="i.paymentStatus && i.dueDate">{{ t('accounting.payments.dueOn', { date: day(i.dueDate) }) }}</span>
              </div>
              <div class="doc-row-amount">
                <div class="num font-semibold">{{ i.complete ? money(i.total, i.currency) : t('accounting.invoices.incomplete') }}</div>
                <div v-if="!i.complete" class="text-meta muted num">{{ t('accounting.document.net') }}: {{ money(i.netTotal, i.currency) }}</div>
                <div v-else-if="i.paymentStatus && i.paymentStatus !== 'paid'" class="text-meta muted num">{{ t('accounting.payments.pending') }}: {{ money(i.pendingTotal, i.currency) }}</div>
              </div>
            </li>
          </ul>
        </div>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" :aria-busy="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </template>
    </div>
  </section>
</template>
