<script setup lang="ts">
// «Per cobrar» or «Per pagar» on the accounting home (treasury OR-5b, UI review round 1): what is pending today (not
// the period's), as the server summed it: the total (opening the list of what is pending) and how many documents, a bar
// with the part already overdue (hatched, and said in words: never only a colour), the two parts with their counts, and
// «Dies de retard» (1–30, 31–60, 61–90, more than 90) with headed columns. Bands with nothing after the last one that
// has something fold into one line («Res amb més de 30 dies de retard»); an empty band before it stays, muted. The
// bar's widths are only a drawing of the server's amounts. `currencyNote` adds «· EUR» to the title when this card is in
// another currency than the rest of the page.
import { toCents } from '#shared/utils/money'
import type { Outstanding } from '~/utils/dashboard'

const props = defineProps<{
  title: string
  currencyNote?: string
  help: string
  none: string
  /** «{n} factura» / «{n} despesa». */
  countKey: string
  /** Header of the counts' column: «Factures» / «Despeses». */
  countHeader: string
  data: Outstanding
  allTo: string
  allLabel: string
}>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()

const m = (a: string) => money(a, props.data.currency)
const nothing = computed(() => props.data.count === 0 && toCents(props.data.total) === 0n)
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
  <section class="card bg-base-100" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div>
        <h3 :id="`${uid}-h`" class="section-title">{{ title }}<span v-if="currencyNote" class="muted font-semibold"> · {{ currencyNote }}</span></h3>
        <p class="text-sm muted mt-0.5">{{ help }}</p>
      </div>

      <p v-if="nothing" class="flex items-center gap-2 text-sm py-1">
        <span class="grid place-items-center size-6 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="12" /></span>
        {{ none }}
      </p>
      <template v-else>
        <div class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <AccountingDashboardFigureLink :to="allTo" :value="m(data.total)" :cue="allLabel" size="lg" />
          <span class="text-sm muted pb-0.5">{{ t(countKey, { n: data.count }, data.count) }}</span>
        </div>

        <div class="flex h-3 w-full overflow-hidden rounded-full border-[1.5px] border-base-content bg-[var(--tone-sky)]" aria-hidden="true">
          <span class="h-full" :style="{ width: `${100 - overduePct}%` }" />
          <span v-if="overduePct" class="h-full owed-late border-l-[1.5px] border-base-content" :style="{ width: `${overduePct}%` }" />
        </div>

        <dl class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm">
          <dt class="flex items-center gap-2"><span class="chart-key-bar bg-[var(--tone-sky)]" aria-hidden="true" />{{ t('accounting.dashboard.outstanding.open') }}</dt>
          <dd class="num text-right">{{ m(data.open) }}</dd>
          <dd class="text-meta muted text-right whitespace-nowrap">{{ t(countKey, { n: data.openCount }, data.openCount) }}</dd>
          <dt class="flex items-center gap-2 font-semibold" :class="data.overdueCount ? 'text-[var(--late)]' : ''">
            <span class="chart-key-bar owed-late" aria-hidden="true" />{{ t('accounting.dashboard.outstanding.overdue') }}<AppIcon v-if="data.overdueCount" name="warn" :size="14" />
          </dt>
          <dd class="num text-right font-semibold" :class="data.overdueCount ? 'text-[var(--late)]' : ''">{{ m(data.overdue) }}</dd>
          <dd class="text-meta muted text-right whitespace-nowrap">{{ t(countKey, { n: data.overdueCount }, data.overdueCount) }}</dd>
        </dl>

        <div v-if="data.overdueCount" class="rounded-box border border-[var(--line)] p-3 flex flex-col gap-1.5">
          <table class="w-full text-sm">
            <caption class="text-left text-sm font-semibold pb-1.5">{{ t('accounting.dashboard.outstanding.aging') }}</caption>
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
          <p v-if="restFrom" class="text-meta muted">{{ t('accounting.dashboard.outstanding.agingRest', { days: restFrom }) }}</p>
        </div>

        <slot />
      </template>
      <slot v-if="nothing" />
    </div>
  </section>
</template>
