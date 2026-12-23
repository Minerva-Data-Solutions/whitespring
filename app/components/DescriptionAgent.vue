<script setup lang="ts">
// «Ask an agent» and the suggestions that come back (block-editor 04), next to a description's block editor. Asking
// sends the instruction to the conversation about this task or project; a suggestion is reviewed in the editor change
// by change and then saved (accept) or dropped (reject). Whitespring calls no model: the agent answers when it reads
// its inbox.
interface Suggestion { id: string, authorId: string, authorName: string, note: string | null, body: string, stale: boolean, threadId: string | null }
interface EditorApi { startReview: (markdown: string) => void, reviewing: () => boolean, focus: () => void }
const props = defineProps<{
  resource: { type: 'task' | 'project', id: string }, label: string, version: number, openRequests: number, openSuggestions: number, editor: EditorApi | null
  /** Before a review starts: save what is typed; false (a conflict, a failed save) and the review does not start. */
  beforeReview?: () => Promise<boolean>
}>()
/** `changed`: a suggestion was decided; `reviewed` when the editor applied a review with accepted changes — saved, or
 *  refused by the server (someone else's edit): either way the editor must show the server's description again. */
const emit = defineEmits<{ changed: [reviewed: boolean], sent: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const uid = useId()
const { data: agents } = useRead<{ id: string, name: string, kind: string, banned?: boolean | null }[]>('/api/v1/users', { lazy: true, query: { kind: 'agent' }, default: () => [] })
const active = computed(() => agents.value.filter(a => !a.banned))
const suggestions = ref<Suggestion[]>([])
const reviewing = ref<Suggestion | null>(null)

async function loadSuggestions() {
  if (!props.openSuggestions) { suggestions.value = []; return }
  try { suggestions.value = await $fetch<Suggestion[]>('/api/v1/description-suggestions', { query: { resourceType: props.resource.type, resourceId: props.resource.id } }) }
  catch (e) { toasts.error(e) }
}
watch(() => [props.resource.id, props.openSuggestions], loadSuggestions, { immediate: true })

// ---- ask
const dialog = ref<HTMLDialogElement>()
const form = reactive({ agentId: '', instruction: '', quote: null as string | null })
const sending = ref(false)
const sent = ref<{ agent: string, threadId: string } | null>(null)
function open(quote: string | null, agentId?: string) {
  Object.assign(form, { agentId: agentId ?? (active.value.length === 1 ? active.value[0]!.id : form.agentId), instruction: '', quote })
  dialog.value?.showModal()
}
async function send() {
  sending.value = true
  try {
    const r = await $fetch<{ threadId: string }>('/api/v1/description-requests' as string, {
      method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { resource: props.resource, agentId: form.agentId, instruction: form.instruction, quote: form.quote },
    })
    dialog.value?.close()
    sent.value = { agent: active.value.find(a => a.id === form.agentId)?.name ?? '', threadId: r.threadId }
    emit('sent')
  }
  catch (e) { toasts.error(e) }
  finally { sending.value = false }
}

// ---- review
const deciding = ref(false) // a decision on its way to the server
// The version the review is computed on: accepting sends it, so a description changed meanwhile is a `stale`, never
// replaced unseen.
let reviewVersion = 0
async function review(s: Suggestion) {
  // Another review still open, or its kept changes still being saved: this one waits (the buttons say so).
  if (!props.editor || props.editor.reviewing() || deciding.value) return
  deciding.value = true
  try { if (props.beforeReview && !await props.beforeReview()) return }
  finally { deciding.value = false }
  if (!props.editor || props.editor.reviewing()) return
  reviewVersion = props.version
  reviewing.value = s
  props.editor.startReview(s.body)
}
/** The editor finished a review: save what was kept, or reject when nothing was. */
async function decide(markdown: string | null) {
  const s = reviewing.value
  reviewing.value = null
  if (!s) return
  deciding.value = true
  try {
    if (markdown === null) await $fetch(`/api/v1/description-suggestions/${s.id}/reject` as string, { method: 'POST', body: {} })
    else await $fetch(`/api/v1/description-suggestions/${s.id}/accept` as string, { method: 'POST', body: { description: markdown, version: reviewVersion } })
    toasts.success(markdown === null ? t('descriptionAgent.rejected') : t('descriptionAgent.accepted'))
  }
  catch (e) { toasts.error(e) }
  finally { deciding.value = false }
  emit('changed', markdown !== null)
}
const postponed = () => { reviewing.value = null }
async function reject(s: Suggestion) {
  try {
    await $fetch(`/api/v1/description-suggestions/${s.id}/reject` as string, { method: 'POST', body: {} })
    toasts.success(t('descriptionAgent.rejected'))
  }
  catch (e) { toasts.error(e) }
  emit('changed', false)
}
defineExpose({ open, decide, postponed, agents: computed(() => active.value.length) })
</script>

<template>
  <div class="flex flex-col gap-2">
    <p class="text-meta muted" role="status">
      <template v-if="sent">{{ t('descriptionAgent.sent', { agent: sent.agent }) }} <NuxtLink :to="`/conversations/${sent.threadId}`" class="link inline-flex items-center min-h-6">{{ t('descriptionAgent.openConversation') }}</NuxtLink></template>
      <template v-else-if="openRequests && !suggestions.length">{{ t('descriptionAgent.pending', { n: openRequests }, openRequests) }}</template>
    </p>
    <div v-for="s in suggestions" :key="s.id" class="rounded-field border border-[var(--field-line)] p-3 flex flex-col gap-2 text-sm" role="group" :aria-label="t('descriptionAgent.suggests', { agent: s.authorName })">
      <p class="font-semibold">{{ t('descriptionAgent.suggests', { agent: s.authorName }) }}</p>
      <p v-if="s.note" class="muted">{{ s.note }}</p>
      <p v-if="s.stale" class="text-warning-content bg-warning/20 rounded-field px-2 py-1"><AppIcon name="warn" :size="14" class="inline -mt-0.5" /> {{ t('descriptionAgent.stale') }}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm btn-primary" :disabled="!!reviewing || deciding" :aria-label="`${t('descriptionAgent.review')}: ${s.authorName}`" @click="review(s)">{{ t('descriptionAgent.review') }}</button>
        <button type="button" class="btn btn-sm" :disabled="!!reviewing || deciding" :aria-label="`${t('descriptionAgent.reject')}: ${s.authorName}`" @click="reject(s)">{{ t('descriptionAgent.reject') }}</button>
        <button v-if="s.stale" type="button" class="btn btn-sm btn-ghost" :disabled="!!reviewing || deciding" @click="open(null, s.authorId)">{{ t('descriptionAgent.askAgain') }}</button>
      </div>
    </div>

    <Teleport to="body">
    <dialog ref="dialog" class="modal" :aria-labelledby="`${uid}-h`" @close="editor?.focus()">
      <form class="modal-box flex flex-col gap-4" @submit.prevent="send">
        <h2 :id="`${uid}-h`" class="section-title">{{ t('descriptionAgent.title') }}<span class="font-normal">: {{ label }}</span></h2>
        <label class="form-control"><span class="label">{{ t('descriptionAgent.agent') }}</span>
          <select v-model="form.agentId" required class="select select-sm w-full"><option value="" disabled>—</option><option v-for="a in active" :key="a.id" :value="a.id">{{ a.name }}</option></select>
        </label>
        <label class="form-control"><span class="label">{{ t('descriptionAgent.instruction') }}</span><textarea v-model="form.instruction" required maxlength="4000" rows="4" class="textarea textarea-sm w-full" :placeholder="t('descriptionAgent.instructionPlaceholder')" /></label>
        <div v-if="form.quote" class="text-sm"><span class="label">{{ t('descriptionAgent.quote') }}</span><blockquote class="border-l-2 border-(--edge) pl-3 muted line-clamp-4">{{ form.quote }}</blockquote></div>
        <p class="text-meta muted">{{ t('descriptionAgent.how') }}</p>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-sm btn-primary" :disabled="sending">{{ t('descriptionAgent.send') }}</button>
        </div>
      </form>
    </dialog>
    </Teleport>
  </div>
</template>
