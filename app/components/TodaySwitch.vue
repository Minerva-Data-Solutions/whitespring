<script setup lang="ts">
// «Canvia de tasca» from Today's «Ara»: one of today's tasks, or a search for any other; starting it switches the
// timer (the server closes the running session and opens the new one in one go).
import type { TodayTask } from '~/utils/today'
const props = defineProps<{ tasks: TodayTask[], current: string | null }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const timer = useTimer()
const dlg = ref<HTMLDialogElement | null>(null)
const picked = ref('')
const options = computed(() => props.tasks.filter(x => x.id !== props.current))
let opener: HTMLElement | null = null
function open() {
  opener = document.activeElement as HTMLElement | null
  picked.value = options.value[0]?.id ?? ''
  dlg.value?.showModal()
}
function close() { dlg.value?.close() }
function onClose() { opener?.isConnected && opener.focus() }
const busy = ref(false)
async function go() {
  if (!picked.value || busy.value) return
  busy.value = true
  try { await timer.start(picked.value) }
  finally { busy.value = false; close(); emit('changed') }
}
defineExpose({ open })
</script>

<template>
  <dialog ref="dlg" class="modal" aria-labelledby="h-switch" @close="onClose">
    <div class="modal-box">
      <h2 id="h-switch" class="font-bold text-lg">{{ current ? t('today.switch.title') : t('today.switch.titleStart') }}</h2>
      <p v-if="!options.length" class="text-sm mt-2">{{ t('today.switch.none') }}</p>
      <fieldset v-else class="grid gap-1 my-3">
        <legend class="sr-only">{{ t('today.switch.legend') }}</legend>
        <label v-for="x in options" :key="x.id" class="flex items-center gap-2.5 min-h-11 px-2 rounded-lg border border-(--edge) cursor-pointer">
          <input v-model="picked" type="radio" name="today-switch" class="radio radio-sm" :value="x.id">
          <span class="min-w-0"><span class="font-semibold break-words">{{ x.title }}</span> <span class="text-xs muted">· {{ x.projectName }}</span></span>
        </label>
      </fieldset>
      <p class="text-sm"><NuxtLink :to="{ path: '/tasks', query: { mine: '1' } }" class="link" @click="close">{{ t('today.switch.search') }}</NuxtLink></p>
      <div class="modal-action">
        <button v-if="options.length" type="button" class="btn btn-primary" :disabled="busy || !picked" @click="go">{{ t('today.switch.go') }}</button>
        <button type="button" class="btn" @click="close">{{ t('common.cancel') }}</button>
      </div>
    </div>
  </dialog>
</template>
