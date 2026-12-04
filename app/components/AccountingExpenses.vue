<script setup lang="ts">
// Accounting → Despeses (accounting-expenses OR-2): every expense, newest first, with «Carrega'n més» (the API's
// cursor). «Nova despesa» opens the form; the search is always there and the rest of the filters sit behind «Filtres».
// Each row: register number and supplier (or description), category, state (to review, incomplete, archived), date and
// amount, with the payment state as text and the due date (OR-3; «Pagament» filters by it). The footer adds up everything that matches (all pages) in each company's currency, as the server summed it,
// and says how many incomplete expenses (another currency without a rate) are left out — never counted as 0.
// «Sense justificant» (OR-4) is said in text on rows without a receipt, and «Només sense justificant» filters them.
// «Per confirmar» (OR-6, made by a recurring expense) is said on the row and «Només per confirmar» filters them.
// «Exporta» (OR-8) links to the purchase ledger (CSV) of the filtered company and dates, and to the withholdings of the
// quarter those dates end in (or today's); with several companies and none filtered it asks to pick one. «Per
// categoria» (ExpenseCategorySummary) shows the server's summary for the same company and dates.
// On a phone the «Exporta» panel takes the header's width: anchored to the button, it would leave the screen on the left.
// Each row names its project (OR-10; «(d'una àrea privada)» when the person cannot see it) and «Projecte» filters by one
// (SearchPicker over projects, the same search as the form).
import { EXPENSE_PAYMENT_STATUSES, type ExpensePaymentStatus } from '~/utils/expenses'

interface Named { id: string, name: string }
interface Item {
  id: string, registerNumber: string | null, status: 'to_confirm' | 'recorded', legalEntity: Named, supplier: Named | null, category: Named,
  description: string | null, documentKind: string, documentNumber: string | null, issueDate: string, currency: string, companyCurrency: string,
  documentTotal: string, total: string | null, payable: string | null, cost: string | null, deductibleTax: string | null, complete: boolean,
  needsReview: boolean, archivedAt: string | null, dueDate: string | null, paidOn: string | null, paymentStatus: ExpensePaymentStatus, hasReceipt: boolean,
  project: { id: string, name: string | null } | null
}
interface Totals { currency: string, count: number, baseTotal: string, taxTotal: string, deductibleTax: string, nonDeductibleTax: string, withholdingAmount: string, total: string, payable: string, cost: string }
interface Page { items: Item[], nextCursor: string | null, summary: { totals: Totals[], incompleteCount: number } }

const { t, locale } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()

const filters = usePersistedRef('accounting.expenses', expenseFilters())
// The accounting home (treasury OR-5b) links here with filters in the address (`payment`, `incomplete`, `categoryId`,
// `legalEntityId`, `from`, `to`…): shown with the others cleared and «Filtres» open; the page then takes them out of it.
const { linked } = useAddressFilters(filters, expenseFilters)
const filtersOpen = ref(linked)
const activeFilters = computed(() => {
  const f = filters.value
  return (Object.keys(f) as (keyof typeof f)[]).filter(k => !['q', 'from', 'to'].includes(k) && f[k]).length + (f.from || f.to ? 1 : 0)
})
function clearFilters(all = false) {
  filters.value = { ...expenseFilters(), q: all ? '' : filters.value.q }
}
const query = computed(() => Object.fromEntries(Object.entries(filters.value).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v)))

