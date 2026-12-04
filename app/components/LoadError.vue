<script setup lang="ts">
// Something could not be loaded: say so (never «there is nothing», never 0) and offer to try again.
// `compact` is one line, for a single card or figure inside a page that otherwise loaded. `title` (the full one) and
// `text` replace the general wording when the page knows better what failed.
defineProps<{ compact?: boolean, title?: string, text?: string }>()
defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div v-if="compact" role="alert" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <AppIcon name="warn" :size="16" /><span class="flex-1 min-w-32">{{ text ?? t('common.loadFailed') }}</span>
    <button type="button" class="btn btn-sm" @click="$emit('retry')">{{ t('common.retry') }}</button>
  </div>
  <div v-else role="alert" class="flex flex-col items-center text-center gap-2 px-6 py-10">
    <span class="grid place-items-center size-11 rounded-full border border-base-300 bg-[var(--tone-rose)]"><AppIcon name="warn" :size="20" /></span>
    <p class="font-bold">{{ title ?? t('common.loadFailed') }}</p>
    <p class="muted text-sm max-w-md">{{ text ?? t('common.loadFailedText') }}</p>
    <button type="button" class="btn btn-sm mt-2" @click="$emit('retry')">{{ t('common.retry') }}</button>
  </div>
</template>
