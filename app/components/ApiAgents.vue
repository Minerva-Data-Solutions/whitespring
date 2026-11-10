<script setup lang="ts">
// Admin: create, rename, (de)activate agents, set their sensitive flags and manage their tokens.
interface Agent { id: string, name: string, banned: boolean | null, canViewFinance: boolean, canPublish: boolean, canEditOthersTime: boolean, ownerId: string | null }

const { t } = useI18n()
const toasts = useToasts()
const { data: agents, refresh } = await useFetch<Agent[]>('/api/v1/agents', { default: () => [] })
// People who can be told about an agent's proposals (agents-actius 01).
const { data: people } = await useFetch<{ id: string, name: string, kind: string, active: boolean }[]>('/api/v1/users', { default: () => [] })
const form = reactive({ name: '', scope: 'write' as 'read' | 'write', expiresInDays: 'never' })
const secret = ref('')
const open = ref<string | null>(null)

async function create() {
  try {
    const res = await $fetch<{ token: string | null }>('/api/v1/agents', {
      method: 'POST',
      headers: { 'Idempotency-Key': newKey() },
      body: { name: form.name, scope: form.scope, expiresInDays: form.expiresInDays === 'never' ? null : Number(form.expiresInDays) },
    })
    secret.value = res.token ?? ''
    form.name = ''
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function patch(id: string, body: Record<string, unknown>) {
  try { await $fetch(`/api/v1/agents/${id}` as string, { method: 'PATCH', body }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[api-agents] clipboard failed', e) }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <form class="flex flex-wrap gap-2 items-end" @submit.prevent="create">
      <label class="form-control"><span class="label text-sm">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="100" class="input input-sm" :placeholder="t('api.agentNameHint')"></label>
      <label class="form-control"><span class="label text-sm">{{ t('api.scope') }}</span>
        <select v-model="form.scope" class="select select-sm"><option value="read">{{ t('api.scopeRead') }}</option><option value="write">{{ t('api.scopeWrite') }}</option></select>
      </label>
      <label class="form-control"><span class="label text-sm">{{ t('api.expiry') }}</span>
        <select v-model="form.expiresInDays" class="select select-sm">
          <option value="30">{{ t('api.days', { n: 30 }) }}</option>
          <option value="90">{{ t('api.days', { n: 90 }) }}</option>
          <option value="365">{{ t('api.days', { n: 365 }) }}</option>
          <option value="never">{{ t('api.never') }}</option>
        </select>
      </label>
      <button class="btn btn-primary btn-sm">{{ t('api.newAgent') }}</button>
    </form>
    <div v-if="secret" role="alert" class="alert alert-warning block">
      <span class="text-sm">{{ t('api.secretOnce') }}</span>
      <div class="flex gap-2 w-full mt-2"><input :value="secret" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('api.token')"><button type="button" class="btn btn-sm" @click="copy(secret)">{{ t('common.copy') }}</button></div>
    </div>
    <p v-if="!agents.length" class="text-sm opacity-70">{{ t('api.noAgents') }}</p>
    <ul v-else class="flex flex-col gap-2">
      <li v-for="a in agents" :key="a.id" class="border border-base-300 rounded-box p-3" :class="{ 'opacity-70': a.banned }">
        <div class="flex flex-wrap items-center gap-3">
          <span class="font-medium mr-auto">{{ a.name }} <span class="badge badge-sm badge-outline">{{ t('api.agent') }}</span> <span v-if="a.banned" class="badge badge-sm">{{ t('settings.deactivated') }}</span></span>
          <label class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="a.canViewFinance" @change="patch(a.id, { canViewFinance: ($event.target as HTMLInputElement).checked })">{{ t('settings.finance') }}</label>
          <label class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="a.canPublish" @change="patch(a.id, { canPublish: ($event.target as HTMLInputElement).checked })">{{ t('settings.publish') }}</label>
          <label class="flex items-center gap-1 text-sm"><input type="checkbox" class="checkbox checkbox-sm" :checked="a.canEditOthersTime" @change="patch(a.id, { canEditOthersTime: ($event.target as HTMLInputElement).checked })">{{ t('settings.editTime') }}</label>
          <label class="flex items-center gap-1 text-sm">{{ t('api.agentOwner') }}
            <select class="select select-xs w-auto" :value="a.ownerId ?? ''" @change="patch(a.id, { ownerId: ($event.target as HTMLSelectElement).value || null })">
              <option value="">{{ t('api.agentOwnerAdmins') }}</option>
              <option v-for="u in people.filter(x => x.kind === 'person')" :key="u.id" :value="u.id">{{ u.name }}</option>
            </select>
          </label>
          <button class="btn btn-ghost btn-xs" :aria-expanded="open === a.id" @click="open = open === a.id ? null : a.id">{{ t('api.tokens') }}</button>
          <button class="btn btn-ghost btn-xs" @click="patch(a.id, { active: !!a.banned })">{{ a.banned ? t('settings.reactivate') : t('settings.deactivate') }}</button>
        </div>
        <div v-if="open === a.id" class="mt-3">
          <ApiTokens :base="`/api/v1/users/${a.id}/tokens`" allow-no-expiry :can-create="!a.banned" />
        </div>
      </li>
    </ul>
  </div>
</template>
