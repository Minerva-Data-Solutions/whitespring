<script setup lang="ts">
// A figure of the accounting home that opens what explains it (UI review round 1): the amount and, under it, where it
// goes («Mostra les factures vençudes ›», «Ves al flux de caixa ›»), as one link — one tab stop, named by both. It looks
// like an action: a chevron, the hover background and underline, and the focus ring. `size` is the amount's.
withDefaults(defineProps<{ to: string, value: string, cue: string, size?: 'xl' | 'lg' | 'md', align?: 'start' | 'end' }>(), { size: 'md', align: 'start' })
const sizes = { xl: 'text-[2rem] sm:text-[2.375rem] leading-none', lg: 'text-[1.625rem] sm:text-[1.75rem] leading-tight', md: 'text-xl sm:text-[1.375rem] leading-tight' } as const
</script>

<template>
  <NuxtLink :to="to" class="fig-link group" :class="align === 'end' ? 'items-end text-right' : 'items-start'">
    <span class="num font-extrabold tracking-tight break-words" :class="sizes[size]">{{ value }}</span>
    <span class="fig-cue">{{ cue }}<AppIcon name="right" :size="14" class="shrink-0 transition-transform motion-reduce:transition-none group-hover:translate-x-0.5" /></span>
  </NuxtLink>
</template>

<style scoped>
.fig-link { display: inline-flex; flex-direction: column; gap: 0.25rem; max-width: 100%; margin: -0.25rem -0.5rem; padding: 0.25rem 0.5rem; border-radius: var(--radius-field); }
.fig-link:hover { background: var(--hover); }
.fig-link:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
.fig-cue { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.875rem; font-weight: 600; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; text-decoration-color: color-mix(in oklab, currentColor 40%, transparent); }
.fig-link:hover .fig-cue { text-decoration-color: currentColor; }
</style>
