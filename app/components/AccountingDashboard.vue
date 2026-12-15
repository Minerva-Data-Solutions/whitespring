<script setup lang="ts">
// Comptabilitat › Inici (accounting-treasury OR-5b, UI review rounds 1 to 6; accounting-home-glance, after Akaunting's
// home): everything GET /accounting/dashboard says about one company, each figure linked to the list that explains it.
// The page only asks and shows: every amount, count and month is the server's (`app/utils/dashboard.ts` works out the
// months to ask for and the lists' addresses); what is asked lives in `useDashboardQuery`, the controls in
// AccountingDashboardControls.
//
// In reading order, the same on a phone (one under the other):
//   «Per cobrar» and «Per pagar» side by side, first (today's, whatever the period): the total, one bar of open and
//     overdue, both amounts, and the breakdown by days overdue folded under «Vençut ▾»;
//   «Flux de caixa» at full width (the period, always cash): in up, out down, the change as a line, and at the right
//     «Entrades − Sortides = Variació de caixa», the server's totals;
//   «Resultat del període» (the period, basis and currency chosen): the result, with income and expenses;
//   «Comptes»: today's balances (three and the negative ones, the rest folded);
//   «Detall del període»: by «Facturat», «Ingressos i despeses» in the same style; expenses per category (without
//     depreciation, reconciled with the total under the list) and income per client; with nothing at all in the period
//     (in another currency, typically), one line that says so instead;
//   «Activitat recent»: the latest invoices, expenses and payments, whatever the period.
// States: skeletons of the same shape while the first answer comes (nothing moves); while a new one comes, only what it
// changes is dimmed (the period's blocks; today's and the latest too when the company or the currency changed), and
// «Carregant el trimestre passat…» (the period asked) goes under the controls; a failed load says so with «Torna-ho a
// provar» (never zeros) and keeps every control; a company that never recorded anything (the server's `firstSteps`)
// gets three independent starting points, only the company selector and its accounts, if any. Whether the period has
// anything is the server's `hasActivity` (records, not amounts).
import { amountSign, listLink, monthDays } from '~/utils/dashboard'
import type { ChartItem, ChartSeries } from '~/utils/charts'

const { t, locale } = useI18n()
const { money } = useFormat()
const uid = useId()
const query = useDashboardQuery()
const { data, error, status, refresh, asked } = query

// ---- what the answer says
const d = computed(() => data.value)
const busy = computed(() => status.value === 'pending')
/** While a new answer comes: today's figures (and the latest documents) change only with the company or the currency. */
const scopeChanging = computed(() => {
  if (!busy.value || !d.value) return false
  const a = asked.value
  if ((a.legalEntityId ?? d.value.legalEntity.id) !== d.value.legalEntity.id) return true
  return (a.currency ?? d.value.legalEntity.currency) !== d.value.currency
})
/** While a new answer comes: the cash flow changes with the company, the currency or the months, not with the basis. */
const flowChanging = computed(() => {
  if (!busy.value || !d.value) return false
  const a = asked.value
  return scopeChanging.value || a.from !== d.value.from || a.to !== d.value.to
})
const cash = computed(() => d.value?.basis === 'cash')
const m = (amount: string | null | undefined) => money(amount, d.value?.currency ?? 'EUR')
/** «Gener – desembre del 2026» (`heading`) or «gener – desembre del 2026» inside a sentence. */
function rangeOf(heading: boolean) {
  if (!d.value) return ''
  const { from, to } = d.value
  if (from === to) return formatMonth(from, locale.value, heading)
  if (from.slice(0, 4) === to.slice(0, 4)) {
    const name = new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${from}-01T00:00:00Z`))
    return `${heading ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : name} – ${formatMonth(to, locale.value)}`
  }
  return `${formatMonth(from, locale.value, heading)} – ${formatMonth(to, locale.value)}`
}
const rangeText = computed(() => rangeOf(true))
const todayText = computed(() => (d.value ? new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d.value.today}T00:00:00Z`)) : ''))
const otherCurrency = computed(() => !!d.value && !d.value.expensesApply)
/** While a new answer comes, what shows is the previous one: its subtitle says so, and the status names what is asked. */
const shownRange = computed(() => (busy.value ? t('accounting.dashboard.previousData', { range: rangeOf(false) }) : rangeText.value))
const loadingText = computed(() => t(`accounting.dashboard.loading.${query.period.value}`))
/** The server says it (from records: code review round 5): a company that never recorded anything. */
const firstSteps = computed(() => !!d.value?.firstSteps)

