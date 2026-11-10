<script setup lang="ts">
// Text label, colour only reinforces it.
defineProps<{ status: string }>()
const { t } = useI18n()
const badge: Record<string, string> = { pending: 'badge-warning', executing: 'badge-info', approved: 'badge-success', rejected: 'badge-ghost', failed: 'badge-error', expired: 'badge-ghost' }
</script>

<template>
  <span class="badge badge-sm whitespace-nowrap" :class="badge[status]">{{ t(`proposals.status.${status}`) }}</span>
</template>
