<script setup lang="ts">
// The keycaps of one shortcut in the help (the `?` dialog and the /shortcuts page): one <kbd> per binding, «·» between
// them, struck through (and said) when single-key shortcuts are off.
import type { ShortcutCap } from '~/composables/useShortcutHelp'

defineProps<{ caps: ShortcutCap[], size?: 'sm' | 'md' }>()
const { t } = useI18n()
</script>

<template>
  <span class="flex flex-wrap items-center gap-1">
    <template v-for="(k, i) in caps" :key="k.binding">
      <span v-if="i" class="muted" aria-hidden="true">·</span>
      <kbd class="kbd whitespace-nowrap" :class="[size === 'md' ? 'kbd-md' : 'kbd-sm', { 'line-through opacity-60': k.off }]">{{ k.text }}</kbd>
      <span v-if="k.off" class="sr-only">{{ t('shortcuts.off') }}</span>
    </template>
  </span>
</template>
