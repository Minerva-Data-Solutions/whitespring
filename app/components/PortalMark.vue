<script setup lang="ts">
// The team's mark inside the portal preview, on top of what the client would see: a draft says so and can be edited, a
// published item can be managed and a part of the page changed. The page around the frame opens the dialog. On the
// client's own portal it draws nothing.
import type { FrameMessage, PreviewMark } from '~/utils/portal-preview'
import type { PortalKind, ProjectPortalView } from '~/utils/portal-team'

const props = defineProps<{ kind: PortalKind | 'file', id?: string, manage?: boolean, section?: 'add' | 'change', name?: string }>()
const { t } = useI18n()
const view = usePreviewView()
const projectId = String(useRoute().params.id)
const { data: portal } = view ? useRead<ProjectPortalView>(`/api/v1/projects/${projectId}/portal`) : { data: ref<ProjectPortalView>() }
// «Com va» and the contact are one per project; what is named by id is that one item.
const draft = computed(() => (view === 'draft' && !props.section
  ? portal.value?.drafts.find(d => d.kind === props.kind && (!props.id || d.id === props.id))
  : undefined))
const press = (action: PreviewMark['action'], id?: string) =>
  window.parent.postMessage({ portalPreview: { action, kind: props.kind, id } } satisfies FrameMessage, location.origin)
</script>

<template>
  <template v-if="view">
    <span v-if="draft" class="team-draft-mark flex flex-wrap items-center gap-2">
      <span class="badge badge-sm badge-neutral">{{ t('portalTeam.preview.draft') }}</span>
      <button type="button" class="btn btn-xs pointer-coarse:h-11" data-nav @click="press('edit', draft.id)">{{ t('common.edit') }}<span v-if="name" class="sr-only">: {{ name }}</span></button>
    </span>
    <button v-else-if="section" type="button" class="btn btn-xs rounded-full gap-1 pointer-coarse:h-11 absolute -top-3 right-4 z-[1] max-sm:static max-sm:self-end" data-nav @click="press('edit')">
      <AppIcon name="edit" :size="12" />{{ t(`portalTeam.preview.${section}`) }}<span v-if="name" class="sr-only">: {{ name }}</span>
    </button>
    <button v-else-if="manage" type="button" class="btn btn-sm btn-square pointer-coarse:size-11" data-nav :aria-label="t('portalTeam.manage.of', { title: name })" @click="press('manage', id)"><AppIcon name="dots" :size="16" /></button>
  </template>
</template>
