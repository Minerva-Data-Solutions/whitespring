<script setup lang="ts">
// Writing a «cosa ben feta» (well-done 01): a private note, a card for someone or one about a project; or editing the
// text of one of mine. One dialog per page, opened by whoever renders it.
import { PrivateNotesGate } from '#components'
import { CARD_MAX_LENGTH } from '#shared/utils/well-done'
import type { PrivateNote } from '~/composables/usePrivateNotes'
import type { WellDoneCard } from '~/utils/well-done'
type Audience = 'private' | 'person' | 'project'
const SEND = { private: 'keep', person: 'send', project: 'publish' }
const props = defineProps<{ /** Written from a project's page: always about it. */ project?: { id: string, name: string } }>()
const emit = defineEmits<{ saved: [card: WellDoneCard | null] }>()
const { t } = useI18n()
const toasts = useToasts()
const me = useMe()
const privateNotes = usePrivateNotes()
const { data: users } = useRead<{ id: string, name: string, kind: string, banned?: boolean | null }[]>('/api/v1/users', { lazy: true, default: () => [] })
const { data: projects } = useRead<{ id: string, name: string, status: string }[]>('/api/v1/projects', { lazy: true, default: () => [] })
const people = computed(() => users.value.filter(user => user.kind === 'person' && !user.banned && user.id !== me.value?.id))
const openProjects = computed(() => projects.value.filter(project => project.status !== 'archived'))

const dialog = ref<HTMLDialogElement>()
const audiences = computed((): Audience[] => (props.project ? ['project', 'person'] : ['person', 'project', 'private']))
const audience = ref<Audience>('person')
const editing = shallowRef<{ card?: WellDoneCard, note?: PrivateNote }>({})
const isEditing = computed(() => !!(editing.value.card || editing.value.note))
const recipientId = ref('')
const projectId = ref('')
/** What is written for oneself never turns into something to send: each has its own text. */
const drafts = reactive({ private: '', shared: '' })
const draft = computed(() => (audience.value === 'private' ? 'private' : 'shared'))
const text = computed({ get: () => drafts[draft.value], set: (written) => { drafts[draft.value] = written } })
// The other way round it can come along: it only becomes more private.
watch(draft, (now) => { if (now === 'private') drafts.private ||= drafts.shared })
const errors = reactive({ recipient: false, project: false, text: false })
const saving = ref(false)
/** Of what is being written: the same one if it is sent twice, another one each time the dialog opens. */
let key = ''

function open(options: { audience?: Audience, card?: WellDoneCard, note?: PrivateNote } = {}) {
  const { card, note } = options
  editing.value = { card, note }
  audience.value = note ? 'private' : options.audience ?? audiences.value[0]!
  Object.assign(drafts, { private: note?.text ?? '', shared: card?.body ?? '' })
  recipientId.value = ''
  projectId.value = props.project?.id ?? ''
  Object.assign(errors, { recipient: false, project: false, text: false })
  key = newKey()
  saving.value = false
  dialog.value?.showModal()
}
defineExpose({ open })
/** What was typed does not stay in the page once the dialog is closed, nor a private key half made (`PrivateNotesGate`). */
function clear() {
  Object.assign(drafts, { private: '', shared: '' })
  editing.value = {}
  audience.value = audiences.value[0]!
}
// Signed out in another tab.
watch(privateNotes.visit, () => { drafts.private = '' })
/** Deleted in another tab, or closed: its text goes from here too. */
watch(privateNotes.notes, (now) => {
  const { note } = editing.value
  if (!note || now.some(({ id }) => id === note.id)) return
  dialog.value?.close()
  if (privateNotes.state.value === 'open') toasts.warning(t('wellDone.note.gone'))
})

const title = computed(() => t(`wellDone.form.${editing.value.note ? 'editNoteTitle' : editing.value.card ? 'editTitle' : 'title'}`))
const sendLabel = computed(() => (isEditing.value ? t('common.save') : t(`wellDone.form.${SEND[audience.value]}`)))

