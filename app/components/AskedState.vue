<script setup lang="ts">
// Next to a control that saves on the spot (useAsked): «saving…» while the request is on its way, «saved» for a moment
// once the server has accepted it. For the eye only — the page's status region says the same to a screen reader.
defineProps<{ busy: boolean, saved: boolean }>()
const { t } = useI18n()
</script>

<template>
  <span v-if="busy || saved" class="text-meta muted font-normal inline-flex items-center gap-1.5 whitespace-nowrap" aria-hidden="true" data-asked-state>
    <template v-if="busy"><span class="loading loading-spinner loading-xs" />{{ t('common.saving') }}</template>
    <template v-else><AppIcon name="check" :size="14" class="saved-tick" />{{ t('common.saved') }}</template>
  </span>
</template>
