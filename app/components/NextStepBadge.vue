<script setup lang="ts">
// A next step's state in words and an icon, never only colour: overdue, or (for a client) no next step at all. «Today»
// needs no badge: the date next to it already says «avui».
defineProps<{ state: 'overdue' | 'today' | 'upcoming' | 'none' | null }>()
const { t } = useI18n()
</script>

<template>
  <span v-if="state === 'overdue'" class="badge badge-sm badge-error gap-1"><AppIcon name="warn" :size="12" />{{ t('nextStep.state.overdue') }}</span>
  <span v-else-if="state === 'none'" class="badge badge-sm badge-ghost gap-1"><AppIcon name="help" :size="12" />{{ t('nextStep.state.none') }}</span>
</template>
