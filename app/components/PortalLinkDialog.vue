<script setup lang="ts">
// A fixed link of the project's portal: a new one, or the change to one. It stays a draft until it is published.
import type { LinkDraft } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, link?: LinkDraft }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t } = useI18n()
const toasts = useToasts()

const start = { url: props.link?.url ?? '', title: props.link?.title ?? '' }
const form = reactive({ ...start })
const key = newKey()
const saving = ref(false)
const dirty = computed(() => form.url !== start.url || form.title !== start.title)
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

async function save() {
  saving.value = true
  const body = { title: form.title.trim(), url: form.url.trim() }
  try {
    // Changing a published link answers with the draft that will replace it.
    const saved = props.link
      ? await $fetch<{ id: string }>(`/api/v1/links/${props.link.id}` as string, { method: 'PATCH', body: { ...body, version: props.link.revision } })
      : await $fetch<{ id: string }>(`/api/v1/projects/${props.projectId}/links` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body })
    emit('saved', saved.id)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <PortalDialog :title="t(link ? 'portalTeam.linkForm.editTitle' : 'portalTeam.linkForm.newTitle')" :lead="t('portalTeam.linkForm.lead')" @close="close">
    <form class="flex flex-col gap-3" v-submit="save">
      <label class="form-control"><span class="label">{{ t('portalTeam.versionForm.address') }}</span><input v-model="form.url" type="text" inputmode="url" required maxlength="2000" class="input w-full" :placeholder="t('portalTeam.versionForm.addressPlaceholder')" autocapitalize="off" autofocus></label>
      <label class="form-control"><span class="label">{{ t('portalTeam.linkForm.name') }}</span><input v-model="form.title" required maxlength="120" class="input w-full" :placeholder="t('portalTeam.linkForm.namePlaceholder')"></label>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !dirty">{{ t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