// ---- links to the lists (document dates for «Facturat»; the lists have no «paid on» filter, so «Cobrat i pagat» opens the ledger)
const lq = computed(() => (d.value ? { entity: d.value.legalEntity.id, ...monthDays(d.value.from, d.value.to) } : { entity: '', from: '', to: '' }))
const sales = (q: Record<string, string>) => listLink('/accounting/sales', { tab: 'invoices', legalEntityId: lq.value.entity, ...q })
const spent = (q: Record<string, string>) => listLink('/accounting/expenses', { tab: 'expenses', legalEntityId: lq.value.entity, ...q })
const periodQ = computed(() => ({ from: lq.value.from, to: lq.value.to }))
const issued = 'issued,cancelled'
const flowAnchor = '#dashboard-cash-flow'
const incomeTo = computed(() => (cash.value ? flowAnchor : sales({ status: issued, ...periodQ.value })))
const expensesTo = computed(() => (cash.value ? flowAnchor : spent(periodQ.value)))
const incompleteTo = computed(() => spent(cash.value ? { payment: 'paid', incomplete: 'true' } : { incomplete: 'true', ...periodQ.value }))
/** The company's assets (the list has no «depreciation unknown» filter: the company is what it can narrow). */
const assetsTo = computed(() => listLink('/accounting/expenses', { tab: 'assets', legalEntityId: lq.value.entity }))
const owedLinks = computed(() => ({
  pendingCollect: sales({ paymentStatus: 'unpaid,partial' }), overdueCollect: sales({ paymentStatus: 'overdue' }),
  pendingPay: spent({ payment: 'pending' }), overduePay: spent({ payment: 'overdue' }),
}))

// ---- today: «Per cobrar» and «Per pagar», always both (one with nothing pending says so in one line)
const owedSides = computed(() => (d.value
  ? ([
      { key: 'receivables', data: d.value.receivables, all: owedLinks.value.pendingCollect, overdue: owedLinks.value.overdueCollect },
      { key: 'payables', data: d.value.payables, all: owedLinks.value.pendingPay, overdue: owedLinks.value.overduePay },
    ] as const)
  : []))

// ---- charts: in up, out down, the change (or the result) as a line; the totals at the right are the server's
// A chart with nothing at all in the period says so instead of drawing empty axes.
const monthKeys = computed(() => d.value?.months.map(x => x.month) ?? [])
const quiet = (keys: ('cashIn' | 'cashOut' | 'income' | 'expenses')[]) => !d.value?.months.some(x => keys.some(k => amountSign(x[k]) !== 0))
const cashMonths = computed(() => (quiet(['cashIn', 'cashOut']) && !d.value?.months.some(x => x.cashCount) ? [] : monthKeys.value))
/** The months with any movement, from the server's record counts (depreciation has no record: its amount says it). */
const cashActive = computed(() => d.value?.months.map(x => x.cashCount > 0) ?? [])
const accrualActive = computed(() => d.value?.months.map(x => x.accrualCount > 0 || amountSign(x.expenses) !== 0) ?? [])
const accrualMonths = computed(() => (quiet(otherCurrency.value ? ['income'] : ['income', 'expenses']) && !accrualActive.value.some(Boolean) ? [] : monthKeys.value))
const cashIn = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.cashFlow.in'), short: t('accounting.dashboard.cashFlow.inShort'), values: d.value?.months.map(x => x.cashIn) ?? [], tone: 'sage' }))
const cashOut = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.cashFlow.out'), short: t('accounting.dashboard.cashFlow.outShort'), values: d.value?.months.map(x => x.cashOut) ?? [], tone: 'rose' }))
const cashNet = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.cashFlow.net'), short: t('accounting.dashboard.cashFlow.netShort'), values: d.value?.months.map(x => x.net) ?? [] }))
// Expenses in another currency do not apply: unknown in the chart («—»), never 0; so is the result.
const accIn = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.incomeExpenses.income'), short: t('accounting.dashboard.incomeExpenses.incomeShort'), values: d.value?.months.map(x => x.income) ?? [], tone: 'sage' }))
const accOut = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.incomeExpenses.expenses'), short: t('accounting.dashboard.incomeExpenses.expensesShort'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.expenses)) ?? [], tone: 'rose' }))
const accResult = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.incomeExpenses.result'), short: t('accounting.dashboard.incomeExpenses.resultShort'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.result)) ?? [] }))
const accTotals = computed(() => (d.value
  ? { in: d.value.figures.income, out: otherCurrency.value ? null : d.value.figures.expenses, net: otherCurrency.value ? null : d.value.figures.result }
  : { in: null, out: null, net: null }))
