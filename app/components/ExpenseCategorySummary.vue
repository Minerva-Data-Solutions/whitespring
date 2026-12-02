<script setup lang="ts">
// Accounting → Despeses → «Per categoria» (accounting-expenses OR-8): GET /expenses/summary for one company and the
// list's period: base, deductible and non-deductible tax and cost per category, as the server summed them; the year's
// entertainment total (the 1 % limit is the tax adviser's to apply), and how many are left out as incomplete or still to
// confirm. Closed by default; fetched when opened. The table scrolls inside its own labelled, focusable region on a
// phone (OR-10).
interface Totals { count: number, baseTotal: string, deductibleTax: string, nonDeductibleTax: string, cost: string }
interface Summary {
  currency: string, categories: (Totals & { category: { id: string, name: string, kind: 'general' | 'entertainment' } })[], totals: Totals
  entertainment: Totals & { year: number }, incompleteCount: number, toConfirmCount: number
}

const props = defineProps<{ legalEntityId: string, from: string, to: string }>()
const { t } = useI18n()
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
                <th scope="col" class="text-right">{{ t('accounting.expenses.totals.cost') }}</th>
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
        <p v-if="summary.incompleteCount || summary.toConfirmCount" class="text-sm">
          <AppIcon name="warn" :size="16" class="inline align-text-bottom" />
          {{ [summary.incompleteCount ? t('accounting.expenses.summary.incomplete', { n: summary.incompleteCount }, summary.incompleteCount) : '', summary.toConfirmCount ? t('accounting.expenses.byCategory.toConfirm', { n: summary.toConfirmCount }, summary.toConfirmCount) : ''].filter(Boolean).join(' ') }}
        </p>
      </template>
    </div>
  </details>
</template>
