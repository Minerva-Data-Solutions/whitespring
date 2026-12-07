<script setup lang="ts">
// A task's priority where it matters (ui-review tasques ronda 1): only high and urgent are shown, always as a word (never
// only a colour); low and normal show nothing, so the eye goes to what stands out. The same badge on rows, cards and the sheet.
defineProps<{ priority: string | null | undefined }>()
const { t } = useI18n()
</script>

<template>
  <span v-if="priority === 'urgent' || priority === 'high'" class="badge badge-sm shrink-0 whitespace-nowrap" :class="priority === 'urgent' ? 'badge-error' : 'badge-warning'">
    <AppIcon v-if="priority === 'urgent'" name="warn" :size="12" />{{ t(`tasks.priorities.${priority}`) }}
  </span>
</template>
