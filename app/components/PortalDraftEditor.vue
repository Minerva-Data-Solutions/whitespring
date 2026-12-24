<script setup lang="ts">
// Writes the draft of «Com va» or of a news item. Nothing reaches the client until it is published.
import type { PortalDraft, ProjectPortalView } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, kind: 'info' | 'update', portal: ProjectPortalView, draft?: PortalDraft }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t } = useI18n()
const toasts = useToasts()

const start = { title: props.draft?.title ?? '', text: (props.kind === 'info' ? props.portal.info.objective : props.draft?.text) ?? '' }
const form = reactive({ ...start })
const key = newKey()
const saving = ref(false)
const dirty = computed(() => form.title !== start.title || form.text !== start.text)
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

async function save() {
  saving.value = true
  try {
    let id = props.projectId
    if (props.kind === 'info') {
      await $fetch<unknown>(`/api/v1/projects/${id}/portal` as string, { method: 'PATCH', body: { version: props.portal.version, clientObjective: form.text.trim() || null } })
    }
    else if (props.draft) {
      id = props.draft.id
      await $fetch<unknown>(`/api/v1/updates/${id}` as string, { method: 'PATCH', body: { version: props.draft.revision, title: form.title.trim(), body: form.text } })
    }
    else {
      id = (await $fetch<{ id: string }>(`/api/v1/projects/${props.projectId}/updates` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { title: form.title.trim(), body: form.text } })).id
    }
    emit('saved', id)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <PortalDialog
    :title="kind === 'info' ? t('portalTeam.sayTitle') : t(draft ? 'portalTeam.newsEdit' : 'portalTeam.newsNew')"
    :lead="t(kind === 'info' ? 'portalTeam.sayLead' : 'portalTeam.newsLead')" @close="close"
  >
    <form class="flex flex-col gap-3" v-submit="save">
      <template v-if="kind === 'info'">
        <label class="form-control">
          <span class="sr-only">{{ t('portalTeam.sayTitle') }}</span>
          <textarea v-model="form.text" rows="3" maxlength="2000" class="textarea w-full" :placeholder="t('portalTeam.sayPlaceholder')" aria-describedby="portal-say-hint" autofocus />
        </label>
        <p id="portal-say-hint" class="text-meta muted">{{ t('portalTeam.sayHint', { n: form.text.length }) }}</p>
      </template>
      <template v-else>
        <label class="form-control"><span class="label">{{ t('portalTeam.newsTitle') }}</span><input v-model="form.title" required maxlength="200" class="input w-full" :placeholder="t('portalTeam.newsTitlePlaceholder')" autofocus></label>
        <label class="form-control"><span class="label">{{ t('portalTeam.newsBody') }}</span><textarea v-model="form.text" required rows="6" maxlength="20000" class="textarea w-full" aria-describedby="portal-news-help" /></label>
        <p id="portal-news-help" class="text-meta muted">{{ t('updates.markdown') }}</p>
      </template>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !dirty">{{ t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
