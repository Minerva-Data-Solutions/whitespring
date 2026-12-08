<script setup lang="ts">
// «Activitat recent» on the accounting home (treasury OR-5b): the last five issued invoices, recorded expenses and
// payments of the company (in the chosen currency), whatever the period (said under the title, with the company and the
// currency: UI review round 3), as three tabs (arrow keys move between them). Each row opens its
// document (a payment, its invoice) and says its state in words. An invoice's amount says it is its «Total» and, when part
// of it is still to collect (as the invoice list computes it, the server's `pending`), «Pendent» under it (round 4). An
// expense still without an amount shows «—», never 0. A quiet card (a hairline, not the strong edge: round 4).
import { amountSign } from '~/utils/dashboard'
import type { Dashboard } from '~/utils/dashboard'

const props = defineProps<{ latest: Dashboard['latest'], currency: string, companyCurrency: string, expensesApply: boolean, legalEntityId: string, entityName: string }>()
const { t } = useI18n()
const { money, day } = useFormat()
const uid = useId()
const tabs = ['invoices', 'expenses', 'payments'] as const
type Tab = typeof tabs[number]
const tab = ref<Tab>('invoices')

const invoiceTone = { unpaid: 'status-pill pstatus-draft', partial: 'status-pill pstatus-on_hold', paid: 'status-pill pstatus-active', overdue: 'badge-error', cancelled: 'status-pill pstatus-archived', issued: 'status-pill pstatus-draft' } as const
const salesLink = computed(() => `/accounting/sales?${new URLSearchParams({ tab: 'invoices', legalEntityId: props.legalEntityId })}`)
/** Part of the invoice still to collect, when it is neither all of it nor nothing. */
const partly = (i: Dashboard['latest']['invoices'][number]) => i.pending !== null && amountSign(i.pending) > 0 && i.pending !== i.amount
const expensesLink = computed(() => `/accounting/expenses?${new URLSearchParams({ tab: 'expenses', legalEntityId: props.legalEntityId })}`)
</script>

<template>
  <section class="card card-quiet bg-base-100 latest-wrap" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div>
        <h2 :id="`${uid}-h`" class="section-title">{{ t('accounting.dashboard.latest.title') }}</h2>
        <p class="text-sm muted mt-0.5">{{ t('accounting.dashboard.latest.help') }} {{ entityName }} · {{ currency }}</p>
      </div>
      <div v-more role="tablist" class="tabs tabs-border" :aria-labelledby="`${uid}-h`" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
        <button
          v-for="k in tabs" :id="`${uid}-tab-${k}`" :key="k" type="button" role="tab" class="tab" :class="{ 'tab-active': tab === k }"
          :aria-selected="tab === k" :aria-controls="`${uid}-panel`" :tabindex="tab === k ? 0 : -1" @click="tab = k"
        >
          {{ t(`accounting.dashboard.latest.tabs.${k}`) }}
        </button>
      </div>
      <div :id="`${uid}-panel`" role="tabpanel" :aria-labelledby="`${uid}-tab-${tab}`" class="flex flex-col flex-1">
        <template v-if="tab === 'invoices'">
          <p v-if="!latest.invoices.length" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.noneInvoices', { currency }) }}</p>
          <ul v-else class="rows">
            <li v-for="i in latest.invoices" :key="i.id" class="latest-row">
              <NuxtLink :to="`/accounting/invoices/${i.id}`" class="link link-hover font-semibold break-words min-w-0"><span class="num">{{ i.number }}</span><template v-if="i.name"> · {{ i.name }}</template></NuxtLink>
              <span class="latest-meta">
                <span class="text-meta muted">{{ day(i.date) }}</span>
                <span class="badge badge-sm" :class="invoiceTone[i.state]"><AppIcon v-if="i.state === 'overdue'" name="warn" :size="12" aria-hidden="true" />{{ t(`accounting.dashboard.latest.states.${i.state}`) }}</span>
              </span>
              <span class="latest-amount flex flex-col items-end">
                <span class="inline-flex items-baseline gap-1.5"><span class="text-meta muted">{{ t('accounting.dashboard.latest.total') }}</span><span class="num font-semibold">{{ money(i.amount, currency) }}</span></span>
                <span v-if="partly(i)" class="inline-flex items-baseline gap-1.5 text-meta"><span class="muted">{{ t('accounting.dashboard.latest.pending') }}</span><span class="num font-semibold">{{ money(i.pending, currency) }}</span></span>
              </span>
            </li>
          </ul>
          <NuxtLink :to="salesLink" class="link link-hover text-sm font-semibold inline-flex items-center gap-1 w-fit mt-auto pt-2">{{ t('accounting.dashboard.latest.allInvoices') }}<AppIcon name="right" :size="14" /></NuxtLink>
        </template>
        <template v-else-if="tab === 'expenses'">
          <p v-if="!expensesApply" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.expensesNotApply', { currency: companyCurrency }) }}</p>
          <p v-else-if="!latest.expenses.length" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.noneExpenses') }}</p>
          <ul v-else class="rows">
            <li v-for="e in latest.expenses" :key="e.id" class="latest-row">
              <NuxtLink :to="`/accounting/expenses/${e.id}`" class="link link-hover font-semibold break-words min-w-0"><span class="num">{{ e.number }}</span> · {{ e.name }}</NuxtLink>
              <span class="latest-meta">
                <span class="text-meta muted">{{ day(e.date) }}</span>
                <ExpensePaymentBadge :status="e.state" small />
              </span>
              <span class="latest-amount num font-semibold">{{ money(e.amount, companyCurrency) }}</span>
            </li>
          </ul>
          <NuxtLink :to="expensesLink" class="link link-hover text-sm font-semibold inline-flex items-center gap-1 w-fit mt-auto pt-2">{{ t('accounting.dashboard.latest.allExpenses') }}<AppIcon name="right" :size="14" /></NuxtLink>
        </template>
        <template v-else>
          <p v-if="!latest.payments.length" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.nonePayments', { currency }) }}</p>
          <ul v-else class="rows">
            <li v-for="p in latest.payments" :key="p.id" class="latest-row">
              <NuxtLink :to="`/accounting/invoices/${p.invoiceId}`" class="link link-hover font-semibold break-words min-w-0">{{ t('accounting.dashboard.latest.paymentOf', { number: p.number }) }}<template v-if="p.name"> · {{ p.name }}</template></NuxtLink>
              <span class="latest-meta text-meta muted">{{ day(p.date) }} · {{ t(`accounting.payments.methods.${p.method}`) }}</span>
              <span class="latest-amount num font-semibold">{{ money(p.amount, currency) }}</span>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* A row: the document, its date and state, the amount. On a narrow card the date and state go under the name; from
   44rem of card (in text units: larger text keeps the two lines longer) everything is one line, so the full-width card
   reads like a short table. */
.latest-wrap { container-type: inline-size; }
.latest-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 0.75rem; row-gap: 0.125rem; align-items: start; padding-block: 0.625rem !important; }
.latest-meta { grid-column: 1; grid-row: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; }
.latest-amount { grid-column: 2; grid-row: 1; text-align: right; white-space: nowrap; }
@container (min-width: 44rem) {
  .latest-row { grid-template-columns: minmax(0, 1fr) 16rem 10rem; align-items: center; }
  .latest-meta { grid-column: 2; grid-row: 1; }
  .latest-amount { grid-column: 3; }
}
</style>
