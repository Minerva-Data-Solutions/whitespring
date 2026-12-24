<script setup lang="ts">
// One assistant thread (agent-chat 06): the notice the first time, the messages, each tool call as a line linked to what
// it touched, the cards that wait for the person's confirmation, and the box to write in. The answer streams in; once it
// ends the thread is read again from the API (the source of truth). Used by the assistant dialog (`quick`: the box on
// top and the answer below, like a search bar) and by /assistant.
import type { AssistantAction, AssistantContext, AssistantStatus, AssistantThread } from '~/composables/useAssistant'

const props = defineProps<{ threadId: string | null, context: AssistantContext | null, compact?: boolean, quick?: boolean }>()
const emit = defineEmits<{ thread: [id: string], changed: [] }>()
const { t, te } = useI18n()
const toasts = useToasts()
const errorMessage = useErrorMessage()
const route = useRoute()
const me = useMe()

const status = ref<AssistantStatus | null>(null)
const thread = ref<AssistantThread | null>(null)
const text = ref('')
const sending = ref(false)
const draft = ref('') // the answer while it streams
const liveTools = ref<{ name: string, status: string }[]>([])
const pendingUser = ref<string | null>(null)
const turnError = ref<string | null>(null)
const announce = ref('')
const contextOff = ref(false)
const deciding = ref<string | null>(null)
const box = ref<HTMLTextAreaElement>()
const list = ref<HTMLElement>()

async function loadStatus() {
  try { status.value = await $fetch<AssistantStatus>('/api/v1/assistant') }
  catch (e) { console.error('[assistant] status failed', errorCode(e)); status.value = null }
}
// Which thread is on screen: a load or a turn that finishes after the person moved to another one changes nothing.
let shown = 0
async function loadThread(id: string | null, at = shown) {
  if (!id) { thread.value = null; return }
  try {
    const t = await $fetch<AssistantThread>(`/api/v1/assistant/threads/${id}` as string)
    if (at === shown) thread.value = t
  }
  catch (e) { if (at === shown) { toasts.error(errorMessage(e)); thread.value = null } }
  await scrollDown()
}
watch(() => props.threadId, (id) => {
  if (id === thread.value?.id) return
  shown++
  thread.value = null
  void loadThread(id)
})
watch(() => props.context, () => { contextOff.value = false })
const { prompt } = useAssistant()
watch(prompt, (words) => {
  if (!words) return
  text.value = words
  prompt.value = ''
}, { immediate: true })
onMounted(async () => { await Promise.all([loadStatus(), loadThread(props.threadId)]); await nextTick(); if (props.compact) box.value?.focus() })
/** Focus the box to write in; false when there is none (notice, off). */
defineExpose({ focus: () => { if (!box.value) return false; box.value.focus(); return true } })

async function scrollDown() {
  await nextTick()
  if (list.value) list.value.scrollTop = list.value.scrollHeight
}

// The ways this person can use: Codex only once their own ChatGPT is connected. By default their own subscription.
const usable = computed(() => status.value?.vias.filter(v => v.via === 'api' || v.connected) ?? [])
const chosenVia = ref<'api' | 'codex' | null>(null)
const via = computed(() => {
  if (thread.value) return status.value?.vias.find(v => v.via === thread.value!.via) ?? null
  return usable.value.find(v => v.via === chosenVia.value) ?? usable.value.find(v => v.via === 'codex') ?? usable.value[0] ?? null
})
const shownContext = computed(() => {
  if (contextOff.value) return null
  if (thread.value?.context && (!props.context || props.context.id === thread.value.context.id)) return { ...thread.value.context }
  return props.context ? { ...props.context, label: null as string | null } : null
})
const contextLabel = (c: { type: string, label: string | null }) => c.label ?? t(`assistant.here.${c.type}`)

async function acceptNotice() {
  try { status.value = await $fetch<AssistantStatus>('/api/v1/assistant/notice', { method: 'POST' }); await nextTick(); box.value?.focus() }
  catch (e) { toasts.error(errorMessage(e)) }
}

