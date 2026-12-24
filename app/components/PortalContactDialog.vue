<script setup lang="ts">
// Who the client is told looks after the project: one active person of the team who sees it, or nobody.
import type { ProjectPortalView } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, portal: ProjectPortalView }>()
const emit = defineEmits<{ close: [], saved: [id: string | undefined] }>()
const { t } = useI18n()
const toasts = useToasts()

// A chosen person who stopped being valid is not offered: the list starts on nobody, ready to save.
const current = props.portal.contact.draft
const chosen = ref(current?.valid ? current.id : '')
const changed = computed(() => chosen.value !== (current?.id ?? ''))
const saving = ref(false)
const discard = useDiscard()
async function close() { if (await discard(chosen.value !== (current?.valid ? current.id : ''))) emit('close') }

async function save() {
  saving.value = true
  try {
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal` as string, { method: 'PATCH', body: { version: props.portal.version, contactId: chosen.value || null } })
    // Going back to the published person leaves no draft behind.
    emit('saved', chosen.value === (props.portal.contact.published?.id ?? '') ? undefined : props.projectId)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
const choices = computed(() => [...props.portal.contactChoices, { id: '', name: null }])
</script>

<template>
  <PortalDialog :title="t('portalTeam.contactForm.title')" :lead="t('portalTeam.contactForm.lead')" @close="close">
    <form class="flex flex-col gap-3" v-submit="save">
      <fieldset class="flex flex-col gap-1">
        <legend class="sr-only">{{ t('portalTeam.contactForm.title') }}</legend>
        <label v-for="c in choices" :key="c.id" class="flex items-center gap-3 rounded-field border border-transparent px-2 py-2 min-h-11 cursor-pointer" :class="{ 'pick-on': chosen === c.id }">
          <input v-model="chosen" type="radio" name="portal-contact" class="radio radio-sm" :value="c.id">
          <AvatarDot :name="c.name" size="md" />
          <span class="text-sm font-semibold [overflow-wrap:anywhere]">{{ c.name ?? t('portalTeam.noContact') }}</span>
        </label>
      </fieldset>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !changed">{{ t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
