<script setup lang="ts">
// Admin: the agents of the installation, active first, and the form that creates one with its first token.
import type { Agent } from './AgentCard.vue'

const { t } = useI18n()
const toasts = useToasts()
const [{ data: agents, refresh, error }, { data: people }] = await Promise.all([
  useRead<Agent[]>('/api/v1/agents', { default: () => [] }),
  // People who can be told about an agent's proposals (agents-actius 01).
  useRead<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] }),
])
const sorted = computed(() => [...agents.value].sort((a, b) => Number(!!a.banned) - Number(!!b.banned)))

const form = reactive({ name: '', scope: 'write' as 'read' | 'write', expiresInDays: 'never' })
const creating = ref(false)
const nameField = ref<HTMLInputElement>()
const secret = ref<{ agent: string, token: string } | null>(null)
async function openForm() {
  creating.value = true
  secret.value = null
  await nextTick()
  nameField.value?.focus()
}
async function create() {
  try {
    const res = await $fetch<{ token: string | null }>('/api/v1/agents', {
      method: 'POST',
      headers: { 'Idempotency-Key': newKey() },
      body: { name: form.name, scope: form.scope, expiresInDays: form.expiresInDays === 'never' ? null : Number(form.expiresInDays) },
    })
    secret.value = res.token ? { agent: form.name, token: res.token } : null
    form.name = ''
    creating.value = false
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[api-agents] clipboard failed', e) }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="text-sm muted flex-1 min-w-60 max-w-prose">{{ t('api.agentsHelp') }}</p>
      <button v-if="!creating" type="button" class="btn btn-primary btn-sm" @click="openForm"><AppIcon name="plus" :size="16" />{{ t('api.newAgent') }}</button>
    </div>
    <form v-if="creating" class="unfold rounded-box border border-(--edge) p-4 flex flex-col gap-4" aria-labelledby="new-agent-title" v-submit="create" @keydown.esc="creating = false">
      <h3 id="new-agent-title" class="font-semibold">{{ t('api.newAgent') }}</h3>
      <div class="flex flex-wrap gap-3 items-end">
        <label class="form-control"><span class="label">{{ t('common.name') }}</span><input ref="nameField" v-model="form.name" required maxlength="100" class="input input-sm" :placeholder="t('api.agentNameHint')"></label>
        <label class="form-control"><span class="label">{{ t('api.firstTokenScope') }}</span>
          <select v-model="form.scope" class="select select-sm"><option value="write">{{ t('api.scopeWrite') }}</option><option value="read">{{ t('api.scopeRead') }}</option></select>
        </label>
        <label class="form-control"><span class="label">{{ t('api.firstTokenExpiry') }}</span>
          <select v-model="form.expiresInDays" class="select select-sm">
            <option v-for="n in [30, 90, 365]" :key="n" :value="String(n)">{{ t('api.days', { n }) }}</option>
            <option value="never">{{ t('api.never') }}</option>
          </select>
        </label>
      </div>
      <p class="text-meta muted">{{ t('api.newAgentHelp') }}</p>
      <div class="flex gap-2">
        <button class="btn btn-primary btn-sm">{{ t('api.createAgent') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" @click="creating = false">{{ t('common.cancel') }}</button>
      </div>
    </form>
    <div v-if="secret" role="alert" class="alert alert-warning block">
      <span class="text-sm"><strong>{{ secret.agent }}</strong> · {{ t('api.secretOnce') }}</span>
      <div class="flex gap-2 w-full mt-2"><input :value="secret.token" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('api.token')"><button type="button" class="btn btn-sm" @click="copy(secret.token)">{{ t('common.copy') }}</button></div>
    </div>
    <LoadError v-if="error" compact @retry="refresh()" />
    <p v-else-if="!agents.length" class="text-sm muted">{{ t('api.noAgents') }}</p>
    <ul v-else class="flex flex-col gap-3">
      <AgentCard v-for="a in sorted" :key="a.id" :agent="a" :people="people.filter(p => p.kind === 'person')" :reload="refresh" />
    </ul>
  </div>
</template>
