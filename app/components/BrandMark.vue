<script setup lang="ts">
import { MARK_COLORS, MARK_RADIUS, MARK_STRANDS, MARK_STROKE } from '#shared/utils/brand-mark'
</script>

<template>
  <!-- The Whitespring logo (shared/utils/brand-mark.ts), with its own tile: the same on any surface and in any theme. -->
  <svg viewBox="0 0 128 128" aria-hidden="true" focusable="false">
    <rect width="128" height="128" :rx="MARK_RADIUS" :fill="MARK_COLORS.tile" />
    <g fill="none" stroke-linecap="round" :stroke-width="MARK_STROKE">
      <path :d="MARK_STRANDS.back" :stroke="MARK_COLORS.back" />
      <path :d="MARK_STRANDS.front" :stroke="MARK_COLORS.front" />
    </g>
  </svg>
</template>
