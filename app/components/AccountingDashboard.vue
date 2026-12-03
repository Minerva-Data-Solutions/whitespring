<script setup lang="ts">
// Comptabilitat › Inici (accounting-treasury OR-5b): everything GET /accounting/dashboard says about one company for a
// period, as Akaunting's home does, but each figure links to the list that explains it. The page only asks and shows:
// every amount, count and month is the server's (`app/utils/dashboard.ts` only works out the months to ask for and the
// lists' addresses).
//
// Controls: company (only with more than one), period (this year by default; this month, this quarter, last quarter,
// the last 12 months, last year or an interval of months, at most 36), currency (only when there is more than one) and
// «Meritació | Caixa» (radio buttons, with what each means in words under them). The basis and the period are
// remembered per browser (`accounting.home`), the company too; all of it is also in the address (`period`, `from`,
// `to`, `basis`, `legalEntityId`, `currency`), so a link opens the same view.
//
// Layout: three figures (income, expenses, result: signed and worded, never only a colour); what is pending to collect
// and to pay today; cash flow and income and expenses per month (in cash they are the same, so only the cash flow);
// expenses per category and income per client; the accounts' balances; the latest invoices, expenses and payments.
// States: skeletons of the same shape while the first answer comes (nothing moves), the last view dimmed while a new
// one comes, a failed load says so with «Torna-ho a provar» (never zeros), a company with nothing yet gets its first
// steps, and what is not added (expenses in another currency, incomplete expenses, unknown depreciation) is said in
// words with a link.
import { DASHBOARD_MAX_MONTHS, DASHBOARD_PERIODS, amountSign, isMonth, listLink, monthChoices, monthCount, monthDays, periodMonths, type Dashboard, type DashboardBasis, type DashboardPeriod } from '~/utils/dashboard'
import type { ChartItem, ChartSeries } from '~/utils/charts'

const { t, locale } = useI18n()
const { money } = useFormat()
const tz = useTz()
const route = useRoute()
const uid = useId()

// ---- what is shown: remembered per browser, and in the address
const prefs = usePersistedRef<{ basis: DashboardBasis, period: DashboardPeriod, from: string, to: string }>('accounting.home', { basis: 'accrual', period: 'thisYear', from: '', to: '' })
const entityPref = usePersistedRef('accounting.homeEntity', '')
const currency = ref('')
useLinkFilters(() => {
  const q = route.query
  const next = { ...prefs.value }
  if (q.basis === 'accrual' || q.basis === 'cash') next.basis = q.basis
  if (DASHBOARD_PERIODS.includes(q.period as DashboardPeriod) && q.period !== 'custom') next.period = q.period as DashboardPeriod
  if (isMonth(q.from) && isMonth(q.to)) Object.assign(next, { period: 'custom', from: q.from, to: q.to })
  prefs.value = next
  if (typeof q.legalEntityId === 'string') entityPref.value = q.legalEntityId
  if (typeof q.currency === 'string' && /^[A-Z]{3}$/.test(q.currency)) currency.value = q.currency
})
// An older stored value may lack a field or carry an unknown one.
if (!DASHBOARD_PERIODS.includes(prefs.value.period)) prefs.value.period = 'thisYear'
if (prefs.value.basis !== 'cash') prefs.value.basis = 'accrual'

const today = computed(() => todayInTz(tz.value))
const range = computed(() => (prefs.value.period === 'custom' ? { from: prefs.value.from, to: prefs.value.to } : periodMonths(prefs.value.period, today.value)))
const rangeOk = computed(() => isMonth(range.value.from) && isMonth(range.value.to) && monthCount(range.value.from, range.value.to) >= 1 && monthCount(range.value.from, range.value.to) <= DASHBOARD_MAX_MONTHS)
const period = computed({
  get: () => prefs.value.period,
  // Choosing «Interval» starts from the months on screen.
  set: (p: DashboardPeriod) => { prefs.value = p === 'custom' ? { ...prefs.value, period: p, ...range.value } : { ...prefs.value, period: p } },
})
const months = computed(() => monthChoices(today.value, 6, [prefs.value.from, prefs.value.to]))
const monthName = (m: string) => formatMonth(m, locale.value, true)