const cashMeta = computed(() => (d.value ? `${shownRange.value} · ${d.value.currency} · ${t('accounting.dashboard.bases.cash')}` : ''))

// ---- where it goes, where it comes from
const categoryItems = computed<ChartItem[]>(() => (d.value?.expensesByCategory ?? []).map(c => (c.kind === 'personnel'
  ? { label: t('accounting.dashboard.byCategory.personnel'), amount: c.amount, linkLabel: t('accounting.dashboard.byCategory.openPersonnel'), to: '/accounting/people' }
  : {
      label: c.category.name, amount: c.amount, linkLabel: t(`accounting.dashboard.byCategory.open.${d.value!.basis}`, { name: c.category.name }),
      to: spent(cash.value ? { categoryId: c.category.id, payment: 'paid' } : { categoryId: c.category.id, ...periodQ.value }),
    })))
const clientItems = computed<ChartItem[]>(() => (d.value?.incomeByClient ?? []).map(c => ({
  label: c.name ?? t('accounting.dashboard.byClient.others'), amount: c.amount, linkLabel: c.name ? t('accounting.dashboard.byClient.open', { name: c.name }) : undefined,
  to: c.clientId ? sales(cash.value ? { clientId: c.clientId } : { clientId: c.clientId, status: issued, ...periodQ.value }) : undefined,
})))
const named = (list: { clientId: string | null }[]) => list.filter(c => c.clientId).length
/** What of `expenses` is not in the categories (depreciation; in cash, the accounts' adjustments): the server's figure. */
const apartAmount = computed(() => (d.value ? (cash.value ? d.value.figures.adjustmentsOut : d.value.figures.depreciation) : null))
const hasApart = computed(() => amountSign(apartAmount.value) !== 0)
/** Under the categories: «Per categoria X + amortització Y = despeses Z», every amount the server's; with nothing apart,
 *  what they add up to. */
