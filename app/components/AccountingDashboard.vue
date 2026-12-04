<script setup lang="ts">
// Comptabilitat › Inici (accounting-treasury OR-5b, UI review rounds 1 to 4): everything GET /accounting/dashboard says
// about one company, each figure linked to the list that explains it. The page only asks and shows: every amount, count
// and month is the server's (`app/utils/dashboard.ts` works out the months to ask for and the lists' addresses); what
// is asked lives in `useDashboardQuery`, the controls in AccountingDashboardControls.
//
// Four blocks, each one card, in reading order, the same on a phone. The strong edge is only for the first two (the answer
// and what needs action); the detail and the recent activity are quiet cards (a hairline); inside, spacing and light rules:
//   «Resultat del període» (the period, basis and currency chosen): the result, with income and expenses;
//   «Situació d'avui · 4 de desembre» (whatever the period), right after it: «Per cobrar» and «Per pagar» side by side,
//     each with its overdue part as the call to act and the breakdown by days overdue folded (one that has nothing is one
//     line), and the accounts' balances (flat rows, three and the negative ones, the rest folded);
//   «Detall del període»: the monthly charts (in «Cobrat i pagat» both are the same one, so only the cash flow), expenses
//     per category (without depreciation, reconciled with the total under the list) and income per client; with nothing
//     at all in the period (in another currency, typically), one line that says so instead;
//   «Activitat recent»: the latest invoices, expenses and payments, whatever the period.
// States: skeletons of the same shape while the first answer comes (nothing moves); while a new one comes, only what it
// changes is dimmed (the period's blocks; today's and the latest too when the company or the currency changed), their
// subtitles say «Dades anteriors: gener – desembre del 2025» and «Carregant el trimestre passat…» (the period asked)
// goes under the period's title; a failed load says so with «Torna-ho a provar» (never zeros) and keeps every control;
// a company that never recorded anything (the server's `firstSteps`: no invoice, expense, payment or treasury movement
// ever, no account with an opening balance) gets three independent starting points, only the company selector and its
// accounts, if any. Whether the period has anything is the server's `hasActivity` (records, not amounts).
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

// ---- today: a side with nothing pending is one line, the others share the row
const nothing = (o: { count: number, total: string }) => o.count === 0 && amountSign(o.total) === 0
const owedSides = computed(() => (d.value
  ? ([
      { key: 'receivables', data: d.value.receivables, all: owedLinks.value.pendingCollect, overdue: owedLinks.value.overdueCollect },
      { key: 'payables', data: d.value.payables, all: owedLinks.value.pendingPay, overdue: owedLinks.value.overduePay },
    ] as const)
  : []))
const owedFull = computed(() => owedSides.value.filter(s => !nothing(s.data)))
const owedNone = computed(() => owedSides.value.filter(s => nothing(s.data)))
/** «Per cobrar» reads first: with nothing to collect and something to pay, its line goes above the card of «Per pagar». */
const noneFirst = computed(() => owedFull.value.length === 1 && owedFull.value[0]!.key === 'payables')

