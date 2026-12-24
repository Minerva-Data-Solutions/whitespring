<script setup lang="ts">
// Client thread of a file in the portal: its comments and decisions, and the box to add a comment.
const props = defineProps<{ deliverableId: string, writable: boolean, names: string[] }>()
/** What is typed and not sent; the page keeps it. */
const body = defineModel<string>({ required: true })
const { t } = useI18n()
const toasts = useToasts()
const { data: list, refresh, error } = await usePortalRead(() => `/api/v1/portal/deliverables/${props.deliverableId}/comments`, { default: () => [] })
async function send() {
  try {
    await $fetch<unknown>(`/api/v1/portal/deliverables/${props.deliverableId}/comments` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { body: body.value } })
    body.value = ''
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col flex-1 gap-3">
    <LoadError v-if="error" compact @retry="refresh()" />
    <p v-else-if="!list.length" class="muted">{{ t('portal.review.noComments') }}</p>
    <PortalMessages v-else :items="list" />
    <form v-if="writable" v-submit="send" class="flex flex-col gap-2 mt-auto">
      <div class="flex items-end gap-2">
        <textarea v-model="body" required maxlength="5000" rows="1" class="textarea flex-1 min-w-0 min-h-11" :aria-label="t('portal.review.write')" :placeholder="t('portal.review.write')" />
        <button class="btn pointer-coarse:h-11">{{ t('comments.send') }}</button>
      </div>
      <p class="text-meta muted">{{ t('portal.review.commentHelp') }}</p>
      <PortalWhoSees :names="names" />
    </form>
  </div>
</template>
