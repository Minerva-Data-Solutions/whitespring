<script setup lang="ts">
// Upload one file to a project (or attach it to a request) from the portal. Types and limits are checked on the server.
const props = defineProps<{ projectId: string, requestId?: string }>()
const emit = defineEmits<{ uploaded: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const busy = ref(false)
const input = ref<HTMLInputElement>()
const picked = ref<File | null>(null)
const isImage = computed(() => !!picked.value && picked.value.type.startsWith('image/'))
async function send() {
  if (!picked.value) return
  if (picked.value.size > 50 * 1024 * 1024) return toasts.warning(t('errors.file_too_large'))
  busy.value = true
  const body = new FormData()
  body.append('file', picked.value)
  try {
    await $fetch<unknown>(`/api/v1/portal/projects/${props.projectId}/documents` as string, { method: 'POST', query: props.requestId ? { requestId: props.requestId } : {}, body })
    toasts.success(t('portalDocs.uploaded', { name: picked.value.name }))
    picked.value = null
    if (input.value) input.value.value = ''
    emit('uploaded')
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <form class="flex flex-col gap-2" @submit.prevent="send">
    <div class="flex flex-wrap items-end gap-2">
      <label class="form-control"><span class="label text-sm">{{ requestId ? t('portalDocs.attach') : t('portalDocs.file') }}</span>
        <input ref="input" type="file" class="file-input file-input-sm" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv" @change="picked = ($event.target as HTMLInputElement).files?.[0] ?? null">
      </label>
      <button class="btn btn-sm" :disabled="busy || !picked">{{ busy ? t('deliverables.uploading') : t('portalDocs.upload') }}</button>
    </div>
    <p class="text-xs opacity-70">{{ t('portalDocs.allowed') }}</p>
    <p v-if="isImage" role="note" class="text-xs">{{ t('portalDocs.exifWarning') }}</p>
  </form>
</template>
