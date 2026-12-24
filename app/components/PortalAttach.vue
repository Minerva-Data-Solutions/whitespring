<script setup lang="ts">
// The button that picks files to send, and what is picked and not sent yet (with `v-model`).
import { MAX_UPLOAD_BYTES, UPLOAD_ACCEPT } from '~/utils/portal-talks'

const files = defineModel<File[]>({ required: true })
/** Without a label the button is the clip alone (a composer). */
defineProps<{ label?: string }>()
const { t } = useI18n()
const toasts = useToasts()
const picker = ref<HTMLInputElement>()
const hasPhotos = computed(() => files.value.some(f => f.type.startsWith('image/')))
function pick(event: Event) {
  const input = event.target as HTMLInputElement
  for (const file of input.files ?? []) {
    if (file.size > MAX_UPLOAD_BYTES) toasts.warning(t('portalAsks.tooLarge', { name: file.name }))
    else files.value = [...files.value, file]
  }
  input.value = ''
}
</script>

<template>
  <div class="contents">
    <ul v-if="files.length" class="rows order-first w-full">
      <li v-for="(f, i) in files" :key="i" class="flex items-center gap-3 text-sm">
        <AppIcon name="clip" :size="16" class="shrink-0" />
        <span class="min-w-0 flex-1 break-all font-semibold">{{ f.name }}</span>
        <span class="text-meta muted shrink-0">{{ fileSize(f.size) }}</span>
        <button type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11" :aria-label="`${t('portalAsks.remove')}: ${f.name}`" @click="files = files.filter(x => x !== f)"><AppIcon name="close" :size="14" /></button>
      </li>
    </ul>
    <p v-if="hasPhotos" role="note" class="order-first w-full text-meta muted">{{ t('portalDocs.exifWarning') }}</p>
    <button type="button" class="btn btn-ghost gap-2 pointer-coarse:h-11" :class="label ? '' : 'btn-square pointer-coarse:w-11'" :aria-label="label ? undefined : t('portalDocs.attach')" @click="picker?.click()">
      <AppIcon name="clip" :size="18" />{{ label }}
    </button>
    <input ref="picker" type="file" multiple class="hidden" :accept="UPLOAD_ACCEPT" :aria-label="t('portalDocs.attach')" @change="pick">
  </div>
</template>
