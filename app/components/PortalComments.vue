<script setup lang="ts">
// Client thread of a deliverable in the portal. Bodies arrive as server-rendered, sanitised HTML.
const props = defineProps<{ deliverableId: string, writable: boolean }>()
/** What is typed and not sent; the page keeps it. */
const body = defineModel<string>({ required: true })
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { data: list, refresh } = await useRead(() => `/api/v1/portal/deliverables/${props.deliverableId}/comments`, { default: () => [] })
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
  <div class="flex flex-col gap-3">
    <p v-if="!list.length" class="muted">{{ t('portal.review.noComments') }}</p>
    <ul v-else class="flex flex-col gap-3">
      <li v-for="c in list" :key="c.id" class="flex items-end gap-2" :class="{ 'flex-row-reverse': !c.fromTeam }">
        <AvatarDot :name="c.authorName" />
        <div class="min-w-0 max-w-[85%] rounded-box border border-(--edge) px-3 py-2" :class="c.fromTeam ? 'bg-base-100' : 'bg-(--tone-sky)'">
          <!-- Rendered and sanitised on the server (services/markdown.ts). -->
          <div class="break-words [&_a]:link" v-html="c.bodyHtml" />
          <p class="text-meta muted">{{ c.authorName }} · {{ day(c.createdAt) }}</p>
        </div>
      </li>
    </ul>
    <form v-if="writable" v-submit="send" class="flex flex-col gap-1">
      <div class="flex items-end gap-2">
        <textarea v-model="body" required maxlength="5000" rows="1" class="textarea flex-1 min-w-0 min-h-11" :aria-label="t('portal.review.write')" :placeholder="t('portal.review.write')" />
        <button class="btn">{{ t('comments.send') }}</button>
      </div>
      <p class="text-meta muted">{{ t('portal.review.commentHelp') }}</p>
    </form>
  </div>
</template>
