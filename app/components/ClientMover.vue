<script setup lang="ts">
// Moves a client between stages for the Kanban, the list and the record (visual-redesign OR-11): Lost asks its reason
// first (Esc or «Cancel·la» gives the focus back to the «Mou a» that opened it), every move is announced and its toast has
// «Desfés» (the server reverts it and retires it from «Activitat»). Rendered once per page; parents call `move()`.
export interface MovableClient { id: string, name: string, stage: string, version: number }
const props = defineProps<{ reload: () => Promise<unknown> }>()
const emit = defineEmits<{ /** On its way: the page can already show it there. */ moving: [id: string, stage: string], moved: [id: string, stage: string] }>()
const { t } = useI18n()
const toasts = useToasts()
const pinUndo = useClientUndo()
const REASONS = LOST_REASONS
const announce = ref('')
const dialog = ref<HTMLDialogElement>()
const lost = reactive({ client: null as MovableClient | null, reason: '', note: '', opener: null as HTMLElement | null })
const stageName = (s: string) => t(`pipeline.stage.${s}`)

/** Give the focus back after the dialog's own close has finished (also for Esc). */
function refocus(el: HTMLElement | null, fallback?: string) {
  requestAnimationFrame(() => {
    const target = el?.isConnected ? el : fallback ? document.getElementById(fallback) : null
    target?.focus({ preventScroll: true })
  })
}

async function move(c: MovableClient, stage: string, extra: { lostReason?: string, lostNote?: string | null } = {}) {
  if (stage === c.stage) return
  const opener = document.activeElement as HTMLElement | null
  if (stage === 'lost' && !extra.lostReason) {
    Object.assign(lost, { client: c, reason: '', note: '', opener })
    await nextTick()
    dialog.value?.showModal()
    return
  }
  emit('moving', c.id, stage)
  refocus(opener, `move-${c.id}-button`)
  try {
    await $fetch(`/api/v1/clients/${c.id}/stage` as string, { method: 'POST', body: { stage, version: c.version, ...(extra.lostReason ? { lostReason: extra.lostReason, lostNote: extra.lostNote || null } : {}) } })
    const text = t('pipeline.moved', { name: c.name, from: stageName(c.stage), to: stageName(stage) })
    announce.value = text
    emit('moved', c.id, stage)
    const revert = await pinUndo(c.id, e => e.action === 'stage' && e.to === stage)
    toasts.success(text, { action: { label: t('crm.undo'), run: () => undo(c, revert) } })
    await props.reload()
    if (document.activeElement === document.body) refocus(opener, `move-${c.id}-button`)
  }
  catch (e) {
    toasts.error(e)
    emit('moving', c.id, c.stage) // back where it was
    await props.reload()
    if (document.activeElement === document.body) refocus(opener, `move-${c.id}-button`)
  }
}
async function undo(c: MovableClient, revert: () => Promise<void>) {
  try {
    await revert()
    announce.value = t('crm.undone', { name: c.name, stage: stageName(c.stage) })
    emit('moved', c.id, c.stage)
    await props.reload()
  }
  catch (e) { toasts.error(e) }
}
function confirmLost() {
  const c = lost.client!
  const body = { lostReason: lost.reason, lostNote: lost.note }
  dialog.value?.close()
  void move(c, 'lost', body)
}
function onClose() {
  if (lost.client) refocus(lost.opener, `move-${lost.client.id}-button`)
  lost.client = null
}
defineExpose({ move })
</script>

<template>
  <div>
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
    <dialog ref="dialog" class="modal" aria-labelledby="lost-title" @close="onClose">
      <form v-if="lost.client" class="modal-box max-w-md flex flex-col gap-4" @submit.prevent="confirmLost">
        <h2 id="lost-title" class="text-lg font-semibold">{{ t('pipeline.lostTitle', { name: lost.client.name }) }}</h2>
        <fieldset class="flex flex-col gap-1">
          <legend class="label">{{ t('pipeline.lostReason') }}</legend>
          <label v-for="r in REASONS" :key="r" class="flex items-center gap-2 text-sm min-h-8"><input v-model="lost.reason" type="radio" name="lost-reason" :value="r" class="radio radio-sm" required> {{ t(`pipeline.reason.${r}`) }}</label>
        </fieldset>
        <label class="form-control"><span class="label">{{ t('pipeline.lostNote') }}</span><textarea v-model="lost.note" rows="2" maxlength="2000" class="textarea textarea-sm w-full" /></label>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-sm btn-primary">{{ t('pipeline.markLost') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>
