<script setup lang="ts">
// Admin: who has a calendar connected and its state (never credentials or events); disconnect if needed.
interface Row { userId: string, name: string, provider: 'google' | 'caldav', status: string, lastErrorCode: string | null, lastSyncedAt: string | null }
const { t } = useI18n()
const toasts = useToasts()
const { data: rows, refresh, error } = await useFetch<Row[]>('/api/v1/calendar-connections', { default: () => [] })
const fmt = useFormat()
const when = (iso: string | null) => (iso ? fmt.when(iso) : t('calendar.never'))
async function disconnect(r: Row) {
  try { await $fetch(`/api/v1/calendar-connections/${r.userId}` as string, { method: 'DELETE' }); toasts.success(t('calendar.disconnected')) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="card bg-base-100">
    <div class="card-body gap-2">
      <h2 class="section-title">{{ t('calendar.connections') }}</h2>
      <p class="text-sm muted">{{ t('calendar.connectionsHelp') }}</p>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!rows.length" class="text-sm muted">{{ t('calendar.noConnections') }}</p>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="r in rows" :key="r.userId" class="flex flex-wrap items-center gap-3 text-sm border border-(--edge) rounded-box p-2">
          <span class="font-medium mr-auto">{{ r.name }}</span>
          <span>{{ r.provider === 'google' ? 'Google' : 'CalDAV' }}</span>
          <span>{{ t(`calendar.status.${r.status}`) }}</span>
          <span class="muted">{{ when(r.lastSyncedAt) }}</span>
          <button type="button" class="btn btn-ghost btn-sm" @click="disconnect(r)">{{ t('calendar.disconnect') }}<span class="sr-only">: {{ r.name }}</span></button>
        </li>
      </ul>
    </div>
  </div>
</template>