const buildQuery = () => ({
  ...(entityPref.value ? { legalEntityId: entityPref.value } : {}),
  from: range.value.from, to: range.value.to, basis: prefs.value.basis,
  ...(currency.value ? { currency: currency.value } : {}),
})
// The last valid question: an interval being edited (or too long) never asks.
const asked = ref(buildQuery())
watch([range, () => prefs.value.basis, entityPref, currency], () => { if (rangeOk.value) asked.value = buildQuery() })

const { data, error, status, refresh } = await useFetch<Dashboard>('/api/v1/accounting/dashboard', { query: asked, lazy: true })
const { data: entities } = await useFetch<{ id: string, name: string, active: boolean }[]>('/api/v1/legal-entities', { default: () => [], lazy: true })
const entityOptions = computed(() => entities.value.filter(e => e.active || e.id === data.value?.legalEntity.id))
const entity = computed({
  // Before an answer (or when it failed), the server's default: the first active company by name.
  get: () => entityPref.value || data.value?.legalEntity.id || entityOptions.value.find(e => e.active)?.id || '',
  set: (v: string) => { entityPref.value = v; currency.value = '' },
})
// A remembered company that is gone (or an old link) falls back to the default one.
watch(entities, (list) => { if (entityPref.value && list.length && !list.some(e => e.id === entityPref.value)) entityPref.value = '' })
watch(error, (e) => { if (e?.statusCode === 404 && entityPref.value) entityPref.value = '' })
const currencyValue = computed({ get: () => currency.value || data.value?.currency || '', set: (v: string) => { currency.value = v === data.value?.legalEntity.currency ? '' : v } })

// The address follows the controls (only what differs from the defaults), so a link opens this same view.
onMounted(() => {
  watch([prefs, entityPref, currency], () => {
    const p = prefs.value
    const query: Record<string, string> = {
      ...(p.period === 'custom' ? { from: p.from, to: p.to } : p.period !== 'thisYear' ? { period: p.period } : {}),
      ...(p.basis !== 'accrual' ? { basis: p.basis } : {}),
      ...(entityPref.value ? { legalEntityId: entityPref.value } : {}),
      ...(currency.value ? { currency: currency.value } : {}),
    }
    void navigateTo({ query, hash: route.hash }, { replace: true })
  }, { deep: true, immediate: true })
})

