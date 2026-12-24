<script setup lang="ts">
// «Escriu-nos» (client-portal OR-5): what it is about, one box, and files if they help. `follows` takes up an earlier conversation.
import { sendDocuments } from '~/utils/portal-talks'

const props = defineProps<{ projectId: string, projectName: string, names: string[], follows?: { id: string, title: string } }>()
const emit = defineEmits<{ close: [], sent: [id: string] }>()
const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const KINDS = { question: 'help', change: 'edit', issue: 'warn' } as const
const kind = ref<keyof typeof KINDS>('question')
const text = ref('')
const files = ref<File[]>([])
const busy = ref(false)
const key = newKey()

async function send() {
  busy.value = true
  try {
    const { id } = await $fetch<{ id: string }>(`/api/v1/portal/projects/${props.projectId}/requests` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { kind: kind.value, body: text.value, followsId: props.follows?.id } })
    // The message is in: what did not arrive can be attached again from the conversation.
    for (const { file, error } of await sendDocuments(props.projectId, files.value, id)) toasts.warning(t('portal.write.notAttached', { name: file.name, why: message(error) }))
    toasts.success(t('portal.write.sent'))
    emit('sent', id)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}

const discard = useDiscard()
const dirty = computed(() => !!text.value.trim() || files.value.length > 0)
useUnsavedForm(() => dirty.value)
async function close() { if (await discard(dirty.value)) emit('close') }
</script>

<template>
  <PortalDialog :title="t('portal.contact.write')" :lead="projectName" @close="close">
    <form v-submit="send" class="flex flex-col gap-3">
      <p v-if="follows" class="text-sm muted [overflow-wrap:anywhere]">{{ t('portal.chat.follows', { title: follows.title }) }}</p>
      <fieldset class="grid grid-cols-3 gap-2">
        <legend class="sr-only">{{ t('portal.write.kind') }}</legend>
        <label v-for="(icon, k) in KINDS" :key="k" class="btn h-auto py-3 flex-col gap-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2" :class="{ 'pick-on': kind === k }">
          <input v-model="kind" type="radio" name="write-kind" :value="k" class="sr-only">
          <AppIcon :name="kind === k ? 'check' : icon" :size="18" /><span class="text-meta whitespace-normal">{{ t(`portal.write.kinds.${k}`) }}</span>
        </label>
      </fieldset>
      <label class="form-control"><span class="label">{{ t('portal.write.label') }}</span>
        <textarea v-model="text" required maxlength="5000" rows="5" class="textarea w-full" :placeholder="t(`portal.write.hints.${kind}`)" autofocus />
      </label>
      <PortalWhoSees :names="names" />
      <div class="flex flex-wrap items-center gap-2">
        <PortalAttach v-model="files" :label="t('portal.write.attach')" />
        <button class="btn btn-primary ml-auto pointer-coarse:h-11" :disabled="busy || !text.trim()">{{ t('comments.send') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
