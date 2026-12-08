<script setup lang="ts">
// One conversation: messages (safe Markdown from the server), read marks, proposals the agent attached.
interface Participant { userId: string, name: string, kind: 'person' | 'agent', active: boolean, lastReadSeq: number }
interface Thread {
  id: string, title: string, createdBy: string, archivedAt: string | null, canWrite: boolean, canInvite: boolean
  resource: { type: 'project' | 'task' | 'client_request', id: string, label: string | null, projectId: string | null } | null
  participants: Participant[]
}
interface Message {
  id: string, seq: number, authorId: string, authorName: string, authorKind: 'person' | 'agent', bodyHtml: string, createdAt: string
  proposal: { id: string, title: string | null, status: string | null, canApprove: boolean, visible: boolean } | null
}
const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const id = String(useRoute().params.id)
const { data: loadedThread, error: threadError, refresh: refreshThread } = await useFetch<Thread>(`/api/v1/threads/${id}`)
// The thread on screen is the last one that did load: a failed poll must not blank an open conversation.
const th = ref<Thread | null>(loadedThread.value ?? null)
watch([loadedThread, threadError], () => { if (!threadError.value && loadedThread.value) th.value = loadedThread.value })
const error = computed(() => (th.value ? null : threadError.value))
const { data: loaded, refresh: refreshMessages, error: messagesError } = await useFetch<Message[]>(`/api/v1/threads/${id}/messages`, { default: () => [] })
// What is on screen: the last messages that did load. A failed poll keeps them and says the thread may be behind.
const messages = ref<Message[]>(loaded.value)
watch([loaded, messagesError], () => { if (!messagesError.value) messages.value = loaded.value })
useHead({ title: () => th.value?.title ?? t('conversations.title') })
const { when } = useFormat()
const resourceLink = (r: NonNullable<Thread['resource']>) => (r.type === 'client_request' ? `/requests/${r.id}` : r.projectId ? `/projects/${r.projectId}` : null)

async function markRead() {
  const last = messages.value.at(-1)
  if (!last || !th.value) return
  const mine = th.value.participants.find(p => p.userId === me.value?.id)
  if (mine && mine.lastReadSeq >= last.seq) return
  try { await $fetch('/api/v1/me/threads/read' as string, { method: 'POST', body: { threadId: id, upTo: last.seq } }) }
  catch (e) { console.error('[conversations] mark read failed', (e as { statusCode?: number }).statusCode) }
}
onMounted(markRead)
// The agent answers on its own schedule: look for new messages while the page is open.
async function poll() {
  if (document.hidden) return
  await Promise.all([refreshMessages(), refreshThread()])
  await markRead()
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(poll, 15_000) })
onBeforeUnmount(() => clearInterval(timer))

/** Delivery state of my last messages: sent, read by the agent, answered. */
function state(m: Message) {
  if (m.authorId !== me.value?.id) return null
  if (messages.value.some(x => x.seq > m.seq && x.authorId !== m.authorId)) return 'answered'
  const agent = th.value?.participants.find(p => p.kind === 'agent')
  return agent && agent.lastReadSeq >= m.seq ? 'read' : 'sent'
}

