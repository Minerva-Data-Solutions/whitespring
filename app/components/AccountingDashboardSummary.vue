<script setup lang="ts">
// «Com anem?» on the accounting home (UI review round 1): the period's result leads (big, signed, and said in a word:
// «Benefici», «Pèrdua», «Sense activitat en USD»; never only a colour), with income and expenses beside it as the
// figures it comes from. Names follow the basis: accrual «Ingressos · Despeses · Resultat»; cash «Entrades · Sortides ·
// Saldo del període». Income and expenses open what explains them (the lists, or the cash-flow chart in cash: the lists
// do not filter by the day money moved). What is not added (expenses in another currency, incomplete expenses,
// unknown depreciation) is said under its figure, with a link. Every amount is the server's.
import { amountSign, type Dashboard } from '~/utils/dashboard'

const props = defineProps<{ d: Dashboard, incomeTo: string, expensesTo: string, incompleteTo: string }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()

const cash = computed(() => props.d.basis === 'cash')
const m = (amount: string | null | undefined) => money(amount, props.d.currency)
const word = (k: 'income' | 'expenses' | 'result') => t(`accounting.dashboard.figures.${cash.value ? 'cash' : 'accrual'}.${k}`)
// In accrual with another currency, expenses do not apply: the result only counts income.
const noExpenses = computed(() => !props.d.expensesApply && !cash.value)
const quiet = computed(() => amountSign(props.d.figures.income) === 0 && (noExpenses.value || amountSign(props.d.figures.expenses) === 0))
const result = computed(() => {
  const sign = amountSign(props.d.figures.result)
  const value = sign > 0 ? `+${m(props.d.figures.result)}` : m(props.d.figures.result)
  let badge: { text: string, tone: string }
  if (quiet.value) badge = { text: t('accounting.dashboard.figures.quiet', { currency: props.d.currency }), tone: 'badge-ghost' }
  else if (noExpenses.value) badge = { text: t('accounting.dashboard.figures.onlyIncome'), tone: 'badge-ghost' }
  else badge = { text: t(`accounting.dashboard.figures.${cash.value ? 'cash' : 'accrual'}.${sign > 0 ? 'up' : sign < 0 ? 'down' : 'even'}`), tone: sign > 0 ? 'badge-success' : sign < 0 ? 'badge-error' : 'badge-ghost' }
  return { sign, value, badge }
})
const cue = computed(() => (cash.value ? t('accounting.dashboard.figures.toCashFlow') : ''))
</script>

<template>
  <div class="card bg-base-100">
    <div class="card-body p-0 grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] [&_p]:grow-0">
      <!-- the result leads -->
      <section class="fig fig-lead" :aria-labelledby="`${uid}-r`">
        <div class="flex items-center gap-2">
          <span class="chart-key-line w-4 bg-base-content" aria-hidden="true" />
          <h3 :id="`${uid}-r`" class="text-sm font-semibold">{{ word('result') }}</h3>
        </div>
        <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="num text-[2rem] sm:text-[2.375rem] leading-none font-extrabold tracking-tight break-words">{{ result.value }}</span>
          <span class="badge" :class="result.badge.tone"><AppIcon v-if="!quiet && !noExpenses && result.sign < 0" name="warn" :size="12" aria-hidden="true" />{{ result.badge.text }}</span>
        </p>
        <p class="text-meta muted">{{ noExpenses ? t('accounting.dashboard.figures.resultNoExpenses', { currency: d.legalEntity.currency, chosen: d.currency }) : t(`accounting.dashboard.figures.${cash ? 'cash' : 'accrual'}.resultHelp`) }}</p>
      </section>

      <!-- what it comes from -->
      <section class="fig" :aria-labelledby="`${uid}-i`">
        <div class="fig-head">
          <span class="chart-key-bar bg-[var(--tone-sage)]" aria-hidden="true" />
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
          <span class="chart-key-bar bg-[var(--tone-sand)]" aria-hidden="true" />
          <h3 :id="`${uid}-e`" class="text-sm font-semibold">{{ word('expenses') }}</h3>
        </div>
        <p v-if="noExpenses" class="fig-value num text-xl sm:text-[1.375rem] font-extrabold leading-tight">—</p>
        <AccountingDashboardFigureLink v-else class="fig-value" :to="expensesTo" :value="m(d.figures.expenses)" :cue="cue || t('accounting.dashboard.figures.seeExpenses')" />
        <div class="text-meta muted flex flex-col gap-1">
          <p v-if="noExpenses" class="font-semibold text-base-content">{{ t('accounting.dashboard.figures.noExpensesIn', { currency: d.currency }) }}</p>
          <p v-else-if="!d.expensesApply">{{ t('accounting.dashboard.figures.notApplyCashText', { currency: d.legalEntity.currency, chosen: d.currency }) }}</p>
          <template v-else-if="!cash">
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
  </div>
</template>

<style scoped>
/* Three cells of one card: the result first (on a phone, on top; income and expenses as rows under it). */
.fig { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem 1.125rem; min-width: 0; }
.fig + .fig { border-top: 1px solid var(--line); }
.fig-lead { gap: 0.625rem; padding-block: 1.125rem; }
.fig-head { display: flex; align-items: center; gap: 0.5rem; }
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
}
</style>