function isValid() {
  errors.text = !text.value.trim()
  errors.recipient = !isEditing.value && audience.value === 'person' && !recipientId.value
  errors.project = !isEditing.value && audience.value === 'project' && !projectId.value
  const first = errors.recipient ? 'well-done-recipient' : errors.project ? 'well-done-project' : errors.text ? 'well-done-text' : null
  if (first) document.getElementById(first)?.focus()
  return !first
}
/** The saved card; null for a private note, which is not one. */
async function send(): Promise<{ card: WellDoneCard | null, said: string }> {
  const body = text.value.trim(), { card, note } = editing.value
  if (note) return { card: await privateNotes.rewrite(note, body).then(() => null), said: t('common.saved') }
  if (card) return { card: await $fetch<WellDoneCard>(`/api/v1/well-done/${card.id}` as string, { method: 'PATCH', body: { body, version: card.version } }), said: t('common.saved') }
  if (audience.value === 'private') return { card: await privateNotes.write(body).then(() => null), said: t('wellDone.form.kept') }
  const saved = await $fetch<WellDoneCard>('/api/v1/well-done' as string, {
    method: 'POST', headers: { 'Idempotency-Key': key },
    body: { body, recipientId: audience.value === 'person' ? recipientId.value : null, projectId: projectId.value || null },
  })
  return { card: saved, said: saved.recipient ? t('wellDone.form.sent', { name: saved.recipient.name }) : t('wellDone.form.published') }
}
async function save() {
  if (saving.value || !isValid()) return
  saving.value = true
  const asked = key
  try {
    const { card, said } = await send()
    toasts.success(said)
    emit('saved', card)
    // Closed meanwhile and opened again: that is another text, still being written.
    if (asked === key) dialog.value?.close()
  }
  catch (error) {
    console.error('[well-done] saving failed', errorCode(error))
    toasts.error(error)
  }
  finally { if (asked === key) saving.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" aria-labelledby="well-done-form-title" @close="clear">
    <div class="modal-box max-w-lg flex flex-col gap-4">
      <div class="flex items-start justify-between gap-3">
        <h2 id="well-done-form-title" class="text-lg font-bold">{{ title }}</h2>
        <form method="dialog"><button class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')"><AppIcon name="close" :size="18" /></button></form>
      </div>

      <fieldset v-if="!isEditing" class="flex flex-col gap-2">
        <legend class="label font-semibold">{{ t('wellDone.form.who') }}</legend>
        <div class="flex flex-wrap gap-x-5 gap-y-1">
          <label v-for="option in audiences" :key="option" class="flex items-center gap-2 cursor-pointer min-h-8"><input v-model="audience" type="radio" name="well-done-audience" :value="option" class="radio radio-sm" aria-describedby="well-done-audience-help">{{ t(`wellDone.form.${option}`) }}</label>
        </div>
        <p id="well-done-audience-help" class="text-sm muted">{{ t(`wellDone.form.${audience}Help`) }}</p>
      </fieldset>

      <component :is="audience === 'private' ? PrivateNotesGate : 'div'">
        <form class="flex flex-col gap-4 w-full" novalidate @submit.prevent="save">
          <label v-if="!isEditing && audience === 'person'" class="form-control"><span class="label">{{ t('wellDone.form.recipient') }}</span>
            <select id="well-done-recipient" v-model="recipientId" class="select select-sm w-full" :aria-invalid="errors.recipient" :aria-describedby="errors.recipient ? 'well-done-recipient-error' : undefined">
              <option value="" disabled>{{ t('wellDone.form.choosePerson') }}</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option>
            </select>
            <span v-if="errors.recipient" id="well-done-recipient-error" class="text-sm text-error">{{ t('wellDone.form.needRecipient') }}</span>
          </label>
          <label v-if="!isEditing && !project && audience !== 'private'" class="form-control">
            <span class="label">{{ t('wellDone.form.projectField') }}<span v-if="audience === 'person'" class="font-normal muted">{{ ` (${t('common.optional')})` }}</span></span>
            <select id="well-done-project" v-model="projectId" class="select select-sm w-full" :aria-invalid="errors.project" :aria-describedby="errors.project ? 'well-done-project-error' : undefined">
              <option value="" :disabled="audience === 'project'">{{ t(`wellDone.form.${audience === 'project' ? 'chooseProject' : 'noProject'}`) }}</option><option v-for="option in openProjects" :key="option.id" :value="option.id">{{ option.name }}</option>
            </select>
            <span v-if="errors.project" id="well-done-project-error" class="text-sm text-error">{{ t('wellDone.form.needProject') }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('wellDone.form.text') }}</span>
            <textarea id="well-done-text" v-model="text" rows="4" :maxlength="CARD_MAX_LENGTH" :readonly="saving" class="textarea w-full" :placeholder="t('wellDone.form.placeholder')" :aria-invalid="errors.text" aria-describedby="well-done-text-help" />
            <span id="well-done-text-help" class="text-sm" :class="errors.text ? 'text-error' : 'muted'">{{ errors.text ? t('wellDone.form.needText') : t('wellDone.form.left', { n: CARD_MAX_LENGTH - text.length }) }}</span>
          </label>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
            <button class="btn btn-sm btn-primary" :disabled="saving">{{ sendLabel }}</button>
          </div>
        </form>
      </component>
    </div>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>
