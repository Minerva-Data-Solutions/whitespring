<script setup lang="ts">
// «Com anem?» on the accounting home (UI review rounds 1 and 2): the period's result leads (big, signed, and said in
// a word: «Resultat positiu», «Resultat negatiu»; never only a colour), with income and expenses beside it as the
// figures it comes from. Names follow the basis: «Facturat» «Ingressos · Despeses · Resultat»; «Cobrat i pagat»
// «Entrades · Sortides · Saldo del període». Income and expenses open what explains them (the lists, or the cash-flow
// chart in «Cobrat i pagat»: the lists do not filter by the day money moved). What is not added (incomplete expenses,
// unknown depreciation) is said under its figure, with a link.
// In another currency than the company's, expenses do not apply (they are recorded in the company's): there is no
// result to give, so the income of that currency leads («Ingressos en USD») and the result says it is not available —
// never a result of 0,00 nor one that only counts income.
// Under the figures, one line with today's status (`status` slot): what is pending and overdue, to collect and to pay.
// Every amount is the server's.
import { amountSign, type Dashboard } from '~/utils/dashboard'
import { chartFill } from '~/utils/charts'

const props = defineProps<{ d: Dashboard, incomeTo: string, expensesTo: string, incompleteTo: string }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()

const cash = computed(() => props.d.basis === 'cash')
const b = computed(() => (cash.value ? 'cash' : 'accrual'))
const m = (amount: string | null | undefined) => money(amount, props.d.currency)
const word = (k: 'income' | 'expenses' | 'result') => t(`accounting.dashboard.figures.${b.value}.${k}`)
const noExpenses = computed(() => !props.d.expensesApply)
const quiet = computed(() => amountSign(props.d.figures.income) === 0 && amountSign(props.d.figures.expenses) === 0)
const result = computed(() => {
  const sign = amountSign(props.d.figures.result)
  const value = sign > 0 ? `+${m(props.d.figures.result)}` : m(props.d.figures.result)
  const badge = quiet.value
    ? { text: t('accounting.dashboard.figures.quiet'), tone: 'badge-ghost' }
    : { text: t(`accounting.dashboard.figures.${b.value}.${sign > 0 ? 'up' : sign < 0 ? 'down' : 'even'}`), tone: sign > 0 ? 'badge-success' : sign < 0 ? 'badge-error' : 'badge-ghost' }
  return { sign, value, badge }
})
const cue = computed(() => (cash.value ? t('accounting.dashboard.figures.toCashFlow') : ''))
const incomeKey = chartFill('teal', true)
const expensesKey = chartFill('sand')
</script>

