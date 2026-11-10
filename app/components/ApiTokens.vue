<script setup lang="ts">
// Token list + create form. `base` is `/api/v1/me/tokens` (own tokens) or `/api/v1/users/:id/tokens` (admin, agents).
interface ApiToken { id: string, name: string, prefix: string, scope: 'read' | 'write', expiresAt: string | null, lastUsedAt: string | null, revokedAt: string | null, createdAt: string }

const props = withDefaults(defineProps<{ base: string, allowNoExpiry?: boolean, canCreate?: boolean, label?: string }>(), { canCreate: true })
const { t } = useI18n()
const toasts = useToasts()

const { data: tokens, refresh } = await useFetch<ApiToken[]>(() => props.base, { default: () => [] })
const form = reactive({ name: '', scope: 'read' as 'read' | 'write', expiresInDays: '90' })
const secret = ref('')

async function create() {
  try {
    const res = await $fetch<{ token: string }>(props.base as string, {
      method: 'POST',
      body: { name: form.name, scope: form.scope, expiresInDays: form.expiresInDays === 'never' ? null : Number(form.expiresInDays) },
    })
    secret.value = res.token
    form.name = ''
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function revoke(id: string) {
  try { await $fetch(`${props.base}/${id}` as string, { method: 'DELETE' }); await refresh() }
  catch (e) { toasts.error(e) }
}
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[api-tokens] clipboard failed', e) }
}
const day = (v: string | null) => (v ? String(v).slice(0, 10) : '—')
const state = (k: ApiToken) => (k.revokedAt ? t('api.revoked') : k.expiresAt && new Date(k.expiresAt) < new Date() ? t('api.expired') : t('api.live'))
</script>

<template>
  <div class="flex flex-col gap-2">
    <form v-if="canCreate" class="flex flex-wrap gap-2 items-end" @submit.prevent="create">
      <label class="form-control"><span class="label text-sm">{{ t('api.tokenName') }}</span><input v-model="form.name" required maxlength="100" class="input input-sm" :placeholder="t('api.tokenNameHint')"></label>
      <label class="form-control"><span class="label text-sm">{{ t('api.scope') }}</span>
        <select v-model="form.scope" class="select select-sm"><option value="read">{{ t('api.scopeRead') }}</option><option value="write">{{ t('api.scopeWrite') }}</option></select>
      </label>
      <label class="form-control"><span class="label text-sm">{{ t('api.expiry') }}</span>
        <select v-model="form.expiresInDays" class="select select-sm">
          <option value="30">{{ t('api.days', { n: 30 }) }}</option>
          <option value="90">{{ t('api.days', { n: 90 }) }}</option>
          <option value="365">{{ t('api.days', { n: 365 }) }}</option>
          <option v-if="allowNoExpiry" value="never">{{ t('api.never') }}</option>
        </select>
      </label>
      <button class="btn btn-primary btn-sm">{{ label ?? t('api.newToken') }}</button>
    </form>
    <div v-if="secret" role="alert" class="alert alert-warning block">
      <span class="text-sm">{{ t('api.secretOnce') }}</span>
      <div class="flex gap-2 w-full mt-2"><input :value="secret" readonly class="input input-sm flex-1 font-mono text-base-content" :aria-label="t('api.token')"><button type="button" class="btn btn-sm" @click="copy(secret)">{{ t('common.copy') }}</button></div>
    </div>
    <p v-if="!tokens.length" class="text-sm opacity-70">{{ t('api.noTokens') }}</p>
    <div v-else class="overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('api.tokenName') }}</th><th>{{ t('api.scope') }}</th><th>{{ t('settings.expires') }}</th><th>{{ t('api.lastUsed') }}</th><th>{{ t('common.status') }}</th><th /></tr></thead>
        <tbody>
          <tr v-for="k in tokens" :key="k.id" :class="{ 'opacity-70': k.revokedAt }">
            <td><div class="font-medium">{{ k.name }}</div><code class="text-xs opacity-70">{{ k.prefix }}…</code></td>
            <td>{{ k.scope === 'write' ? t('api.scopeWrite') : t('api.scopeRead') }}</td>
            <td>{{ k.expiresAt ? day(k.expiresAt) : t('api.never') }}</td>
            <td>{{ day(k.lastUsedAt) }}</td>
            <td>{{ state(k) }}</td>
            <td><button v-if="!k.revokedAt" class="btn btn-ghost btn-xs" :aria-label="`${t('settings.revoke')}: ${k.name}`" @click="revoke(k.id)">{{ t('settings.revoke') }}</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
