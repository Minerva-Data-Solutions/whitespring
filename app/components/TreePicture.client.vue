<script setup lang="ts">
// A still picture of someone's work tree (work-tree, v0.44.0). Decorative: the name and the level are always written
// next to it. `sameScale` (0–1): how much smaller than a full-grown one it may look, so ages can be compared.
import type { SharedTree } from '#shared/utils/work-tree'
import { forgetPicture, requestPicture } from '~/utils/work-tree/pictures'

const props = withDefaults(defineProps<{ tree: SharedTree, sameScale?: number }>(), { sameScale: 0 })
const canvas = ref<HTMLCanvasElement>()
const redraw = () => { if (canvas.value) requestPicture({ canvas: canvas.value, tree: props.tree, sameScale: props.sameScale }) }

watch(() => [props.tree.species, props.tree.level, props.tree.seed, props.sameScale], redraw)
useThemeChange(redraw)
let resize: ResizeObserver | null = null
onMounted(async () => {
  await nextTick()
  resize = new ResizeObserver(redraw)
  if (canvas.value) resize.observe(canvas.value)
})
onBeforeUnmount(() => { resize?.disconnect(); if (canvas.value) forgetPicture(canvas.value) })
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" class="block" />
</template>
