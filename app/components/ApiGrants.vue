<script setup lang="ts">
// Assistants connected through OAuth (agents-actius 06): what each may do, last use, disconnect.
interface Grant { id: string, clientId: string, clientName: string, scope: 'read' | 'write', redirectHost: string | null, createdAt: string, lastUsedAt: string | null, revokedAt: string | null }
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const { data: grants, refresh } = await useFetch<Grant[]>('/api/v1/me/oauth-grants', { default: () => [] })
const when = (iso: string | null) => { if (!iso) return '—'; const z = toZoned(iso, tz.value); return `${z.date} ${hhmm(z.minutes)}` }
async function revoke(g: Grant) {
  try { await $fetch(`/api/v1/me/oauth-grants/${g.id}` as string, { method: 'DELETE' }); toasts.success(t('oauth.revoked')) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-2">
      <h2 class="font-semibold">{{ t('oauth.grants') }}</h2>
      <p class="text-sm">{{ t('oauth.grantsHelp') }}</p>
      <p v-if="!grants.length" class="text-sm opacity-70">{{ t('oauth.noGrants') }}</p>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="g in grants" :key="g.id" class="border border-base-300 rounded-box p-3 flex flex-wrap items-center gap-3" :class="{ 'opacity-70': g.revokedAt }">
          <span class="mr-auto">
            <span class="font-medium">{{ g.clientName }}</span>
            <span class="badge badge-sm badge-outline ml-1">{{ g.scope === 'write' ? t('api.scopeWrite') : t('api.scopeRead') }}</span>
            <span v-if="g.revokedAt" class="badge badge-sm ml-1">{{ t('oauth.disconnected') }}</span>
            <span class="block text-xs opacity-70 break-all">{{ g.clientId }} · {{ t('oauth.lastUsed') }}: {{ when(g.lastUsedAt) }}</span>
          </span>
          <button v-if="!g.revokedAt" type="button" class="btn btn-ghost btn-xs" @click="revoke(g)">{{ t('oauth.disconnect') }}<span class="sr-only">: {{ g.clientName }}</span></button>
        </li>
      </ul>
    </div>
  </div>
</template>
