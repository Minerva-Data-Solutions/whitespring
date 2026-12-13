<script setup lang="ts">
// «Pressupostos i factures» on the client page (accounting-invoicing OR-8): the client's latest quotes and invoices from
// the accounting routes, and «Nou pressupost». «Tots els pressupostos/Totes les factures del client» open Comptabilitat › Vendes on
// that tab with the client filter on (`/accounting/sales?tab=…&clientId=…`). Shown only to people with the accounting flag (the page decides); the
// amounts come from those routes, never from the client's own projection. Documents opened from here come back here
// (`?from=/clients/<id>`, the card's anchor `#client-accounting`). Each row's first line (the server's summary) tells
// drafts apart; the link's name carries it.
import type { QuoteStatus } from '~/utils/documents'

const props = defineProps<{ clientId: string }>()
const { t } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()

interface QuoteItem { id: string, status: QuoteStatus, expired: boolean, number: string | null, revision: number, currency: string, issueDate: string | null, total: string | null, netTotal: string, complete: boolean, plannedProject: { id: string, name: string } | null, firstLine: string | null, lineCount: number }
interface InvoiceItem { id: string, kind: 'invoice' | 'credit_note', status: 'draft' | 'issued' | 'cancelled', number: string | null, currency: string, issueDate: string | null, total: string | null, netTotal: string, complete: boolean, paymentStatus: 'unpaid' | 'partial' | 'paid' | null, overdue: boolean, firstLine: string | null, lineCount: number }
const LIMIT = 10
const [{ data: quotes, error: qError, refresh: qRefresh }, { data: invoices, error: iError, refresh: iRefresh }] = await Promise.all([
  useFetch<{ items: QuoteItem[], nextCursor: string | null }>('/api/v1/quotes', { query: { clientId: props.clientId, limit: LIMIT }, default: () => ({ items: [], nextCursor: null }) }),
  useFetch<{ items: InvoiceItem[], nextCursor: string | null }>('/api/v1/invoices', { query: { clientId: props.clientId, limit: LIMIT }, default: () => ({ items: [], nextCursor: null }) }),
])
const statusClass = { draft: 'pstatus-draft', issued: 'pstatus-active', cancelled: 'pstatus-archived' } as const
const summaryOf = useRowSummary()
const quoteName = (q: QuoteItem) => q.number ? `${q.number}${q.revision > 1 ? ` · v${q.revision}` : ''}` : t('accounting.quotes.draftTitle')
const invoiceName = (i: InvoiceItem) => [i.number ?? t('accounting.invoices.draftTitle'), i.issueDate ? day(i.issueDate) : ''].filter(Boolean).join(' · ')

const creating = ref(false)
async function newQuote() {
  creating.value = true
  try {
    const q = await $fetch<{ id: string }>('/api/v1/quotes' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { clientId: props.clientId } })
    await navigateTo(docLink(`/accounting/quotes/${q.id}`, `/clients/${props.clientId}`))
  }
  catch (e) { toasts.error(e) }
  finally { creating.value = false }
}
</script>

<template>
  <section id="client-accounting" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-client-accounting">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <h2 id="h-client-accounting" class="card-title mr-auto">{{ t('accounting.clientCard.title') }}</h2>
        <button type="button" class="btn btn-sm" :disabled="creating" @click="newQuote"><AppIcon name="plus" :size="16" />{{ t('accounting.quotes.new') }}</button>
      </div>
      <h3 class="font-semibold text-sm">{{ t('accounting.tabs.quotes') }}</h3>
      <LoadError v-if="qError" compact @retry="qRefresh()" />
      <p v-else-if="!quotes.items.length" class="text-sm muted">{{ t('accounting.clientCard.noQuotes') }}</p>
      <ul v-else class="rows">
        <li v-for="q in quotes.items" :key="q.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <NuxtLink :to="docLink(`/accounting/quotes/${q.id}`, `/clients/${clientId}`)" class="link link-hover font-semibold mr-auto" :aria-label="[quoteName(q), q.plannedProject?.name, summaryOf(q)].filter(Boolean).join(' · ')">
            {{ quoteName(q) }}<template v-if="q.plannedProject"> · {{ q.plannedProject.name }}</template>
          </NuxtLink>
          <QuoteStatusBadge :status="q.status" :expired="q.expired" small />
          <span class="num">{{ q.complete ? money(q.total, q.currency) : t('accounting.quotes.incomplete') }}</span>
          <span class="basis-full text-meta muted break-words line-clamp-2">{{ summaryOf(q) }}</span>
        </li>
      </ul>
      <NuxtLink v-if="quotes.items.length" :to="`/accounting/sales?tab=quotes&clientId=${clientId}`" class="link text-sm self-start">{{ t('accounting.clientCard.allQuotes') }}</NuxtLink>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-semibold text-sm">{{ t('accounting.tabs.invoices') }}</h3>
        <NuxtLink :to="`/accounting/sales?tab=recurring&clientId=${clientId}`" class="link text-sm inline-flex gap-1.5 items-center"><AppIcon name="refresh" :size="14" />{{ t('recurringInvoices.title') }}</NuxtLink>
      </div>
      <LoadError v-if="iError" compact @retry="iRefresh()" />
      <p v-else-if="!invoices.items.length" class="text-sm muted">{{ t('accounting.clientCard.noInvoices') }}</p>
      <ul v-else class="rows">
        <li v-for="i in invoices.items" :key="i.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <NuxtLink :to="docLink(`/accounting/invoices/${i.id}`, `/clients/${clientId}`)" class="link link-hover font-semibold mr-auto" :aria-label="[invoiceName(i), summaryOf(i)].join(' · ')">
            {{ invoiceName(i) }}
          </NuxtLink>
          <span class="badge badge-sm status-pill" :class="statusClass[i.status]">{{ t(`accounting.invoices.status.${i.status}`) }}</span>
          <span v-if="i.kind === 'credit_note'" class="badge badge-sm badge-outline">{{ t('accounting.invoices.creditNote') }}</span>
          <PaymentBadge :status="i.paymentStatus" :overdue="i.overdue" small />
          <span class="num">{{ i.complete ? money(i.total, i.currency) : t('accounting.invoices.incomplete') }}</span>
          <span class="basis-full text-meta muted break-words line-clamp-2">{{ summaryOf(i) }}</span>
        </li>
      </ul>
      <NuxtLink v-if="invoices.items.length" :to="`/accounting/sales?tab=invoices&clientId=${clientId}`" class="link text-sm self-start">{{ t('accounting.clientCard.allInvoices') }}</NuxtLink>
    </div>
  </section>
</template>
