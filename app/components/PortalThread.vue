<script setup lang="ts">
// One conversation the client (or the team, for them) opened: its messages, the files attached and the reply.
import { sendDocuments, type PortalMessage } from '~/utils/portal-talks'

const props = defineProps<{ requestId: string, projectId: string, projectClosed: boolean, names: string[] }>()
const emit = defineEmits<{ changed: [], again: [follows: { id: string, title: string }] }>()
const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const fileUrl = usePortalFile()
const { data: r, error, refresh } = await usePortalRead(() => `/api/v1/portal/requests/${props.requestId}`)

const messages = computed<PortalMessage[]>(() => (r.value
  ? [{ id: r.value.id, authorName: r.value.createdByName, fromTeam: r.value.fromTeam, mine: r.value.mine, bodyHtml: r.value.bodyHtml, createdAt: r.value.createdAt }, ...r.value.comments]
  : []))
const closed = computed(() => r.value?.status === 'resolved' || r.value?.status === 'discarded')

const text = ref('')
const files = ref<File[]>([])
const busy = ref(false)
let key = newKey()
async function send() {
  busy.value = true
  try {
    if (text.value.trim()) {
      await $fetch<unknown>(`/api/v1/portal/requests/${props.requestId}/replies` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { body: text.value } })
      text.value = ''
      key = newKey()
    }
    const failed = await sendDocuments(props.projectId, files.value, props.requestId)
    for (const f of failed) toasts.error(message(f.error))
    files.value = failed.map(f => f.file)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
  await refresh()
  emit('changed')
}
useUnsavedForm(() => !!text.value.trim() || files.value.length > 0)
</script>

<template>
  <div class="flex flex-col flex-1 min-h-0">
    <LoadError v-if="error" compact class="m-4" @retry="refresh()" />
    <template v-else-if="r">
      <div class="flex flex-col gap-4 flex-1 p-4 sm:p-5">
        <p v-if="r.follows" class="text-meta muted [overflow-wrap:anywhere]">
          <NuxtLink :to="{ query: { c: `client_request:${r.follows.id}` } }" class="link inline-flex items-center min-h-11">{{ t('portal.chat.follows', { title: r.follows.title }) }}</NuxtLink>
        </p>
        <PortalMessages :items="messages" />
        <div v-if="r.attachments.length">
          <h3 class="text-sm font-bold">{{ t('portalDocs.attachments') }}</h3>
          <ul>
            <li v-for="a in r.attachments" :key="a.id" class="flex flex-wrap items-center gap-x-1 text-sm">
              <a :href="fileUrl('client-documents', a.id)" class="link inline-flex items-center gap-2 min-h-11 break-all"><AppIcon name="clip" :size="16" class="shrink-0" />{{ a.name }}</a>
              <span class="text-meta muted">· {{ a.mine ? t('portal.chat.you') : a.uploadedByName }}</span>
            </li>
          </ul>
        </div>
      </div>
      <p v-if="r.closedReason" class="mx-4 sm:mx-5 mb-3 rounded-field border border-(--edge) bg-base-200 px-3 py-2 text-sm [overflow-wrap:anywhere]">
        <span class="font-bold">{{ t(`portal.chat.reason.${r.status}`) }}</span> {{ r.closedReason }}
      </p>

      <div v-if="closed" class="flex flex-wrap items-center gap-3 border-t border-(--edge) p-4 sm:px-5">
        <p class="flex-1 min-w-48"><b class="block">{{ t(`portal.chat.closed.${r.status}`) }}</b><span v-if="!projectClosed" class="text-meta muted">{{ t('portal.chat.openNew') }}</span></p>
        <button v-if="!projectClosed" type="button" class="btn pointer-coarse:h-11" @click="emit('again', { id: r.id, title: r.title })">{{ t('portal.chat.again') }}</button>
      </div>
      <p v-else-if="!r.canReply" class="border-t border-(--edge) p-4 sm:px-5 text-sm muted">{{ t('portal.closedNotice') }}</p>
      <template v-else>
        <PortalWhoSees :names="names" class="px-4 sm:px-5 pb-3" />
        <form v-submit="send" class="flex flex-wrap items-end gap-2 border-t border-(--edge) p-3 sm:px-5">
          <PortalAttach v-model="files" />
          <textarea v-model="text" :required="!files.length" maxlength="5000" rows="1" class="textarea flex-1 min-w-0 min-h-11" :aria-label="t('portal.chat.reply')" :placeholder="t('portal.chat.reply')" />
          <button class="btn btn-primary pointer-coarse:h-11" :disabled="busy">{{ t('comments.send') }}</button>
        </form>
      </template>
    </template>
  </div>
</template>
