<script setup lang="ts">
// One page header everywhere: optional way back, title, one line of context, and the page's actions on the right.
defineProps<{ title: string, subtitle?: string, back?: { to: string, label: string } }>()
</script>

<template>
  <header class="flex flex-col gap-3">
    <NuxtLink v-if="back" :to="back.to" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ back.label }}</NuxtLink>
    <div class="flex flex-wrap items-start sm:items-end gap-x-4 gap-y-3">
      <div class="flex-1 basis-48 min-w-0">
        <h1 class="page-title break-words">{{ title }}</h1>
        <div v-if="subtitle || $slots.default" class="muted mt-1.5 max-w-3xl"><slot>{{ subtitle }}</slot></div>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2 max-w-full"><slot name="actions" /></div>
    </div>
  </header>
</template>
