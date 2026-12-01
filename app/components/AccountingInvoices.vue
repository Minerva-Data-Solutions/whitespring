<script setup lang="ts">
// Accounting → Factures (OR-3): every invoice, newest first, with filters and «Carrega'n més» (the API's cursor).
// «Nova factura» creates a draft and opens its editor. Issued ones show their number; credit notes are marked (OR-4). Totals are the ones the server stored; an incomplete draft shows
// «Incompleta», never 0. Issued invoices carry the payment state the server derives (OR-6), filterable here.
interface Named { id: string, name: string }
interface Item {
  id: string, kind: 'invoice' | 'credit_note', status: 'draft' | 'issued' | 'cancelled', number: string | null, legalEntity: Named, client: Named, currency: string,
  issueDate: string | null, operationDate: string | null, dueDate: string | null, total: string | null, netTotal: string, complete: boolean, createdAt: string
  pendingTotal: string | null, paymentStatus: 'unpaid' | 'partial' | 'paid' | null, overdue: boolean
}
const STATUSES = ['draft', 'issued', 'cancelled'] as const
const PAYMENT_FILTERS = ['unpaid', 'partial', 'paid', 'overdue'] as const
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const

const { t } = useI18n()
const { money, day } = useFormat()

const filters = usePersistedRef('accounting.invoices', { clientId: '', legalEntityId: '', status: '', paymentStatus: '', from: '', to: '', q: '' })
const { clients, entities, activeClients, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, creating, create } = await useDocumentList<Item>('invoices', filters)
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <form class="card bg-base-100" aria-labelledby="h-new-invoice" v-submit="create">
      <div class="card-body gap-3">
        <h2 id="h-new-invoice" class="section-title">{{ t('accounting.invoices.new') }}</h2>
        <div class="flex flex-wrap items-end gap-3">
          <label class="form-control"><span class="label">{{ t('common.client') }}</span>
            <select v-model="draft.clientId" required class="select select-sm w-64">
              <option value="" disabled>{{ t('accounting.invoices.pickClient') }}</option>
              <option v-for="c in activeClients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label v-if="activeEntities.length > 1" class="form-control"><span class="label">{{ t('accounting.entity') }}</span>
            <select v-model="draft.legalEntityId" required class="select select-sm w-56">
              <option value="" disabled>{{ t('accounting.invoices.pickEntity') }}</option>
              <option v-for="e in activeEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <button class="btn btn-primary btn-sm" :disabled="creating">{{ t('accounting.invoices.createDraft') }}</button>
        </div>
      </div>
    </form>

    <section class="card bg-base-100" aria-labelledby="h-invoices">
      <div class="card-body gap-3">
        <div><h2 id="h-invoices" class="section-title">{{ t('accounting.tabs.invoices') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.invoices.help') }}</p></div>
        <div class="flex flex-wrap items-end gap-3">
          <label class="form-control"><span class="label">{{ t('common.search') }}</span><input v-model="filters.q" type="search" maxlength="100" class="input input-sm w-52"></label>
          <label class="form-control"><span class="label">{{ t('common.client') }}</span>
            <select v-model="filters.clientId" class="select select-sm w-52">
              <option value="">{{ t('accounting.invoices.anyClient') }}</option>
              <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label v-if="entities.length > 1" class="form-control"><span class="label">{{ t('accounting.entity') }}</span>
            <select v-model="filters.legalEntityId" class="select select-sm w-48">
              <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
              <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('common.status') }}</span>
            <select v-model="filters.status" class="select select-sm w-40">
              <option value="">{{ t('accounting.invoices.anyStatus') }}</option>
              <option v-for="s in STATUSES" :key="s" :value="s">{{ t(`accounting.invoices.status.${s}`) }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.payments.filter') }}</span>
            <select v-model="filters.paymentStatus" class="select select-sm w-44">
              <option value="">{{ t('accounting.payments.anyPayment') }}</option>
              <option v-for="s in PAYMENT_FILTERS" :key="s" :value="s">{{ t(`accounting.payments.status.${s}`) }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('common.from') }}</span><input v-model="filters.from" type="date" class="input input-sm"></label>
          <label class="form-control"><span class="label">{{ t('common.to') }}</span><input v-model="filters.to" type="date" class="input input-sm"></label>
        </div>
        <LoadError v-if="error" compact @retry="refresh()" />
        <p v-else-if="!items.length && status !== 'pending'" class="text-sm muted">{{ Object.keys(query).length ? t('accounting.invoices.noMatch') : t('accounting.invoices.none') }}</p>
        <ul v-else class="rows">
          <li v-for="i in items" :key="i.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div class="flex-1 min-w-56">
              <NuxtLink :to="`/accounting/invoices/${i.id}`" class="link link-hover font-semibold"><span v-if="i.number" class="num">{{ i.number }} · </span>{{ i.client.name }}</NuxtLink>
              <span class="badge badge-sm status-pill ml-2 align-middle" :class="statusClass[i.status]">{{ t(`accounting.invoices.status.${i.status}`) }}</span>
              <span v-if="i.kind === 'credit_note'" class="badge badge-sm badge-outline ml-1 align-middle">{{ t('accounting.invoices.creditNote') }}</span>
              <span v-if="i.paymentStatus" class="ml-1 inline-flex gap-1 align-middle"><PaymentBadge :status="i.paymentStatus" :overdue="i.overdue" small /></span>
              <div class="text-meta muted">
                {{ i.issueDate ? day(i.issueDate) : i.operationDate ? day(i.operationDate) : t('accounting.invoices.noDate') }}<template v-if="i.paymentStatus && i.dueDate"> · {{ t('accounting.payments.dueOn', { date: day(i.dueDate) }) }}</template><template v-if="entities.length > 1"> · {{ i.legalEntity.name }}</template>
              </div>
            </div>
            <div class="text-right">
              <div class="num font-semibold">{{ i.complete ? money(i.total, i.currency) : t('accounting.invoices.incomplete') }}</div>
              <div v-if="!i.complete" class="text-meta muted num">{{ t('accounting.document.net') }}: {{ money(i.netTotal, i.currency) }}</div>
              <div v-else-if="i.paymentStatus && i.paymentStatus !== 'paid'" class="text-meta muted num">{{ t('accounting.payments.pending') }}: {{ money(i.pendingTotal, i.currency) }}</div>
            </div>
          </li>
        </ul>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </div>
    </section>
  </div>
</template>
