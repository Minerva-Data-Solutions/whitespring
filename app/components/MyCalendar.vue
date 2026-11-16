<script setup lang="ts">
// My calendar (calendari-real 04): connect Google Calendar or iCloud/CalDAV, see the state, choose calendars, disconnect.
interface Conn {
  provider: 'google' | 'caldav', serverUrl: string | null, username: string | null, calendarId: string | null, calendarReady: boolean
  calendars: { url: string, name: string }[], busyCalendars: string[] | null, status: 'ok' | 'syncing' | 'reauth' | 'error', lastErrorCode: string | null, lastSyncedAt: string | null, createdAt: string
}
const { t, te } = useI18n()
const toasts = useToasts()
const route = useRoute()
interface Mine { available: { google: boolean, caldav: boolean }, connection: Conn | null }
const { data, refresh, error } = await useFetch<Mine>('/api/v1/me/calendar')
const conn = computed(() => data.value?.connection ?? null)
const fmt = useFormat()
const when = (iso: string | null) => (iso ? fmt.when(iso) : t('calendar.never'))
const busy = ref(false)

// Outcome of the Google round trip (/calendar/google/callback → ?calendar=<code>).
onMounted(() => {
  const outcome = route.query.calendar
  if (outcome === 'connected') toasts.success(t('calendar.connected'))
  else if (typeof outcome === 'string') toasts.error(te(`errors.${outcome}`) ? t(`errors.${outcome}`) : t('errors.calendar_provider_error'))
})

