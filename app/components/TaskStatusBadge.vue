<script setup lang="ts">
defineProps<{ status: string }>()
const { t } = useI18n()
const cls: Record<string, string> = {
  pending: 'badge-ghost', ready: 'badge-info', in_progress: 'badge-primary', blocked: 'badge-error',
  in_review: 'badge-warning', done: 'badge-success', cancelled: 'badge-neutral',
}
</script>

<template>
  <span class="badge badge-sm whitespace-nowrap" :class="cls[status]">{{ t(`tasks.status.${status}`) }}</span>
</template>
