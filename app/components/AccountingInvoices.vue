<script setup lang="ts">
// Accounting → Factures (OR-3): every invoice, newest first, with «Carrega'n més» (the API's cursor). The list comes
// first: «Nova factura» reveals the creation form (it creates a draft and opens its editor), the search is always there
// and the rest of the filters sit behind «Filtres». Each row keeps the same places: document, states, dates, amount. Issued ones show their number; credit notes are marked (OR-4). Totals are the ones the server stored; an incomplete draft shows
// «Incompleta», never 0. Issued invoices carry the payment state the server derives (OR-6), filterable here.
// Under the client, what tells drafts of the same client apart: where it comes from and its first line (the server's
// summary); a draft without dates says when it was created (never as an issue date). The link's name carries both.
// «Exporta» (treasury OR-6) links to the register of issued invoices and to the register of payments (CSV) of the
// filtered company (or the only one) for a period: this quarter by default, or last quarter, this year, last year or any
// range of at most 366 days (the server checks it too). On a phone its panel takes the header's width.
// The accounting home (treasury OR-5b) links here with filters in the address (`paymentStatus`, `legalEntityId`, `from`,
// `to`, `clientId`; «Pendents» = `unpaid,partial`) and with `new=1` for «Nova factura».
import { dayPeriod, type DayPreset } from '~/utils/periods'

interface Named { id: string, name: string }
interface Item {
  id: string, kind: 'invoice' | 'credit_note', status: 'draft' | 'issued' | 'cancelled', number: string | null, legalEntity: Named, client: Named, currency: string,
  issueDate: string | null, operationDate: string | null, dueDate: string | null, total: string | null, netTotal: string, complete: boolean, createdAt: string
  pendingTotal: string | null, paymentStatus: 'unpaid' | 'partial' | 'paid' | null, overdue: boolean, firstLine: string | null, lineCount: number
  recurringInvoiceId: string | null
  quote: { id: string, number: string | null, milestone: string | null } | null, monthClose: { id: string, month: string } | null, rectifies: { id: string, number: string | null } | null
}
const STATUSES = ['draft', 'issued', 'cancelled'] as const
const PAYMENT_FILTERS = ['unpaid', 'partial', 'paid', 'overdue'] as const
/** Everything still to collect (overdue included): the accounting home's «Per cobrar». */
const PENDING = 'unpaid,partial'
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const

const { t, locale } = useI18n()
const { money, day } = useFormat()
const summaryOf = useRowSummary()
/** Where it comes from, then its first line: «Del pressupost P-2026-0003 · fita «Inici» · Disseny web i 1 línia més». */
const summary = (i: Item) => summaryOf(i, [
  i.quote ? t('accounting.list.fromQuote', { number: i.quote.number ?? '' }) : '',
  i.quote?.milestone ? t('accounting.list.milestone', { label: i.quote.milestone }) : '',
  i.recurringInvoiceId ? t('accounting.list.recurringContract') : '',
  i.monthClose ? t('accounting.list.fromMonthClose', { month: formatMonth(i.monthClose.month, locale.value) }) : '',
  i.rectifies?.number ? t('accounting.list.rectifies', { number: i.rectifies.number }) : '',
])
const dated = (i: Item) => i.issueDate ?? i.operationDate
const dateText = (i: Item) => (dated(i) ? day(dated(i)) : t('accounting.list.created', { date: day(i.createdAt) }))
const linkName = (i: Item) => [i.number, i.client.name, summary(i), dated(i) ? '' : dateText(i)].filter(Boolean).join(' · ')

