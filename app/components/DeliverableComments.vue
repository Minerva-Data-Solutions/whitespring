<script setup lang="ts">
// Internal view of a deliverable's comments: the team thread and the client thread, never mixed. Writing to the
// client thread needs the publish permission (it is shown in the portal).
interface Comment { id: string, audience: 'internal' | 'client', body: string, createdAt: string, authorName: string, fromClient: boolean }

const props = defineProps<{ deliverableId: string, canPublish: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const audience = ref<'internal' | 'client'>('internal')
const { data: all, refresh } = await useFetch<Comment[]>(() => `/api/v1/deliverables/${props.deliverableId}/comments`, { default: () => [] })
const tz = useTz()
const when = (iso: string) => { const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
const shown = computed(() => all.value.filter(c => c.audience === audience.value))
const body = ref('')

async function send() {
  try {
    await $fetch<unknown>(`/api/v1/deliverables/${props.deliverableId}/comments` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { audience: audience.value, body: body.value } })
    body.value = ''
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-2 border-t border-base-300 pt-3">
    <div role="tablist" class="tabs tabs-border tabs-sm" @keydown="tabKeydown($event, ['internal', 'client'] as const, audience, a => (audience = a))">
      <button v-for="a in (['internal', 'client'] as const)" :key="a" role="tab" class="tab" :class="{ 'tab-active': audience === a }" :aria-selected="audience === a" :tabindex="audience === a ? 0 : -1" @click="audience = a">
        {{ t(`comments.${a}`) }} ({{ all.filter(c => c.audience === a).length }})
      </button>
    </div>
    <p class="text-xs opacity-70">{{ t(`comments.${audience}Help`) }}</p>
    <ul class="flex flex-col gap-2">
      <li v-for="c in shown" :key="c.id" class="text-sm">
        <span class="font-medium">{{ c.authorName }}</span>
        <span v-if="c.fromClient" class="badge badge-xs badge-outline ml-1">{{ t('comments.client') }}</span>
        <span class="text-xs opacity-70 ml-1">{{ when(c.createdAt) }}</span>
        <p class="whitespace-pre-line">{{ c.body }}</p>
      </li>
      <li v-if="!shown.length" class="text-sm opacity-70">{{ t('comments.empty') }}</li>
    </ul>
    <form v-if="audience === 'internal' || canPublish" class="flex gap-2" @submit.prevent="send">
      <textarea v-model="body" required maxlength="5000" rows="1" class="textarea textarea-sm flex-1" :aria-label="t('comments.write')" :placeholder="t('comments.write')" />
      <button class="btn btn-sm self-end">{{ t('comments.send') }}</button>
    </form>
  </div>
</template>
