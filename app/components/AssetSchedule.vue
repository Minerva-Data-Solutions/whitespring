<script setup lang="ts">
// The monthly depreciation schedule of an asset (accounting-assets OR-3), as the server computed it: grouped by year,
// each year a native disclosure (keyboard and screen readers for free) whose summary carries the year's depreciation and
// the accumulated and net book value at its end; open, a table of its months. The current year starts open (or the first
// one, for an asset that has not started yet). Nothing is computed here but the yearly sums of the server's quotas, in
// cents (BigInt), never floats. Each year's table names its months only (the year is the group's) and scrolls inside its
// own labelled, focusable region if it is still too wide (375 px with large amounts; OR-10).
import { monthName, type AssetScheduleRow } from '~/utils/assets'

const props = defineProps<{ rows: AssetScheduleRow[], currency: string, /** The month that is today (`YYYY-MM`), marked. */ today?: string }>()
const { t, locale } = useI18n()
const { money } = useFormat()

const cents = (v: string) => BigInt(v.replace('.', ''))
const fromCents = (c: bigint) => { const neg = c < 0n; const a = neg ? -c : c; return `${neg ? '-' : ''}${a / 100n}.${(a % 100n).toString().padStart(2, '0')}` }
const years = computed(() => {
  const out: { year: string, rows: AssetScheduleRow[], total: string, last: AssetScheduleRow }[] = []
  for (const r of props.rows) {
    const year = r.month.slice(0, 4)
    const g = out.at(-1)
    if (g?.year === year) g.rows.push(r)
    else out.push({ year, rows: [r], total: '0.00', last: r })
  }
  for (const g of out) {
    g.total = fromCents(g.rows.reduce((s, r) => s + cents(r.quota), 0n))
    g.last = g.rows.at(-1)!
  }
  return out
})
const openYear = computed(() => {
  const now = props.today?.slice(0, 4)
  return years.value.some(g => g.year === now) ? now : years.value[0]?.year
})
const m = (v: string) => money(v, props.currency)
</script>

<template>
  <div class="flex flex-col gap-2">
    <p v-if="!rows.length" class="text-sm muted">{{ t('accounting.assets.schedule.none') }}</p>
    <details v-for="g in years" :key="g.year" class="rounded-box border border-[var(--line)] group" :open="g.year === openYear">
      <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-3 py-2.5 grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5">
        <AppIcon name="right" :size="14" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span class="font-semibold num">{{ g.year }}</span>
        <span class="col-start-2 sm:col-start-auto text-sm sm:text-right">
          <span class="num font-semibold">{{ m(g.total) }}</span>
          <span class="text-meta muted"> · {{ t('accounting.assets.schedule.yearEnd', { net: m(g.last.netBookValue) }) }}</span>
        </span>
      </summary>
      <div class="px-2 sm:px-3 pb-3 overflow-x-auto" role="region" tabindex="0" :aria-label="t('accounting.assets.schedule.caption', { year: g.year })">
        <table class="w-full text-sm">
          <caption class="sr-only">{{ t('accounting.assets.schedule.caption', { year: g.year }) }}</caption>
          <thead>
            <tr class="text-meta muted text-left">
              <th scope="col" class="font-normal py-1">{{ t('accounting.assets.schedule.month') }}</th>
              <th scope="col" class="font-normal py-1 text-right">{{ t('accounting.assets.schedule.quota') }}</th>
              <th scope="col" class="font-normal py-1 text-right">{{ t('accounting.assets.schedule.accumulated') }}</th>
              <th scope="col" class="font-normal py-1 text-right">{{ t('accounting.assets.schedule.netBookValue') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in g.rows" :key="r.month" class="border-t border-[var(--line)]" :class="{ 'font-semibold': r.month === today }">
              <th scope="row" class="font-normal py-1 text-left whitespace-nowrap">
                {{ monthName(r.month, locale) }}<span v-if="r.month === today" class="text-meta"> · {{ t('accounting.assets.schedule.now') }}</span>
              </th>
              <td class="num text-right py-1">{{ m(r.quota) }}</td>
              <td class="num text-right py-1">{{ m(r.accumulated) }}</td>
              <td class="num text-right py-1">{{ m(r.netBookValue) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="border-t-[1.5px] border-base-content">
              <th scope="row" class="py-1 text-left">{{ t('accounting.assets.schedule.yearTotal') }}</th>
              <td class="num text-right py-1 font-semibold">{{ m(g.total) }}</td>
              <td class="num text-right py-1">{{ m(g.last.accumulated) }}</td>
              <td class="num text-right py-1">{{ m(g.last.netBookValue) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  </div>
</template>
