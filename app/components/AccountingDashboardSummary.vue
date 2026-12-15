<script setup lang="ts">
// «Com anem?» on the accounting home (UI review rounds 1 to 5): the period's result leads (big and signed: the sign says
// it, never a colour; round 5 dropped the badge that repeated it), with income and expenses beside it as the
// figures it comes from, and right under the amount what it is and what it is not («Ingressos menys despeses del
// període, amb amortització. No és el saldo dels comptes.»: UI review round 4).
// Names follow the basis: «Facturat» «Ingressos · Despeses · Resultat»; «Cobrat i pagat» «Entrades · Sortides ·
// Variació de caixa». Income and expenses open what explains them (the lists, or the cash-flow
// chart in «Cobrat i pagat»: the lists do not filter by the day money moved). What is not added (incomplete expenses,
// unknown depreciation) is said beside the result, with a link (UI review round 3).
// In another currency than the company's, expenses do not apply (they are recorded in the company's): there is no
// result to give, so the income of that currency leads («Ingressos en USD») and the result says it is not available —
// never a result of 0,00 nor one that only counts income.
// Right under what the result is, one line with what is overdue today, when something is («Vençut: 6.569,00 € per
// cobrar · 355,30 € per pagar»), each part a link to its overdue list (round 5). On a phone income and expenses share
// one row under the result, and what each counts is behind «Com es calcula?» (warnings always show).
// When the result leaves something out (expenses without an exchange rate, depreciation not known), it is «Resultat
// provisional» and right under the amount each gap says the result may go down, with a link to fix it (round 6).
// Every amount is the server's.
import { amountSign, type Dashboard } from '~/utils/dashboard'
import { chartFill } from '~/utils/charts'

const props = defineProps<{ d: Dashboard, incomeTo: string, expensesTo: string, incompleteTo: string, assetsTo: string, overdueCollectTo: string, overduePayTo: string }>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()

const cash = computed(() => props.d.basis === 'cash')
const b = computed(() => (cash.value ? 'cash' : 'accrual'))
const m = (amount: string | null | undefined) => money(amount, props.d.currency)
const word = (k: 'income' | 'expenses' | 'result') => t(`accounting.dashboard.figures.${b.value}.${k}`)
const noExpenses = computed(() => !props.d.expensesApply)
const quiet = computed(() => amountSign(props.d.figures.income) === 0 && amountSign(props.d.figures.expenses) === 0)
const result = computed(() => (amountSign(props.d.figures.result) > 0 ? `+${m(props.d.figures.result)}` : m(props.d.figures.result)))
/** What is overdue today, each side with its link: only the sides that have something. */
const overdue = computed(() => [
  { key: 'collect', amount: props.d.receivables.overdue, currency: props.d.receivables.currency, to: props.overdueCollectTo },
  { key: 'pay', amount: props.d.payables.overdue, currency: props.d.payables.currency, to: props.overduePayTo },
].filter(o => amountSign(o.amount) > 0))
/** What the result leaves out: it is provisional (expenses only count in accrual for depreciation). */
const gaps = computed(() => [
  props.d.incompleteExpenses ? { key: 'rate', text: t(`accounting.dashboard.figures.${b.value}.missingRate`, { n: props.d.incompleteExpenses }, props.d.incompleteExpenses), link: t('accounting.dashboard.figures.reviewExpenses'), to: props.incompleteTo } : null,
  !cash.value && props.d.unknownDepreciation ? { key: 'dep', text: t('accounting.dashboard.figures.missingDepreciation'), link: t('accounting.dashboard.figures.reviewAssets'), to: props.assetsTo } : null,
].filter(g => g !== null))
const explain = ref(false)
const cue = computed(() => (cash.value ? t('accounting.dashboard.figures.toCashFlow') : ''))
// The same marks as the charts (accounting-home-glance, UI review round 1): income sage, expenses coral.
const incomeKey = chartFill('sage')
const expensesKey = chartFill('rose')
</script>

