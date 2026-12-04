<script setup lang="ts">
// «Per cobrar · EUR» or «Per pagar · EUR» on the accounting home (treasury OR-5b, UI review rounds 1 and 2): what is
// pending today (not the period's), as the server summed it, as a cell of the «Situació d'avui» card (no frame of its
// own). The total (opening the list of what is pending) and how many documents, a bar with the part already overdue
// (hatched, and said in words: never only a colour), what is not due yet, and the overdue part as the cell's call to
// act: «Factures vençudes · EUR», its amount opening the overdue list, how many. Then «Desglossament per dies de retard»
// (1–30, 31–60, 61–90, more than 90) as a table with headed columns, folded behind a button (UI review round 3: open,
// it stretched its row; the overdue total and its link stay in sight). Bands with nothing after the last one that has
// something fold into one line; an empty band before it stays, muted. The bar's widths are only a drawing of the
// server's amounts. `wide` (the only cell of its row): the overdue part goes beside the figures from `lg`. With nothing
// pending, the caller shows one line instead of this cell.
import { toCents } from '#shared/utils/money'
import type { Outstanding } from '~/utils/dashboard'

const props = defineProps<{
  title: string
  help: string
  /** «{n} factura» / «{n} despesa». */
  countKey: string
  /** Header of the counts' column: «Factures» / «Despeses». */
  countHeader: string
  data: Outstanding
  allTo: string
  allLabel: string
  /** «Factures vençudes» / «Despeses vençudes». */
  overdueTitle: string
  overdueTo: string
  overdueLabel: string
  /** «Cap factura vençuda.» */
  overdueNone: string
  wide?: boolean
}>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const agingOpen = ref(false)

const m = (a: string) => money(a, props.data.currency)
/** Share of the bar (0–100) of the overdue part; at least a sliver when there is any, so it shows. */
const overduePct = computed(() => {
  const total = toCents(props.data.total)
  if (total <= 0n) return props.data.overdueCount ? 100 : 0
  const pct = Number((toCents(props.data.overdue) * 1000n) / total) / 10
  return props.data.overdueCount ? Math.min(100, Math.max(pct, 3)) : 0
})
const agingMax = computed(() => props.data.aging.reduce((max, b) => (toCents(b.amount) > max ? toCents(b.amount) : max), 0n))
const agingPct = (amount: string) => (agingMax.value > 0n ? Math.max(2, Number((toCents(amount) * 100n) / agingMax.value)) : 0)
const agingLabel = (b: Outstanding['aging'][number]) => (b.toDays === null ? t('accounting.dashboard.outstanding.agingOver', { from: b.fromDays - 1 }) : t('accounting.dashboard.outstanding.agingRange', { from: b.fromDays, to: b.toDays }))
/** The bands up to the last one with something; the rest is said in one line. */
const lastUsed = computed(() => props.data.aging.findLastIndex(b => b.count > 0))
const shownBands = computed(() => props.data.aging.slice(0, lastUsed.value + 1))
const restFrom = computed(() => (lastUsed.value >= 0 && lastUsed.value < props.data.aging.length - 1 ? props.data.aging[lastUsed.value]!.toDays : null))
</script>

