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
const tz = useTz()
const id = String(useRoute().params.id)
const { data: th, error, refresh: refreshThread } = await useFetch<Thread>(`/api/v1/threads/${id}`)
const { data: messages, refresh: refreshMessages } = await useFetch<Message[]>(`/api/v1/threads/${id}/messages`, { default: () => [] })
useHead({ title: () => th.value?.title ?? t('conversations.title') })
const when = (iso: string) => { const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
const resourceLink = (r: NonNullable<Thread['resource']>) => (r.type === 'client_request' ? `/requests/${r.id}` : r.projectId ? `/projects/${r.projectId}` : null)

async function markRead() {
  const last = messages.value.at(-1)
  if (!last || !th.value) return
  const mine = th.value.participants.find(p => p.userId === me.value?.id)
  if (mine && mine.lastReadSeq >= last.seq) return
  try { await $fetch('/api/v1/me/threads/read', { method: 'POST', body: { threadId: id, upTo: last.seq } }) }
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
    await $fetch(`/api/v1/threads/${id}/messages`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { body: draft.value } })
    draft.value = ''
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
  <div class="flex flex-col gap-4">
    <NuxtLink to="/conversations" class="link text-sm">← {{ t('conversations.title') }}</NuxtLink>
    <div v-if="error" role="alert" class="alert">{{ t('errors.not_found') }}</div>
    <template v-else-if="th">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-semibold mr-auto">{{ th.title }}</h1>
        <span v-if="th.archivedAt" class="badge">{{ t('conversations.archived') }}</span>
        <button type="button" class="btn btn-ghost btn-sm" @click="setArchived(!th.archivedAt)">{{ th.archivedAt ? t('conversations.unarchive') : t('conversations.archive') }}</button>
      </div>
      <p class="text-sm opacity-80">
        {{ th.participants.map(p => `${p.name}${p.kind === 'agent' ? ` (${t('proposals.agent')})` : ''}${p.active ? '' : ` · ${t('settings.deactivated')}`}`).join(', ') }}
        <template v-if="th.resource"> · {{ t(`conversations.resource.${th.resource.type}`) }}:
          <NuxtLink v-if="th.resource.label && resourceLink(th.resource)" :to="resourceLink(th.resource)!" class="link">{{ th.resource.label }}</NuxtLink>
          <span v-else>{{ th.resource.label ?? t('conversations.hidden') }}</span>
        </template>
      </p>
      <p class="text-xs opacity-70">{{ t('conversations.agentHelp') }}</p>

      <section aria-labelledby="h-messages" class="flex flex-col gap-3">
        <h2 id="h-messages" class="sr-only">{{ t('conversations.messages') }}</h2>
        <ol class="flex flex-col gap-3" aria-live="polite">
          <li v-for="m in messages" :key="m.id" class="card border border-base-300" :class="m.authorKind === 'agent' ? 'bg-base-100' : 'bg-base-200'">
            <div class="card-body p-3 gap-1">
              <p class="text-sm">
                <span class="font-medium">{{ m.authorName }}</span>
                <span v-if="m.authorKind === 'agent'" class="badge badge-xs badge-outline ml-1">{{ t('proposals.agent') }}</span>
                <span class="text-xs opacity-70 ml-1">{{ when(m.createdAt) }}</span>
                <span v-if="state(m)" class="text-xs opacity-70 ml-1">· {{ t(`conversations.state.${state(m)}`) }}</span>
              </p>
              <!-- Server-rendered Markdown: raw HTML escaped, no images, safe links only (services/markdown.ts). -->
              <div class="text-sm break-words [&_a]:link [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:font-mono" v-html="m.bodyHtml" />
              <details v-if="m.proposal" class="mt-2 border border-base-300 rounded-box p-2">
                <summary class="cursor-pointer text-sm font-medium">
                  {{ t('conversations.proposal') }}<template v-if="m.proposal.visible">: {{ m.proposal.title }} · {{ t(`proposals.status.${m.proposal.status}`) }}</template>
                </summary>
                <div class="mt-2">
                  <ProposalDetail v-if="m.proposal.visible" :id="m.proposal.id" :heading-level="3" @changed="refreshMessages()" />
                  <p v-else class="text-sm opacity-70">{{ t('conversations.proposalHidden') }}</p>
                </div>
              </details>
            </div>
          </li>
          <li v-if="!messages.length" class="text-sm opacity-70">{{ t('conversations.noMessages') }}</li>
        </ol>
      </section>

      <form v-if="th.canWrite" class="flex flex-col gap-2" @submit.prevent="send">
        <label for="msg" class="text-sm">{{ t('conversations.write') }}</label>
        <textarea id="msg" v-model="draft" required maxlength="20000" rows="3" class="textarea textarea-sm w-full" />
        <div><button class="btn btn-primary btn-sm" :disabled="sending">{{ t('comments.send') }}</button></div>
      </form>
      <p v-else class="text-sm opacity-70">{{ th.archivedAt ? t('conversations.archivedHelp') : t('conversations.agentGone') }}</p>

      <form v-if="th.canInvite && invitable.length" class="flex flex-wrap gap-2 items-end" @submit.prevent="invite">
        <label class="form-control"><span class="label text-sm">{{ t('conversations.invite') }}</span>
          <select v-model="invitee" required class="select select-sm"><option value="" disabled>—</option><option v-for="u in invitable" :key="u.id" :value="u.id">{{ u.name }}</option></select>
        </label>
        <button class="btn btn-sm">{{ t('conversations.add') }}</button>
      </form>
    </template>
  </div>
</template>
