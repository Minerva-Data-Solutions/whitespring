<script setup lang="ts">
// Client thread of a deliverable in the portal. Bodies arrive as server-rendered, sanitised HTML.
const props = defineProps<{ deliverableId: string, readOnly?: boolean }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { data: list, refresh } = await useFetch(() => `/api/v1/portal/deliverables/${props.deliverableId}/comments`, { default: () => [] })
const body = ref('')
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
  <div class="flex flex-col gap-2 mt-2">
    <ul class="flex flex-col gap-2">
      <li v-for="c in list" :key="c.id" class="text-sm">
        <span class="font-medium">{{ c.authorName }}</span>
        <span v-if="c.fromTeam" class="badge badge-xs badge-primary ml-1">{{ t('comments.team') }}</span>
        <span class="text-meta muted ml-1">{{ day(c.createdAt) }}</span>
        <!-- Rendered and sanitised on the server (services/markdown.ts). -->
        <div class="[&_a]:link" v-html="c.bodyHtml" />
      </li>
    </ul>
    <form v-if="!readOnly" class="flex gap-2" @submit.prevent="send">
      <textarea v-model="body" required maxlength="5000" rows="1" class="textarea textarea-sm flex-1" :aria-label="t('comments.write')" :placeholder="t('comments.write')" />
      <button class="btn btn-sm self-end">{{ t('comments.send') }}</button>
    </form>
  </div>
</template>
