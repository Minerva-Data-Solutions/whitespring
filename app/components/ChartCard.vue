<script setup lang="ts">
// The frame of every chart (accounting-treasury OR-5a, UI review rounds 1 and 2): title, one short takeaway that
// describes the drawing (`aria-describedby`), a legend in text (a series is never told only by its colour) that can
// carry each series' value for one chosen month (`readout`: the month's control goes above it and the legend is a polite
// live region, so choosing a month with the keyboard reads its values), the drawing as one image with its name, and
// «Mostra les dades» opening the full description in words (`details`) and a real table with the same numbers. The
// drawing comes in its own chunk and only in the browser: until it is on screen (and in the server's HTML) a placeholder
// of the same height holds its place, so nothing moves when it arrives. Rendered on the server; it knows nothing of the
// chart library. The legend and the drawing share a size container: a legend key marked `wideOnly` loses its mark below
// 30rem, where the drawing leaves that series out (the drawing uses the same width). `bare` drops the card's frame, for
// a chart that is a cell of a bigger card.
// The table scrolls inside its own region and never widens the card: `w-0 min-w-full` keeps its width out of the
// card's intrinsic size (a wide table in a grid column pushed the page sideways at 375 px), `relative` keeps its
// visually hidden caption inside the scroll box.
import { chartFill, type ChartLegendItem } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** One short sentence that says what to take from the chart (read with it). */
  summary: string
  /** The full description in words (every series' total, best month…), shown with the table. */
  details?: string
  legend?: ChartLegendItem[]
  /** What the legend's values are of («Novembre del 2026»), said first to a screen reader. */
  legendOf?: string
  /** Height of the drawing in pixels: the placeholder keeps it. */
  height: number
  /** The drawing is on screen: the placeholder goes. */
  ready?: boolean
  /** Nothing to draw: the summary says so and there is no drawing nor table. */
  empty?: boolean
  headingLevel?: 2 | 3 | 4
  bare?: boolean
}>(), { details: undefined, legend: () => [], legendOf: undefined, ready: false, empty: false, headingLevel: 2, bare: false })
const { t } = useI18n()
const uid = useId()
const open = ref(false)
const heading = computed(() => `h${props.headingLevel}`)
const withValues = computed(() => props.legend.some(i => i.value !== undefined))
</script>

<template>
  <section :class="bare ? 'min-w-0' : 'card bg-base-100'" :aria-labelledby="`${uid}-title`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <component :is="heading" :id="`${uid}-title`" class="card-title">{{ title }}</component>
      <p :id="`${uid}-summary`" class="text-sm muted">{{ summary }}</p>
      <div v-if="!empty" class="@container flex flex-col gap-3">
        <slot name="readout" />
        <ul
          v-if="legend.length" class="flex flex-wrap gap-x-4 gap-y-1" :class="withValues ? 'text-sm' : 'text-meta'" :aria-label="t('charts.legend')"
          :aria-live="withValues ? 'polite' : undefined" :aria-atomic="withValues ? 'true' : undefined"
        >
          <li v-if="legendOf" class="sr-only">{{ legendOf }}</li>
          <li v-for="item in legend" :key="item.label" class="inline-flex items-center gap-1.5">
            <span v-if="item.mark === 'line'" class="chart-key-line" :class="{ '@max-[30rem]:hidden': item.wideOnly }" :style="{ background: chartFill(item.tone, item.strong) }" aria-hidden="true" />
            <span v-else class="chart-key-bar" :class="{ '@max-[30rem]:hidden': item.wideOnly }" :style="{ background: chartFill(item.tone, item.strong) }" aria-hidden="true" />
            <span :class="withValues ? 'muted' : ''">{{ item.label }}</span>
            <span v-if="item.value !== undefined" class="num font-semibold">{{ item.value }}</span>
          </li>
        </ul>
        <div role="img" :aria-label="title" :aria-describedby="`${uid}-summary`" class="relative w-full" :style="{ height: `${height}px` }">
          <div v-if="!ready" class="chart-placeholder absolute inset-0" aria-hidden="true" />
          <slot />
        </div>
      </div>
      <div v-if="!empty">
        <button type="button" class="btn btn-ghost btn-sm -ml-3" :aria-expanded="open" :aria-controls="`${uid}-data`" @click="open = !open">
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
