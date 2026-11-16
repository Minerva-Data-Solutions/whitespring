<script setup lang="ts">
const props = defineProps<{ taskId: string, label?: string }>()
const { t } = useI18n()
const timer = useTimer()
// Running is shown in solid ink, like the current page in the menu: the action colour stays for creating and confirming.
const running = computed(() => timer.state.value?.current?.taskId === props.taskId)
</script>

<template>
  <button
    type="button" class="btn btn-sm btn-circle shrink-0" :class="running ? 'bg-base-content! text-base-100! border-base-content!' : ''"
    :aria-label="`${running ? t('timer.pause') : t('timer.start')}: ${label ?? ''}`" :title="running ? t('timer.pause') : t('timer.start')"
    @click="running ? timer.stop() : timer.start(taskId)"
  >
    <AppIcon :name="running ? 'pause' : 'play'" :size="14" />
  </button>
</template>