const categoryFooter = computed(() => {
  const f = d.value?.figures
  if (!f || f.recordedExpenses === null) return ''
  return hasApart.value
    ? t(`accounting.dashboard.byCategory.reconcile.${d.value!.basis}`, { recorded: m(f.recordedExpenses), apart: m(apartAmount.value), total: m(f.expenses) })
    : t(`accounting.dashboard.byCategory.recorded.${d.value!.basis}`, { amount: m(f.recordedExpenses) })
})
const categoryEmpty = computed(() => {
  if (!d.value) return ''
  if (otherCurrency.value) return t('accounting.dashboard.byCategory.notApply', { currency: d.value.legalEntity.currency, chosen: d.value.currency })
  return hasApart.value ? t(`accounting.dashboard.byCategory.onlyApart.${d.value.basis}`) : t(`accounting.dashboard.byCategory.none.${d.value.basis}`)
})
const categorySubtitle = computed(() => (!d.value || otherCurrency.value ? undefined : !cash.value || hasApart.value ? t(`accounting.dashboard.byCategory.subtitle.${d.value.basis}`) : undefined))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.home.title')" :subtitle="t('accounting.pages.home.subtitle')">
      <template #actions>
        <NuxtLink to="/accounting/sales?tab=invoices&new=1" class="btn btn-primary btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.dashboard.newInvoice') }}</NuxtLink>
        <NuxtLink to="/accounting/expenses/new" class="btn btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.dashboard.newExpense') }}</NuxtLink>
      </template>
    </PageHeader>

    <AccountingDashboardControls :query="query" :minimal="firstSteps && !busy" />
    <p v-if="busy && d" class="-mt-2 sm:-mt-4 text-sm font-semibold inline-flex items-center gap-2" role="status"><span class="loading loading-spinner loading-xs" aria-hidden="true" />{{ loadingText }}</p>

    <!-- states -->
    <div v-if="error" class="card bg-base-100">
      <LoadError :title="t('accounting.dashboard.loadFailed')" :text="t('accounting.dashboard.loadFailedText')" @retry="refresh()" />
    </div>

    <!-- skeletons of the same shape: the two cards, the cash flow, the period's figures -->
    <div v-else-if="!d" class="flex flex-col gap-4 sm:gap-6" role="status" :aria-label="t('app.loading')">
      <div class="pair-wrap">
        <div class="pair gap-4 sm:gap-6">
          <div v-for="n in 2" :key="n" class="card bg-base-100 h-[15.5rem]">
            <div class="card-body gap-3.5"><div class="bone h-5 w-32" /><div class="bone h-8 w-56 max-w-full" /><div class="bone h-3.5 w-full" /><div class="grid grid-cols-2 gap-4"><div class="bone h-12" /><div class="bone h-12" /></div></div>
          </div>
        </div>
      </div>
      <div class="card bg-base-100 h-[24rem]">
        <div class="card-body gap-3"><div class="bone h-5 w-40" /><div class="bone h-3.5 w-80 max-w-full" /><div class="bone flex-1 w-full" /></div>
      </div>
      <div class="card bg-base-100 h-[10.5rem]" />
    </div>
    <div v-else class="flex flex-col gap-4 sm:gap-6" :aria-busy="busy || undefined">
      <!-- a company with nothing yet: three independent starting points -->
      <section v-if="firstSteps" class="card bg-base-100" :aria-labelledby="`${uid}-first`">
        <div class="card-body gap-4 [&_p]:grow-0">
          <div>
            <h2 :id="`${uid}-first`" class="section-title">{{ t('accounting.dashboard.firstSteps.title', { entity: d.legalEntity.name }) }}</h2>
            <p class="text-sm muted mt-1 max-w-2xl">{{ t('accounting.dashboard.firstSteps.text') }}</p>
          </div>
          <ul class="grid gap-3 md:grid-cols-3">
            <li v-for="s in ([
              { key: 'invoice', to: '/accounting/sales?tab=invoices&new=1' },
              { key: 'expense', to: '/accounting/expenses/new' },
              { key: 'accounts', to: '/accounting/settings#cfg-banks' },
            ] as const)" :key="s.key" class="start"
            >
              <NuxtLink :to="s.to" class="start-link group">{{ t(`accounting.dashboard.firstSteps.${s.key}`) }}<AppIcon name="right" :size="16" class="shrink-0 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5" /></NuxtLink>
              <p class="text-sm muted">{{ t(`accounting.dashboard.firstSteps.${s.key}Text`) }}</p>
            </li>
          </ul>
        </div>
      </section>

      <template v-else>
        <!-- today, whatever the period: what is owed to us and what we owe -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-today`">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 :id="`${uid}-today`" class="text-lg font-bold">{{ t('accounting.dashboard.sections.today', { date: todayText }) }}</h2>
            <p class="text-sm muted">{{ t('accounting.dashboard.sections.todayHelp') }}</p>
          </div>
          <div class="pair-wrap">
          <div class="pair items-start gap-4 sm:gap-6 dim" :class="{ 'is-dim': scopeChanging }">
            <AccountingDashboardOutstanding
              v-for="s in owedSides" :key="s.key"
              :title="t(`accounting.dashboard.${s.key}.title`)" :count-key="`accounting.dashboard.${s.key}.count`" :data="s.data"
              :all-to="s.all" :all-what="t(`accounting.dashboard.${s.key}.allWhat`)"
              :overdue-to="s.overdue" :overdue-label="t(`accounting.dashboard.${s.key}.seeOverdue`)"
              :overdue-none="t(`accounting.dashboard.${s.key}.overdueNone`)" :none="t(`accounting.dashboard.${s.key}.none`)"
              :aging-name="t('accounting.dashboard.outstanding.agingOf', { what: t(`accounting.dashboard.${s.key}.title`) })" :heading-level="3"
            >
              <p v-if="s.key === 'payables' && d.payables.incompleteCount" class="text-meta flex items-start gap-1.5">
                <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
                <span>{{ t('accounting.dashboard.payables.incomplete', { n: d.payables.incompleteCount }, d.payables.incompleteCount) }}
                  <NuxtLink :to="spent({ payment: 'pending', incomplete: 'true' })" class="link font-semibold">{{ t('accounting.dashboard.figures.seeIncomplete') }}</NuxtLink></span>
              </p>
            </AccountingDashboardOutstanding>
          </div>
          </div>
        </section>

        <!-- the period's cash flow, always cash: in up, out down, the change as a line, the totals at the right -->
        <div id="dashboard-cash-flow" class="scroll-mt-20 min-w-0 dim" :class="{ 'is-dim': flowChanging }">
          <ChartMonthlyBars
            :title="t('accounting.dashboard.cashFlow.title')" :meta="cashMeta" :months="cashMonths" :inflow="cashIn" :outflow="cashOut" :line="cashNet" :how="t('accounting.dashboard.cashFlow.how')"
            :totals="d.cashTotals" :active="cashActive" :currency="d.currency"
          />
        </div>

        <!-- the period: how are we doing? -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-period`">
          <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 :id="`${uid}-period`" class="text-lg font-bold">{{ t('accounting.dashboard.sections.period') }}</h2>
              <p class="text-sm muted">{{ shownRange }} · {{ d.legalEntity.name }} · {{ d.currency }}</p>
            </div>
            <AccountingDashboardBasis :query="query" />
          </div>
          <div class="dim" :class="{ 'is-dim': busy }">
            <AccountingDashboardSummary
              :d="d" :income-to="incomeTo" :expenses-to="expensesTo" :incomplete-to="incompleteTo" :assets-to="assetsTo"
              :overdue-collect-to="owedLinks.overdueCollect" :overdue-pay-to="owedLinks.overduePay"
            />
          </div>
        </section>

        <AccountingDashboardAccounts class="dim" :class="{ 'is-dim': scopeChanging }" :accounts="d.accounts" :unassigned="d.unassigned" :currency="d.currency" :heading-level="2" />

        <!-- the period, where it goes and where it comes from -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-detail`">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 :id="`${uid}-detail`" class="text-lg font-bold">{{ t('accounting.dashboard.sections.detail') }}</h2>
            <p class="text-sm muted">{{ shownRange }} · {{ d.currency }} · {{ t(`accounting.dashboard.bases.${d.basis}`) }}</p>
          </div>
          <!-- nothing at all in the period (in another currency, typically): one line instead of empty charts and lists -->
          <div v-if="!d.hasActivity" class="card card-quiet bg-base-100 dim" :class="{ 'is-dim': busy }">
            <p class="card-body py-4 text-sm flex-row items-start gap-2">
              <AppIcon name="help" :size="16" class="mt-0.5 shrink-0" />
              <span>{{ otherCurrency ? t('accounting.dashboard.sections.detailNoneCurrency', { currency: d.currency, companyCurrency: d.legalEntity.currency }) : t('accounting.dashboard.sections.detailNone') }}</span>
            </p>
          </div>
          <div v-else class="card card-quiet bg-base-100 dim" :class="{ 'is-dim': busy }">
            <!-- by «Facturat», income and expenses in the cash flow's style (by «Cobrat i pagat» it is the cash flow above) -->
            <div v-if="!cash" class="border-b border-[var(--line)]">
              <ChartMonthlyBars
                :title="t('accounting.dashboard.incomeExpenses.title')" :months="accrualMonths" :inflow="accIn" :outflow="accOut" :line="accResult" :how="t('accounting.dashboard.incomeExpenses.how')"
                :totals="accTotals" :active="accrualActive" :currency="d.currency" :heading-level="3" signed bare
              />
            </div>
            <div class="pair-wrap">
            <div class="pair divided">
              <AccountingDashboardBreakdown
                :title="t(`accounting.dashboard.byCategory.title.${d.basis}`)" :subtitle="categorySubtitle" :items="categoryItems" :currency="d.currency" tone="rose" bare
                :count-text="t('accounting.dashboard.byCategory.count', { n: categoryItems.length }, categoryItems.length)"
                :empty="categoryEmpty"
              >
                <template v-if="categoryFooter && categoryItems.length" #footer>
                  <p class="text-meta font-semibold num border-t border-[var(--line)] pt-2.5">{{ categoryFooter }}</p>
                </template>
              </AccountingDashboardBreakdown>
              <AccountingDashboardBreakdown
                :title="t(`accounting.dashboard.byClient.title.${d.basis}`)" :items="clientItems" :currency="d.currency" tone="sage" keep-order bare
                :count-text="t('accounting.dashboard.byClient.count', { n: named(d.incomeByClient) }, named(d.incomeByClient))"
                :empty="t(`accounting.dashboard.byClient.none.${d.basis}`)"
              />
            </div>
            </div>
          </div>
        </section>

        <AccountingDashboardLatest
          class="dim" :class="{ 'is-dim': scopeChanging }"
          :latest="d.latest" :currency="d.currency" :company-currency="d.legalEntity.currency"
          :expenses-apply="d.expensesApply" :legal-entity-id="d.legalEntity.id" :entity-name="d.legalEntity.name"
        />
      </template>

      <!-- with nothing yet, the accounts still show when there are some -->
      <AccountingDashboardAccounts v-if="firstSteps && d.accounts.length" :accounts="d.accounts" :unassigned="d.unassigned" :currency="d.currency" />
    </div>
  </div>
</template>

<style scoped>
/* While a new answer comes, what it will change is dimmed (the rest stays as it is: it does not change). */
.dim { transition: opacity 150ms; }
.dim.is-dim { opacity: .55; }
@media (prefers-reduced-motion: reduce) { .dim { transition: none; } }
/* Skeletons: soft hairline-coloured blocks (DaisyUI's `skeleton` is ink in this theme), still with reduced motion. */
.bone { border-radius: 6px; background: var(--line); animation: bone 1.4s ease-in-out infinite; }
@keyframes bone { 50% { opacity: .55; } }
@media (prefers-reduced-motion: reduce) { .bone { animation: none; } }
/* Cells of one card: a light rule between them (under each other on a phone, side by side from `lg`). */
.divided > * + * { border-top: 1px solid var(--line); }
/* Two cards (or cells) side by side only when each has about 22rem: measured on the content, in text units, so larger
   text keeps them one under the other (round 8), whatever the window. */
.pair-wrap { container-type: inline-size; }
.pair { display: grid; grid-template-columns: minmax(0, 1fr); }
@container (min-width: 46rem) {
  .pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .divided > * + * { border-top: 0; border-left: 1px solid var(--line); }
}
/* First steps: three equal starting points, none of them the first. */
.start { display: flex; flex-direction: column; gap: 0.375rem; padding: 0.875rem 1rem; border: 1px solid var(--line); border-radius: var(--radius-box); }
.start-link { display: inline-flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-weight: 700; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in oklab, currentColor 40%, transparent); }
.start-link:hover { text-decoration-color: currentColor; }
.start:has(.start-link:hover) { background: var(--hover); }
</style>
