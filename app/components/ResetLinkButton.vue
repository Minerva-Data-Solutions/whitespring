<script setup lang="ts">
// Generates a one-hour, one-use password reset link for someone and shows it once to share by a safe channel.
const props = defineProps<{ userId: string, name: string }>()
const { t } = useI18n()
const toasts = useToasts()
const url = ref('')
async function generate() {
  try { url.value = (await $fetch<{ url: string }>(`/api/v1/users/${props.userId}/password-reset-link` as string, { method: 'POST' })).url }
  catch (e) { toasts.error(e) }
}
async function copy() {
  try { await navigator.clipboard.writeText(url.value); toasts.success(t('common.copied')) }
  catch (e) { console.error('[reset-link] clipboard failed', e) }
}
</script>

<template>
  <span class="inline-flex flex-col gap-1">
    <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('reset.link')}: ${name}`" @click="generate">{{ t('reset.link') }}</button>
    <span v-if="url" class="flex gap-1 items-center">
      <input :value="url" readonly class="input input-sm w-56 font-mono" :aria-label="t('reset.link')">
      <button type="button" class="btn btn-sm" @click="copy">{{ t('common.copy') }}</button>
    </span>
  </span>
</template>
