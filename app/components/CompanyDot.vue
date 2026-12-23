<script setup lang="ts">
// The company in a small circle beside what nobody in particular did: its logo, or the Whitespring mark without one.
// Decorative, as AvatarDot (`md`).
defineProps<{ logo?: string | null }>()
</script>

<template>
  <span aria-hidden="true" class="inline-grid place-items-center shrink-0 size-9 rounded-full border border-(--edge) bg-base-100 overflow-hidden">
    <img v-if="logo" :src="logo" alt="" class="size-6 object-contain">
    <BrandMark v-else class="size-5" />
  </span>
</template>
