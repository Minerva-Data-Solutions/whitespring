<script setup lang="ts">
// The frame of every chart (accounting-treasury OR-5a): title, one short takeaway that describes the drawing
// (`aria-describedby`), a legend in text (a series is never told only by its colour), the drawing as one image with
// its name, and «Mostra les dades» opening the full description in words (`details`) and a real table with the same
// numbers (UI review round 1: the long sentence moved there, so it no longer competes with the drawing). The drawing comes in its own chunk and
// only in the browser: until it is on screen (and in the server's HTML) a placeholder of the same height holds its place,
// so nothing moves when it arrives. Rendered on the server; it knows nothing of the chart library.
// The table scrolls inside its own region and never widens the card: `w-0 min-w-full` keeps its width out of the
// card's intrinsic size (a wide table in a grid column pushed the page sideways at 375 px), `relative` keeps its
// visually hidden caption inside the scroll box.
import type { ChartLegendItem } from '~/utils/charts'

const props = withDefaults(defineProps<{
  title: string
  /** One short sentence that says what to take from the chart (read with it). */
  summary: string
  /** The full description in words (every series' total, best month…), shown with the table. */
  details?: string
  legend?: ChartLegendItem[]
  /** Height of the drawing in pixels: the placeholder keeps it. */
  height: number
  /** The drawing is on screen: the placeholder goes. */
  ready?: boolean
  /** Nothing to draw: the summary says so and there is no drawing nor table. */
  empty?: boolean
  headingLevel?: 2 | 3 | 4
}>(), { details: undefined, legend: () => [], ready: false, empty: false, headingLevel: 2 })
const { t } = useI18n()
const uid = useId()
const open = ref(false)
const heading = computed(() => `h${props.headingLevel}`)
const fill = (tone: ChartLegendItem['tone']) => (tone === 'ink' ? 'var(--color-base-content)' : `var(--tone-${tone})`)
</script>

<template>
  <section class="card bg-base-100" :aria-labelledby="`${uid}-title`">
    <div class="card-body gap-3 [&_p]:grow-0">
      <component :is="heading" :id="`${uid}-title`" class="card-title">{{ title }}</component>
      <p :id="`${uid}-summary`" class="text-sm muted">{{ summary }}</p>
      <template v-if="!empty">
        <ul v-if="legend.length" class="flex flex-wrap gap-x-4 gap-y-1 text-meta" :aria-label="t('charts.legend')">
          <li v-for="item in legend" :key="item.label" class="inline-flex items-center gap-1.5">
            <span v-if="item.mark === 'line'" class="chart-key-line" :style="{ background: fill(item.tone) }" aria-hidden="true" />
            <span v-else class="chart-key-bar" :style="{ background: fill(item.tone) }" aria-hidden="true" />
            {{ item.label }}
          </li>
        </ul>
        <div role="img" :aria-label="title" :aria-describedby="`${uid}-summary`" class="relative w-full" :style="{ height: `${height}px` }">
          <div v-if="!ready" class="chart-placeholder absolute inset-0" aria-hidden="true" />
          <slot />
        </div>
        <div>
          <button type="button" class="btn btn-ghost btn-sm -ml-3" :aria-expanded="open" :aria-controls="`${uid}-data`" @click="open = !open">
            <AppIcon name="right" :size="14" class="transition-transform motion-reduce:transition-none" :class="{ 'rotate-90': open }" />
            {{ open ? t('charts.hideData') : t('charts.showData') }}
          </button>
          <div v-show="open" :id="`${uid}-data`" class="relative overflow-x-auto w-0 min-w-full" role="region" tabindex="0" :aria-label="t('charts.dataOf', { title })">
            <p v-if="details" class="text-sm muted pt-1 pb-2 max-w-prose">{{ details }}</p>
            <slot name="table" />
          </div>
        </div>
      </template>
    </div>
  </section>
</template>
