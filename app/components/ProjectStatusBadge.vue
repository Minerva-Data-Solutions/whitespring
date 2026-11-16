<script setup lang="ts">
defineProps<{ status: string }>()
const { t } = useI18n()
</script>

<template>
  <span class="badge badge-sm status-pill whitespace-nowrap" :class="`pstatus-${status}`">{{ t(`projects.status.${status}`) }}</span>
</template>
