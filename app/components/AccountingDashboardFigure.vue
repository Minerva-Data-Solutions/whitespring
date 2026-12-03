<script setup lang="ts">
// One headline figure of the accounting home (treasury OR-5b): its name with the tone it has in the charts (in = sage,
// out = sand, the result in ink), the amount as the server gave it («—» when there is none to show, never 0), what it
// counts in one or two lines (default slot) and a link to the list that explains it.
import type { ChartTone } from '~/utils/charts'

defineProps<{
  title: string
  /** The amount already formatted (with its sign when it matters), or «—». */
  value: string
  tone: ChartTone | 'ink'
  /** Where the list that explains it is, and the link's text. */
  to?: string
  linkLabel?: string
}>()
const uid = useId()
</script>

<template>
  <section class="card bg-base-100 h-full" :aria-labelledby="`${uid}-h`">
    <div class="card-body gap-2 [&_p]:grow-0">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span v-if="tone === 'ink'" class="chart-key-line w-4 bg-base-content" aria-hidden="true" />
        <span v-else class="chart-key-bar" :style="{ background: `var(--tone-${tone})` }" aria-hidden="true" />
        <h2 :id="`${uid}-h`" class="text-sm font-semibold mr-auto">{{ title }}</h2>
        <slot name="badge" />
      </div>
      <p class="num text-[1.625rem] sm:text-[1.75rem] leading-tight font-extrabold tracking-tight break-words">{{ value }}</p>
      <div v-if="$slots.default" class="text-meta muted flex flex-col gap-1"><slot /></div>
      <NuxtLink v-if="to && linkLabel" :to="to" class="link link-hover text-sm font-semibold inline-flex items-center gap-1 w-fit mt-auto pt-1">
        {{ linkLabel }}<AppIcon name="right" :size="14" />
      </NuxtLink>
    </div>
  </section>
</template>
