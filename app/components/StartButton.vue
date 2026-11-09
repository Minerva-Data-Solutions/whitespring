<script setup lang="ts">
const props = defineProps<{ taskId: string, label?: string }>()
const { t } = useI18n()
const timer = useTimer()
const running = computed(() => timer.state.value?.current?.taskId === props.taskId)
</script>

<template>
  <button
    class="btn btn-xs" :class="running ? 'btn-primary' : 'btn-ghost'"
    :aria-label="`${running ? t('timer.pause') : t('timer.start')}: ${label ?? ''}`"
    @click="running ? timer.stop() : timer.start(taskId)"
  >
    {{ running ? '⏸' : '▶' }}
  </button>
</template>
