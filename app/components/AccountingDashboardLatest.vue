<script setup lang="ts">
// «Últims moviments» on the accounting home (treasury OR-5b): the last five issued invoices, recorded expenses and
// payments of the company (in the chosen currency), as three tabs (arrow keys move between them). Each row opens its
// document (a payment, its invoice) and says its state in words. An expense still without an amount shows «—», never 0.
import type { Dashboard } from '~/utils/dashboard'

const props = defineProps<{ latest: Dashboard['latest'], currency: string, companyCurrency: string, expensesApply: boolean, legalEntityId: string }>()
const { t } = useI18n()
const { money, day } = useFormat()
const uid = useId()
const tabs = ['invoices', 'expenses', 'payments'] as const
type Tab = typeof tabs[number]
const tab = ref<Tab>('invoices')

const invoiceTone = { unpaid: 'status-pill pstatus-draft', partial: 'status-pill pstatus-on_hold', paid: 'status-pill pstatus-active', overdue: 'badge-error', cancelled: 'status-pill pstatus-archived', issued: 'status-pill pstatus-draft' } as const
const salesLink = computed(() => `/accounting/sales?${new URLSearchParams({ tab: 'invoices', legalEntityId: props.legalEntityId })}`)
const expensesLink = computed(() => `/accounting/expenses?${new URLSearchParams({ tab: 'expenses', legalEntityId: props.legalEntityId })}`)
</script>

<template>
  <section class="card bg-base-100 h-full" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <h2 :id="`${uid}-h`" class="section-title">{{ t('accounting.dashboard.latest.title') }}</h2>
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
            <li v-for="i in latest.invoices" :key="i.id" class="flex items-start gap-3 !py-2.5">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/accounting/invoices/${i.id}`" class="link link-hover font-semibold break-words"><span class="num">{{ i.number }}</span><template v-if="i.name"> · {{ i.name }}</template></NuxtLink>
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                  <span class="text-meta muted">{{ day(i.date) }}</span>
                  <span class="badge badge-sm" :class="invoiceTone[i.state]"><AppIcon v-if="i.state === 'overdue'" name="warn" :size="12" aria-hidden="true" />{{ t(`accounting.dashboard.latest.states.${i.state}`) }}</span>
                </p>
              </div>
              <span class="num font-semibold shrink-0">{{ money(i.amount, currency) }}</span>
            </li>
          </ul>
          <NuxtLink :to="salesLink" class="link link-hover text-sm font-semibold inline-flex items-center gap-1 w-fit mt-auto pt-2">{{ t('accounting.dashboard.latest.allInvoices') }}<AppIcon name="right" :size="14" /></NuxtLink>
        </template>
        <template v-else-if="tab === 'expenses'">
          <p v-if="!expensesApply" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.expensesNotApply', { currency: companyCurrency }) }}</p>
          <p v-else-if="!latest.expenses.length" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.noneExpenses') }}</p>
          <ul v-else class="rows">
            <li v-for="e in latest.expenses" :key="e.id" class="flex items-start gap-3 !py-2.5">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/accounting/expenses/${e.id}`" class="link link-hover font-semibold break-words"><span class="num">{{ e.number }}</span> · {{ e.name }}</NuxtLink>
                <p class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                  <span class="text-meta muted">{{ day(e.date) }}</span>
                  <ExpensePaymentBadge :status="e.state" small />
                </p>
              </div>
              <span class="num font-semibold shrink-0">{{ money(e.amount, companyCurrency) }}</span>
            </li>
          </ul>
          <NuxtLink :to="expensesLink" class="link link-hover text-sm font-semibold inline-flex items-center gap-1 w-fit mt-auto pt-2">{{ t('accounting.dashboard.latest.allExpenses') }}<AppIcon name="right" :size="14" /></NuxtLink>
        </template>
        <template v-else>
          <p v-if="!latest.payments.length" class="text-sm muted py-3">{{ t('accounting.dashboard.latest.nonePayments', { currency }) }}</p>
          <ul v-else class="rows">
            <li v-for="p in latest.payments" :key="p.id" class="flex items-start gap-3 !py-2.5">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/accounting/invoices/${p.invoiceId}`" class="link link-hover font-semibold break-words">{{ t('accounting.dashboard.latest.paymentOf', { number: p.number }) }}<template v-if="p.name"> · {{ p.name }}</template></NuxtLink>
                <p class="text-meta muted">{{ day(p.date) }} · {{ t(`accounting.payments.methods.${p.method}`) }}</p>
              </div>
              <span class="num font-semibold shrink-0">{{ money(p.amount, currency) }}</span>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </section>
</template>