const draft = ref('')
const sending = ref(false)
async function send() {
  sending.value = true
  try {
    const sent = draft.value
    await $fetch(`/api/v1/threads/${id}/messages`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { body: sent } })
    // The box is read-only while sending; still, only clear it if it holds exactly what was sent.
    if (draft.value === sent) draft.value = ''
    await Promise.all([refreshMessages(), refreshThread()])
  }
  catch (e) { toasts.error(e) }
  finally { sending.value = false }
}
async function setArchived(archived: boolean) {
  try { th.value = await $fetch<Thread>(`/api/v1/threads/${id}/archive`, { method: 'POST', body: { archived } }) }
  catch (e) { toasts.error(e) }
}
const { data: people } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] })
const invitable = computed(() => people.value.filter(u => u.kind === 'person' && !th.value?.participants.some(p => p.userId === u.id)))
const invitee = ref('')
async function invite() {
  try { th.value = await $fetch<Thread>(`/api/v1/threads/${id}/participants`, { method: 'POST', body: { userId: invitee.value } }); invitee.value = '' }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6 max-w-4xl">
    <PageError v-if="error" :error="error" :back="{ to: '/conversations', label: t('conversations.title') }" @retry="refreshThread()" />
    <template v-else-if="th">
      <PageHeader :title="th.title" :back="{ to: '/conversations', label: t('conversations.title') }">
        <p class="text-sm">
          {{ th.participants.map(p => `${p.name}${p.kind === 'agent' ? ` (${t('proposals.agent')})` : ''}${p.active ? '' : ` · ${t('settings.deactivated')}`}`).join(', ') }}
          <template v-if="th.resource"> · {{ t(`conversations.resource.${th.resource.type}`) }}:
            <NuxtLink v-if="th.resource.label && resourceLink(th.resource)" :to="resourceLink(th.resource)!" class="link">{{ th.resource.label }}</NuxtLink>
            <span v-else>{{ th.resource.label ?? t('conversations.hidden') }}</span>
          </template>
        </p>
        <template #actions>
          <span v-if="th.archivedAt" class="badge">{{ t('conversations.archived') }}</span>
          <button type="button" class="btn btn-ghost btn-sm" @click="setArchived(!th.archivedAt)">{{ th.archivedAt ? t('conversations.unarchive') : t('conversations.archive') }}</button>
        </template>
      </PageHeader>

      <section aria-labelledby="h-messages" class="flex flex-col gap-4">
        <h2 id="h-messages" class="sr-only">{{ t('conversations.messages') }}</h2>
        <ol class="flex flex-col gap-5" aria-live="polite">
          <li v-for="m in messages" :key="m.id" class="flex gap-3 items-start">
            <span class="grid place-items-center size-9 shrink-0 rounded-full border border-(--edge) font-bold text-sm mt-0.5" :class="m.authorKind === 'agent' ? 'bg-[var(--tone-lilac)]' : 'bg-[var(--tone-sand)]'" aria-hidden="true">{{ m.authorName.trim().charAt(0).toUpperCase() }}</span>
            <div class="min-w-0 flex-1 flex flex-col gap-1.5">
              <p class="text-sm flex flex-wrap items-center gap-x-2">
                <span class="font-semibold">{{ m.authorName }}</span>
                <span v-if="m.authorKind === 'agent'" class="badge badge-sm">{{ t('proposals.agent') }}</span>
                <span class="text-meta muted">{{ when(m.createdAt) }}<template v-if="state(m)"> · {{ t(`conversations.state.${state(m)}`) }}</template></span>
              </p>
              <div class="card" :class="m.authorKind === 'agent' ? 'bg-base-100' : 'bg-[var(--tone-sky)]'">
                <div class="card-body gap-3 !py-4">
                  <!-- Server-rendered Markdown: raw HTML escaped, no images, safe links only (services/markdown.ts). -->
                  <div class="break-words [&_a]:link [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-mono" v-html="m.bodyHtml" />
                  <details v-if="m.proposal" class="border border-(--edge) rounded-field bg-base-100 px-3 py-2">
                    <summary class="cursor-pointer text-sm font-semibold">
                      {{ t('conversations.proposal') }}<template v-if="m.proposal.visible">: {{ m.proposal.title }} · {{ t(`proposals.status.${m.proposal.status}`) }}</template>
                    </summary>
                    <div class="mt-3">
                      <ProposalDetail v-if="m.proposal.visible" :id="m.proposal.id" :heading-level="3" @changed="refreshMessages()" />
                      <p v-else class="text-sm muted">{{ t('conversations.proposalHidden') }}</p>
                    </div>
                  </details>
                </div>
              </div>
            </div>
          </li>
          <li v-if="!messages.length && !messagesError" class="text-sm muted">{{ t('conversations.noMessages') }}</li>
        </ol>
        <!-- Could not load (nothing to show) or could not refresh (showing what we had): never «no messages». -->
        <div v-if="messagesError || threadError" class="rounded-box border border-(--edge) bg-[var(--tone-sand)] px-4 py-3"><LoadError compact :text="messages.length || !messagesError ? t('conversations.refreshFailed') : undefined" @retry="refreshMessages(); refreshThread()" /></div>
      </section>

      <form v-if="th.canWrite" class="card bg-base-100" @submit.prevent="send">
        <div class="card-body gap-3">
          <label for="msg" class="font-semibold text-sm">{{ t('conversations.write') }}</label>
          <textarea id="msg" v-model="draft" required maxlength="20000" rows="3" class="textarea w-full" :readonly="sending" :aria-busy="sending" />
          <div class="flex flex-wrap items-center gap-3">
            <p class="text-meta muted flex-1 min-w-48">{{ t('conversations.agentHelp') }}</p>
            <button class="btn btn-primary btn-sm" :disabled="sending">{{ t('comments.send') }}</button>
          </div>
        </div>
      </form>
      <p v-else class="text-sm muted">{{ th.archivedAt ? t('conversations.archivedHelp') : t('conversations.agentGone') }}</p>

      <form v-if="th.canInvite && invitable.length" class="flex flex-wrap gap-2 items-end" v-submit="invite">
        <label class="form-control"><span class="label">{{ t('conversations.invite') }}</span>
          <select v-model="invitee" required class="select select-sm"><option value="" disabled>—</option><option v-for="u in invitable" :key="u.id" :value="u.id">{{ u.name }}</option></select>
        </label>
        <button class="btn btn-sm">{{ t('conversations.add') }}</button>
      </form>
    </template>
  </div>
</template>