const [entitiesReq, categoriesReq, pageReq] = await Promise.all([
  useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/legal-entities', { default: () => [] }),
  useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/expense-categories', { default: () => [] }),
  useFetch<Page>('/api/v1/expenses', { query, default: () => ({ items: [], nextCursor: null, summary: { totals: [], incompleteCount: 0 } }) }),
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
    const next = await $fetch<Page>('/api/v1/expenses' as string, { query: { ...query.value, cursor: cursor.value } })
    if (mine !== generation) return
    more.value.push(...next.items)
    cursor.value = next.nextCursor
  }
  catch (e) { if (mine === generation) toasts.error(e) }
  finally { if (mine === generation) loadingMore.value = false }
}
const who = (i: Item) => i.supplier?.name ?? i.description ?? i.category.name
const linkName = (i: Item) => [i.registerNumber, who(i), day(i.issueDate)].filter(Boolean).join(' · ')
// ---- exports and the per-category summary: one company (the filtered one, or the only one) and the list's dates
const tz = useTz()
const exportEntity = computed(() => filters.value.legalEntityId || (entities.value.length === 1 ? entities.value[0]!.id : ''))
const registerHref = computed(() => {
  const f = filters.value
  const q = new URLSearchParams({ legalEntityId: exportEntity.value, ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), ...(f.includeArchived ? { includeArchived: 'true' } : {}) })
  return `/api/v1/expenses/register?${q}`
})
const quarter = computed(() => {
  const day = filters.value.to || filters.value.from || todayInTz(tz.value)
  return { year: Number(day.slice(0, 4)), quarter: Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1 }
})
const withholdingsHref = computed(() => `/api/v1/expenses/withholdings?${new URLSearchParams({ legalEntityId: exportEntity.value, year: String(quarter.value.year), quarter: String(quarter.value.quarter) })}`)
/** A filter remembered before the project filter existed has no `projectId`. */
const projectFilter = computed({ get: () => filters.value.projectId ?? '', set: (v: string) => { filters.value.projectId = v } })
const filteredProject = computed(() => {
  const p = filters.value.projectId ? items.value.find(i => i.project?.id === filters.value.projectId)?.project : null
  return p ? { id: p.id, name: p.name ?? t('accounting.expenses.projectHidden') } : null
})
const filteredSupplier = computed(() => (filters.value.supplierId ? items.value.find(i => i.supplier?.id === filters.value.supplierId)?.supplier ?? null : null))
// A filtered list says what it shows instead of «every expense» (UI review round 1): «Despeses vençudes · Exemple
// Serveis · Lloguer» and, when the whole list is on screen, how many. Opened from a link (the accounting home), that is
// the card's heading («Despeses de Lloguer», «Despeses vençudes») with the company, the dates and the count under it
// (UI review round 5).
const scope = computed(() => {
  const f = filters.value
  if (!activeFilters.value) return null
  const kind = f.incomplete ? 'incomplete' : f.payment || 'all'
  const dates = f.from && f.to ? formatLongDayRange(f.from, f.to, locale.value) : f.from ? t('accounting.list.scope.since', { date: day(f.from) }) : f.to ? t('accounting.list.scope.until', { date: day(f.to) }) : ''
  const entity = entities.value.find(e => e.id === f.legalEntityId)?.name
  const category = categories.value.find(c => c.id === f.categoryId)?.name
  const title = [
    t(`accounting.expenses.scope.${kind}`), entity, category, filteredSupplier.value?.name, filteredProject.value?.name, dates,
  ].filter(Boolean).join(' · ')
  const count = !cursor.value && status.value !== 'pending' && !error.value ? t('accounting.expenses.scope.count', { n: items.value.length }, items.value.length) : ''
  const subject = category ?? filteredSupplier.value?.name ?? filteredProject.value?.name
  const base = subject && kind === 'all' ? t('accounting.tabs.expenses') : t(`accounting.expenses.scope.${kind}`)
  const heading = subject ? t('accounting.list.scope.of', { kind: base, name: subject }) : base
  return { title, count, heading, context: [entity, dates].filter(Boolean).join(' · ') }
})
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-expenses">
    <div class="card-body doc-list gap-4">
      <div class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
        <h2 id="h-expenses" class="section-title">{{ scope && linked ? scope.heading : t('accounting.tabs.expenses') }}</h2>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <ExportMenu :label="t('accounting.expenses.exports.title')" panel-class="sm:w-72">
            <template v-if="exportEntity">
              <a :href="registerHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.expenses.exports.register') }}</a>
              <a :href="withholdingsHref" download class="btn btn-ghost btn-sm justify-start gap-2"><AppIcon name="download" :size="16" />{{ t('accounting.expenses.exports.withholdings', quarter) }}</a>
              <p class="text-meta muted">{{ filters.from || filters.to ? t('accounting.expenses.exports.helpDates') : t('accounting.expenses.exports.helpAll') }}</p>
            </template>
            <p v-else class="text-sm">{{ t('accounting.expenses.exports.pickEntity') }}</p>
          </ExportMenu>
          <NuxtLink to="/accounting/expenses/new" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.expenses.new') }}</NuxtLink>
        </div>
        <p v-if="scope && linked" class="col-span-2 text-sm muted">{{ [scope.context, scope.count].filter(Boolean).join(' — ') }}</p>
        <p v-else-if="scope" class="col-span-2 text-sm"><span class="font-semibold">{{ scope.title }}</span><span v-if="scope.count" class="muted"> — {{ scope.count }}</span></p>
        <p v-else class="col-span-2 text-sm muted">{{ t('accounting.expenses.help') }}</p>
      </div>

      <DocumentListFilters id="expense-filters" v-model:q="filters.q" v-model:open="filtersOpen" :count="activeFilters" :placeholder="t('accounting.expenses.searchPlaceholder')" @clear="clearFilters()">
        <SearchPicker source="suppliers" v-model="filters.supplierId" :label="t('accounting.expenses.supplier')" :any-label="t('accounting.expenses.anySupplier')" :current="filteredSupplier" field-class="w-full sm:w-60" />
        <label class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.expenses.category') }}</span>
          <select v-model="filters.categoryId" class="select select-sm w-full">
            <option value="">{{ t('accounting.expenses.anyCategory') }}</option>
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <SearchPicker source="projects" v-model="projectFilter" :label="t('accounting.expenses.project')" :none-label="t('accounting.expenses.anyProject')" :current="filteredProject" field-class="w-full sm:w-60" />
        <label class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.expenses.payment.filter') }}</span>
          <select v-model="filters.payment" class="select select-sm w-full">
            <option value="">{{ t('accounting.expenses.payment.any') }}</option>
            <option v-for="p in EXPENSE_PAYMENT_STATUSES" :key="p" :value="p">{{ p === 'pending' ? t('accounting.expenses.payment.pendingFilter') : t(`accounting.expenses.payment.status.${p}`) }}</option>
          </select>
        </label>
        <label v-if="entities.length > 1" class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.entity') }}</span>
          <select v-model="filters.legalEntityId" class="select select-sm w-full">
            <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
            <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <fieldset class="form-control w-full sm:w-auto">
          <legend class="label mb-1.5">{{ t('accounting.expenses.issueDate') }}</legend>
          <div class="flex items-center gap-2">
            <input v-model="filters.from" type="date" class="input input-sm flex-1 min-w-0 sm:w-40" :aria-label="t('common.from')" :max="filters.to || undefined">
            <span aria-hidden="true" class="muted">–</span>
            <input v-model="filters.to" type="date" class="input input-sm flex-1 min-w-0 sm:w-40" :aria-label="t('common.to')" :min="filters.from || undefined">
          </div>
          <DateRangeText :from="filters.from" :to="filters.to" class="mt-1" />
        </fieldset>
        <div class="flex flex-wrap gap-x-4 gap-y-2 w-full">
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.status" type="checkbox" true-value="to_confirm" false-value="" class="checkbox checkbox-sm">{{ t('accounting.expenses.onlyToConfirm') }}</label>
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.needsReview" type="checkbox" true-value="true" false-value="" class="checkbox checkbox-sm">{{ t('accounting.expenses.onlyToReview') }}</label>
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.noReceipt" type="checkbox" true-value="true" false-value="" class="checkbox checkbox-sm">{{ t('accounting.expenses.receipts.onlyWithout') }}</label>
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.incomplete" type="checkbox" true-value="true" false-value="" class="checkbox checkbox-sm">{{ t('accounting.expenses.onlyIncomplete') }}</label>
          <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="filters.includeArchived" type="checkbox" true-value="true" false-value="" class="checkbox checkbox-sm">{{ t('accounting.expenses.includeArchived') }}</label>
        </div>
      </DocumentListFilters>

      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <div v-else-if="!items.length" class="flex flex-wrap items-center gap-3 text-sm" role="status">
        <span class="muted">{{ Object.keys(query).length ? t('accounting.expenses.noMatch') : t('accounting.expenses.none') }}</span>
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
                <NuxtLink :to="`/accounting/expenses/${i.id}`" class="link link-hover font-semibold break-words" :aria-label="linkName(i)"><span v-if="i.registerNumber" class="num">{{ i.registerNumber }} · </span>{{ who(i) }}</NuxtLink>
                <div class="text-meta muted break-words line-clamp-2">{{ [i.category.name, i.supplier ? i.description : null, i.documentNumber].filter(Boolean).join(' · ') }}</div>
                <div v-if="i.project" class="text-meta muted break-words">{{ t('accounting.expenses.projectShort', { name: i.project.name ?? t('accounting.expenses.projectHidden') }) }}</div>
                <div v-if="entities.length > 1" class="text-meta muted">{{ i.legalEntity.name }}</div>
              </div>
              <div class="doc-row-state">
                <ExpensePaymentBadge v-if="!i.archivedAt" :status="i.paymentStatus" small />
                <span v-if="i.archivedAt" class="badge badge-sm status-pill pstatus-archived">{{ t('accounting.expenses.archivedBadge') }}</span>
                <span v-if="i.status === 'to_confirm'" class="badge badge-sm status-pill pstatus-draft">{{ t('accounting.expenses.toConfirm') }}</span>
                <span v-if="i.needsReview" class="badge badge-sm badge-outline">{{ t('accounting.expenses.needsReview') }}</span>
                <span v-if="!i.complete" class="badge badge-sm badge-warning">{{ t('accounting.expenses.incomplete') }}</span>
                <span v-if="!i.hasReceipt && !i.archivedAt" class="badge badge-sm badge-outline gap-1"><AppIcon name="warn" :size="12" aria-hidden="true" />{{ t('accounting.expenses.receipts.none') }}</span>
              </div>
              <div class="doc-row-dates text-meta muted"><span>{{ day(i.issueDate) }}</span><span v-if="i.dueDate && !i.paidOn">{{ t('accounting.expenses.payment.dueOn', { date: day(i.dueDate) }) }}</span></div>
              <div class="doc-row-amount">
                <div class="num font-semibold">{{ i.complete ? money(i.total, i.companyCurrency) : money(i.documentTotal, i.currency) }}</div>
                <div v-if="i.currency !== i.companyCurrency && i.complete" class="text-meta muted num">{{ money(i.documentTotal, i.currency) }}</div>
                <div v-else-if="i.complete && i.payable !== i.total" class="text-meta muted num">{{ t('accounting.expenses.totals.payable') }}: {{ money(i.payable, i.companyCurrency) }}</div>
              </div>
            </li>
          </ul>
        </div>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" :aria-busy="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </template>

      <section v-if="page.summary.totals.length || page.summary.incompleteCount" class="border-t border-[var(--line)] pt-3 flex flex-col gap-2" aria-labelledby="h-expense-sum">
        <h3 id="h-expense-sum" class="text-sm font-semibold">{{ t('accounting.expenses.summary.title') }}</h3>
        <dl v-for="s in page.summary.totals" :key="s.currency" class="grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-1 text-sm">
          <div><dt class="text-meta muted">{{ t('accounting.expenses.summary.count') }}</dt><dd class="num">{{ s.count }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.expenses.totals.base') }}</dt><dd class="num">{{ money(s.baseTotal, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.expenses.totals.deductible') }}</dt><dd class="num">{{ money(s.deductibleTax, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.document.total') }}</dt><dd class="num font-semibold">{{ money(s.total, s.currency) }}</dd></div>
          <div><dt class="text-meta muted">{{ t('accounting.expenses.totals.cost') }}</dt><dd class="num">{{ money(s.cost, s.currency) }}</dd></div>
        </dl>
        <p v-if="page.summary.incompleteCount" class="text-sm"><AppIcon name="warn" :size="16" class="inline align-text-bottom" /> {{ t('accounting.expenses.summary.incomplete', { n: page.summary.incompleteCount }, page.summary.incompleteCount) }}</p>
      </section>
      <ExpenseCategorySummary v-if="exportEntity" :legal-entity-id="exportEntity" :from="filters.from" :to="filters.to" />
    </div>
  </section>
</template>
