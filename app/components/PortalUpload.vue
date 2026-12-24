<script setup lang="ts">
// «Envia fitxers»: what the client brings on their own. What does not arrive stays picked, to try again.
import { sendDocuments } from '~/utils/portal-talks'

const props = defineProps<{ projectId: string, projectName: string, names: string[] }>()
const emit = defineEmits<{ close: [], sent: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const files = ref<File[]>([])
const busy = ref(false)

async function send() {
  busy.value = true
  const picked = files.value.length
  const failed = await sendDocuments(props.projectId, files.value)
  busy.value = false
  files.value = failed.map(f => f.file)
  for (const f of failed) toasts.error(message(f.error))
  const arrived = picked - failed.length
  if (!arrived) return
  toasts.success(t('portalAsks.receivedFiles', { n: arrived }, arrived))
  emit('sent')
  if (!failed.length) emit('close')
}

const discard = useDiscard()
useUnsavedForm(() => files.value.length > 0)
async function close() { if (await discard(files.value.length > 0)) emit('close') }
</script>

<template>
  <PortalDialog :title="t('portal.files.send')" :lead="projectName" @close="close">
    <form v-submit="send" class="flex flex-col gap-3">
      <p class="text-meta muted">{{ t('portalDocs.allowed') }}</p>
      <PortalWhoSees :names="names" />
      <div class="flex flex-wrap items-center gap-2">
        <PortalAttach v-model="files" :label="t('portalAsks.pickFiles')" />
        <button class="btn btn-primary ml-auto pointer-coarse:h-11" :disabled="busy || !files.length">
          {{ busy ? t('deliverables.uploading') : files.length ? t('portalAsks.sendFiles', { n: files.length }, files.length) : t('comments.send') }}
        </button>
      </div>
    </form>
  </PortalDialog>
</template>
