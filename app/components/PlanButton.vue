<script setup lang="ts">
// Opens the shared "plan a block" dialog for one task.
const props = defineProps<{ taskId: string, label: string, assigneeId?: string | null }>()
const { t } = useI18n()
const { plan } = usePlanTask()
</script>

<template>
  <button type="button" class="btn btn-xs btn-ghost" :aria-label="`${t('planning.planTask')}: ${label}`" :title="t('planning.planTask')" @click="plan({ taskId: props.taskId, title: props.label, userId: props.assigneeId ?? undefined })">
    <svg aria-hidden="true" viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
  </button>
</template>
