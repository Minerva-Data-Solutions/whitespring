<script setup lang="ts">
// One capture of the landing (v0.43.0): real screens with fictional data, light or dark as the visitor's system, and
// a phone crop where it reads better on a phone (below 640 px): `<name>-phone`, or another screen's (`phoneName`).
// Files: /landing/<name>-<light|dark>.webp.
const props = defineProps<{ name: string, alt: string, width: number, height: number, phone?: boolean, phoneName?: string, eager?: boolean }>()
const src = (variant: string) => `/landing/${props.name}-${variant}.webp`
const onPhone = computed(() => (props.phone || props.phoneName ? `/landing/${props.phoneName ?? props.name}-phone` : null))
</script>

<template>
  <picture>
    <template v-if="onPhone">
      <source media="(max-width: 639px) and (prefers-color-scheme: dark)" type="image/webp" :srcset="`${onPhone}-dark.webp`">
      <source media="(max-width: 639px)" type="image/webp" :srcset="`${onPhone}-light.webp`">
    </template>
    <source media="(prefers-color-scheme: dark)" type="image/webp" :srcset="src('dark')">
    <img :src="src('light')" :width="width" :height="height" :alt="alt" :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : undefined" decoding="async">
  </picture>
</template>
