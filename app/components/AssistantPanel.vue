<script setup lang="ts">
// The assistant dialog (assistant-modal). One <dialog>, two layouts:
// - quick (Ctrl/⌘ + J): a bar near the top, the box first and the answer below; a new conversation each time, kept in
//   the history. «Open the conversation» widens it into the large layout with the same thread, without closing.
// - full (header button): a large centred modal with the recent conversations on the side (a menu on a phone, where
//   it fills the screen), «New conversation» and the whole history.
// The conversation stays mounted while the dialog is closed, so an answer still coming in is never cut off; the
// server saves it anyway. Esc and the close button close it and the focus goes back to where it was.
import type { AssistantThreadItem } from '~/composables/useAssistant'

const { t } = useI18n()
const { when } = useFormat()
const { mode, open, threadId, pageContext, close, full } = useAssistant()
const dialog = ref<HTMLDialogElement>()
const conversation = ref<{ focus: () => boolean } | null>(null)
const heading = ref<HTMLElement>()
const menu = ref<HTMLDetailsElement>()
const mounted = ref(false)
/** The box to write in when there is one; otherwise the dialog's title (notice, or the assistant is off). */
const focusInside = () => { if (!conversation.value?.focus()) heading.value?.focus() }
const recent = ref<AssistantThreadItem[]>([])
let opener: HTMLElement | null = null

async function loadRecent() {
  try { recent.value = await $fetch<AssistantThreadItem[]>('/api/v1/assistant/threads', { query: { limit: 20 } }) }
  catch { recent.value = [] }
}
watch(mode, async (now, before) => {
  if (now !== 'closed' && before === 'closed') {
    opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    mounted.value = true
    await nextTick()
    if (!dialog.value?.open) dialog.value?.showModal()
    void loadRecent()
    focusInside()
  }
  else if (now === 'closed') {
    dialog.value?.close()
    opener?.focus()
    opener = null
  }
  else void nextTick(focusInside) // quick → full: same thread, the box keeps the focus
})
function onCancel(ev: Event) {
  ev.preventDefault()
  close()
}
function newThread() {
  threadId.value = null
  if (menu.value) menu.value.open = false
  void nextTick(focusInside)
}
function pick(id: string) {
  threadId.value = id
  if (menu.value) menu.value.open = false
  if (mode.value === 'quick') full()
  void nextTick(focusInside)
}
const last = computed(() => recent.value.find(r => !r.archived) ?? null)
</script>

