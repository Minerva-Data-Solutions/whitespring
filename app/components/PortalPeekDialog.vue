<script setup lang="ts">
// «Mira» (client-portal OR-2): what one version is, before or after publishing it. An image is shown whole (the dialog
// scrolls), a website with its full address.
import type { VersionFile } from '~/utils/portal-team'
import { viewableAs } from '#shared/utils/viewable'

const props = defineProps<{ title: string, url: string | null, file: VersionFile | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const view = computed(() => (props.file ? viewableAs(props.file) : null))
</script>

<template>
  <PortalDialog :title="title" wide @close="emit('close')">
    <img v-if="view === 'image'" :src="`/api/v1/files/${file!.id}?view=1`" :alt="title" class="w-full h-auto rounded-box border border-(--edge)">
    <p v-else-if="url" class="font-mono text-sm break-all">{{ url }}</p>
    <p v-else-if="file" class="text-sm break-all">{{ file.name }} · {{ fileSize(file.size) }}</p>
    <div class="flex flex-wrap justify-end gap-2">
      <a v-if="url" :href="url" target="_blank" rel="noopener noreferrer" class="btn btn-sm pointer-coarse:h-11 gap-2">{{ t('portalTeam.openSite') }}<AppIcon name="external" :size="16" /></a>
      <a v-if="view === 'pdf'" :href="`/api/v1/files/${file!.id}?view=1`" target="_blank" rel="noopener" class="btn btn-sm pointer-coarse:h-11 gap-2">{{ t('portalTeam.openPdf') }}<AppIcon name="external" :size="16" /></a>
      <a v-if="file" :href="`/api/v1/files/${file.id}`" download class="btn btn-sm pointer-coarse:h-11 gap-2"><AppIcon name="download" :size="16" />{{ t('portalTeam.downloadFile') }}</a>
    </div>
  </PortalDialog>
</template>
