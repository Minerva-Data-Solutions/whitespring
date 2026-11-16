<script setup lang="ts">
// Opens the shared "plan a block" dialog for one task.
const props = defineProps<{ taskId: string, label: string, assigneeId?: string | null }>()
const { t } = useI18n()
const { plan } = usePlanTask()
</script>

<template>
  <button type="button" class="btn btn-sm btn-circle btn-ghost shrink-0" :aria-label="`${t('planning.planTask')}: ${label}`" :title="t('planning.planTask')" @click="plan({ taskId: props.taskId, title: props.label, userId: props.assigneeId ?? undefined })">
    <AppIcon name="plan" :size="16" />
  </button>
</template>
