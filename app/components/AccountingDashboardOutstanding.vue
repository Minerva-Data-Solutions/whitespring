<script setup lang="ts">
// «Per cobrar · EUR» or «Per pagar · EUR», the first thing on the accounting home (accounting-home-glance OR-1, after
// Akaunting's receivables and payables): what is pending today (not the period's), as the server summed it. A card of
// its own, side by side with the other one. In one line, the total and how many documents; one bar, the part not due
// yet in sand and the overdue part hatched in coral (a drawing of the server's amounts: the words under it say the
// same, never only the colour); under it «No vençut» and «Vençut», each with its amount and count. The overdue amount
// opens the overdue list; «Vençut ▾» is a disclosure button with the breakdown by days overdue (1–30, 31–60, 61–90,
// more than 90), folded. «Mostra-ho tot» opens the list of what is pending. With nothing pending, one line says so.
import { toCents } from '#shared/utils/money'
import type { Outstanding } from '~/utils/dashboard'

const props = defineProps<{
  title: string
  /** «{n} factura» / «{n} despesa». */
  countKey: string
  data: Outstanding
  allTo: string
  /** What «Mostra-ho tot» opens, for a screen reader: «factures pendents». */
  allWhat: string
  overdueTo: string
  /** «Mostra les factures vençudes». */
  overdueLabel: string
  /** «Cap factura vençuda.» */
  overdueNone: string
  /** «No hi ha res pendent de cobrar.» */
  none: string
  /** The breakdown's name: «Per cobrar: desglossament per dies de retard». */
  agingName: string
  headingLevel?: 2 | 3
}>()
const { t } = useI18n()
const { money } = useFormat()
const uid = useId()
const agingOpen = ref(false)

const m = (a: string) => money(a, props.data.currency)
/** «1.964.181,45 €» → the number and the currency, so a line may break between them and nowhere else. */
const amountParts = (text: string) => {
  const i = text.search(/[\s\u00a0\u202f][^\s\u00a0\u202f]+$/)
  return i > 0 ? [text.slice(0, i), text.slice(i + 1)] : [text]
}
const nothing = computed(() => props.data.count === 0 && toCents(props.data.total) === 0n)
const late = computed(() => props.data.overdueCount > 0)
/** Share of the bar (0–100) of each part, as it is (UI review rounds 1 to 3: never inflated, only for the width). A part
 *  above 0 but too thin to see (under 1 %) gets a notch at its end instead (a mark that it exists, not a width); the
 *  amounts say how much. */
const share = (part: bigint, whole: bigint) => (whole > 0n ? Math.min(100, (Number(part) / Number(whole)) * 100) : 0)
const hasOpen = computed(() => toCents(props.data.open) > 0n)
const hasLate = computed(() => late.value && toCents(props.data.overdue) > 0n)
const overduePct = computed(() => (hasOpen.value ? share(toCents(props.data.overdue), toCents(props.data.total)) : 100))
const agingMax = computed(() => props.data.aging.reduce((max, b) => (toCents(b.amount) > max ? toCents(b.amount) : max), 0n))
const agingPct = (amount: string) => share(toCents(amount), agingMax.value)
const agingLabel = (b: Outstanding['aging'][number]) => (b.toDays === null ? t('accounting.dashboard.outstanding.agingOver', { from: b.fromDays - 1 }) : t('accounting.dashboard.outstanding.agingRange', { from: b.fromDays, to: b.toDays }))
</script>