// ---- what the answer says
const d = computed(() => data.value)
const busy = computed(() => status.value === 'pending')
const cash = computed(() => d.value?.basis === 'cash')
const m = (amount: string | null | undefined) => money(amount, d.value?.currency ?? 'EUR')
const rangeText = computed(() => {
  if (!d.value) return ''
  const { from, to } = d.value
  if (from === to) return monthName(from)
  if (from.slice(0, 4) === to.slice(0, 4)) {
    const name = new Intl.DateTimeFormat(locale.value, { month: 'long', timeZone: 'UTC' }).format(new Date(`${from}-01T00:00:00Z`))
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} – ${formatMonth(to, locale.value)}`
  }
  return `${monthName(from)} – ${formatMonth(to, locale.value)}`
})
const otherCurrency = computed(() => !!d.value && !d.value.expensesApply)
const noDocuments = computed(() => !!d.value && d.value.currency === d.value.legalEntity.currency
  && !d.value.latest.invoices.length && !d.value.latest.expenses.length && !d.value.latest.payments.length)

const result = computed(() => {
  const r = d.value?.figures.result
  const sign = amountSign(r)
  return {
    sign,
    value: sign > 0 ? `+${m(r)}` : m(r),
    word: t(sign > 0 ? 'accounting.dashboard.figures.profit' : sign < 0 ? 'accounting.dashboard.figures.loss' : 'accounting.dashboard.figures.even'),
  }
})

// ---- links to the lists (document dates for accrual; the lists have no «paid on» filter, so cash opens the ledger)
const lq = computed(() => {
  if (!d.value) return { entity: '', from: '', to: '' }
  const days = monthDays(d.value.from, d.value.to)
  return { entity: d.value.legalEntity.id, ...days }
})
const sales = (q: Record<string, string>) => listLink('/accounting/sales', { tab: 'invoices', legalEntityId: lq.value.entity, ...q })
const spent = (q: Record<string, string>) => listLink('/accounting/expenses', { tab: 'expenses', legalEntityId: lq.value.entity, ...q })
const periodQ = computed(() => ({ from: lq.value.from, to: lq.value.to }))
const issued = 'issued,cancelled'
const incomeTo = computed(() => (cash.value ? '#dashboard-cash-flow' : sales({ status: issued, ...periodQ.value })))
const expensesTo = computed(() => (cash.value ? '#dashboard-cash-flow' : spent(periodQ.value)))
const incompleteTo = computed(() => spent(cash.value ? { payment: 'paid', incomplete: 'true' } : { incomplete: 'true', ...periodQ.value }))

// ---- charts
const monthKeys = computed(() => d.value?.months.map(x => x.month) ?? [])
// A chart with nothing at all in the period says so instead of drawing empty axes.
const quiet = (keys: ('cashIn' | 'cashOut' | 'income' | 'expenses')[]) => !d.value?.months.some(x => keys.some(k => amountSign(x[k]) !== 0))
const cashMonths = computed(() => (quiet(['cashIn', 'cashOut']) ? [] : monthKeys.value))
const accrualMonths = computed(() => (quiet(otherCurrency.value ? ['income'] : ['income', 'expenses']) ? [] : monthKeys.value))
const cashBars = computed<ChartSeries[]>(() => [
  { label: t('accounting.dashboard.cashFlow.in'), values: d.value?.months.map(x => x.cashIn) ?? [], tone: 'sage' },
  { label: t('accounting.dashboard.cashFlow.out'), values: d.value?.months.map(x => x.cashOut) ?? [], tone: 'sand' },
])
const cashLine = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.cashFlow.net'), values: d.value?.months.map(x => x.net) ?? [] }))
// Expenses in another currency do not apply: unknown in the chart («—»), never 0.
const accrualBars = computed<ChartSeries[]>(() => [
  { label: t('accounting.dashboard.incomeExpenses.income'), values: d.value?.months.map(x => x.income) ?? [], tone: 'sage' },
  { label: t('accounting.dashboard.incomeExpenses.expenses'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.expenses)) ?? [], tone: 'sand' },
])
const accrualLine = computed<ChartSeries>(() => ({ label: t('accounting.dashboard.incomeExpenses.result'), values: d.value?.months.map(x => (otherCurrency.value ? null : x.result)) ?? [] }))
const categoryItems = computed<ChartItem[]>(() => (d.value?.expensesByCategory ?? []).map(c => ({
  label: c.category.name, amount: c.amount,
  to: spent(cash.value ? { categoryId: c.category.id, payment: 'paid' } : { categoryId: c.category.id, ...periodQ.value }),
})))
const clientItems = computed<ChartItem[]>(() => (d.value?.incomeByClient ?? []).map(c => ({
  label: c.name ?? t('accounting.dashboard.byClient.others'), amount: c.amount,
  to: c.clientId ? sales(cash.value ? { clientId: c.clientId } : { clientId: c.clientId, status: issued, ...periodQ.value }) : undefined,
})))
const categorySummary = computed(() => {
  if (!d.value) return undefined
  if (otherCurrency.value) return t('accounting.dashboard.byCategory.notApply', { currency: d.value.legalEntity.currency, chosen: d.value.currency })
  return categoryItems.value.length ? undefined : t('accounting.dashboard.byCategory.none')
})
const clientSummary = computed(() => (clientItems.value.length ? undefined : t('accounting.dashboard.byClient.none')))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.pages.home.title')" :subtitle="t('accounting.pages.home.subtitle')">
      <template #actions>
        <NuxtLink to="/accounting/sales?tab=invoices&new=1" class="btn btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.dashboard.newInvoice') }}</NuxtLink>
        <NuxtLink to="/accounting/expenses/new" class="btn btn-sm gap-2"><AppIcon name="plus" :size="16" />{{ t('accounting.dashboard.newExpense') }}</NuxtLink>
      </template>
    </PageHeader>

    <!-- what is shown -->
    <section class="flex flex-col gap-2 border-b border-[var(--line)] pb-4" :aria-label="t('accounting.dashboard.controls')">
      <div class="flex flex-wrap items-end gap-3">
        <label v-if="entityOptions.length > 1" class="form-control w-full sm:w-56"><span class="label">{{ t('accounting.dashboard.entity') }}</span>
          <select v-model="entity" class="select select-sm w-full">
            <option v-for="e in entityOptions" :key="e.id" :value="e.id">{{ e.name }}</option>
          </select>
        </label>
        <label class="form-control w-full sm:w-48"><span class="label">{{ t('accounting.dashboard.period') }}</span>
          <select v-model="period" class="select select-sm w-full">
            <option v-for="p in DASHBOARD_PERIODS" :key="p" :value="p">{{ t(`accounting.dashboard.periods.${p}`) }}</option>
          </select>
        </label>
        <template v-if="prefs.period === 'custom'">
          <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-48"><span class="label">{{ t('accounting.dashboard.from') }}</span>
            <select v-model="prefs.from" class="select select-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" :aria-describedby="rangeOk ? undefined : `${uid}-range`">
              <option v-for="mo in months" :key="mo" :value="mo">{{ monthName(mo) }}</option>
            </select>
          </label>
          <label class="form-control flex-1 min-w-36 sm:flex-none sm:w-48"><span class="label">{{ t('accounting.dashboard.to') }}</span>
            <select v-model="prefs.to" class="select select-sm w-full" :aria-invalid="rangeOk ? undefined : 'true'" :aria-describedby="rangeOk ? undefined : `${uid}-range`">
              <option v-for="mo in months" :key="mo" :value="mo">{{ monthName(mo) }}</option>
            </select>
          </label>
        </template>
        <label v-if="d && d.currencies.length > 1" class="form-control w-[calc(50%-0.375rem)] sm:w-28"><span class="label">{{ t('accounting.dashboard.currency') }}</span>
          <select v-model="currencyValue" class="select select-sm w-full">
            <option v-for="c in d.currencies" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <fieldset class="form-control" :aria-describedby="`${uid}-basis`">
          <legend class="label mb-1.5">{{ t('accounting.dashboard.basis') }}</legend>
          <div class="seg">
            <label v-for="b in (['accrual', 'cash'] as const)" :key="b" class="seg-item">
              <input v-model="prefs.basis" type="radio" :name="`${uid}-basis`" :value="b" class="sr-only">{{ t(`accounting.dashboard.bases.${b}`) }}
            </label>
          </div>
        </fieldset>
      </div>
      <p v-if="!rangeOk" :id="`${uid}-range`" class="text-sm text-[var(--late)] flex items-start gap-1.5" role="alert"><AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" />{{ t('accounting.dashboard.rangeInvalid') }}</p>
      <p :id="`${uid}-basis`" class="text-sm muted max-w-3xl">{{ t(`accounting.dashboard.basisHelp.${prefs.basis}`) }}</p>
    </section>

    <!-- states -->
    <LoadError v-if="error" class="card bg-base-100" @retry="refresh()" />

    <div v-else-if="!d" class="flex flex-col gap-4 sm:gap-6" role="status" :aria-label="t('app.loading')">
      <div class="bone h-6 w-72 max-w-full -mb-1 sm:-mb-2" />
      <div class="grid gap-4 sm:grid-cols-3">
        <div v-for="n in 3" :key="n" class="card bg-base-100 h-[10.5rem] p-[1.125rem] flex flex-col gap-3"><div class="bone h-4 w-24" /><div class="bone h-8 w-40" /><div class="bone h-3 w-full" /></div>
      </div>
      <div class="grid gap-4 md:grid-cols-2">
        <div v-for="n in 2" :key="n" class="card bg-base-100 h-[17rem] p-[1.125rem] flex flex-col gap-3"><div class="bone h-5 w-28" /><div class="bone h-8 w-44" /><div class="bone h-3 w-full" /><div class="bone h-16 w-full" /></div>
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        <div v-for="n in 2" :key="n" class="card bg-base-100 h-[24rem] p-[1.125rem] flex flex-col gap-3"><div class="bone h-5 w-36" /><div class="bone h-4 w-full" /><div class="chart-placeholder flex-1" /></div>
      </div>
    </div>

    <div v-else class="flex flex-col gap-4 sm:gap-6 transition-opacity motion-reduce:transition-none" :class="busy ? 'opacity-60' : ''" :aria-busy="busy || undefined">
      <p class="sr-only" role="status">{{ busy ? t('accounting.dashboard.updating') : '' }}</p>
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 -mb-1 sm:-mb-2">
        <p class="text-lg font-bold">{{ rangeText }}</p>
        <span class="text-sm muted">{{ d.legalEntity.name }} · {{ d.currency }} · {{ t(`accounting.dashboard.bases.${d.basis}`) }}</span>
      </div>

      <!-- a company with nothing yet -->
      <section v-if="noDocuments" class="card bg-base-100" :aria-labelledby="`${uid}-first`">
        <div class="card-body gap-4 [&_p]:grow-0">
          <div>
            <h2 :id="`${uid}-first`" class="section-title">{{ t('accounting.dashboard.firstSteps.title', { entity: d.legalEntity.name }) }}</h2>
            <p class="text-sm muted mt-1 max-w-2xl">{{ t('accounting.dashboard.firstSteps.text') }}</p>
          </div>
          <ol class="grid gap-3 md:grid-cols-3">
            <li class="task-step">
              <span class="task-step-title"><span class="task-step-n" aria-hidden="true">1</span>{{ t('accounting.dashboard.firstSteps.accounts') }}</span>
              <span class="text-sm muted">{{ t('accounting.dashboard.firstSteps.accountsText') }}</span>
              <NuxtLink to="/accounting/settings#cfg-banks" class="btn btn-sm w-fit mt-auto">{{ t('accounting.dashboard.accounts.add') }}</NuxtLink>
            </li>
            <li class="task-step">
              <span class="task-step-title"><span class="task-step-n" aria-hidden="true">2</span>{{ t('accounting.dashboard.firstSteps.invoice') }}</span>
              <span class="text-sm muted">{{ t('accounting.dashboard.firstSteps.invoiceText') }}</span>
              <NuxtLink to="/accounting/sales?tab=invoices&new=1" class="btn btn-sm btn-primary w-fit mt-auto">{{ t('accounting.dashboard.newInvoice') }}</NuxtLink>
            </li>
            <li class="task-step">
              <span class="task-step-title"><span class="task-step-n" aria-hidden="true">3</span>{{ t('accounting.dashboard.firstSteps.expense') }}</span>
              <span class="text-sm muted">{{ t('accounting.dashboard.firstSteps.expenseText') }}</span>
              <NuxtLink to="/accounting/expenses/new" class="btn btn-sm w-fit mt-auto">{{ t('accounting.dashboard.newExpense') }}</NuxtLink>
            </li>
          </ol>
        </div>
      </section>

      <template v-if="!noDocuments">
        <!-- the three figures -->
        <div class="grid gap-4 sm:grid-cols-3">
          <AccountingDashboardFigure
            :title="t('accounting.dashboard.figures.income')" :value="m(d.figures.income)" tone="sage"
            :to="incomeTo" :link-label="t(cash ? 'accounting.dashboard.figures.seeCashFlow' : 'accounting.dashboard.figures.seeInvoices')"
          >
            <p v-if="!cash">{{ t('accounting.dashboard.figures.incomeAccrual') }}</p>
            <p v-else-if="amountSign(d.figures.adjustmentsIn) > 0">{{ t('accounting.dashboard.figures.incomeCashAdjustments', { amount: m(d.figures.adjustmentsIn) }) }}</p>
            <p v-else>{{ t('accounting.dashboard.figures.incomeCash') }}</p>
          </AccountingDashboardFigure>

          <AccountingDashboardFigure
            :title="t('accounting.dashboard.figures.expenses')" :value="otherCurrency && !cash ? '—' : m(d.figures.expenses)" tone="sand"
            :to="otherCurrency ? undefined : expensesTo" :link-label="t(cash ? 'accounting.dashboard.figures.seeCashFlow' : 'accounting.dashboard.figures.seeExpenses')"
          >
            <template v-if="otherCurrency">
              <p v-if="!cash" class="font-semibold text-base-content">{{ t('accounting.dashboard.figures.notApply') }}</p>
              <p>{{ t(cash ? 'accounting.dashboard.figures.notApplyCashText' : 'accounting.dashboard.figures.notApplyText', { currency: d.legalEntity.currency, chosen: d.currency }) }}</p>
            </template>
            <template v-else-if="!cash">
              <p>{{ t('accounting.dashboard.figures.expensesAccrual') }}</p>
              <p v-if="amountSign(d.figures.depreciation) !== 0">{{ t('accounting.dashboard.figures.depreciation', { amount: m(d.figures.depreciation) }) }}</p>
              <p v-if="amountSign(d.figures.investments) > 0">{{ t('accounting.dashboard.figures.investments', { amount: m(d.figures.investments) }) }}</p>
            </template>
            <template v-else>
              <p v-if="amountSign(d.figures.adjustmentsOut) > 0">{{ t('accounting.dashboard.figures.expensesCashAdjustments', { amount: m(d.figures.adjustmentsOut) }) }}</p>
              <p v-else>{{ t('accounting.dashboard.figures.expensesCash') }}</p>
            </template>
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
          </AccountingDashboardFigure>

          <AccountingDashboardFigure :title="t('accounting.dashboard.figures.result')" :value="result.value" tone="ink">
            <template #badge>
              <span class="badge badge-sm" :class="result.sign > 0 ? 'badge-success' : result.sign < 0 ? 'badge-error' : 'badge-ghost'">
                <AppIcon v-if="result.sign < 0" name="warn" :size="12" aria-hidden="true" />{{ result.word }}
              </span>
            </template>
            <p>{{ otherCurrency && !cash ? t('accounting.dashboard.figures.resultNoExpenses', { currency: d.legalEntity.currency }) : t('accounting.dashboard.figures.resultHelp') }}</p>
          </AccountingDashboardFigure>
        </div>

        <!-- pending today -->
        <div class="grid gap-4 md:grid-cols-2">
          <AccountingDashboardOutstanding
            :title="t('accounting.dashboard.receivables.title')" :help="t('accounting.dashboard.receivables.help')" :none="t('accounting.dashboard.receivables.none')"
            count-key="accounting.dashboard.receivables.count" :data="d.receivables" :today="d.today"
            :all-to="sales({ paymentStatus: 'unpaid,partial' })" :all-label="t('accounting.dashboard.receivables.seeAll')"
            :overdue-to="sales({ paymentStatus: 'overdue' })" :overdue-label="t('accounting.dashboard.receivables.seeOverdue')"
          />
          <AccountingDashboardOutstanding
            :title="t('accounting.dashboard.payables.title')" :help="t('accounting.dashboard.payables.help')" :none="t('accounting.dashboard.payables.none')"
            count-key="accounting.dashboard.payables.count" :data="d.payables" :today="d.today"
            :all-to="spent({ payment: 'pending' })" :all-label="t('accounting.dashboard.payables.seeAll')"
            :overdue-to="spent({ payment: 'overdue' })" :overdue-label="t('accounting.dashboard.payables.seeOverdue')"
          >
            <p v-if="d.payables.currency !== d.currency" class="text-meta muted">{{ t('accounting.dashboard.payables.otherCurrency', { currency: d.payables.currency }) }}</p>
            <p v-if="d.payables.incompleteCount" class="text-meta flex items-start gap-1.5">
              <AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />
              <span>{{ t('accounting.dashboard.payables.incomplete', { n: d.payables.incompleteCount }, d.payables.incompleteCount) }}
                <NuxtLink :to="spent({ payment: 'pending', incomplete: 'true' })" class="link font-semibold">{{ t('accounting.dashboard.figures.seeIncomplete') }}</NuxtLink></span>
            </p>
          </AccountingDashboardOutstanding>
        </div>

        <!-- per month (in cash both charts would be the same one) -->
        <div class="grid gap-4" :class="cash ? '' : 'lg:grid-cols-2'">
          <div id="dashboard-cash-flow" class="scroll-mt-20">
            <ChartMonthlyBars :title="t('accounting.dashboard.cashFlow.title')" :months="cashMonths" :bars="cashBars" :line="cashLine" :currency="d.currency" />
          </div>
          <ChartMonthlyBars v-if="!cash" :title="t('accounting.dashboard.incomeExpenses.title')" :months="accrualMonths" :bars="accrualBars" :line="accrualLine" :currency="d.currency" />
        </div>

        <!-- where it goes, where it comes from -->
        <div class="grid gap-4 lg:grid-cols-2">
          <ChartHorizontalBars
            :title="t('accounting.dashboard.byCategory.title')" :items="otherCurrency ? [] : categoryItems" :currency="d.currency"
            :label-header="t('accounting.dashboard.byCategory.label')" tone="sand" :summary="categorySummary"
          />
          <ChartHorizontalBars
            :title="t('accounting.dashboard.byClient.title')" :items="clientItems" :currency="d.currency"
            :label-header="t('accounting.dashboard.byClient.label')" tone="sage" keep-order :summary="clientSummary"
          />
        </div>
      </template>

      <!-- money in the accounts, and the latest documents -->
      <div class="grid gap-4 lg:grid-cols-2">
        <AccountingDashboardAccounts v-if="!noDocuments || d.accounts.length" :accounts="d.accounts" :unassigned="d.unassigned" />
        <AccountingDashboardLatest
          v-if="!noDocuments" :latest="d.latest" :currency="d.currency" :company-currency="d.legalEntity.currency"
          :expenses-apply="d.expensesApply" :legal-entity-id="d.legalEntity.id"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* «Meritació | Caixa»: two radio buttons drawn as one segmented control; the chosen one is ink on paper, so it reads
   without colour, and the focus ring of the radio goes round the control. */
/* Skeletons: soft hairline-coloured blocks (DaisyUI's `skeleton` is ink in this theme), still with reduced motion. */
.bone { border-radius: 6px; background: var(--line); animation: bone 1.4s ease-in-out infinite; }
@keyframes bone { 50% { opacity: .55; } }
@media (prefers-reduced-motion: reduce) { .bone { animation: none; } }
.seg { display: inline-flex; border: 1.5px solid var(--color-base-300); border-radius: var(--radius-field); overflow: hidden; background: var(--color-base-100); }
.seg-item { display: inline-flex; align-items: center; min-height: 2.25rem; padding: 0 0.875rem; font-size: 0.875rem; font-weight: 600; cursor: pointer; user-select: none; }
.seg-item + .seg-item { border-left: 1.5px solid var(--color-base-300); }
.seg-item:hover { background: var(--hover); }
.seg-item:has(input:checked) { background: var(--color-base-content); color: var(--color-base-100); }
.seg:has(input:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
</style>
