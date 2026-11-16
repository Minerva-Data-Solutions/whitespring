<script setup lang="ts">
defineProps<{ status: string }>()
const { t } = useI18n()
</script>

<template>
  <span class="badge badge-sm status-pill whitespace-nowrap" :class="`status-${status}`">{{ t(`tasks.status.${status}`) }}</span>
</template>