<template>
  <section class="card bg-base-100 min-w-0 owed-card" :aria-labelledby="`${uid}-h`">
    <div class="owed-body card-body gap-3.5 max-sm:p-4 max-sm:gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <component :is="`h${headingLevel ?? 2}`" :id="`${uid}-h`" class="card-title"><span>{{ title }}<span class="muted font-semibold"> · {{ data.currency }}</span></span></component>
        <NuxtLink v-if="!nothing" :to="allTo" class="see-all group" :aria-label="`${t('accounting.dashboard.outstanding.seeAll')}: ${allWhat}`">
          {{ t('accounting.dashboard.outstanding.seeAll') }}
          <AppIcon name="right" :size="14" class="shrink-0 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5" />
        </NuxtLink>
      </div>

      <p v-if="nothing" class="flex items-center gap-2 text-sm">
        <span class="grid place-items-center size-5 shrink-0 rounded-full border-[1.5px] border-base-content bg-[var(--tone-sage)]" aria-hidden="true"><AppIcon name="check" :size="11" /></span>
        {{ none }}
      </p>

      <template v-else>
        <p class="flex flex-col">
          <span class="owed-total num leading-tight font-extrabold tracking-tight"><template v-for="(part, k) in amountParts(m(data.total))" :key="k"><template v-if="k">{{ ' ' }}</template><span class="whitespace-nowrap" :class="{ 'owed-cur': k }">{{ part }}</span></template></span>
          <span class="text-sm muted">{{ t('accounting.dashboard.outstanding.pendingToday') }} · {{ t(countKey, { n: data.count }, data.count) }}</span>
        </p>

        <div class="relative" aria-hidden="true">
          <div class="owed-bar">
            <span v-if="hasOpen" class="owed-open" :style="{ width: `${hasLate ? 100 - overduePct : 100}%` }" />
            <span v-if="hasLate" class="owed-late" :class="{ 'border-l-[1.5px] border-base-content': hasOpen }" :style="{ width: `${overduePct}%` }" />
          </div>
          <span v-if="hasLate && hasOpen && overduePct < 1" class="owed-notch owed-late right-0" />
          <span v-if="hasOpen && hasLate && overduePct > 99" class="owed-notch owed-open left-0" />
        </div>

        <div class="split-wrap">
        <div class="split">
          <div class="flex flex-col gap-0.5 min-w-0">
            <p class="flex items-center gap-1.5 text-sm font-semibold"><span class="chart-key-bar owed-open" aria-hidden="true" />{{ t('accounting.dashboard.outstanding.open') }}</p>
            <p class="num text-lg font-bold leading-snug">{{ m(data.open) }}</p>
            <p class="text-meta muted">{{ t(countKey, { n: data.openCount }, data.openCount) }}</p>
          </div>
          <div class="split-late flex flex-col gap-0.5 min-w-0">
            <template v-if="late">
              <button
                type="button" class="late-toggle" :aria-expanded="agingOpen" :aria-controls="`${uid}-aging`" @click="agingOpen = !agingOpen"
              >
                <span class="chart-key-bar owed-late" aria-hidden="true" />{{ t('accounting.dashboard.outstanding.overdue') }}<span class="sr-only"> — {{ agingName }}</span>
                <AppIcon name="right" :size="14" class="shrink-0 transition-transform motion-reduce:transition-none" :class="agingOpen ? '-rotate-90' : 'rotate-90'" />
              </button>
              <NuxtLink :to="overdueTo" class="late-link group">
                <span class="num">{{ m(data.overdue) }}</span><span class="sr-only"> — {{ overdueLabel }}</span>
                <AppIcon name="right" :size="14" class="shrink-0 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5" />
              </NuxtLink>
              <p class="text-meta muted">{{ t(countKey, { n: data.overdueCount }, data.overdueCount) }}</p>
            </template>
            <template v-else>
              <p class="text-sm font-semibold">{{ t('accounting.dashboard.outstanding.overdue') }}</p>
              <p class="num text-lg font-bold leading-snug">{{ m('0') }}</p>
              <p class="text-meta muted inline-flex items-center gap-1"><AppIcon name="check" :size="12" class="shrink-0" />{{ overdueNone }}</p>
            </template>
          </div>
        </div>
        </div>

        <!-- by days overdue: folded under «Vençut ▾» -->
        <div v-if="late" v-show="agingOpen" :id="`${uid}-aging`" class="aging">
          <table class="w-full text-sm">
            <caption class="sr-only">{{ agingName }}</caption>
            <thead class="sr-only">
              <tr>
                <th scope="col">{{ t('accounting.dashboard.outstanding.agingDays') }}</th>
                <th scope="col">{{ t('accounting.dashboard.outstanding.amount') }}</th>
                <th scope="col">{{ t('accounting.dashboard.outstanding.documents') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="b in data.aging" :key="b.fromDays" :class="b.count ? '' : 'muted'">
                <th scope="row" class="aging-when font-normal text-left py-1 pr-3 w-0">{{ agingLabel(b) }}</th>
                <td class="py-1">
                  <span class="flex items-center gap-3">
                    <span class="aging-track" aria-hidden="true"><template v-if="toCents(b.amount) > 0n"><span v-if="agingPct(b.amount) >= 2" class="block h-full rounded-full owed-late border border-base-content" :style="{ width: `${agingPct(b.amount)}%` }" /><span v-else class="block size-2 rounded-full owed-late border border-base-content" /></template></span>
                    <span class="aging-amount">
                      <span class="num whitespace-nowrap">{{ m(b.amount) }}</span>
                      <span class="aging-count-inline text-meta muted" aria-hidden="true">{{ t(countKey, { n: b.count }, b.count) }}</span>
                    </span>
                  </span>
                </td>
                <td class="aging-count num text-right whitespace-nowrap py-1 pl-3 w-0 text-meta muted">{{ t(countKey, { n: b.count }, b.count) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <slot />
    </div>
  </section>
</template>

<style scoped>
/* The total keeps its size (in rem: it grows with the reader's text); on a narrow card the padding gives way first, and
   the currency may go to the next line, never a break inside the number. */
.owed-card { container-type: inline-size; }
.owed-total { font-size: 1.75rem; }
@container (max-width: 20rem) { .owed-body { padding: 0.875rem; } }
/* The narrowest card (large text and a long amount): less padding, the currency on its own line and the figure only as
   much smaller as the card's width needs (measured: seven digits at 200 % text on a phone run 52px past the card at
   1.75rem), never above 1.75rem. */
@container (max-width: 15rem) {
  .owed-body { padding-inline: 0.625rem; }
  .owed-total { font-size: min(1.75rem, 14cqi); }
  .owed-cur { display: block; }
}
.aging-when { white-space: nowrap; }
/* Very large text: the days may wrap, the amounts never. */
@container (max-width: 13rem) { .aging-when { white-space: normal; width: auto; } }
/* One bar, the whole pending amount: not due yet (sand) and overdue (hatched coral), ink outline. */
.owed-bar { display: flex; height: 0.875rem; width: 100%; overflow: hidden; border: 1.5px solid var(--edge-ink); border-radius: 999px; }
.owed-bar > span { height: 100%; }
.owed-open { background: var(--tone-sky); } /* what is not due yet is fine: never the warning tone */
/* A part too thin to see: a notch standing out of the bar at its end. */
.owed-notch { position: absolute; top: -0.25rem; width: 0.3125rem; height: 1.375rem; border: 1.5px solid var(--edge-ink); border-radius: 2px; }
.see-all { display: inline-flex; align-items: center; gap: 0.25rem; flex: none; font-size: 0.875rem; font-weight: 600; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in oklab, currentColor 40%, transparent); border-radius: var(--radius-field); padding: 0.125rem 0.375rem; margin: -0.125rem -0.375rem; }
.see-all:hover { background: var(--hover); text-decoration-color: currentColor; }
/* «Vençut ▾»: the disclosure of the breakdown, a quiet button that reads as the label it is. */
.late-toggle { display: inline-flex; align-items: center; gap: 0.375rem; font-size: 0.875rem; font-weight: 700; color: var(--late); border-radius: var(--radius-field); padding: 0.125rem 0.375rem; margin: -0.125rem -0.375rem; cursor: pointer; }
.late-toggle:hover { background: var(--hover); }
.late-link { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 1.125rem; line-height: 1.375; font-weight: 800; color: var(--late); text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 4px; text-decoration-color: color-mix(in oklab, currentColor 45%, transparent); border-radius: var(--radius-field); padding: 0 0.375rem; margin: 0 -0.375rem; }
.late-link:hover { background: var(--hover); text-decoration-color: currentColor; }
.see-all:focus-visible, .late-toggle:focus-visible, .late-link:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
.aging { position: relative; container-type: inline-size; border-top: 1px solid var(--line); padding-top: 0.5rem; }
.aging-track { flex: 1; min-width: 0; height: 0.5rem; }
.aging-amount { display: flex; flex-direction: column; align-items: flex-end; margin-left: auto; }
.aging-count-inline { display: none; }
/* A narrow card keeps the amounts and counts, the count under its amount; the drawing goes first. */
@container (max-width: 22rem) {
  .aging-track { display: none; }
  /* the documents column stays in the table (its header too) for a screen reader; the eye reads it under the amount */
  .aging-count { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .aging-count-inline { display: block; white-space: nowrap; }
}
/* Not due and overdue side by side; one over the other when the card is too narrow for both amounts (large text,
   seven digits). Each amount stays on one line. */
.split-wrap { container-type: inline-size; }
.split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1rem; }
.split-late { align-items: flex-end; text-align: right; }
@container (max-width: 18rem) {
  .split { grid-template-columns: minmax(0, 1fr); }
  .split-late { align-items: flex-start; text-align: left; padding-top: 0.75rem; border-top: 1px solid var(--line); }
}
.split .num { white-space: nowrap; }
@media (pointer: coarse) { .late-toggle, .see-all, .late-link { min-height: 2.75rem; } .late-toggle { margin-bottom: 0.25rem; } }
</style>
