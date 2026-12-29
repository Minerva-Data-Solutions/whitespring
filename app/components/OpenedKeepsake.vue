<script setup lang="ts">
// A strip taken from the tree: its card or note opened in a dialog, with what can be done with it.
import type { Keepsake, WellDoneCard } from '~/utils/well-done'
const emit = defineEmits<{ changed: [], edit: [card: WellDoneCard] }>()
const { t } = useI18n()
const dialog = ref<HTMLDialogElement>()
const keepsake = shallowRef<Keepsake | null>(null)
const titleId = useId()
const { notes } = usePrivateNotes()
/** As it is now: edited or deleted in another tab, it changes here too. */
const note = computed(() => notes.value.find(({ id }) => id === keepsake.value?.id))

/** With its content already there: opening looks for the title and for where the focus goes. */
async function open(asked: Keepsake) {
  keepsake.value = asked
  await nextTick()
  dialog.value?.showModal()
}
defineExpose({ open })
watch(note, (now) => { if (!now && keepsake.value?.note) dialog.value?.close() })
function done() {
  dialog.value?.close()
  emit('changed')
}
function edit(card: WellDoneCard) {
  dialog.value?.close()
  emit('edit', card)
}
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-labelledby="titleId" @close="keepsake = null">
    <div v-if="keepsake" class="modal-box w-fit max-w-[min(20rem,calc(100vw-2rem))] flex flex-col gap-3">
      <div class="flex items-center justify-between gap-6">
        <h2 :id="titleId" class="font-bold">{{ t('wellDone.title') }}</h2>
        <form method="dialog"><button class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')"><AppIcon name="close" :size="18" /></button></form>
      </div>
      <WellDoneCardItem v-if="keepsake.card" class="wish-unroll" :card="keepsake.card" @changed="done" @left="done" @edit="edit" />
      <PrivateNoteItem v-else-if="note" class="wish-unroll" :note="note" untied />
      <NuxtLink to="/well-done" class="link text-sm w-fit min-h-6" @click="dialog?.close()">{{ t('wellDone.seeAll') }}</NuxtLink>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

<style scoped>
.wish-unroll :deep(.wish-strip) { animation: unroll .45s var(--ease-out, ease-out); }
@keyframes unroll { from { clip-path: inset(0 0 88% 0); } to { clip-path: inset(0); } }
@media (prefers-reduced-motion: reduce) { .wish-unroll :deep(.wish-strip) { animation: none; } }
</style>
