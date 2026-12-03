<script setup lang="ts">
// Accounting → Despeses → «Per categoria» (accounting-expenses OR-8): GET /expenses/summary for one company and the
// list's period: base, deductible and non-deductible tax and cost per category, as the server summed them; the year's
// entertainment total (the 1 % limit is the tax adviser's to apply), and how many are left out as incomplete or still to
// confirm. Closed by default; fetched when opened. The table scrolls inside its own labelled, focusable region on a
// phone (OR-10). Assets (accounting-assets OR-4): the costs leave out what became assets, said under the table; then
// «Inversions» (that part) and «Amortització del període» per asset category, with how many assets in use before
// Whitespring are left out for part of the period (unknown, never 0; said before the table, whose total then says it
// is incomplete). What became assets is said before the category table, whose costs leave it out.
interface Totals { count: number, baseTotal: string, deductibleTax: string, nonDeductibleTax: string, cost: string }
interface Summary {
  currency: string, categories: (Totals & { category: { id: string, name: string, kind: 'general' | 'entertainment' } })[], totals: Totals
  entertainment: Totals & { year: number }, incompleteCount: number, toConfirmCount: number
  investments: { count: number, cost: string }
  depreciation: { total: string, unknownCount: number, byCategory: { category: { id: string, name: string }, count: number, amount: string }[] }
}

const props = defineProps<{ legalEntityId: string, from: string, to: string }>()
const { t, locale } = useI18n()
const { money } = useFormat()

const open = ref(false)
const query = computed(() => ({ legalEntityId: props.legalEntityId, ...(props.from ? { from: props.from } : {}), ...(props.to ? { to: props.to } : {}) }))
const { data: summary, error, status, refresh } = useFetch<Summary>('/api/v1/expenses/summary', { query, immediate: false, watch: false })
watch([open, query], ([o]) => { if (o) void refresh() })
</script>

