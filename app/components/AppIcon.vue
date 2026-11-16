<script setup lang="ts">
// Decorative line icon from the shared set (utils/icons.ts): the text next to it carries the meaning, so it is hidden
// from assistive technology.
import type { IconName } from '~/utils/icons'
const props = defineProps<{ name: IconName, size?: number }>()
const d = computed(() => ICONS[props.name])
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- constant markup from ICONS, never user data -->
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" :width="size ?? 18" :height="size ?? 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" v-html="d" />
</template>
