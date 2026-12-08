<script setup lang="ts">
// The frame of every chart (accounting-treasury OR-5a, UI review rounds 1 to 4): title, one short takeaway that
// describes the drawing (`aria-describedby`; under it since accounting-home-glance round 2, so the drawing comes first), a readout (`readout` slot: a chosen month's values, said as a sentence of
// their own so they never read as the period's totals), a legend in text (a series is never told only by its colour;
// names and marks only), the drawing as one image with its name, and «Mostra la taula mensual» opening the full description in
// words (`details`) and a real table with the same numbers. The drawing comes in its own chunk and only in the browser:
// until it is on screen (and in the server's HTML) a placeholder of the same height holds its place, so nothing moves
// when it arrives. Rendered on the server; it knows nothing of the chart library. The legend and the drawing share a size
// container: a legend key marked `wideOnly` goes below 30rem, where the drawing leaves that series out (the drawing uses
// the same width). `bare` drops the card's frame, for a chart that is a cell of a bigger card.
// `meta` goes after the title, quiet (the period it covers); the `aside` slot (the period's totals) sits at the right of
// the drawing on a wide chart (48rem) and under it on a narrow one (accounting-home-glance OR-2).
// The table scrolls inside its own region and never widens the card: `w-0 min-w-full` keeps its width out of the
// card's intrinsic size (a wide table in a grid column pushed the page sideways at 375 px), `relative` keeps its
// visually hidden caption inside the scroll box.
import { chartFill, type ChartLegendItem } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** Quiet text after the title: the period it covers. */
  meta?: string
  /** One short sentence that says what to take from the chart (read with it). */
  summary: string
  /** How to read the drawing: the image's description (with the takeaway); `howShort`, the quiet line under it. */
  how?: string
  howShort?: string
  /** A second quiet line under it (why the drawing reads differently this time); also part of `how`. */
  howNote?: string
  /** What the drawing shows when it is a part of the period («Gràfic: juliol – desembre del 2026.»): described first. */
  range?: string
  /** The full description in words (every series' total, best month…), shown with the table. */
  details?: string
  legend?: ChartLegendItem[]
  /** Height of the drawing in pixels at the default text size (set in rem: it grows with the reader's text); the
   *  placeholder keeps it. */
  height: number
  /** The drawing is on screen: the placeholder goes. */
  ready?: boolean
  /** Nothing to draw: the summary says so and there is no drawing nor table. */
  empty?: boolean
  headingLevel?: 2 | 3 | 4
  bare?: boolean
}>(), { meta: undefined, how: undefined, howShort: undefined, howNote: undefined, range: undefined, details: undefined, legend: () => [], ready: false, empty: false, headingLevel: 2, bare: false })
const { t } = useI18n()
const uid = useId()
const open = ref(false)
const heading = computed(() => `h${props.headingLevel}`)
const allWideOnly = computed(() => props.legend.every(i => i.wideOnly))
const allNarrowOnly = computed(() => props.legend.every(i => i.narrowOnly))
</script>

<template>
  <section :class="bare ? 'min-w-0' : 'card bg-base-100'" :aria-labelledby="`${uid}-title`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <component :is="heading" :id="`${uid}-title`" class="card-title">{{ title }}</component>
        <p v-if="meta" class="text-sm muted">{{ meta }}</p>
      </div>
      <p v-if="empty" :id="`${uid}-summary`" class="text-sm muted">{{ summary }}</p>
      <div v-if="!empty" class="@container flex flex-col gap-3">
        <slot name="readout" />
        <ul v-if="legend.length" class="flex flex-wrap gap-x-4 gap-y-1 text-meta" :class="{ '@max-[30rem]:hidden': allWideOnly, '@min-[48rem]:hidden': allNarrowOnly }" :aria-label="t('charts.legend')">
          <li v-for="item in legend" :key="item.label" class="inline-flex items-center gap-1.5" :class="{ '@max-[30rem]:hidden': item.wideOnly, '@min-[48rem]:hidden': item.narrowOnly }">
            <span v-if="item.mark === 'line'" class="chart-key-line" :style="{ background: chartFill(item.tone, item.strong), '--key-dot': chartFill(item.tone, item.strong) }" aria-hidden="true" />
            <span v-else class="chart-key-bar" :class="{ 'chart-key-dashed': item.dashed }" :style="{ background: chartFill(item.tone, item.strong) }" aria-hidden="true" />
            <span>{{ item.label }}</span><span v-if="item.dir" class="font-bold" aria-hidden="true">{{ item.dir === 'up' ? '↑' : '↓' }}</span>
          </li>
        </ul>
        <div :class="{ 'chart-with-aside': $slots.aside }">
          <div role="img" :aria-label="title" :aria-describedby="[range && `${uid}-range`, how && `${uid}-how`, `${uid}-summary`].filter(Boolean).join(' ')" class="relative w-full min-w-0" :style="{ height: `${height / 16}rem` }">
            <div v-if="!ready" class="chart-placeholder absolute inset-0" aria-hidden="true" />
            <slot />
          </div>
          <slot name="aside" />
        </div>
        <div class="flex flex-col gap-1">
          <p v-if="range" :id="`${uid}-range`" class="sr-only">{{ range }}</p>
          <p v-if="how" :id="`${uid}-how`" class="sr-only">{{ how }}</p>
          <p v-if="howShort ?? how" class="text-meta muted" aria-hidden="true">{{ howShort ?? how }}</p>
          <p v-if="howNote" class="text-meta muted" aria-hidden="true">{{ howNote }}</p>
          <p :id="`${uid}-summary`" class="text-sm">{{ summary }}</p>
        </div>
      </div>
      <div v-if="!empty">
        <button type="button" class="btn btn-ghost btn-sm -ml-3 h-auto min-h-8 justify-start text-left" :aria-expanded="open" :aria-controls="`${uid}-data`" :aria-label="`${open ? t('charts.hideData') : t('charts.showData')}: ${title}`" @click="open = !open">
          <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': open }" />
          {{ open ? t('charts.hideData') : t('charts.showData') }}
        </button>
        <div v-show="open" :id="`${uid}-data`" class="relative overflow-x-auto w-0 min-w-full" role="region" tabindex="0" :aria-label="t('charts.dataOf', { title })">
          <p v-if="details" class="text-sm muted pt-1 pb-2 max-w-prose">{{ details }}</p>
          <slot name="table" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chart-with-aside { display: grid; gap: 0.875rem 1.75rem; }
@container (min-width: 48rem) { .chart-with-aside { grid-template-columns: minmax(0, 1fr) 13.5rem; align-items: center; } }
</style>