const filters = usePersistedRef('accounting.invoices', invoiceFilters())
const { entities, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, clientError, creating, create, activeFilters, clearFilters, linked } = await useDocumentList<Item>('invoices', filters)
// Filters a link asked for (the accounting home) are shown open, so the person sees why the list is shorter.
const filtersOpen = ref(linked)
// The client of the filter keeps its name in the field: the rows of a filtered list all carry it.
const filteredClient = computed(() => (filters.value.clientId ? items.value.find(i => i.client.id === filters.value.clientId)?.client ?? null : null))
// A filtered list says what it shows instead of «every invoice» (UI review round 1): «Factures vençudes · Exemple
// Serveis» and, when the whole list is on screen, how many («4 factures amb imports pendents de cobrar.»). Opened from a
// link (the accounting home), that is the card's heading («Factures vençudes», «Factures de Botiga») with the company,
// the dates and the count under it (UI review round 5).
const SCOPES: Record<string, string> = { 'overdue': 'overdue', 'unpaid,partial': 'pending', 'unpaid': 'unpaid', 'partial': 'partial', 'paid': 'paid', 'draft': 'draft', 'issued': 'issued', 'cancelled': 'cancelled', 'issued,cancelled': 'issuedCancelled' }
const scope = computed(() => {
  const f = filters.value
  if (!activeFilters.value) return null
  const kind = SCOPES[f.paymentStatus] ?? SCOPES[f.status] ?? 'all'
  const dates = f.from && f.to ? formatLongDayRange(f.from, f.to, locale.value) : f.from ? t('accounting.list.scope.since', { date: day(f.from) }) : f.to ? t('accounting.list.scope.until', { date: day(f.to) }) : ''
  const entity = entities.value.find(e => e.id === f.legalEntityId)?.name
  const title = [t(`accounting.invoices.scope.${kind}`), entity, filteredClient.value?.name, dates].filter(Boolean).join(' · ')
  const owed = ['overdue', 'pending', 'unpaid', 'partial'].includes(kind)
  const count = !cursor.value && status.value !== 'pending' && !error.value ? t(owed ? 'accounting.invoices.scope.countOwed' : 'accounting.invoices.scope.count', { n: items.value.length }, items.value.length) : ''
  const client = filteredClient.value?.name
  const base = client && (kind === 'all' || kind === 'issuedCancelled') ? t('accounting.tabs.invoices') : t(`accounting.invoices.scope.${kind}`)
  const heading = client ? t('accounting.list.scope.of', { kind: base, name: client }) : base
  return { title, count, heading, context: [entity, dates].filter(Boolean).join(' · ') }
})

// ---- exports: one company and a period of invoice (or payment) dates
const tz = useTz()
const PRESETS = ['thisQuarter', 'lastQuarter', 'thisYear', 'lastYear', 'custom'] as const satisfies readonly DayPreset[]
const exportEntity = computed(() => filters.value.legalEntityId || (entities.value.length === 1 ? entities.value[0]!.id : ''))
const exportPreset = ref<DayPreset>('thisQuarter')
const exportRange = ref(dayPeriod('thisQuarter', todayInTz(tz.value)))
const rangeOk = computed(() => dayRangeOk(exportRange.value.from, exportRange.value.to))
const exportQuery = computed(() => new URLSearchParams({ legalEntityId: exportEntity.value, ...exportRange.value }))
const registerHref = computed(() => `/api/v1/invoices/register?${exportQuery.value}`)
const paymentsHref = computed(() => `/api/v1/invoice-payments/register?${exportQuery.value}`)

// `?new=1` (the accounting home's «Nova factura») opens the form; the page then takes it out of the address.
const newOpen = ref(useRoute().query.new === '1')
const newButton = ref<HTMLButtonElement>()
function closeNew() {
  newOpen.value = false
  void nextTick(() => newButton.value?.focus())
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-invoices">
    <div class="card-body doc-list gap-4">
      <div class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-invoices" class="section-title">{{ scope && linked ? scope.heading : t('accounting.tabs.invoices') }}</h2>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <ExportMenu :label="t('accounting.invoices.exports.title')">
            <template v-if="exportEntity">
              <DayRangeFields v-model:preset="exportPreset" v-model:range="exportRange" :presets="PRESETS" described-by="invoice-export-range" />
              <template v-if="rangeOk">
                <a :href="registerHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.invoices.exports.register') }}</a>
                <a :href="paymentsHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.invoices.exports.payments') }}</a>
              </template>
              <p v-else id="invoice-export-range" class="text-sm" role="status">{{ t('errors.invalid_date_range') }}</p>
              <p class="text-meta muted">{{ t('accounting.invoices.exports.help') }}</p>
            </template>
            <p v-else class="text-sm">{{ t('accounting.invoices.exports.pickEntity') }}</p>
          </ExportMenu>
          <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="newOpen" aria-controls="new-invoice" @click="newOpen ? closeNew() : (newOpen = true)"><AppIcon name="plus" :size="16" />{{ t('accounting.invoices.new') }}</button>
        </div>
        <p v-if="scope && linked" class="col-span-2 text-sm muted">{{ [scope.context, scope.count].filter(Boolean).join(' — ') }}</p>
        <p v-else-if="scope" class="col-span-2 text-sm"><span class="font-semibold">{{ scope.title }}</span><span v-if="scope.count" class="muted"> — {{ scope.count }}</span></p>
        <p v-else class="col-span-2 text-sm muted">{{ t('accounting.invoices.help') }}</p>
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
            <option value="issued,cancelled">{{ t('accounting.invoices.issuedOrCancelled') }}</option>
          </select>
        </label>
        <label class="form-control w-[calc(50%-0.375rem)] sm:w-44"><span class="label">{{ t('accounting.payments.filter') }}</span>
          <select v-model="filters.paymentStatus" class="select select-sm w-full">
            <option value="">{{ t('accounting.payments.anyPayment') }}</option>
            <option :value="PENDING">{{ t('accounting.payments.pendingFilter') }}</option>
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
          <DateRangeText :from="filters.from" :to="filters.to" class="mt-1" />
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
