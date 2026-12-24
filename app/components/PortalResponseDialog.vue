<script setup lang="ts">
// What the client sent for one ask: look at it, take a copy, and mark it as looked at (client-portal B16).
import type { TeamAsk } from '~/utils/portal-asks'
import { viewableAs } from '#shared/utils/viewable'

const props = defineProps<{ ask: TeamAsk }>()
const emit = defineEmits<{ close: [], reviewed: [] }>()
const { t } = useI18n()
const { when } = useFormat()
const toasts = useToasts()

const answer = computed(() => props.ask.answer!)
const href = (fileId: string) => `/api/v1/files/${fileId}`

async function copy() {
  try {
    await navigator.clipboard.writeText(answer.value.body!)
    toasts.success(t('portalTeam.response.copied'))
  }
  catch { toasts.warning(t('portalTeam.response.copyFailed')) }
}
function downloadAll() {
  for (const f of answer.value.files) Object.assign(document.createElement('a'), { href: href(f.fileId), download: f.name }).click()
}
const busy = ref(false)
async function review() {
  busy.value = true
  try {
    await $fetch<unknown>(`/api/v1/ask-answers/${answer.value.id}/review` as string, { method: 'POST' })
    emit('reviewed')
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <PortalDialog :title="ask.title" :lead="`${answer.sentByName} · ${when(answer.sentAt)}`" @close="emit('close')">
    <p v-if="ask.detail" class="text-sm muted whitespace-pre-line [overflow-wrap:anywhere]">{{ ask.detail }}</p>
    <blockquote v-if="answer.body" class="rounded-field border border-(--edge) bg-base-200 px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{{ answer.body }}</blockquote>
    <ul v-if="answer.files.length" class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <li v-for="f in answer.files" :key="f.documentId" class="min-w-0">
        <a :href="href(f.fileId)" class="flex flex-col gap-1 group">
          <span class="aspect-square rounded-field border border-(--edge) overflow-hidden grid place-items-center bg-base-200">
            <img v-if="viewableAs(f) === 'image'" :src="`${href(f.fileId)}?view=1`" alt="" loading="lazy" class="size-full object-cover">
            <AppIcon v-else name="download" :size="24" />
          </span>
          <span class="text-meta break-all line-clamp-2 group-hover:underline"><span class="sr-only">{{ t('portalTeam.downloadFile') }}: </span>{{ f.name }} · {{ fileSize(f.size) }}</span>
        </a>
      </li>
    </ul>
    <p v-if="answer.reviewedByName" class="text-meta muted">{{ t('portalTeam.response.reviewedBy', { name: answer.reviewedByName }) }}</p>
    <div class="flex flex-wrap justify-end gap-2">
      <button v-if="answer.body" type="button" class="btn btn-sm pointer-coarse:h-11 mr-auto" @click="copy">{{ t('portalTeam.response.copy') }}</button>
      <button v-if="answer.files.length > 1" type="button" class="btn btn-sm pointer-coarse:h-11 mr-auto gap-2" @click="downloadAll"><AppIcon name="download" :size="16" />{{ t('portalTeam.response.downloadAll') }}</button>
      <button v-if="ask.state === 'reviewed'" type="button" class="btn btn-sm pointer-coarse:h-11" @click="emit('close')">{{ t('portalAsks.done') }}</button>
      <button v-else type="button" class="btn btn-sm btn-primary pointer-coarse:h-11 gap-2" :disabled="busy" @click="review"><AppIcon name="check" :size="16" />{{ t('portalTeam.response.markLooked') }}</button>
    </div>
  </PortalDialog>
</template>