<template>
  <section class="card-body gap-3 min-w-0 [&_p]:grow-0" :class="wide ? 'lg:grid lg:grid-cols-2 lg:gap-x-10 lg:items-start' : ''" :aria-labelledby="`${uid}-h`">
    <div class="flex flex-col gap-3 min-w-0">
      <div>
        <h3 :id="`${uid}-h`" class="section-title">{{ title }}<span class="muted font-semibold"> · {{ data.currency }}</span></h3>
        <p class="text-sm muted mt-0.5 max-md:hidden">{{ help }}</p>
      </div>

      <div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <AccountingDashboardFigureLink :to="allTo" :value="m(data.total)" :cue="allLabel" size="lg" />
        <span class="text-sm muted pb-0.5">{{ t(countKey, { n: data.count }, data.count) }}</span>
      </div>

      <div class="flex h-3 w-full overflow-hidden rounded-full border-[1.5px] border-base-content bg-[var(--tone-sky)]" aria-hidden="true">
        <span class="h-full" :style="{ width: `${100 - overduePct}%` }" />
        <span v-if="overduePct" class="h-full owed-late border-l-[1.5px] border-base-content" :style="{ width: `${overduePct}%` }" />
      </div>
      <p class="flex items-center gap-2 text-sm">
        <span class="chart-key-bar bg-[var(--tone-sky)]" aria-hidden="true" />
        <span class="flex-1">{{ t('accounting.dashboard.outstanding.open') }}</span>
        <span class="num">{{ m(data.open) }}</span>
        <span class="text-meta muted w-[5.5rem] text-right whitespace-nowrap">{{ t(countKey, { n: data.openCount }, data.openCount) }}</span>
      </p>
    </div>

    <div class="flex flex-col gap-3 min-w-0">
      <!-- the overdue part: what to act on -->
      <div v-if="data.overdueCount" class="late-block">
        <p class="flex items-center gap-1.5 text-sm font-semibold text-[var(--late)]">
          <span class="chart-key-bar owed-late" aria-hidden="true" /><AppIcon name="warn" :size="14" class="shrink-0" />{{ overdueTitle }}<span class="font-normal"> · {{ data.currency }}</span>
        </p>
        <div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <AccountingDashboardFigureLink :to="overdueTo" :value="m(data.overdue)" :cue="overdueLabel" class="text-[var(--late)]" />
          <span class="text-sm muted pb-0.5">{{ t(countKey, { n: data.overdueCount }, data.overdueCount) }}</span>
        </div>
      </div>
      <p v-else class="flex items-center gap-2 text-sm">
        <span class="grid place-items-center size-5 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="11" /></span>
        {{ overdueNone }}
      </p>
      <slot />

      <!-- by days overdue: folded, opened on demand -->
      <div v-if="data.overdueCount" class="flex flex-col gap-1.5 min-w-0 border-t border-[var(--line)] pt-2">
        <button type="button" class="btn btn-ghost btn-sm -ml-3 self-start" :aria-expanded="agingOpen" :aria-controls="`${uid}-aging`" @click="agingOpen = !agingOpen">
          <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': agingOpen }" />
          {{ t('accounting.dashboard.outstanding.aging') }}
        </button>
        <div v-show="agingOpen" :id="`${uid}-aging`">
          <table class="w-full text-sm">
            <caption class="sr-only">{{ t('accounting.dashboard.outstanding.aging') }}</caption>
            <thead>
              <tr class="text-meta muted">
                <th scope="col" class="font-normal text-left pb-1"><span class="sr-only">{{ t('accounting.dashboard.outstanding.agingDays') }}</span></th>
                <th scope="col" class="font-normal text-right pb-1 pl-3">{{ t('accounting.dashboard.outstanding.amount') }}</th>
                <th scope="col" class="font-normal text-right pb-1 pl-3">{{ countHeader }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in shownBands" :key="b.fromDays" :class="b.count ? '' : 'muted'">
                <th scope="row" class="font-normal text-left py-1">
                  <span class="block whitespace-nowrap">{{ agingLabel(b) }}</span>
                  <span class="block h-2 mt-1" aria-hidden="true"><span v-if="b.count" class="block h-full rounded-full owed-late border border-base-content" :style="{ width: `${agingPct(b.amount)}%` }" /></span>
                </th>
                <td class="num text-right whitespace-nowrap align-top py-1 pl-3">{{ m(b.amount) }}</td>
                <td class="num text-right align-top py-1 pl-3">{{ b.count }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="restFrom" class="text-meta muted mt-1">{{ t('accounting.dashboard.outstanding.agingRest', { days: restFrom }) }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* The overdue part: a hatched rule on its left edge, not a box of its own. */
.late-block { display: flex; flex-direction: column; gap: 0.375rem; padding-left: 0.875rem; border-left: 4px solid; border-image: repeating-linear-gradient(135deg, var(--tone-rose) 0 4px, color-mix(in oklab, var(--tone-rose) 55%, var(--color-base-content)) 4px 6px) 1; }
</style>
