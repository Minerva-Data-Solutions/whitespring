<script setup lang="ts">
// One line icon set (2 px stroke, like the borders), drawn here so the app needs no icon dependency. Decorative:
// the text next to it carries the meaning, so it is hidden from assistive technology.
const props = defineProps<{ name: keyof typeof PATHS, size?: number }>()
const PATHS = {
  today: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 3 3 5-6"/>',
  week: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  time: '<path d="M9 3h6M12 3v3"/><circle cx="12" cy="14" r="7"/><path d="M12 14v-4"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  clients: '<circle cx="9" cy="9" r="3.5"/><path d="M3 19a6 6 0 0 1 12 0M16 5.5a3.5 3.5 0 0 1 0 7M18 19a6 6 0 0 0-2-4.5"/>',
  projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  inbox: '<path d="M4 13 6.5 5h11L20 13v6H4v-6Z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  proposal: '<path d="M6 3h9l4 4v14H6V3Z"/><path d="M14 3v5h5M9 13l2 2 4-4"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
  money: '<path d="M4 19V9M10 19V5M16 19v-7M21 19H3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  play: '<path d="M8 5v14l11-7L8 5Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  warn: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17v.5"/>',
  bell: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  logout: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
} as const
const d = computed(() => PATHS[props.name])
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- constant markup from PATHS, never user data -->
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" :width="size ?? 18" :height="size ?? 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" v-html="d" />
</template>