async function send() {
  const message = text.value.trim()
  if (!message || sending.value) return
  sending.value = true
  turnError.value = null
  draft.value = ''
  liveTools.value = []
  pendingUser.value = message
  text.value = ''
  announce.value = t('assistant.thinking')
  await scrollDown()
  const at = shown
  try {
    let id = props.threadId ?? thread.value?.id ?? null
    if (!id) {
      const created = await $fetch<AssistantThread>('/api/v1/assistant/threads', { method: 'POST', body: { via: via.value?.via ?? 'api', context: shownContext.value ? { type: shownContext.value.type, id: shownContext.value.id } : null } })
      id = created.id
      if (at === shown) { thread.value = created; emit('thread', id) }
    }
    const context = shownContext.value ? { type: shownContext.value.type, id: shownContext.value.id } : null
    await streamAssistant(id, { text: message, context }, crypto.randomUUID(), (event, data) => {
      if (event === 'delta') { draft.value += data.text; void scrollDown() }
      else if (event === 'tool') liveTools.value.push({ name: data.name, status: data.status })
      else if (event === 'error') turnError.value = data.code
      else if (event === 'done' && data.error) turnError.value = data.error
    })
    await loadThread(id, at)
    if (at !== shown) return
    announce.value = turnError.value ? errorText(turnError.value) : t('assistant.answered')
    emit('changed')
  }
  catch (e) {
    text.value = message // nothing was lost: the text goes back to the box
    turnError.value = errorCode(e)
    announce.value = errorText(turnError.value)
  }
  finally {
    sending.value = false
    pendingUser.value = null
    draft.value = ''
    liveTools.value = []
    void loadStatus()
    await nextTick()
    box.value?.focus()
  }
}
// ---- paste a transcript
const pasting = ref(false)
const transcript = ref('')
const extracting = ref(false)
const pasteBox = ref<HTMLTextAreaElement>()
async function openPaste() {
  pasting.value = true
  await nextTick()
  pasteBox.value?.focus()
}
async function extractChanges() {
  const body = transcript.value.trim()
  if (body.length < 20 || extracting.value) return
  extracting.value = true
  turnError.value = null
  const at = shown
  try {
    let id = props.threadId ?? thread.value?.id ?? null
    const context = shownContext.value ? { type: shownContext.value.type, id: shownContext.value.id } : null
    if (!id) {
      const created = await $fetch<AssistantThread>('/api/v1/assistant/threads', { method: 'POST', body: { via: via.value?.via ?? 'api', context } })
      id = created.id
      if (at === shown) { thread.value = created; emit('thread', id) }
    }
    await $fetch(`/api/v1/assistant/threads/${id}/transcripts` as string, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { text: body, context } })
    transcript.value = ''
    pasting.value = false
    await loadThread(id, at)
    announce.value = t('assistant.changes')
    emit('changed')
  }
  catch (e) { turnError.value = errorCode(e); announce.value = errorText(turnError.value) }
  finally { extracting.value = false; void loadStatus() }
}
function replaceSet(set: { id: string }) {
  if (!thread.value) return
  thread.value = { ...thread.value, changeSets: thread.value.changeSets.map(s => (s.id === set.id ? set as typeof s : s)) }
}

const errorText = (code: string) => (te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.generic'))

function onKey(ev: KeyboardEvent) {
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); void send() }
}

async function decide(a: AssistantAction, how: 'confirm' | 'reject') {
  deciding.value = a.id
  try {
    await $fetch(`/api/v1/assistant/actions/${a.id}/${how}` as string, { method: 'POST', body: how === 'confirm' && a.proposalVersion ? { proposalVersion: a.proposalVersion } : {} })
    toasts.success(t(how === 'confirm' ? 'assistant.confirmed' : 'assistant.rejected'))
    if (thread.value) await loadThread(thread.value.id)
    emit('changed')
  }
  catch (e) { toasts.error(errorMessage(e)); if (thread.value) await loadThread(thread.value.id) }
  finally { deciding.value = null }
}

const actionsFor = (callId: string) => thread.value?.actions.filter(a => a.toolCallId === callId) ?? []
/** Actions with no line of their own (Codex asks through /mcp): shown after the messages. */
const looseActions = computed(() => {
  const calls = new Set(thread.value?.messages.map(m => m.tool?.callId).filter(Boolean))
  return thread.value?.actions.filter(a => !calls.has(a.toolCallId)) ?? []
})
const toolName = (name: string) => (te(`assistant.tools.${name}`) ? t(`assistant.tools.${name}`) : name)
const link = (r: { type: string, id: string } | null) => {
  if (!r) return null
  switch (r.type) {
    case 'project': return `/projects/${r.id}`
    case 'client': return `/clients/${r.id}`
    case 'goal': return `/goals/${r.id}`
    case 'proposal': return `/proposals/${r.id}`
    case 'task': return { path: route.path, query: { ...route.query, task: r.id } }
    default: return null
  }
}
const isAdmin = computed(() => me.value?.role === 'admin')
</script>

