<script setup lang="ts">
// Which of the project's milestones the client will see on the path. Nothing changes for them until it is published.
const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ close: [], saved: [id: string | undefined] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()

interface Milestone { id: string, title: string, dueDate: string | null, sharedWithClient: boolean, shareDraft: boolean | null }
const { data: project, error, refresh } = useRead<{ milestones: Milestone[] }>(() => `/api/v1/projects/${props.projectId}`, { lazy: true })
const milestones = computed(() => project.value?.milestones ?? [])
/** What has been ticked here, over what is prepared or already published. */
const ticked = reactive(new Map<string, boolean>())
const stored = (m: Milestone) => m.shareDraft ?? m.sharedWithClient
const shown = (m: Milestone) => ticked.get(m.id) ?? stored(m)
const changes = computed(() => milestones.value.filter(m => shown(m) !== stored(m)))

const saving = ref(false)
useUnsavedForm(() => changes.value.length > 0)
const discard = useDiscard()
async function close() { if (await discard(changes.value.length > 0)) emit('close') }

async function save() {
  saving.value = true
  // Only a change the client does not see yet leaves a draft to open again in the review.
  const draft = changes.value.find(m => shown(m) !== m.sharedWithClient)?.id
  try {
    for (const m of changes.value) await $fetch<unknown>(`/api/v1/projects/${props.projectId}/milestones/${m.id}/share-draft` as string, { method: 'PUT', body: { shared: shown(m) } })
    emit('saved', draft)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <PortalDialog :title="t('portalTeam.milestonesForm.title')" :lead="t('portalTeam.milestonesForm.lead')" @close="close">
    <LoadError v-if="error" @retry="refresh()" />
    <p v-else-if="project && !milestones.length" class="text-sm muted">{{ t('portalTeam.milestonesForm.none') }}</p>
    <form class="flex flex-col gap-3" v-submit="save">
      <ul v-if="milestones.length" class="flex flex-col divide-y divide-[var(--line)] border-y border-[var(--line)]">
        <li v-for="m in milestones" :key="m.id">
          <label class="flex items-center gap-3 py-2 min-h-11 cursor-pointer">
            <input type="checkbox" class="checkbox checkbox-sm" :checked="shown(m)" @change="ticked.set(m.id, ($event.target as HTMLInputElement).checked)">
            <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <span class="block text-sm font-semibold">{{ m.title }}</span>
              <span class="block text-meta muted">
                <template v-if="m.sharedWithClient">{{ t('portalTeam.milestonesForm.seen') }}</template>
                <template v-if="m.sharedWithClient && m.dueDate"> · </template>
                <template v-if="m.dueDate">{{ day(m.dueDate) }}</template>
              </span>
            </span>
          </label>
        </li>
      </ul>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !changes.length">{{ t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
