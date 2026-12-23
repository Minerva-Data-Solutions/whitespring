<script setup lang="ts">
// The landing's hero tree (v0.43.0): the same drawing as «Ara» on Today (useTreeView), at the growth the card's slider
// says. Client only and loaded apart (`LazyLandingTreeCanvas`); without WebGL it says so and the card keeps its picture.
const props = defineProps<{ growth: number, todayMinutes: number, label: string }>()
const emit = defineEmits<{ unsupported: [] }>()
/** One tree for every visitor: the landing's own seed, so it always has the same shape. */
const SEED = 20261216
const canvas = ref<HTMLCanvasElement>()
const { down, move, up, recentre, key, supported } = useTreeView(canvas, () => ({ species: 'oak', seed: SEED, growth: props.growth, todayMinutes: props.todayMinutes }))
watch(supported, ok => !ok && emit('unsupported'))
</script>

<template>
  <canvas
    ref="canvas" class="landing-tree-canvas size-full" tabindex="0" role="img" :aria-label="label"
    @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @dblclick="recentre" @keydown="key"
  />
</template>

<style scoped>
.landing-tree-canvas { display: block; cursor: grab; touch-action: pan-y; border-radius: 10px; outline: none; }
.landing-tree-canvas:active { cursor: grabbing; }
.landing-tree-canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--color-base-content); }
</style>