// ---- charts
const monthKeys = computed(() => d.value?.months.map(x => x.month) ?? [])
// A chart with nothing at all in the period says so instead of drawing empty axes.
const quiet = (keys: ('cashIn' | 'cashOut' | 'income' | 'expenses')[]) => !d.value?.months.some(x => keys.some(k => amountSign(x[k]) !== 0))
const cashMonths = computed(() => (quiet(['cashIn', 'cashOut']) && !d.value?.months.some(x => x.cashCount) ? [] : monthKeys.value))
/** The months with any movement, from the server's record counts (depreciation has no record: its amount says it). */
const cashActive = computed(() => d.value?.months.map(x => x.cashCount > 0) ?? [])
const accrualActive = computed(() => d.value?.months.map(x => x.accrualCount > 0 || amountSign(x.expenses) !== 0) ?? [])
const accrualMonths = computed(() => (quiet(otherCurrency.value ? ['income'] : ['income', 'expenses']) && !accrualActive.value.some(Boolean) ? [] : monthKeys.value))
const cashBars = computed<ChartSeries[]>(() => [
  { label: t('accounting.dashboard.cashFlow.in'), short: t('accounting.dashboard.cashFlow.inShort'), values: d.value?.months.map(x => x.cashIn) ?? [], tone: 'teal', strong: true },
  { label: t('accounting.dashboard.cashFlow.out'), short: t('accounting.dashboard.cashFlow.outShort'), values: d.value?.months.map(x => x.cashOut) ?? [], tone: 'sand' },
])
const cashLine = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.cashFlow.net'), short: t('accounting.dashboard.cashFlow.netShort'), values: d.value?.months.map(x => x.net) ?? [], tone: 'sky' }))
// Expenses in another currency do not apply: unknown in the chart («—»), never 0; so is the result.
const accrualBars = computed<ChartSeries[]>(() => [
  { label: t('accounting.dashboard.incomeExpenses.income'), short: t('accounting.dashboard.incomeExpenses.incomeShort'), values: d.value?.months.map(x => x.income) ?? [], tone: 'teal', strong: true },
  { label: t('accounting.dashboard.incomeExpenses.expenses'), short: t('accounting.dashboard.incomeExpenses.expensesShort'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.expenses)) ?? [], tone: 'sand' },
])
const accrualLine = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.incomeExpenses.result'), short: t('accounting.dashboard.incomeExpenses.resultShort'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.result)) ?? [], tone: 'sky' }))

