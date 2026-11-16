<script setup lang="ts">
// A detail page whose main request failed. «Not found» only when the server said so (404, or 403: no access);
// anything else is a failed load, with a retry — never passed off as «it does not exist».
const props = defineProps<{ error: { statusCode?: number } | null | undefined, back?: { to: string, label: string } }>()
defineEmits<{ retry: [] }>()
const { t } = useI18n()
const missing = computed(() => props.error?.statusCode === 404 || props.error?.statusCode === 403)
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink v-if="back" :to="back.to" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ back.label }}</NuxtLink>
    <div v-if="missing" role="alert" class="alert">{{ t('errors.not_found') }}</div>
    <div v-else class="card bg-base-100"><LoadError @retry="$emit('retry')" /></div>
  </div>
</template>
