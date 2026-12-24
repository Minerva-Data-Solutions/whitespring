<script setup lang="ts">
// One page header everywhere: optional way back, title, one line of context, and the page's actions on the right.
// `stack` gives the title and its context a row of their own and puts the actions on the row below (a document whose
// number must never wrap because of its buttons). `keep` keeps the title on its line while it fits and sends the actions
// to the row below instead (Today: the date and the clock must not break into three lines beside its buttons).
defineProps<{ title: string, subtitle?: string, back?: { to: string, label: string }, stack?: boolean, keep?: boolean }>()
</script>

<template>
  <header class="flex flex-col gap-3">
    <NuxtLink v-if="back" :to="back.to" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1 pointer-coarse:min-h-11"><AppIcon name="back" :size="16" />{{ back.label }}</NuxtLink>
    <div class="flex gap-x-4 gap-y-3" :class="stack ? 'flex-col' : 'flex-wrap items-start sm:items-end'">
      <div class="min-w-0" :class="stack ? '' : keep ? 'flex-[1_0_auto] max-w-full' : 'flex-1 basis-48'">
        <div v-if="$slots['title-extra']" class="flex flex-wrap items-baseline gap-x-3"><h1 class="page-title break-words">{{ title }}</h1><slot name="title-extra" /></div>
        <h1 v-else class="page-title break-words">{{ title }}</h1>
        <div v-if="subtitle || $slots.default" class="muted mt-1.5 max-w-3xl"><slot>{{ subtitle }}</slot></div>
      </div>
      <div v-if="$slots.actions" class="page-actions flex flex-wrap items-center gap-2 max-w-full"><slot name="actions" /></div>
    </div>
  </header>
</template>
