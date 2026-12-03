<script setup lang="ts">
// Horizontal bars, one per item, largest first (expenses by category, income by client; accounting-treasury OR-5a). Data
// in, nothing fetched: each item's amount is the API's decimal string, sorted here exactly (cents). Long names are cut on
// the axis; the full name is in the tooltip and the table, where an item with `to` links to its list. The frame, summary
// and table are rendered here (also on the server); the drawing is `ChartHorizontalBarsPlot`, client-only and loaded apart.
import { chartSortItems, chartTone, horizontalChartSummary, type ChartItem, type ChartTone } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  items: ChartItem[]
  currency: string
  /** Header of the names' column in the table («Categoria», «Client»). */
  labelHeader: string
  /** Header of the amounts' column; «Import» if not given. */
  amountHeader?: string
  tone?: ChartTone
  /** Keep the order given instead of largest first (e.g. «others» last). */
  keepOrder?: boolean
  /** Replaces the sentence worked out from the data. */
  summary?: string
  headingLevel?: 2 | 3 | 4
}>(), { amountHeader: undefined, tone: undefined, keepOrder: false, summary: undefined, headingLevel: 2 })
const { t } = useI18n()
const { money } = useFormat()
const ready = ref(false)

const items = computed(() => (props.keepOrder ? props.items : chartSortItems(props.items)))
const tone = computed(() => chartTone(0, props.tone))
const empty = computed(() => !props.items.length)
/** 32 px per bar and room for the amounts' axis: the placeholder knows the height before the drawing arrives. */
const height = computed(() => Math.max(1, items.value.length) * 32 + 36)
const sentence = computed(() => {
  if (props.summary) return props.summary
  const s = horizontalChartSummary(props.items)
  if (!s.top) return t('charts.empty')
  return t('charts.horizontal.summary', { count: s.count, total: money(s.total, props.currency), label: s.top.label, amount: money(s.top.amount, props.currency) }, s.count)
})
const total = computed(() => horizontalChartSummary(props.items).total)
</script>

<template>
  <ChartCard :title="title" :summary="sentence" :height="height" :ready="ready" :empty="empty" :heading-level="headingLevel">
    <LazyChartHorizontalBarsPlot :items="items" :tone="tone" :currency="currency" :height="height" @ready="ready = true" />
    <template #table>
      <table class="table table-sm">
        <caption class="sr-only">{{ title }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ labelHeader }}</th>
            <th scope="col" class="text-right">{{ amountHeader ?? t('charts.amount') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, i) in items" :key="`${i}-${item.label}`">
            <th scope="row" class="font-normal">
              <NuxtLink v-if="item.to" :to="item.to" class="link link-hover">{{ item.label }}</NuxtLink>
              <template v-else>{{ item.label }}</template>
            </th>
            <td class="num text-right whitespace-nowrap">{{ money(item.amount, currency) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{{ t('charts.total') }}</th>
            <td class="num text-right whitespace-nowrap">{{ money(total, currency) }}</td>
          </tr>
        </tfoot>
      </table>
    </template>
  </ChartCard>
</template>