<template>
  <div class="card bg-base-100">
    <!-- another currency: the income leads, the result is not available -->
    <div v-if="noExpenses" class="card-body p-0 grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)] [&_p]:grow-0">
      <section class="fig fig-lead" :aria-labelledby="`${uid}-i`">
        <div class="fig-head">
          <span class="chart-key-bar" :style="{ background: incomeKey }" aria-hidden="true" />
          <h3 :id="`${uid}-i`" class="text-sm font-semibold">{{ t(`accounting.dashboard.figures.${b}.incomeIn`, { currency: d.currency }) }}</h3>
        </div>
        <AccountingDashboardFigureLink :to="incomeTo" :value="m(d.figures.income)" :cue="cue || t('accounting.dashboard.figures.seeInvoices')" size="xl" />
        <p v-if="amountSign(d.figures.income) === 0" class="text-sm font-semibold">{{ t(`accounting.dashboard.figures.${b}.noIncome`) }}</p>
        <p class="text-meta muted">{{ t(`accounting.dashboard.figures.${cash ? (amountSign(d.figures.adjustmentsIn) > 0 ? 'incomeCashAdjustments' : 'incomeCash') : 'incomeAccrual'}`, { amount: m(d.figures.adjustmentsIn) }) }}</p>
      </section>
      <section class="fig" :aria-labelledby="`${uid}-r`">
        <div class="fig-head"><h3 :id="`${uid}-r`" class="text-sm font-semibold">{{ word('result') }}</h3></div>
        <p class="fig-value num text-xl sm:text-[1.375rem] font-extrabold leading-tight" aria-hidden="true">—</p>
        <div class="text-meta flex flex-col gap-1">
          <p class="font-semibold">{{ t('accounting.dashboard.figures.resultUnavailable', { currency: d.legalEntity.currency }) }}</p>
          <p v-if="cash && amountSign(d.figures.adjustmentsOut) > 0" class="muted">{{ t('accounting.dashboard.figures.outInCurrency', { currency: d.currency, amount: m(d.figures.adjustmentsOut) }) }}</p>
        </div>
      </section>
    </div>

    <div v-else class="card-body p-0 grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] [&_p]:grow-0">
      <!-- the result leads -->
      <section class="fig fig-lead" :aria-labelledby="`${uid}-r`">
        <div class="fig-head">
          <h3 :id="`${uid}-r`" class="text-sm font-semibold">{{ word('result') }}</h3>
        </div>
        <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="num text-[2rem] sm:text-[2.375rem] leading-none font-extrabold tracking-tight break-words">{{ result.value }}</span>
          <span class="badge" :class="result.badge.tone"><AppIcon v-if="!quiet && result.sign < 0" name="warn" :size="12" aria-hidden="true" />{{ result.badge.text }}</span>
        </p>
        <p class="text-meta muted">{{ t(`accounting.dashboard.figures.${b}.resultHelp`) }}</p>
      </section>

      <!-- what it comes from -->
      <section class="fig" :aria-labelledby="`${uid}-i`">
        <div class="fig-head">
          <span class="chart-key-bar" :style="{ background: incomeKey }" aria-hidden="true" />
          <h3 :id="`${uid}-i`" class="text-sm font-semibold">{{ word('income') }}</h3>
        </div>
        <AccountingDashboardFigureLink class="fig-value" :to="incomeTo" :value="m(d.figures.income)" :cue="cue || t('accounting.dashboard.figures.seeInvoices')" />
        <p class="text-meta muted">
          <template v-if="!cash">{{ t('accounting.dashboard.figures.incomeAccrual') }}</template>
          <template v-else-if="amountSign(d.figures.adjustmentsIn) > 0">{{ t('accounting.dashboard.figures.incomeCashAdjustments', { amount: m(d.figures.adjustmentsIn) }) }}</template>
          <template v-else>{{ t('accounting.dashboard.figures.incomeCash') }}</template>
        </p>
      </section>

      <section class="fig" :aria-labelledby="`${uid}-e`">
        <div class="fig-head">
          <span class="chart-key-bar" :style="{ background: expensesKey }" aria-hidden="true" />
          <h3 :id="`${uid}-e`" class="text-sm font-semibold">{{ word('expenses') }}</h3>
        </div>
        <AccountingDashboardFigureLink class="fig-value" :to="expensesTo" :value="m(d.figures.expenses)" :cue="cue || t('accounting.dashboard.figures.seeExpenses')" />
        <div class="text-meta muted flex flex-col gap-1">
          <template v-if="!cash">
            <p>{{ t('accounting.dashboard.figures.expensesAccrual') }}</p>
            <p v-if="amountSign(d.figures.depreciation) !== 0">{{ t('accounting.dashboard.figures.depreciation', { amount: m(d.figures.depreciation) }) }}</p>
            <p v-if="amountSign(d.figures.investments) > 0">{{ t('accounting.dashboard.figures.investments', { amount: m(d.figures.investments) }) }}</p>
          </template>
          <p v-else-if="amountSign(d.figures.adjustmentsOut) > 0">{{ t('accounting.dashboard.figures.expensesCashAdjustments', { amount: m(d.figures.adjustmentsOut) }) }}</p>
          <p v-else>{{ t('accounting.dashboard.figures.expensesCash') }}</p>
          <p v-if="d.incompleteExpenses" class="flex items-start gap-1.5 text-base-content">
            <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
            <span>{{ t('accounting.dashboard.figures.incomplete', { n: d.incompleteExpenses, currency: d.legalEntity.currency }, d.incompleteExpenses) }}
              <NuxtLink :to="incompleteTo" class="link font-semibold">{{ t('accounting.dashboard.figures.seeIncomplete') }}</NuxtLink></span>
          </p>
          <p v-if="!cash && d.unknownDepreciation" class="flex items-start gap-1.5 text-base-content">
            <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
            <span>{{ t('accounting.dashboard.figures.unknownDepreciation', { n: d.unknownDepreciation }, d.unknownDepreciation) }}
              <NuxtLink to="/accounting/expenses?tab=assets" class="link font-semibold">{{ t('accounting.dashboard.figures.seeAssets') }}</NuxtLink></span>
          </p>
        </div>
      </section>
    </div>

    <!-- today's status, right under the result -->
    <div class="fig-status">
      <slot name="status" />
    </div>
  </div>
</template>

<style scoped>
/* Cells of one card: the result first (on a phone, on top; income and expenses as rows under it). */
.fig { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem 1.125rem; min-width: 0; }
.fig + .fig { border-top: 1px solid var(--line); }
.fig-lead { gap: 0.625rem; padding-block: 1.125rem; }
.fig-head { display: flex; align-items: center; gap: 0.5rem; }
.fig-status { border-top: 1px solid var(--line); padding: 0.75rem 1.125rem; }
@media (max-width: 767.98px) {
  /* A compact row: the name left, the amount (and where it goes) right; what it counts under both. */
  .fig:not(.fig-lead) { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 0.75rem; row-gap: 0.25rem; align-items: start; }
  .fig:not(.fig-lead) > :deep(.fig-value) { grid-row: span 1; justify-self: end; align-items: flex-end; text-align: right; }
  .fig:not(.fig-lead) > :last-child { grid-column: 1 / -1; }
  .fig:not(.fig-lead) :deep(.fig-cue) { white-space: nowrap; }
}
@media (min-width: 768px) {
  .fig { padding: 1.25rem 1.375rem; }
  .fig + .fig { border-top: 0; border-left: 1px solid var(--line); }
  .fig-status { padding: 0.875rem 1.375rem; }
}
</style>