<template>
  <div class="flex flex-col min-h-0 h-full">
    <div class="sr-only" role="status" aria-live="polite">{{ announce }}</div>
    <div v-if="!status" class="p-4 muted text-sm" role="status">{{ t('assistant.loading') }}</div>
    <!-- Off, or no way to a model: say so plainly (never a simulated answer). -->
    <div v-else-if="!status.enabled" class="p-4 flex flex-col gap-2">
      <p class="font-semibold">{{ t('assistant.offTitle') }}</p>
      <p class="muted text-sm">{{ t(isAdmin ? 'assistant.offAdmin' : 'assistant.off') }}</p>
      <NuxtLink v-if="isAdmin" :to="{ path: '/settings', query: { tab: 'integrations' } }" class="link text-sm">{{ t('assistant.toSettings') }}</NuxtLink>
    </div>
    <div v-else-if="!status.noticeAccepted" class="p-4 flex flex-col gap-3">
      <p class="font-semibold">{{ t('assistant.noticeTitle') }}</p>
      <p class="text-sm">{{ t('assistant.noticeBody') }}</p>
      <ul class="text-sm list-disc pl-5">
        <li v-for="v in status.vias" :key="v.via">
          <template v-if="v.via === 'api'">{{ t('assistant.noticeApi', { provider: v.provider, url: v.baseUrl, model: v.model }) }}</template>
          <template v-else>{{ t('assistant.noticeCodex') }}</template>
        </li>
      </ul>
      <button type="button" class="btn btn-primary btn-sm self-start" @click="acceptNotice">{{ t('assistant.accept') }}</button>
    </div>
    <template v-else>
      <div v-show="!quick || thread?.messages.length || pendingUser || turnError || extracting" ref="list" class="overflow-y-auto px-4 py-3 flex flex-col gap-3" :class="quick ? 'max-h-[50dvh]' : 'flex-1'" :aria-busy="sending || undefined" :aria-label="t('assistant.messages')" role="log">
        <p v-if="!quick && !thread?.messages.length && !pendingUser" class="muted text-sm">{{ t('assistant.empty') }}</p>
        <template v-for="m in thread?.messages ?? []" :key="m.id">
          <details v-if="m.role === 'user' && m.kind === 'transcript'" class="self-end max-w-[85%] rounded-box bg-[var(--tone-sand)] px-3 py-2 text-sm">
            <summary class="cursor-pointer">{{ t('assistant.transcriptShown', { n: m.content.length }) }}</summary>
            <p class="whitespace-pre-wrap break-words mt-2 max-h-60 overflow-y-auto" tabindex="0">{{ m.content }}</p>
          </details>
          <div v-else-if="m.role === 'user'" class="self-end max-w-[85%] rounded-box bg-[var(--tone-sand)] px-3 py-2 whitespace-pre-wrap break-words text-sm">
            <span class="sr-only">{{ t('assistant.you') }}: </span>{{ m.content }}
          </div>
          <div v-else-if="m.role === 'assistant' && m.html" class="max-w-full text-sm break-words [&_a]:link [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-mono">
            <span class="sr-only">{{ t('assistant.it') }}: </span><div v-html="m.html" />
          </div>
          <div v-else-if="m.role === 'tool' && m.tool" class="text-xs flex items-center gap-1.5 muted">
            <AppIcon :name="m.tool.status === 'done' ? 'check' : m.tool.status === 'error' ? 'warn' : m.tool.status === 'rejected' ? 'close' : 'time'" :size="14" />
            <span>{{ t(`assistant.toolStatus.${m.tool.status}`, { name: toolName(m.tool.name) }) }}</span>
            <NuxtLink v-if="link(m.tool.resource)" :to="link(m.tool.resource)!" class="link">{{ t('assistant.openItem') }}</NuxtLink>
          </div>
          <!-- Cards: what waits for me, right below the step that asked for it. -->
          <AssistantActionCard v-for="a in (m.tool ? actionsFor(m.tool.callId) : [])" :key="a.id" :action="a" :busy="deciding === a.id" :tool-name="toolName(a.operation)" @decide="how => decide(a, how)" />
        </template>
        <AssistantChangeSet v-for="cs in thread?.changeSets ?? []" :key="cs.id" :set="cs" @changed="replaceSet" />
        <p v-if="extracting" class="text-sm muted" role="status">{{ t('assistant.extracting') }}</p>
        <AssistantActionCard v-for="a in looseActions" :key="a.id" :action="a" :busy="deciding === a.id" :tool-name="toolName(a.operation)" @decide="how => decide(a, how)" />
        <template v-if="pendingUser">
          <div class="self-end max-w-[85%] rounded-box bg-[var(--tone-sand)] px-3 py-2 whitespace-pre-wrap break-words text-sm">{{ pendingUser }}</div>
          <div v-for="(l, i) in liveTools" :key="i" class="text-xs muted flex items-center gap-1.5"><AppIcon name="time" :size="14" />{{ t(`assistant.toolStatus.${l.status}`, { name: toolName(l.name) }) }}</div>
          <div class="text-sm whitespace-pre-wrap break-words">{{ draft || t('assistant.thinking') }}</div>
        </template>
        <p v-if="turnError" class="text-sm text-error flex items-center gap-1.5" role="alert"><AppIcon name="warn" :size="16" />{{ errorText(turnError) }}</p>
      </div>
      <!-- Paste a transcript (assistant-transcripts): the changes come back as a list to review below. -->
      <form v-if="pasting" class="border-[var(--line)] p-3 flex flex-col gap-2" :class="quick ? 'order-first border-b' : 'border-t'" @submit.prevent="extractChanges">
        <p class="text-sm font-semibold">{{ t('assistant.transcriptTitle') }}</p>
        <p class="text-xs muted">{{ t('assistant.transcriptHelp') }}</p>
        <label class="sr-only" for="assistant-transcript">{{ t('assistant.transcriptLabel') }}</label>
        <textarea id="assistant-transcript" ref="pasteBox" v-model="transcript" rows="8" maxlength="60000" class="textarea textarea-sm w-full" :placeholder="t('assistant.transcriptLabel')" :disabled="extracting" aria-describedby="assistant-transcript-count" />
        <div class="flex items-center gap-2">
          <span id="assistant-transcript-count" class="text-xs muted">{{ t('assistant.transcriptCount', { n: transcript.length }) }}</span>
          <button type="button" class="btn btn-ghost btn-sm ml-auto" :disabled="extracting" @click="pasting = false">{{ t('common.cancel') }}</button>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="extracting || transcript.trim().length < 20">{{ extracting ? t('assistant.extracting') : t('assistant.extract') }}</button>
        </div>
      </form>
      <form v-else class="border-[var(--line)] p-3 flex flex-col gap-2" :class="quick ? 'order-first border-b' : 'border-t'" @submit.prevent="send">
        <div v-if="shownContext" class="flex items-center gap-2 text-xs">
          <span class="badge badge-sm gap-1 max-w-full">
            <span class="truncate">{{ contextLabel(shownContext) }}</span>
            <button type="button" class="btn btn-ghost btn-xs btn-circle min-h-0 h-4 w-4" :aria-label="t('assistant.dropContext', { name: contextLabel(shownContext) })" @click="contextOff = true"><AppIcon name="close" :size="12" /></button>
          </span>
        </div>
        <label class="sr-only" for="assistant-text">{{ t('assistant.ask') }}</label>
        <textarea id="assistant-text" ref="box" v-model="text" :rows="quick ? 1 : 2" maxlength="8000" class="textarea textarea-sm w-full resize-none" :placeholder="t('assistant.placeholder')" :disabled="sending" @keydown="onKey" />
        <div class="flex items-center gap-2">
          <select v-if="!thread && usable.length > 1" v-model="chosenVia" class="select select-xs w-auto" :aria-label="t('assistant.via')">
            <option :value="null" disabled hidden>{{ via?.via === 'codex' ? t('assistant.yourChatgpt') : `${via?.provider} · ${via?.model}` }}</option>
            <option v-for="v in usable" :key="v.via" :value="v.via">{{ v.via === 'api' ? `${v.provider} · ${v.model}` : t('assistant.yourChatgpt') }}</option>
          </select>
          <span v-else-if="via" class="text-xs muted truncate">{{ via.via === 'api' ? `${via.provider} · ${via.model}` : t('assistant.yourChatgpt') }}</span>
          <button type="button" class="btn btn-ghost btn-sm ml-auto" :disabled="sending" @click="openPaste">{{ t('assistant.transcript') }}</button>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="sending || !text.trim()">{{ sending ? t('assistant.sending') : t('assistant.send') }}</button>
        </div>
      </form>
    </template>
  </div>
</template>
