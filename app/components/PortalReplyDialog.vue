<script setup lang="ts">
// One conversation or file thread, to answer it (client-portal B2, J2). The reply to the client and the team's note are
// two fields that cannot be mistaken for each other; who will read the reply is said before it is written.
import { listNames, type ThreadType } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, type: ThreadType, id: string, title: string, at?: string, gone?: string | null, answer?: boolean, readers: string[], canPublish: boolean }>()
const emit = defineEmits<{ close: [], changed: [] }>()
const { t } = useI18n()
const { when } = useFormat()
const toasts = useToasts()

const base = props.type === 'client_request' ? `/api/v1/requests/${props.id}` : `/api/v1/deliverables/${props.id}`
interface Message { id: string, authorName: string, audience: 'internal' | 'client', fromClient: boolean, body: string, createdAt: string }
const messages = ref<Message[]>()
const failed = ref(false)
async function load() {
  failed.value = false
  try {
    if (props.type === 'deliverable') messages.value = await $fetch<Message[]>(`${base}/comments` as string)
    else {
      const r = await $fetch<{ createdByName: string, createdByTeam: boolean, createdAt: string, body: string, comments: Message[] }>(base as string)
      messages.value = [{ id: props.id, authorName: r.createdByName, audience: 'client', fromClient: !r.createdByTeam, body: r.body, createdAt: r.createdAt }, ...r.comments]
    }
  }
  catch { failed.value = true }
}
onMounted(load)

// Without the publish permission only the note can be written.
const audience = ref<'client' | 'internal'>(props.canPublish ? 'client' : 'internal')
const text = reactive({ client: '', internal: '' })
const dirty = computed(() => !!(text.client.trim() || text.internal.trim()))
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

const willRead = computed(() => {
  if (!props.readers.length) return t('portalTeam.reply.nobody')
  const names = listNames(props.readers)
  return props.gone ? t('portalTeam.reply.gone', { name: props.gone, names }) : t('portalTeam.willSee', { names }, props.readers.length)
})
const sendLabel = computed(() => {
  if (audience.value === 'internal') return t('portalTeam.reply.saveNote')
  if (!props.readers.length) return t('portalTeam.reply.saveReply')
  return props.gone ? t('portalTeam.reply.sendTo', { names: listNames(props.readers) }) : t('portalTeam.reply.send')
})

const busy = ref(false)
let key = newKey()
async function act(fn: () => Promise<unknown>, done: () => unknown) {
  busy.value = true
  try { await fn(); await done() }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
const send = () => act(
  () => $fetch<unknown>(`${base}/comments` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { audience: audience.value, body: text[audience.value] } }),
  async () => {
    const to = audience.value
    text[to] = ''
    key = newKey()
    emit('changed')
    toasts.success(t(to === 'internal' ? 'portalTeam.reply.noteSaved' : props.readers.length ? 'portalTeam.reply.sent' : 'portalTeam.reply.kept'))
    if (to === 'client' && !dirty.value) emit('close')
    else await load()
  },
)
const makeTask = () => act(
  () => (props.type === 'client_request'
    ? $fetch<unknown>(`${base}/tasks` as string, { method: 'POST', body: { title: null } })
    : $fetch<unknown>(`/api/v1/projects/${props.projectId}/tasks` as string, { method: 'POST', body: { title: props.title } })),
  () => { toasts.success(t('requests.taskCreated')); emit('changed') },
)
const noAnswer = () => act(
  () => $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/threads/${props.type}/${props.id}/handled` as string, { method: 'POST', body: { through: props.at } }),
  async () => { emit('changed'); if (await discard(dirty.value)) emit('close') },
)
const option = 'btn btn-sm join-item flex-1 gap-1.5 pointer-coarse:h-11'
</script>

<template>
  <PortalDialog :title="title" @close="close">
    <LoadError v-if="failed" compact @retry="load()" />
    <ul v-else-if="messages" class="flex flex-col gap-2.5 max-h-[40vh] overflow-y-auto">
      <li v-for="m in messages" :key="m.id" class="flex" :class="{ 'justify-end': !m.fromClient }">
        <div class="max-w-[85%] rounded-box border px-3 py-2 text-sm [overflow-wrap:anywhere]" :class="m.audience === 'internal' ? 'border-dashed border-(--ink) bg-(--tone-lilac)' : m.fromClient ? 'border-(--edge) bg-(--tone-sky)' : 'border-(--edge) bg-base-100'">
          <p v-if="m.audience === 'internal'" class="flex items-center gap-1 text-meta font-bold"><AppIcon name="lock" :size="12" />{{ t('portalTeam.reply.note') }}</p>
          <p class="whitespace-pre-line">{{ m.body }}</p>
          <p class="text-meta muted">{{ m.authorName }} · {{ when(m.createdAt) }}</p>
        </div>
      </li>
      <li v-if="!messages.length" class="text-sm muted">{{ t('comments.empty') }}</li>
    </ul>

    <form v-submit="send" class="flex flex-col gap-2">
      <div v-if="canPublish" class="join" role="group" :aria-label="t('portalTeam.reply.to')">
        <button type="button" :class="[option, { 'pick-on': audience === 'client' }]" :aria-pressed="audience === 'client'" @click="audience = 'client'"><AppIcon :name="audience === 'client' ? 'check' : 'mail'" :size="14" />{{ t('portalTeam.reply.client') }}</button>
        <button type="button" :class="[option, { 'pick-on': audience === 'internal' }]" :aria-pressed="audience === 'internal'" @click="audience = 'internal'"><AppIcon :name="audience === 'internal' ? 'check' : 'lock'" :size="14" />{{ t('portalTeam.reply.note') }}</button>
      </div>
      <p v-else class="text-sm muted">{{ t('portalTeam.reply.noPermission') }}</p>
      <textarea v-if="audience === 'client'" key="client" v-model="text.client" required maxlength="5000" rows="3" class="textarea w-full" :aria-label="t('portalTeam.reply.client')" aria-describedby="reply-readers" />
      <textarea v-else key="internal" v-model="text.internal" required maxlength="5000" rows="3" class="textarea w-full border-dashed bg-(--tone-lilac)" :aria-label="t('portalTeam.reply.note')" aria-describedby="reply-readers" />
      <p id="reply-readers" class="text-meta" :class="audience === 'client' && gone ? 'font-semibold' : 'muted'">{{ audience === 'client' ? willRead : t('portalTeam.reply.teamOnly') }}</p>
      <button class="btn btn-primary self-end pointer-coarse:h-11" :disabled="busy || !text[audience].trim()">{{ sendLabel }}</button>
    </form>

    <div class="flex flex-wrap items-center gap-2 border-t border-(--line) pt-3">
      <button type="button" class="btn btn-sm pointer-coarse:h-11" :disabled="busy" @click="makeTask">{{ t('portalTeam.reply.task') }}</button>
      <button v-if="answer" type="button" class="btn btn-sm btn-ghost pointer-coarse:h-11" :disabled="busy" @click="noAnswer">{{ t('portalTeam.reply.noAnswer') }}</button>
      <NuxtLink v-if="type === 'client_request'" :to="`/requests/${id}`" class="link text-sm inline-flex items-center min-h-11 ml-auto">{{ t('portalTeam.reply.whole') }}</NuxtLink>
    </div>
  </PortalDialog>
</template>