<template>
  <dialog
    ref="dialog"
    class="assistant-dialog bg-base-100 text-base-content p-0 max-w-none max-h-none border-[1.5px] border-[var(--ink)] shadow-[var(--shadow-hard)] backdrop:bg-black/30"
    :class="mode === 'quick'
      ? 'mt-[12dvh] mb-auto mx-auto w-[calc(100%-1rem)] sm:w-[40rem] rounded-[14px]'
      : 'm-0 w-full h-dvh rounded-none sm:m-auto sm:w-[min(64rem,calc(100%-2rem))] sm:h-[85dvh] sm:rounded-[14px]'"
    aria-labelledby="assistant-heading" @cancel="onCancel"
  >
    <div v-if="mounted" class="flex h-full min-h-0" :class="{ 'flex-col': mode === 'quick' }">
      <!-- The conversations, on the side of the large modal (a menu on a phone). -->
      <nav v-if="mode === 'full'" class="hidden sm:flex flex-col w-64 shrink-0 border-r border-[var(--line)] min-h-0" :aria-label="t('assistant.conversations')">
        <div class="p-3 border-b border-[var(--line)]">
          <button type="button" class="btn btn-sm w-full justify-start gap-2" @click="newThread"><AppIcon name="plus" :size="16" />{{ t('assistant.newConversation') }}</button>
        </div>
        <ul class="flex-1 overflow-y-auto p-2 flex flex-col gap-0.5">
          <li v-if="!recent.length" class="muted text-sm px-2 py-2">{{ t('assistant.noThreads') }}</li>
          <li v-for="r in recent" :key="r.id">
            <button
              type="button" class="w-full text-left rounded-[8px] px-2 py-1.5 hover:bg-[var(--tone-sand)] focus-visible:outline-2"
              :class="{ 'bg-[var(--tone-sand)] font-semibold': r.id === threadId }" :aria-current="r.id === threadId ? 'true' : undefined" @click="pick(r.id)"
            >
              <span class="block truncate text-sm">{{ r.title }}</span>
              <span class="block text-meta muted">{{ when(r.lastActivityAt) }}</span>
            </button>
          </li>
        </ul>
        <div class="p-3 border-t border-[var(--line)]"><NuxtLink to="/assistant" class="link text-sm" @click="close()">{{ t('assistant.history') }}</NuxtLink></div>
      </nav>
      <div class="flex flex-col flex-1 min-w-0 min-h-0">
        <header class="flex items-center gap-1 px-4 border-b border-[var(--line)]" :class="mode === 'quick' ? 'py-2' : 'py-3'">
          <h2 id="assistant-heading" ref="heading" tabindex="-1" class="flex items-center gap-2 mr-auto outline-none focus-visible:outline-2" :class="mode === 'quick' ? 'text-sm font-semibold' : 'font-semibold'"><AppIcon name="spark" :size="mode === 'quick' ? 16 : 18" />{{ t(mode === 'quick' ? 'assistant.quickTitle' : 'assistant.title') }}</h2>
          <template v-if="mode === 'full'">
            <!-- On a phone the list is a disclosure: focus landing on it never opens it. -->
            <details ref="menu" class="dropdown dropdown-end sm:hidden">
              <summary class="btn btn-ghost btn-sm" :aria-label="t('assistant.conversations')" :title="t('assistant.conversations')"><AppIcon name="list" :size="16" /></summary>
              <ul class="dropdown-content menu bg-base-100 rounded-box border border-base-300 z-10 w-72 p-1 shadow">
                <li v-if="!recent.length" class="muted text-sm px-3 py-2">{{ t('assistant.noThreads') }}</li>
                <li v-for="r in recent" :key="r.id"><button type="button" class="truncate" :aria-current="r.id === threadId ? 'true' : undefined" @click="pick(r.id)">{{ r.title }}</button></li>
                <li><NuxtLink to="/assistant" @click="close()">{{ t('assistant.history') }}</NuxtLink></li>
              </ul>
            </details>
            <button type="button" class="btn btn-ghost btn-sm sm:hidden" :aria-label="t('assistant.newConversation')" :title="t('assistant.newConversation')" @click="newThread"><AppIcon name="plus" :size="16" /></button>
          </template>
          <button type="button" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('assistant.close')" :title="t('assistant.close')" @click="close()"><AppIcon name="close" :size="18" /></button>
        </header>
        <AssistantConversation
          ref="conversation" :class="mode === 'quick' ? 'min-h-0' : 'flex-1 min-h-0'" :thread-id="threadId" :context="pageContext"
          compact :quick="mode === 'quick'" @thread="id => (threadId = id)" @changed="loadRecent"
        />
        <footer v-if="mode === 'quick' && (threadId || last)" class="flex flex-wrap items-center gap-2 px-4 py-2 border-t border-[var(--line)] text-sm">
          <button v-if="threadId" type="button" class="btn btn-ghost btn-sm gap-2" @click="full()"><AppIcon name="panel" :size="16" />{{ t('assistant.openConversation') }}</button>
          <button v-else-if="last" type="button" class="btn btn-ghost btn-sm gap-2 min-w-0 max-w-full" @click="pick(last.id)">
            <AppIcon name="chat" :size="16" /><span class="truncate">{{ t('assistant.continueLast', { title: last.title }) }}</span>
          </button>
          <span class="ml-auto muted text-meta hidden sm:inline">{{ t('assistant.quickHint') }}</span>
        </footer>
      </div>
    </div>
  </dialog>
</template>