<template>
  <details class="border-t border-[var(--line)] pt-3 group" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer flex items-center gap-2 min-h-8">
      <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      <span class="text-sm font-semibold">{{ t('accounting.expenses.byCategory.title') }}</span>
    </summary>
    <div class="flex flex-col gap-3 pt-2">
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!summary && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.filters.loading') }}</p>
      <template v-else-if="summary">
        <p v-if="summary.investments.count" class="text-meta muted">{{ t('accounting.expenses.byCategory.costHelp', { amount: money(summary.investments.cost, summary.currency) }) }}</p>
        <p v-if="!summary.categories.length" class="text-sm muted">{{ t('accounting.expenses.byCategory.none') }}</p>
        <div v-else class="overflow-x-auto" role="region" tabindex="0" :aria-label="t('accounting.expenses.byCategory.title')">
          <table class="table table-sm">
            <caption class="sr-only">{{ t('accounting.expenses.byCategory.title') }}</caption>
            <thead>
              <tr>
                <th scope="col">{{ t('accounting.expenses.category') }}</th>
                <th scope="col" class="text-right">{{ t('accounting.expenses.summary.count') }}</th>
                <th scope="col" class="text-right">{{ t('accounting.expenses.totals.base') }}</th>
                <th scope="col" class="text-right">{{ t('accounting.expenses.totals.deductible') }}</th>
                <th scope="col" class="text-right">{{ t('accounting.expenses.totals.nonDeductible') }}</th>
                <th scope="col" class="text-right">{{ t(summary.investments.count ? 'accounting.expenses.byCategory.costNoInvestments' : 'accounting.expenses.totals.cost') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in summary.categories" :key="c.category.id">
                <th scope="row" class="font-normal">{{ c.category.name }}<span v-if="c.category.kind === 'entertainment'" class="text-meta muted"> · {{ t('accounting.expenses.byCategory.entertainmentKind') }}</span></th>
                <td class="num text-right">{{ c.count }}</td>
                <td class="num text-right">{{ money(c.baseTotal, summary.currency) }}</td>
                <td class="num text-right">{{ money(c.deductibleTax, summary.currency) }}</td>
                <td class="num text-right">{{ money(c.nonDeductibleTax, summary.currency) }}</td>
                <td class="num text-right">{{ money(c.cost, summary.currency) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{{ t('accounting.document.total') }}</th>
                <td class="num text-right">{{ summary.totals.count }}</td>
                <td class="num text-right">{{ money(summary.totals.baseTotal, summary.currency) }}</td>
                <td class="num text-right">{{ money(summary.totals.deductibleTax, summary.currency) }}</td>
                <td class="num text-right">{{ money(summary.totals.nonDeductibleTax, summary.currency) }}</td>
                <td class="num text-right">{{ money(summary.totals.cost, summary.currency) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p class="text-sm">
          {{ t('accounting.expenses.byCategory.entertainment', { year: summary.entertainment.year, cost: money(summary.entertainment.cost, summary.currency), n: summary.entertainment.count }, summary.entertainment.count) }}
          <span class="muted">{{ t('accounting.expenses.byCategory.entertainmentHelp') }}</span>
        </p>
        <div v-if="summary.investments.count" class="text-sm">
          <p class="font-semibold">{{ t('accounting.expenses.byCategory.investments') }}</p>
          <p class="num">{{ t('accounting.expenses.byCategory.investmentsLine', { cost: money(summary.investments.cost, summary.currency), n: summary.investments.count }, summary.investments.count) }}</p>
        </div>
        <div class="flex flex-col gap-1 text-sm">
          <p class="font-semibold">{{ t('accounting.expenses.byCategory.depreciation') }}</p>
          <p v-if="from && to" class="text-sm num">{{ t('accounting.expenses.byCategory.depreciationPeriod', { from: formatMonth(from.slice(0, 7), locale), to: formatMonth(to.slice(0, 7), locale) }) }}</p>
          <p class="text-meta muted">{{ t('accounting.expenses.byCategory.depreciationHelp') }}</p>
          <p v-if="summary.depreciation.unknownCount">
            <AppIcon name="warn" :size="16" class="inline align-text-bottom" />
            {{ t('accounting.expenses.byCategory.depreciationUnknown', { n: summary.depreciation.unknownCount }, summary.depreciation.unknownCount) }}
          </p>
          <p v-if="!summary.depreciation.byCategory.length" class="muted">{{ t('accounting.expenses.byCategory.depreciationNone') }}</p>
          <div v-else class="overflow-x-auto" role="region" tabindex="0" :aria-label="t('accounting.expenses.byCategory.depreciation')">
            <table class="table table-sm">
              <caption class="sr-only">{{ t('accounting.expenses.byCategory.depreciation') }}</caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('accounting.expenses.byCategory.assetCategory') }}</th>
                  <th scope="col" class="text-right">{{ t('accounting.expenses.byCategory.assets') }}</th>
                  <th scope="col" class="text-right">{{ t('accounting.expenses.byCategory.amount') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="c in summary.depreciation.byCategory" :key="c.category.id">
                  <th scope="row" class="font-normal">{{ c.category.name }}</th>
                  <td class="num text-right">{{ c.count }}</td>
                  <td class="num text-right">{{ money(c.amount, summary.currency) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colspan="2">{{ summary.depreciation.unknownCount ? t('accounting.expenses.byCategory.totalIncomplete') : t('accounting.document.total') }}</th>
                  <td class="num text-right">{{ money(summary.depreciation.total, summary.currency) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        <p v-if="summary.incompleteCount || summary.toConfirmCount" class="text-sm">
          <AppIcon name="warn" :size="16" class="inline align-text-bottom" />
          {{ [summary.incompleteCount ? t('accounting.expenses.summary.incomplete', { n: summary.incompleteCount }, summary.incompleteCount) : '', summary.toConfirmCount ? t('accounting.expenses.byCategory.toConfirm', { n: summary.toConfirmCount }, summary.toConfirmCount) : ''].filter(Boolean).join(' ') }}
        </p>
      </template>
    </div>
  </details>
</template>