// ---- where it goes, where it comes from
const categoryItems = computed<ChartItem[]>(() => (d.value?.expensesByCategory ?? []).map(c => ({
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

    <!-- states -->
    <div v-if="error" class="card bg-base-100">
      <LoadError :title="t('accounting.dashboard.loadFailed')" :text="t('accounting.dashboard.loadFailedText')" @retry="refresh()" />
    </div>

    <div v-else-if="!d" class="flex flex-col gap-8" role="status" :aria-label="t('app.loading')">
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-baseline gap-3"><div class="bone h-6 w-52" /><div class="bone h-3.5 w-72 max-w-full" /></div>
        <div class="card bg-base-100">
          <div class="grid md:grid-cols-[1.2fr_1fr_1fr] md:h-[10.5rem]">
            <div v-for="n in 3" :key="n" class="flex flex-col gap-3 p-[1.125rem] md:p-[1.375rem]" :class="n > 1 ? 'border-t md:border-t-0 md:border-l border-[var(--line)]' : ''"><div class="bone h-4 w-24" /><div class="bone w-40 max-w-full" :class="n === 1 ? 'h-9' : 'h-6'" /><div class="bone h-3 w-full" /></div>
          </div>
          <div class="border-t border-[var(--line)] px-[1.125rem] md:px-[1.375rem] py-3.5 flex flex-col lg:flex-row gap-2 lg:gap-8"><div class="bone h-4 w-60 max-w-full" /><div class="bone h-4 w-60 max-w-full" /></div>
        </div>
      </div>
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-baseline gap-3"><div class="bone h-6 w-60" /><div class="bone h-3.5 w-80 max-w-full" /></div>
        <div class="card bg-base-100 grid lg:grid-cols-2">
          <div v-for="n in 2" :key="n" class="h-[17rem] p-[1.125rem] sm:p-6 flex flex-col gap-3" :class="n > 1 ? 'border-t lg:border-t-0 lg:border-l border-[var(--line)]' : ''"><div class="bone h-5 w-36" /><div class="bone h-8 w-44" /><div class="bone h-3 w-full" /><div class="bone h-4 w-3/4" /><div class="bone h-12 w-full" /></div>
        </div>
      </div>
    </div>

    <div v-else class="flex flex-col gap-8" :aria-busy="busy || undefined">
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
        <!-- the period: how are we doing? -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-period`">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 :id="`${uid}-period`" class="text-lg font-bold">{{ t('accounting.dashboard.sections.period') }}</h2>
            <p class="text-sm muted">{{ shownRange }} · {{ d.legalEntity.name }} · {{ d.currency }} · {{ t(`accounting.dashboard.bases.${d.basis}`) }}</p>
            <p v-if="busy" class="w-full text-sm font-semibold inline-flex items-center gap-2" role="status"><span class="loading loading-spinner loading-xs" aria-hidden="true" />{{ loadingText }}</p>
          </div>
          <div class="dim" :class="{ 'is-dim': busy }">
            <AccountingDashboardSummary
              :d="d" :income-to="incomeTo" :expenses-to="expensesTo" :incomplete-to="incompleteTo" :assets-to="assetsTo"
              :overdue-collect-to="owedLinks.overdueCollect" :overdue-pay-to="owedLinks.overduePay"
            />
          </div>
        </section>

        <!-- today, whatever the period -->
        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-today`">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 :id="`${uid}-today`" class="text-lg font-bold">{{ t('accounting.dashboard.sections.today', { date: todayText }) }}</h2>
            <!-- on a phone the explanations that repeat what the blocks say are left out (UI review round 5) -->
            <p class="text-sm muted max-md:hidden">{{ t('accounting.dashboard.sections.todayHelp') }}</p>
          </div>
          <div class="card bg-base-100 dim" :class="{ 'is-dim': scopeChanging }">
            <ul v-if="noneFirst" class="flex flex-col border-b border-[var(--line)]">
              <li v-for="s in owedNone" :key="s.key" class="owed-none">
                <span class="grid place-items-center size-5 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="11" /></span>
                <span><span class="font-semibold">{{ t(`accounting.dashboard.${s.key}.title`) }} · {{ s.data.currency }}</span><span class="muted"> — {{ t(`accounting.dashboard.${s.key}.none`) }}</span></span>
              </li>
            </ul>
            <div v-if="owedFull.length" class="grid" :class="owedFull.length === 2 ? 'lg:grid-cols-2 divided' : ''">
              <AccountingDashboardOutstanding
                v-for="s in owedFull" :key="s.key" :wide="owedFull.length === 1"
                :title="t(`accounting.dashboard.${s.key}.title`)" :help="t(`accounting.dashboard.${s.key}.help`)"
                :count-key="`accounting.dashboard.${s.key}.count`" :count-header="t(`accounting.dashboard.${s.key}.countHeader`)" :data="s.data"
                :all-to="s.all" :all-label="t(`accounting.dashboard.${s.key}.seeAll`)"
                :overdue-title="t(`accounting.dashboard.${s.key}.overdueTitle`)" :overdue-to="s.overdue" :overdue-label="t(`accounting.dashboard.${s.key}.seeOverdue`)"
                :overdue-none="t(`accounting.dashboard.${s.key}.overdueNone`)"
              >
                <p v-if="s.key === 'payables' && d.payables.incompleteCount" class="text-meta flex items-start gap-1.5">
                  <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
                  <span>{{ t('accounting.dashboard.payables.incomplete', { n: d.payables.incompleteCount }, d.payables.incompleteCount) }}
                    <NuxtLink :to="spent({ payment: 'pending', incomplete: 'true' })" class="link font-semibold">{{ t('accounting.dashboard.figures.seeIncomplete') }}</NuxtLink></span>
                </p>
              </AccountingDashboardOutstanding>
            </div>
            <ul v-if="owedNone.length && !noneFirst" class="flex flex-col" :class="owedFull.length ? 'border-t border-[var(--line)]' : ''">
              <li v-for="s in owedNone" :key="s.key" class="owed-none">
                <span class="grid place-items-center size-5 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="11" /></span>
                <span><span class="font-semibold">{{ t(`accounting.dashboard.${s.key}.title`) }} · {{ s.data.currency }}</span><span class="muted"> — {{ t(`accounting.dashboard.${s.key}.none`) }}</span></span>
                <span v-if="s.key === 'payables' && d.payables.incompleteCount" class="text-meta w-full">{{ t('accounting.dashboard.payables.incomplete', { n: d.payables.incompleteCount }, d.payables.incompleteCount) }}
                  <NuxtLink :to="spent({ payment: 'pending', incomplete: 'true' })" class="link font-semibold">{{ t('accounting.dashboard.figures.seeIncomplete') }}</NuxtLink></span>
              </li>
            </ul>
            <div class="border-t border-[var(--line)]">
              <AccountingDashboardAccounts :accounts="d.accounts" :unassigned="d.unassigned" :currency="d.currency" bare />
            </div>
          </div>
        </section>

        <!-- the period, month by month and where it goes -->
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
            <!-- side by side only on a wide screen: below ~480 px a chart drops to its monthly net -->
            <div class="grid" :class="cash ? '' : '2xl:grid-cols-2 divided'">
              <div id="dashboard-cash-flow" class="scroll-mt-20 min-w-0">
                <ChartMonthlyBars
                  :title="t('accounting.dashboard.cashFlow.title')" :months="cashMonths" :bars="cashBars" :line="cashLine" :active="cashActive"
                  :line-title="t('accounting.dashboard.cashFlow.netTitle')" :line-help="t('accounting.dashboard.cashFlow.netHelp')"
                  :compact-labels="[t('accounting.dashboard.cashFlow.viewAll'), t('accounting.dashboard.cashFlow.viewNet')]"
                  :currency="d.currency" :heading-level="3" compact-line-only bare
                />
              </div>
              <ChartMonthlyBars
                v-if="!cash" :title="t('accounting.dashboard.incomeExpenses.title')" :months="accrualMonths" :bars="accrualBars" :line="accrualLine" :active="accrualActive"
                :line-title="t('accounting.dashboard.incomeExpenses.resultTitle')" :currency="d.currency" :heading-level="3" bare
              />
            </div>
            <div class="grid lg:grid-cols-2 divided border-t border-[var(--line)]">
              <AccountingDashboardBreakdown
                :title="t(`accounting.dashboard.byCategory.title.${d.basis}`)" :subtitle="categorySubtitle" :items="categoryItems" :currency="d.currency" tone="sand" bare
                :count-text="t('accounting.dashboard.byCategory.count', { n: categoryItems.length }, categoryItems.length)"
                :empty="categoryEmpty"
              >
                <template v-if="categoryFooter && categoryItems.length" #footer>
                  <p class="text-meta font-semibold num border-t border-[var(--line)] pt-2.5">{{ categoryFooter }}</p>
                </template>
              </AccountingDashboardBreakdown>
              <AccountingDashboardBreakdown
                :title="t(`accounting.dashboard.byClient.title.${d.basis}`)" :items="clientItems" :currency="d.currency" tone="teal" keep-order bare
                :count-text="t('accounting.dashboard.byClient.count', { n: named(d.incomeByClient) }, named(d.incomeByClient))"
                :empty="t(`accounting.dashboard.byClient.none.${d.basis}`)"
              />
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
@media (min-width: 1024px) { .divided.lg\:grid-cols-2 > * + * { border-top: 0; border-left: 1px solid var(--line); } }
@media (min-width: 1536px) { .divided.\32xl\:grid-cols-2 > * + * { border-top: 0; border-left: 1px solid var(--line); } }
/* A side of «Situació d'avui» with nothing pending: one line. */
.owed-none { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.625rem; padding: 0.75rem 1.125rem; font-size: 0.875rem; }
.owed-none + .owed-none { border-top: 1px solid var(--line); }
@media (min-width: 640px) { .owed-none { padding-inline: 1.5rem; } }
/* First steps: three equal starting points, none of them the first. */
.start { display: flex; flex-direction: column; gap: 0.375rem; padding: 0.875rem 1rem; border: 1px solid var(--line); border-radius: var(--radius-box); }
.start-link { display: inline-flex; align-items: center; justify-content: space-between; gap: 0.5rem; font-weight: 700; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in oklab, currentColor 40%, transparent); }
.start-link:hover { text-decoration-color: currentColor; }
.start:has(.start-link:hover) { background: var(--hover); }
</style>
