<script setup lang="ts">
// A short muted video of the landing (v0.43.0), with its still as the poster. It plays once, without sound, when it
// comes into view; never with reduced motion (the still stays). The file follows the visitor's light or dark, which is
// only known in the browser, so the server renders the still.
const props = defineProps<{ name: string, alt: string, width: number, height: number, badge: string }>()
const box = ref<HTMLElement>()
const video = ref<HTMLVideoElement>()
const scheme = ref<'light' | 'dark' | null>(null)
let seen: IntersectionObserver | null = null

onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  scheme.value = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting || !video.value) return
    video.value.play().catch(() => {})
    seen?.disconnect()
  }, { threshold: 0.6 })
  nextTick(() => box.value && seen?.observe(box.value))
})
onBeforeUnmount(() => seen?.disconnect())
</script>

<template>
  <div ref="box" class="relative">
    <video
      v-if="scheme" ref="video" class="block h-auto w-full" :width="width" :height="height" muted playsinline preload="metadata"
      :poster="`/landing/${props.name}-${scheme}.webp`" :aria-label="alt"
    >
      <source :src="`/landing/${props.name}-${scheme}.mp4`" type="video/mp4">
    </video>
    <LandingShot v-else :name="name" :alt="alt" :width="width" :height="height" />
    <span class="video-badge" aria-hidden="true">{{ badge }}</span>
  </div>
</template>

<style scoped>
.video-badge {
  position: absolute; right: 10px; bottom: 10px; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 700;
  background: var(--color-base-100); color: var(--color-base-content); border: 1.5px solid var(--edge-ink);
}
</style>
