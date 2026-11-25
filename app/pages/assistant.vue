<script setup lang="ts">
// The assistant's history (agent-chat 06): my threads (only mine), search by title, archived ones, and the chosen
// thread to read or continue. Renaming, archiving and deleting for good are here.
import type { AssistantThreadItem } from '~/composables/useAssistant'

const { t } = useI18n()
const toasts = useToasts()
const route = useRoute()
const router = useRouter()
const { ask } = useConfirm()
const { when } = useFormat()
useHead({ title: t('assistant.historyTitle') })

const q = ref('')
const archived = ref(false)
const query = computed(() => ({ q: q.value.trim() || undefined, archived: archived.value ? 'true' : undefined, limit: 100 }))
const { data: rows, refresh } = await useFetch<AssistantThreadItem[]>('/api/v1/assistant/threads', { query, default: () => [] })
const selected = computed(() => (typeof route.query.thread === 'string' ? route.query.thread : null))
const current = computed(() => rows.value.find(r => r.id === selected.value) ?? null)
const select = (id: string | null) => router.replace({ query: { ...route.query, thread: id ?? undefined } })

async function rename(r: AssistantThreadItem) {
  const answer = await ask({ title: t('assistant.rename'), reason: { label: t('assistant.titleLabel'), required: true }, confirmLabel: t('common.save') })
  if (!answer.ok || !answer.reason.trim()) return
  try { await $fetch(`/api/v1/assistant/threads/${r.id}` as string, { method: 'PATCH', body: { version: r.version, title: answer.reason.trim().slice(0, 200) } }); await refresh() }
  catch (e) { toasts.error(e) }
}
async function archive(r: AssistantThreadItem) {
  try {
    await $fetch(`/api/v1/assistant/threads/${r.id}` as string, { method: 'PATCH', body: { version: r.version, archived: !r.archived } })
    toasts.success(t(r.archived ? 'assistant.unarchived' : 'assistant.archived'))
    if (selected.value === r.id) await select(null)
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function remove(r: AssistantThreadItem) {
  const answer = await ask({ title: t('assistant.deleteTitle'), text: t('assistant.deleteText'), confirmLabel: t('assistant.delete'), danger: true })
  if (!answer.ok) return
  try {
    await $fetch(`/api/v1/assistant/threads/${r.id}` as string, { method: 'DELETE' })
    toasts.success(t('assistant.deleted'))
    if (selected.value === r.id) await select(null)
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('assistant.historyTitle')" :subtitle="t('assistant.historyHelp')">
      <template #actions><button type="button" class="btn btn-primary btn-sm" @click="select(null)">{{ t('assistant.newThread') }}</button></template>
    </PageHeader>
    <div class="grid gap-4 lg:grid-cols-[20rem_1fr] items-start">
      <section class="card raised bg-base-100" :aria-label="t('assistant.threads')">
        <div class="card-body gap-3 p-4">
          <label class="sr-only" for="assistant-q">{{ t('assistant.search') }}</label>
          <input id="assistant-q" v-model="q" type="search" class="input input-sm w-full" :placeholder="t('assistant.search')">
          <label class="label cursor-pointer justify-start gap-2 text-sm"><input v-model="archived" type="checkbox" class="checkbox checkbox-sm">{{ t('assistant.showArchived') }}</label>
          <p v-if="!rows.length" class="muted text-sm">{{ t('assistant.noThreads') }}</p>
          <ul class="flex flex-col gap-1">
            <li v-for="r in rows" :key="r.id" class="flex items-center gap-1 rounded-field" :class="r.id === selected ? 'bg-[var(--hover)]' : ''">
              <button type="button" class="flex-1 min-w-0 text-left px-2 py-1.5" :aria-current="r.id === selected ? 'true' : undefined" @click="select(r.id)">
                <span class="block truncate text-sm font-medium">{{ r.title }}</span>
                <span class="block text-xs muted">{{ when(r.lastActivityAt) }}</span>
              </button>
              <div class="dropdown dropdown-end">
                <button type="button" class="btn btn-ghost btn-xs btn-square" :aria-label="t('assistant.threadActions', { name: r.title })"><AppIcon name="more" :size="14" /></button>
                <ul class="dropdown-content menu bg-base-100 rounded-box border border-base-300 z-10 w-48 p-1 shadow">
                  <li><button type="button" @click="rename(r)">{{ t('assistant.rename') }}</button></li>
                  <li><button type="button" @click="archive(r)">{{ r.archived ? t('assistant.unarchive') : t('assistant.archive') }}</button></li>
                  <li><button type="button" class="text-error" @click="remove(r)">{{ t('assistant.delete') }}</button></li>
                </ul>
              </div>
            </li>
          </ul>
        </div>
      </section>
      <section class="card raised bg-base-100 h-[70dvh] min-h-96" :aria-label="current?.title ?? t('assistant.newThread')">
        <AssistantConversation class="h-full" :thread-id="selected" :context="null" @thread="id => { select(id); refresh() }" @changed="refresh" />
      </section>
    </div>
  </div>
</template>
