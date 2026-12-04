<script setup lang="ts">
// «Despeses per categoria» and «Ingressos per client» on the accounting home (UI review round 1): a list, largest first
// (or in the order given, «others» last), each row its full name (wrapping, never cut), the amount on the right and a
// bar under both scaled to the largest — plain HTML, so it reads as a list with links and needs no chart library nor a
// table to be accessible. A row with `to` opens its list. The bars are a drawing of the server's amounts (ratios in
// cents); nothing is added up here: what the rows total and what is apart is said by the caller (`footer` slot).
// UI review round 2: the first six rows, then «Mostra'n N més» (a disclosure button), so the two lists side by side keep
// a similar height; a cell of a bigger card (`bare`) or a card of its own.
import { toCents } from '#shared/utils/money'
import { chartSortItems, type ChartItem, type ChartTone } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  items: ChartItem[]
  currency: string
  /** «10 categories», «4 clients». */
  countText?: string
  /** What the list leaves out, under the title («Sense amortització»). */
  subtitle?: string
  tone: ChartTone
  keepOrder?: boolean
  /** What is said when there is nothing. */
  empty: string
  bare?: boolean
}>(), { countText: undefined, subtitle: undefined, keepOrder: false, bare: false })
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const FIRST = 6
const all = ref(false)
const rows = computed(() => (props.keepOrder ? props.items : chartSortItems(props.items)))
const shown = computed(() => (all.value ? rows.value : rows.value.slice(0, FIRST)))
const more = computed(() => Math.max(0, rows.value.length - FIRST))
const max = computed(() => rows.value.reduce((m, i) => (toCents(i.amount) > m ? toCents(i.amount) : m), 0n))
const width = (amount: string) => {
  const c = toCents(amount)
  return max.value > 0n && c > 0n ? Math.max(1.5, Number((c * 1000n) / max.value) / 10) : 0
}
</script>

<template>
  <section :class="bare ? 'min-w-0' : 'card bg-base-100'" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 :id="`${uid}-h`" class="section-title">{{ title }}</h3>
        <span v-if="countText && rows.length" class="text-meta muted">{{ countText }}</span>
        <p v-if="subtitle" class="w-full text-sm muted">{{ subtitle }}</p>
      </div>
      <p v-if="!rows.length" class="text-sm muted">{{ empty }}</p>
      <ul v-else :id="`${uid}-list`" class="flex flex-col gap-2.5">
        <li v-for="(item, i) in shown" :key="`${i}-${item.label}`" class="flex flex-col gap-1">
          <div class="flex items-start justify-between gap-3 text-sm">
            <NuxtLink v-if="item.to" :to="item.to" class="link link-hover font-medium break-words min-w-0">{{ item.label }}</NuxtLink>
            <span v-else class="font-medium break-words min-w-0">{{ item.label }}</span>
            <span class="num font-semibold whitespace-nowrap">{{ money(item.amount, currency) }}</span>
          </div>
          <span class="block h-2.5 rounded-full bg-[var(--hover)]" aria-hidden="true">
            <span v-if="width(item.amount)" class="block h-full rounded-full border border-base-content" :style="{ width: `${width(item.amount)}%`, minWidth: '0.75rem', background: `var(--tone-${tone})` }" />
          </span>
        </li>
      </ul>
      <button v-if="more" type="button" class="btn btn-ghost btn-sm -ml-3 self-start" :aria-expanded="all" :aria-controls="`${uid}-list`" @click="all = !all">
        <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': all }" />
        {{ all ? t('accounting.dashboard.breakdown.less') : t('accounting.dashboard.breakdown.more', { n: more }, more) }}
      </button>
      <slot name="footer" />
    </div>
  </section>
</template>
