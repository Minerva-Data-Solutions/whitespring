<script setup lang="ts">
// An invitation that no mail carried: its one-time link, to hand over by a safe channel.
const props = defineProps<{ link: string }>()
const { t } = useI18n()
const toasts = useToasts()
async function copy() {
  try { await navigator.clipboard.writeText(props.link); toasts.success(t('common.copied')) }
  catch (e) { console.error('[portal-access] clipboard failed', e) }
}
</script>

<template>
  <div role="status" class="rounded-field border border-(--edge) bg-base-200 p-3 flex flex-col gap-2">
    <p class="text-sm">{{ t('portalAccess.linkHelp') }}</p>
    <div class="flex gap-2">
      <input :value="link" readonly class="input input-sm flex-1 min-w-0 font-mono pointer-coarse:h-11" :aria-label="t('settings.inviteLink')">
      <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="copy">{{ t('common.copy') }}</button>
    </div>
  </div>
</template>
