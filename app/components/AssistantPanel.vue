<script setup lang="ts">
// The assistant side panel (agent-chat 06): over whatever page you are on (full screen on a phone), opened with the
// header button or Ctrl/⌘ + J. Knows the page (project, client, goal, open task) and keeps the current thread while you
// move around. Esc and the close button close it and the focus goes back to where it was.
import type { AssistantThreadItem } from '~/composables/useAssistant'

const { t } = useI18n()
const { open, threadId, pageContext, close } = useAssistant()
const dialog = ref<HTMLDialogElement>()
const conversation = ref<{ focus: () => boolean } | null>(null)
const heading = ref<HTMLElement>()
const menu = ref<HTMLDetailsElement>()
/** The box to write in when there is one; otherwise the panel's title (notice, or the assistant is off). */
const focusInside = () => { if (!conversation.value?.focus()) heading.value?.focus() }
const recent = ref<AssistantThreadItem[]>([])
let opener: HTMLElement | null = null

async function loadRecent() {
  try { recent.value = await $fetch<AssistantThreadItem[]>('/api/v1/assistant/threads', { query: { limit: 8 } }) }
  catch { recent.value = [] }
}
watch(open, async (isOpen) => {
  if (isOpen) {
    opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    await nextTick()
    if (!dialog.value?.open) dialog.value?.showModal()
    void loadRecent()
    focusInside()
  }
  else {
    dialog.value?.close()
    opener?.focus()
    opener = null
  }
})
function onCancel(ev: Event) {
  ev.preventDefault()
  close()
}
function newThread() {
  threadId.value = null
  void nextTick(focusInside)
}
function pick(id: string) {
  threadId.value = id
  if (menu.value) menu.value.open = false
  void nextTick(focusInside)
}
</script>

<template>
  <dialog
    ref="dialog" class="assistant-panel bg-base-100 text-base-content p-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none sm:w-[28rem] sm:border-l sm:border-base-300 shadow-xl backdrop:bg-black/30"
    aria-labelledby="assistant-heading" @cancel="onCancel"
  >
    <div v-if="open" class="flex flex-col h-full">
      <header class="flex items-center gap-1 px-4 py-3 border-b border-[var(--line)]">
        <h2 id="assistant-heading" ref="heading" tabindex="-1" class="font-semibold flex items-center gap-2 mr-auto outline-none focus-visible:outline-2"><AppIcon name="spark" :size="18" />{{ t('assistant.title') }}</h2>
        <!-- A disclosure, not a focus menu: focus landing on it never opens it. -->
        <details ref="menu" class="dropdown dropdown-end">
          <summary class="btn btn-ghost btn-sm" :aria-label="t('assistant.recent')" :title="t('assistant.recent')"><AppIcon name="list" :size="16" /></summary>
          <ul class="dropdown-content menu bg-base-100 rounded-box border border-base-300 z-10 w-72 p-1 shadow">
            <li v-if="!recent.length" class="muted text-sm px-3 py-2">{{ t('assistant.noThreads') }}</li>
            <li v-for="r in recent" :key="r.id"><button type="button" class="truncate" :aria-current="r.id === threadId ? 'true' : undefined" @click="pick(r.id)">{{ r.title }}</button></li>
            <li><NuxtLink to="/assistant" @click="close()">{{ t('assistant.history') }}</NuxtLink></li>
          </ul>
        </details>
        <button type="button" class="btn btn-ghost btn-sm" :aria-label="t('assistant.newThread')" :title="t('assistant.newThread')" @click="newThread"><AppIcon name="plus" :size="16" /></button>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('assistant.close')" :title="t('assistant.close')" @click="close()"><AppIcon name="close" :size="18" /></button>
      </header>
      <AssistantConversation ref="conversation" class="flex-1 min-h-0" :thread-id="threadId" :context="pageContext" compact @thread="id => (threadId = id)" @changed="loadRecent" />
    </div>
  </dialog>
</template>
