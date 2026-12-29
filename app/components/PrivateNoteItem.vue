<script setup lang="ts">
// One private note: tied until it is touched, so nobody reads it over a shoulder. The text is written as text, never
// as HTML, and comes from `usePrivateNotes` alone.
import type { PrivateNote } from '~/composables/usePrivateNotes'
const props = defineProps<{ note: PrivateNote, /** Opened from the tree: to be read, nothing else. */ untied?: boolean }>()
const emit = defineEmits<{ edit: [note: PrivateNote], left: [id: string] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const { remove: removeNote } = usePrivateNotes()
const isOpen = ref(props.untied)
const text = ref<HTMLElement>()
const knot = ref<HTMLElement>()
/** The focus follows what took the place of the button: the text, which is then read out, or the knot again. */
async function show(opens: boolean) {
  isOpen.value = opens
  await nextTick()
  ;(opens ? text : knot).value?.focus()
}

async function remove() {
  const asked = props.note // what they saw when they were asked, whatever arrives meanwhile
  if (!await confirm({ title: t('wellDone.note.deleteTitle'), text: t('wellDone.note.deleteText'), confirmLabel: t('common.delete'), danger: true })) return
  try {
    await removeNote(asked)
    toasts.success(t('wellDone.note.deleted'))
    emit('left', asked.id)
  }
  catch (error) {
    console.error('[well-done] deleting a note failed', errorCode(error))
    toasts.error(error)
  }
}
</script>

<template>
  <article class="flex flex-col gap-2 w-full max-w-60" :data-card="note.id" tabindex="-1" :aria-label="`${t('wellDone.kinds.private')}, ${day(note.createdAt)}`">
    <WishStrip kind="private">
      <p v-if="isOpen" ref="text" tabindex="-1" class="wish-text">{{ note.text ?? t('wellDone.note.unreadable') }}</p>
      <button v-else ref="knot" type="button" class="tied" @click="show(true)"><HangingStrip kind="private" :size="2.2" />{{ t('wellDone.note.untie') }}</button>
      <p class="wish-by"><time class="wish-when" :datetime="note.createdAt">{{ day(note.createdAt) }}</time></p>
    </WishStrip>
    <div v-if="!untied" class="flex flex-wrap gap-1.5">
      <button v-if="isOpen" type="button" class="btn btn-sm" @click="show(false)">{{ t('wellDone.note.tie') }}</button>
      <button v-if="isOpen && note.text !== null" type="button" class="btn btn-ghost btn-sm" @click="emit('edit', note)">{{ t('common.edit') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="remove">{{ t('common.delete') }}</button>
    </div>
  </article>
</template>

<style scoped>
.tied { flex: 1; display: grid; place-items: center; align-content: center; gap: .75rem; font-weight: 600; cursor: pointer; }
</style>
