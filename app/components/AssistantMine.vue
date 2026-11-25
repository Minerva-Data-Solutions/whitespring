<script setup lang="ts">
// El meu compte → Assistent (agent-chat 07, 08): whether it is on, my notice, my usage this month, and my own ChatGPT.
import type { AssistantStatus } from '~/composables/useAssistant'
const { t } = useI18n()
const toasts = useToasts()
const { data: s, refresh } = await useFetch<AssistantStatus>('/api/v1/assistant')
async function accept() {
  try { await $fetch('/api/v1/assistant/notice' as string, { method: 'POST' }); await refresh() }
  catch (e) { toasts.error(e) }
}
const usedText = computed(() => {
  const u = s.value?.usage
  if (!u?.personUsed) return null
  return u.unit === 'cost' ? `${u.personUsed.slice(0, u.personUsed.indexOf('.') + 3)} ${u.currency}` : t('assistantMine.tokens', { n: u.personUsed })
})
</script>

<template>
  <section v-if="s" class="card bg-base-100" aria-labelledby="assistant-mine-title">
    <div class="card-body gap-2">
      <h2 id="assistant-mine-title" class="section-title flex items-center gap-2"><AppIcon name="spark" :size="18" />{{ t('assistant.title') }}</h2>
      <p class="text-sm">{{ s.enabled ? t('assistantMine.on') : t('assistant.off') }}</p>
      <template v-if="s.enabled">
        <p v-if="s.noticeAccepted" class="text-sm muted">{{ t('assistantMine.noticeAccepted') }}</p>
        <div v-else class="flex flex-col gap-2"><p class="text-sm">{{ t('assistant.noticeBody') }}</p><div><button type="button" class="btn btn-sm" @click="accept">{{ t('assistant.accept') }}</button></div></div>
        <p v-if="usedText" class="text-sm">{{ t('assistantMine.used', { used: usedText, month: s.usage.month }) }}</p>
      </template>
    </div>
  </section>
  <AssistantCodex />
</template>
