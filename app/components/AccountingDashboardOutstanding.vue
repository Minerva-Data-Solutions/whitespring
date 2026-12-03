<script setup lang="ts">
// «Per cobrar» or «Per pagar» on the accounting home (treasury OR-5b): what is pending today (not the period's), as the
// server summed it: the total and how many documents, a bar with the part already overdue (hatched, and said in words:
// never only a colour), the two parts with their counts, and the overdue part by days late (1–30, 31–60, 61–90, more
// than 90), as Akaunting does. Each part links to the list filtered the same way (the lists' «overdue» filters give the
// same documents). The bar's widths are only a drawing of the server's amounts.
import { toCents } from '#shared/utils/money'
import type { Outstanding } from '~/utils/dashboard'

const props = defineProps<{
  title: string
  help: string
  none: string
  /** «{n} factures» / «{n} despeses». */
  countKey: string
  data: Outstanding
  today: string
  allTo: string
  allLabel: string
  overdueTo: string
  overdueLabel: string
}>()
const { t } = useI18n()
const { money, day } = useFormat()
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
</script>

<template>
  <section class="card bg-base-100 h-full" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 :id="`${uid}-h`" class="section-title mr-auto">{{ title }}</h2>
        <span class="text-meta muted">{{ t('accounting.dashboard.outstanding.today', { date: day(today) }) }}</span>
      </div>
      <p class="text-sm muted -mt-1">{{ help }}</p>

      <p v-if="nothing" class="flex items-center gap-2 text-sm py-2">
        <span class="grid place-items-center size-7 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]"><AppIcon name="check" :size="14" /></span>
        {{ none }}
      </p>
      <template v-else>
        <p class="flex flex-wrap items-baseline gap-x-2">
          <span class="num text-[1.625rem] leading-tight font-extrabold tracking-tight">{{ m(data.total) }}</span>
          <span class="text-sm muted">{{ t(countKey, { n: data.count }, data.count) }}</span>
        </p>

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

        <div v-if="data.overdueCount" class="rounded-box border border-[var(--line)] p-3">
          <table class="w-full text-sm">
            <caption class="text-left text-meta font-semibold muted pb-1.5">{{ t('accounting.dashboard.outstanding.aging') }}</caption>
            <thead class="sr-only">
              <tr>
                <th scope="col">{{ t('accounting.dashboard.outstanding.agingDays') }}</th>
                <th scope="col">{{ t('accounting.dashboard.outstanding.amount') }}</th>
                <th scope="col">{{ t('accounting.dashboard.outstanding.count') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in data.aging" :key="b.fromDays" :class="b.count ? '' : 'muted'">
                <th scope="row" class="font-normal text-left whitespace-nowrap py-0.5 pr-3 w-0">{{ agingLabel(b) }}</th>
                <td class="py-0.5">
                  <span class="flex items-center gap-2">
                    <span class="hidden min-[400px]:block flex-1 h-2" aria-hidden="true"><span v-if="b.count" class="block h-full rounded-full owed-late border border-base-content" :style="{ width: `${agingPct(b.amount)}%` }" /></span>
                    <span class="num ml-auto whitespace-nowrap">{{ m(b.amount) }}</span>
                  </span>
                </td>
                <td class="num text-right text-meta muted py-0.5 pl-3 w-0 whitespace-nowrap">{{ b.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <slot />
        <div class="flex flex-wrap gap-x-4 gap-y-1 mt-auto pt-1">
          <NuxtLink :to="allTo" class="link link-hover text-sm font-semibold inline-flex items-center gap-1">{{ allLabel }}<AppIcon name="right" :size="14" /></NuxtLink>
          <NuxtLink v-if="data.overdueCount" :to="overdueTo" class="link link-hover text-sm font-semibold inline-flex items-center gap-1">{{ overdueLabel }}<AppIcon name="right" :size="14" /></NuxtLink>
        </div>
      </template>
      <slot v-if="nothing" />
    </div>
  </section>
</template>

<style scoped>
/* Overdue: the incident tone, hatched, so it never depends on the colour alone. */
.owed-late { background: repeating-linear-gradient(135deg, var(--tone-rose) 0 4px, color-mix(in oklab, var(--tone-rose) 55%, var(--color-base-content)) 4px 6px); }
</style>
