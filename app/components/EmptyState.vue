<script setup lang="ts">
// "Nothing here yet": says what would appear and, when there is one, offers the next step.
import type { IconName } from '~/utils/icons'
defineProps<{ icon?: IconName, title: string, text?: string }>()
</script>

<template>
  <div class="flex flex-col items-center text-center gap-2 px-6 py-10">
    <span v-if="icon" class="grid place-items-center size-11 rounded-full border border-(--edge) bg-base-200"><AppIcon :name="icon" :size="20" /></span>
    <p class="font-bold">{{ title }}</p>
    <p v-if="text" class="muted text-sm max-w-md">{{ text }}</p>
    <div v-if="$slots.default" class="mt-2 flex flex-wrap justify-center gap-2"><slot /></div>
  </div>
</template>
