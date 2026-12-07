<script setup lang="ts">
const { t } = useI18n()
const timer = useTimer()
const hint = useShortcutHint()
const cur = computed(() => timer.state.value?.current)
const last = computed(() => timer.state.value?.last)
// Hour bank (v0.18.0): the server says what closed sessions left this month; the running session comes off it here.
const bank = computed(() => {
  const b = timer.state.value?.hourBank
  if (!b || !cur.value) return null
  const left = b.remainingSeconds - timer.elapsed.value
  return left >= 0 ? t('hourBank.timer', { hours: formatDuration(left) }) : t('hourBank.timerOver', { hours: formatDuration(b.overSeconds - left) })
})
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
// Offline nothing changes here (the server owns the session); when the connection is back its state is read again.
onReconnect(timer.refresh)
</script>

<template>
  <div class="flex items-center min-w-0">
    <!-- Running: a sage chip with the server's clock, what is running and Pause. -->
    <div v-if="cur" class="flex items-center gap-3 min-w-0 max-w-full border border-base-300 rounded-field bg-[var(--tone-running)] pl-3 pr-1.5 py-1 shadow-[2px_2px_0_var(--shadow-ink)]">
      <span class="size-2.5 rounded-full bg-accent border border-base-300 shrink-0" aria-hidden="true" />
      <span class="sr-only">{{ t('timer.running') }}</span>
      <div class="min-w-0 leading-tight">
        <div class="num font-extrabold text-lg" aria-live="off">{{ formatClock(timer.elapsed.value) }}</div>
        <NuxtLink v-if="cur.projectId" :to="`/projects/${cur.projectId}`" class="link link-hover block truncate text-xs">
          {{ cur.taskTitle }} · {{ cur.projectName }}
        </NuxtLink>
        <span v-else class="italic opacity-80 truncate text-xs block">{{ t('common.hidden') }}</span>
        <span v-if="bank" class="block truncate text-xs">{{ bank }}</span>
      </div>
      <span v-if="timer.state.value?.longRunning" class="badge badge-warning badge-sm gap-1" :title="t('timer.longRunning')"><AppIcon name="warn" :size="12" />{{ t('time.needsReview') }}</span>
      <button class="btn btn-sm gap-1.5 shrink-0" :title="hint.title(t('timer.pause'), 't')" :aria-keyshortcuts="hint.aria('t')" @click="timer.stop()"><AppIcon name="pause" :size="14" />{{ t('timer.pause') }}</button>
    </div>
    <!-- Idle: on a phone the resume button takes the room left (never a cut «No timer…»); the state is still read out. -->
    <div v-else class="flex items-center gap-3 min-w-0 flex-1 text-sm">
      <span class="font-bold whitespace-nowrap" :class="{ 'max-sm:sr-only': last?.projectId }">{{ t('timer.idle') }}</span>
      <button v-if="last?.projectId" class="btn btn-sm gap-1.5 min-w-0 max-w-full justify-start" :aria-label="`${t('timer.resume')}: ${last.taskTitle}`" @click="timer.start(last.taskId)">
        <AppIcon name="play" :size="14" class="shrink-0" /><span class="shrink-0">{{ t('timer.resume') }}:</span><span class="truncate">{{ last.taskTitle }}</span>
      </button>
    </div>
  </div>
</template>