<template>
  <div class="card bg-base-100 figs-wrap">
    <!-- another currency: the income leads, the result is not available -->
    <div v-if="noExpenses" class="card-body p-0 figs figs-two [&_p]:grow-0">
      <section class="fig fig-lead" :aria-labelledby="`${uid}-i`">
        <div class="fig-head">
          <span class="chart-key-bar" :style="{ background: incomeKey }" aria-hidden="true" />
          <h3 :id="`${uid}-i`" class="text-sm font-semibold">{{ t(`accounting.dashboard.figures.${b}.incomeIn`, { currency: d.currency }) }}</h3>
        </div>
        <AccountingDashboardFigureLink :to="incomeTo" :value="m(d.figures.income)" :cue="cue || t('accounting.dashboard.figures.seeInvoices')" size="xl" />
        <p v-if="amountSign(d.figures.income) === 0" class="text-sm font-semibold">{{ t(`accounting.dashboard.figures.${b}.noIncome`) }}</p>
        <p class="text-meta muted">{{ t(`accounting.dashboard.figures.${cash ? (amountSign(d.figures.adjustmentsIn) > 0 ? 'incomeCashAdjustments' : 'incomeCash') : 'incomeAccrual'}`, { amount: m(d.figures.adjustmentsIn) }) }}</p>
        <p v-if="overdue.length" class="overdue-line">
          <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
          <span>{{ t('accounting.dashboard.figures.overdue') }}
            <template v-for="(o, k) in overdue" :key="o.key"><template v-if="k"> · </template><NuxtLink :to="o.to" class="link font-semibold"><span class="num">{{ money(o.amount, o.currency) }}</span> {{ t(`accounting.dashboard.figures.overdue${o.key === 'collect' ? 'Collect' : 'Pay'}`) }}</NuxtLink></template></span>
        </p>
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

    <div v-else class="card-body p-0 figs figs-three [&_p]:grow-0">
      <!-- the result leads -->
      <section class="fig fig-lead" :aria-labelledby="`${uid}-r`">
        <div class="fig-head">
          <h3 :id="`${uid}-r`" class="text-sm font-semibold">{{ gaps.length ? t(`accounting.dashboard.figures.${b}.resultProvisional`) : word('result') }}</h3>
        </div>
        <p class="num text-[2rem] sm:text-[2.375rem] leading-none font-extrabold tracking-tight break-words">{{ result }}</p>
        <!-- what the result leaves out, right under it -->
        <p v-for="g in gaps" :key="g.key" class="gap-line">
          <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
          <span>{{ g.text }} <NuxtLink :to="g.to" class="link font-semibold">{{ g.link }}</NuxtLink></span>
        </p>
        <p class="text-sm">{{ t(`accounting.dashboard.figures.${b}.resultHelp`) }}<template v-if="quiet"> <span class="muted">{{ t('accounting.dashboard.figures.quiet') }}</span></template></p>
        <p v-if="amountSign(d.figures.distributions) > 0" class="text-meta muted">{{ t(`accounting.dashboard.figures.distributions.${b}`, { amount: m(d.figures.distributions) }) }}</p>
        <p v-if="overdue.length" class="overdue-line">
          <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
          <span>{{ t('accounting.dashboard.figures.overdue') }}
            <template v-for="(o, k) in overdue" :key="o.key"><template v-if="k"> · </template><NuxtLink :to="o.to" class="link font-semibold"><span class="num">{{ money(o.amount, o.currency) }}</span> {{ t(`accounting.dashboard.figures.overdue${o.key === 'collect' ? 'Collect' : 'Pay'}`) }}</NuxtLink></template></span>
        </p>
      </section>

      <!-- what it comes from -->
      <section class="fig" :aria-labelledby="`${uid}-i`">
        <div class="fig-head">
          <span class="chart-key-bar" :style="{ background: incomeKey }" aria-hidden="true" />
          <h3 :id="`${uid}-i`" class="text-sm font-semibold">{{ word('income') }}</h3>
        </div>
        <AccountingDashboardFigureLink class="fig-value" :to="incomeTo" :value="m(d.figures.income)" :cue="cue || t('accounting.dashboard.figures.seeInvoices')" />
        <p :id="`${uid}-in-how`" class="text-meta muted" :class="{ 'max-md:hidden': !explain }">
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
        <div :id="`${uid}-out-how`" class="text-meta muted flex flex-col gap-1" :class="{ 'max-md:hidden': !explain }">
          <template v-if="!cash">
            <p>{{ t('accounting.dashboard.figures.expensesAccrual') }}</p>
            <p v-if="amountSign(d.figures.depreciation) !== 0">{{ t('accounting.dashboard.figures.depreciation', { amount: m(d.figures.depreciation) }) }}</p>
            <p v-if="amountSign(d.figures.investments) > 0">{{ t('accounting.dashboard.figures.investments', { amount: m(d.figures.investments) }) }}</p>
          </template>
          <p v-else-if="amountSign(d.figures.adjustmentsOut) > 0">{{ t('accounting.dashboard.figures.expensesCashAdjustments', { amount: m(d.figures.adjustmentsOut) }) }}</p>
          <p v-else>{{ t('accounting.dashboard.figures.expensesCash') }}</p>
          <p v-if="amountSign(d.figures.personnel) > 0">{{ t(`accounting.dashboard.figures.personnel.${b}`, { amount: m(d.figures.personnel) }) }}</p>
        </div>
      </section>
      <!-- on a phone, what income and expenses count is one tap away -->
      <div class="fig-how md:hidden">
        <button type="button" class="btn btn-ghost btn-sm -ml-3" :aria-expanded="explain" :aria-controls="`${uid}-in-how ${uid}-out-how`" @click="explain = !explain">
          <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': explain }" />
          {{ t('accounting.dashboard.figures.how') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Cells of one card: the result first (on a phone, on top, and income and expenses side by side under it). */
.fig { display: flex; flex-direction: column; gap: 0.5rem; padding: 1rem 1.125rem; min-width: 0; }
.fig + .fig { border-top: 1px solid var(--line); }
.fig-lead { gap: 0.625rem; padding-block: 1.125rem; grid-column: 1 / -1; }
.fig-head { display: flex; align-items: center; gap: 0.5rem; }
.fig-how { grid-column: 1 / -1; padding: 0.25rem 1.125rem 0.5rem; border-top: 1px solid var(--line); }
/* What is overdue today, under the result: the incident tone with a mark, never the colour alone. */
.overdue-line { display: flex; align-items: flex-start; gap: 0.375rem; font-size: 0.875rem; color: var(--late); }
.overdue-line :deep(.link) { color: inherit; }
/* A gap in the result: a mark and the words, never the colour alone. */
.gap-line { display: flex; align-items: flex-start; gap: 0.375rem; font-size: 0.875rem; font-weight: 600; }
/* The columns follow the card's width in text units (rem), so larger text gets fewer columns, never a side scroll:
   one under 20rem; income and expenses side by side under the result up to 48rem; then the three in a row (the two
   cells of «no expenses» from 36rem). */
.figs-wrap { container-type: inline-size; }
.figs { display: grid; grid-template-columns: minmax(0, 1fr); }
@container (min-width: 20rem) {
  .figs-three { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .figs-three .fig:not(.fig-lead) { padding: 0.875rem 0.875rem 0.875rem 1.125rem; }
  .figs-three .fig:not(.fig-lead) + .fig:not(.fig-lead) { border-top: 0; border-left: 1px solid var(--line); padding-left: 0.875rem; }
}
@container (min-width: 36rem) {
  .figs-two { grid-template-columns: minmax(0, 1.2fr) minmax(0, 2fr); }
  .figs-two .fig { padding: 1.25rem 1.375rem; }
  .figs-two .fig-lead { grid-column: auto; }
  .figs-two .fig + .fig { border-top: 0; border-left: 1px solid var(--line); }
}
@container (min-width: 48rem) {
  .figs-three { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr); }
  .figs-three .fig, .figs-three .fig:not(.fig-lead), .figs-three .fig:not(.fig-lead) + .fig:not(.fig-lead) { padding: 1.25rem 1.375rem; }
  .figs-three .fig-lead { grid-column: auto; }
  .figs-three .fig + .fig { border-top: 0; border-left: 1px solid var(--line); }
}
</style>
