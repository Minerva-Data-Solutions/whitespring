<script setup lang="ts">
import { MARK_POLYGONS } from '#shared/utils/brand-mark'
</script>

<template>
  <!-- The Whitespring mark without a background (shared/utils/brand-mark.ts); its colours follow the theme (main.css,
       `--mark-*`). The box is square and the W fills its width. -->
  <svg viewBox="16 16 96 96" aria-hidden="true" focusable="false">
    <polygon v-for="(points, part) in MARK_POLYGONS" :key="part" :points="points" :fill="`var(--mark-${part})`" />
  </svg>
</template>