async function connectGoogle() {
  busy.value = true
  try { window.location.assign((await $fetch<{ url: string }>('/api/v1/me/calendar/google/start' as string, { method: 'POST' })).url) }
  catch (e) { toasts.error(e); busy.value = false }
}
const caldavOpen = ref(false)
const caldav = reactive({ serverUrl: '', username: '', appPassword: '' })
async function connectCaldav() {
  busy.value = true
  try {
    data.value = await $fetch<Mine>('/api/v1/me/calendar/caldav' as string, { method: 'POST', body: { serverUrl: caldav.serverUrl.trim() || null, username: caldav.username, appPassword: caldav.appPassword } })
    Object.assign(caldav, { appPassword: '' })
    caldavOpen.value = false
    toasts.success(t('calendar.connected'))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
// One change at a time per control, shown as asked while it is on its way (useAsked).
const { ask, shown, busy: asking, busyUnder: askingUnder, saved: lastSaved, anyBusy: anyAsking } = useAsked()
async function setTargets(body: { calendarId?: string, busyCalendars?: string[] | null }) {
  try { data.value = await $fetch<Mine>('/api/v1/me/calendar/targets' as string, { method: 'PUT', body }); return true }
  catch (e) { toasts.error(e); return false }
}
const busySet = computed(() => new Set(conn.value?.busyCalendars ?? (conn.value?.calendars ?? []).filter(c => c.url !== conn.value?.calendarId).map(c => c.url)))
// Changes to the calendars go one after the other (the API takes the whole list of busy ones, and every answer is the
// whole connection): each is built on what the server answered to the one before, so two boxes ticked in a row never
// undo each other and an older answer never lands on top of a newer one.
let queue: Promise<boolean> = Promise.resolve(true)
const inTurn = (body: () => Parameters<typeof setTargets>[0]) => (queue = queue.then(() => setTargets(body())))
function toggleBusy(url: string, on: boolean) {
  return inTurn(() => {
    const next = new Set(busySet.value)
    if (on) next.add(url)
    else next.delete(url)
    return { busyCalendars: [...next] }
  })
}
async function syncNow() {
  busy.value = true
  try {
    await $fetch<unknown>('/api/v1/me/calendar/sync' as string, { method: 'POST' })
    toasts.success(t('calendar.syncQueued'))
    setTimeout(() => refresh(), 5000)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
async function disconnect() {
  try { await $fetch<unknown>('/api/v1/me/calendar' as string, { method: 'DELETE' }); toasts.success(t('calendar.disconnected')) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="card bg-base-100">
    <div class="card-body gap-3">
      <h2 class="section-title">{{ t('calendar.title') }}</h2>
      <p class="text-sm">{{ t('calendar.help') }}</p>
      <p class="sr-only" role="status">{{ anyAsking ? t('common.saving') : lastSaved ? t('common.saved') : '' }}</p>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!data?.available.google && !data?.available.caldav" class="text-sm muted">{{ t('calendar.unavailable') }}</p>

      <template v-else-if="!conn">
        <div class="flex flex-wrap gap-2">
          <button v-if="data?.available.google" type="button" class="btn btn-sm btn-primary" :disabled="busy" @click="connectGoogle">{{ t('calendar.connectGoogle') }}</button>
          <button v-if="data?.available.caldav" type="button" class="btn btn-sm" :aria-expanded="caldavOpen" @click="caldavOpen = !caldavOpen">{{ t('calendar.connectCaldav') }}</button>
        </div>
        <form v-if="caldavOpen" class="flex flex-col gap-2" v-submit="connectCaldav">
          <p class="text-xs opacity-80">{{ t('calendar.caldavHelp') }}</p>
          <label class="form-control"><span class="label">{{ t('calendar.server') }}</span>
            <input v-model="caldav.serverUrl" type="url" inputmode="url" class="input input-sm w-full" placeholder="https://caldav.icloud.com" aria-describedby="caldav-server-help">
            <span id="caldav-server-help" class="text-meta muted">{{ t('calendar.serverHelp') }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('calendar.username') }}</span><input v-model="caldav.username" required autocomplete="username" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('calendar.appPassword') }}</span><input v-model="caldav.appPassword" required type="password" autocomplete="off" class="input input-sm w-full"></label>
          <div><button class="btn btn-primary btn-sm" :disabled="busy">{{ t('calendar.connect') }}</button></div>
        </form>
        <p class="text-meta muted">{{ t('calendar.privacy') }}</p>
      </template>

      <template v-else>
        <p class="text-sm">
          <span class="font-medium">{{ conn.provider === 'google' ? 'Google Calendar' : conn.username }}</span>
          <span v-if="conn.provider === 'caldav'" class="muted"> · {{ conn.serverUrl }}</span>
        </p>
        <p class="text-sm" role="status">
          {{ t(`calendar.status.${conn.status}`) }} · {{ t('calendar.lastSync') }}: {{ when(conn.lastSyncedAt) }}
          <template v-if="conn.lastErrorCode"> · {{ te(`errors.${conn.lastErrorCode}`) ? t(`errors.${conn.lastErrorCode}`) : conn.lastErrorCode }}</template>
        </p>
        <template v-if="conn.provider === 'caldav'">
          <label v-if="!conn.calendarReady || conn.calendars.length" class="form-control">
            <span class="label">{{ t('calendar.target') }} <AskedState :busy="asking('target')" :saved="lastSaved === 'target'" /></span>
            <select class="select select-sm w-full" :class="{ 'opacity-60 pointer-events-none': asking('target') }" :value="shown('target', conn.calendarId ?? '')" :aria-busy="asking('target')" @change="ask($event, 'target', (calendarId: string) => inTurn(() => ({ calendarId })))">
              <option value="" disabled>{{ t('calendar.chooseTarget') }}</option>
              <option v-for="c in conn.calendars" :key="c.url" :value="c.url">{{ c.name }}</option>
            </select>
          </label>
          <fieldset class="flex flex-col gap-1">
            <legend class="text-sm mb-1">{{ t('calendar.busyFrom') }} <AskedState :busy="askingUnder('busy:')" :saved="!!lastSaved?.startsWith('busy:')" /></legend>
            <label v-for="c in conn.calendars.filter(x => x.url !== conn!.calendarId)" :key="c.url" class="flex items-center gap-2 text-sm" :class="{ 'opacity-60 pointer-events-none': asking(`busy:${c.url}`) }">
              <input type="checkbox" class="checkbox checkbox-sm" :checked="shown(`busy:${c.url}`, busySet.has(c.url))" :aria-busy="asking(`busy:${c.url}`)" @change="ask($event, `busy:${c.url}`, (on: boolean) => toggleBusy(c.url, on))">{{ c.name }}
            </label>
          </fieldset>
        </template>
        <p class="text-meta muted">{{ t('calendar.privacy') }}</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-sm" :disabled="busy || conn.status === 'reauth'" @click="syncNow">{{ t('calendar.syncNow') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="disconnect">{{ t('calendar.disconnect') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>
