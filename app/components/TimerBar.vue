<script setup lang="ts">
const { t } = useI18n()
const timer = useTimer()
const cur = computed(() => timer.state.value?.current)
const last = computed(() => timer.state.value?.last)
let handle: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer.refresh()
  handle = setInterval(timer.tick, 1000)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearInterval(handle)
  document.removeEventListener('visibilitychange', onVisible)
})
function onVisible() {
  if (document.visibilityState === 'visible') timer.refresh()
}
</script>

<template>
  <div class="flex items-center gap-2 text-sm">
    <template v-if="cur">
      <span class="badge badge-accent gap-1" :aria-label="t('timer.running')"><span aria-hidden="true">●</span>{{ t('timer.running') }}</span>
      <span class="font-mono tabular-nums" aria-live="off">{{ formatClock(timer.elapsed.value) }}</span>
      <NuxtLink v-if="cur.projectId" :to="`/projects/${cur.projectId}`" class="link link-hover truncate min-w-0">
        <span class="font-medium">{{ cur.taskTitle }}</span> <span class="opacity-60">· {{ cur.projectName }}</span>
      </NuxtLink>
      <span v-else class="italic opacity-70 truncate">{{ t('common.hidden') }}</span>
      <span v-if="timer.state.value?.longRunning" class="badge badge-warning" :title="t('timer.longRunning')">⚠ {{ t('time.needsReview') }}</span>
      <button class="btn btn-sm btn-outline ml-auto" @click="timer.stop()">⏸ {{ t('timer.pause') }}</button>
    </template>
    <template v-else>
      <span class="opacity-60 truncate">{{ t('timer.idle') }}</span>
      <button v-if="last?.projectId" class="btn btn-sm btn-ghost ml-auto truncate max-w-[50%]" @click="timer.start(last.taskId)">
        ▶ {{ t('timer.resume') }}: {{ last.taskTitle }}
      </button>
    </template>
  </div>
</template>
