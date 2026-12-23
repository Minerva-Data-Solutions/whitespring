<script setup lang="ts">
// Admin: signed webhook destinations (automatitzacions 06). The secret is shown once, after creating or rotating; the
// extra header value is write-only. Everything goes through /api/v1/webhooks (browser session).
interface Destination { id: string, name: string, url: string, status: 'enabled' | 'disabled' | 'archived', disabledReason: string | null, headerName: string | null, rotating: boolean, failingSince: string | null, version: number }
interface Delivery { id: string, type: string, ruleName: string | null, status: string, attempts: number, lastStatusCode: number | null, lastErrorCode: string | null, lastDurationMs: number | null, createdAt: string }

const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const [{ data: list, refresh }, { data: integrations }] = await Promise.all([
  useRead<Destination[]>('/api/v1/webhooks', { default: () => [] }),
  useRead<{ key: string, status: string }[]>('/api/v1/integrations', { default: () => [] }),
])
const available = computed(() => integrations.value.find(i => i.key === 'webhooks')?.status === 'configured_webhooks')

const form = reactive({ name: '', url: '', headerName: '', headerValue: '' })
const secret = ref<{ name: string, value: string } | null>(null)
const tests = reactive<Record<string, { ok: boolean, status: number | null, errorCode: string | null, durationMs: number }>>({})
const logs = reactive<Record<string, Delivery[] | undefined>>({})
const fmt = (iso: string) => new Date(iso).toLocaleString('ca', { dateStyle: 'short', timeStyle: 'short' })

async function create() {
  try {
    const res = await $fetch<{ destination: Destination, secret: string }>('/api/v1/webhooks', {
      method: 'POST', body: { name: form.name, url: form.url, headerName: form.headerName || null, headerValue: form.headerValue || null },
    })
    secret.value = { name: res.destination.name, value: res.secret }
    Object.assign(form, { name: '', url: '', headerName: '', headerValue: '' })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function post(d: Destination, what: 'enable' | 'disable' | 'archive' | 'rotate-secret') {
  if (what === 'archive' && !await confirm({ title: t('automations.archive'), text: t('webhooks.archiveConfirm'), confirmLabel: t('automations.archive'), danger: true })) return
  try {
    const res = await $fetch<{ secret?: string }>(`/api/v1/webhooks/${d.id}/${what}` as string, { method: 'POST', body: { version: d.version } })
    if (res.secret) secret.value = { name: d.name, value: res.secret }
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function test(d: Destination) {
  try { tests[d.id] = await $fetch<{ ok: boolean, status: number | null, errorCode: string | null, durationMs: number }>(`/api/v1/webhooks/${d.id}/test` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
}
async function toggleLog(d: Destination) {
  if (logs[d.id]) { logs[d.id] = undefined; return }
  try { logs[d.id] = await $fetch<Delivery[]>(`/api/v1/webhooks/${d.id}/deliveries` as string) }
  catch (e) { toasts.error(e) }
}
async function copySecret() {
  try { await navigator.clipboard.writeText(secret.value!.value); toasts.success(t('webhooks.copied')) }
  catch { /* the field stays selectable */ }
}
const notes = (d: Destination) => [
  d.headerName ? t('webhooks.withHeader', { name: d.headerName }) : null,
  d.rotating ? t('webhooks.rotating') : null,
  d.status === 'disabled' && d.disabledReason ? t(`webhooks.reason.${d.disabledReason}`) : null,
].filter(Boolean).join(' · ')
const tone = (s: string) => ({ enabled: 'badge-success', disabled: 'badge-warning', delivered: 'badge-success', failed: 'badge-error' } as Record<string, string>)[s] ?? 'badge-ghost'
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="card bg-base-100 border border-(--edge)">
      <div class="card-body p-4 gap-2">
        <h2 class="font-semibold">{{ t('webhooks.title') }}</h2>
        <p class="text-sm">{{ t('webhooks.help') }}</p>
        <p v-if="!available" class="alert alert-warning text-sm py-2">{{ t('settings.integration.not_configured_webhooks') }}</p>
      </div>
    </div>

    <div v-if="secret" class="card bg-base-100 border-2 border-warning" role="status">
      <div class="card-body p-4 gap-2">
        <h3 class="font-semibold">{{ t('webhooks.secretTitle', { name: secret.name }) }}</h3>
        <p class="text-sm">{{ t('webhooks.secretHelp') }}</p>
        <label class="form-control">
          <span class="label text-xs">{{ t('webhooks.secret') }}</span>
          <input :value="secret.value" readonly class="input input-sm w-full font-mono" @focus="($event.target as HTMLInputElement).select()">
        </label>
        <div class="flex gap-2">
          <button class="btn btn-sm" @click="copySecret">{{ t('webhooks.copy') }}</button>
          <button class="btn btn-sm btn-ghost" @click="secret = null">{{ t('webhooks.secretDone') }}</button>
        </div>
      </div>
    </div>

    <article v-for="d in list" :key="d.id" class="card bg-base-100 border border-(--edge)" :aria-labelledby="`wh-${d.id}`">
      <div class="card-body p-4 gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <h3 :id="`wh-${d.id}`" class="font-semibold flex-1 min-w-0">{{ d.name }}</h3>
          <span class="badge" :class="tone(d.status)">{{ t(`webhooks.status.${d.status}`) }}</span>
        </div>
        <p class="text-sm font-mono break-all">{{ d.url }}</p>
        <p v-if="notes(d)" class="text-xs opacity-70">{{ notes(d) }}</p>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-sm" :disabled="!available" @click="test(d)">{{ t('webhooks.test') }}</button>
          <button v-if="d.status === 'enabled'" class="btn btn-sm" @click="post(d, 'disable')">{{ t('automations.disable') }}</button>
          <button v-else class="btn btn-sm btn-primary" @click="post(d, 'enable')">{{ t('automations.enable') }}</button>
          <button class="btn btn-sm" :disabled="!available" @click="post(d, 'rotate-secret')">{{ t('webhooks.rotate') }}</button>
          <button class="btn btn-sm btn-ghost" :aria-expanded="!!logs[d.id]" @click="toggleLog(d)">{{ t('automations.runs') }}</button>
          <button class="btn btn-sm btn-ghost" @click="post(d, 'archive')">{{ t('automations.archive') }}</button>
        </div>
        <p v-if="tests[d.id]" class="text-sm" role="status">
          {{ tests[d.id]!.ok ? t('webhooks.testOk', { status: tests[d.id]!.status, ms: tests[d.id]!.durationMs }) : t('webhooks.testFailed', { what: tests[d.id]!.errorCode ?? tests[d.id]!.status }) }}
        </p>
        <div v-if="logs[d.id]" class="overflow-x-auto">
          <p v-if="!logs[d.id]!.length" class="text-sm opacity-70">{{ t('webhooks.noDeliveries') }}</p>
          <table v-else class="table table-sm">
            <tbody>
              <tr v-for="x in logs[d.id]" :key="x.id">
                <td class="num whitespace-nowrap">{{ fmt(x.createdAt) }}</td>
                <td>{{ x.ruleName ?? '—' }}</td>
                <td><span class="badge badge-sm" :class="tone(x.status)">{{ t(`webhooks.deliveryStatus.${x.status}`) }}</span></td>
                <td class="text-xs">{{ t('webhooks.attempts', { n: x.attempts }) }}<template v-if="x.lastStatusCode || x.lastErrorCode"> · {{ x.lastStatusCode ?? x.lastErrorCode }}</template></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </article>

    <form class="card bg-base-100 border border-(--edge)" @submit.prevent="create">
      <div class="card-body p-4 gap-2">
        <h2 class="font-semibold">{{ t('webhooks.new') }}</h2>
        <div class="grid gap-2 md:grid-cols-2">
          <label class="form-control">
            <span class="label text-sm">{{ t('automations.name') }}</span>
            <input v-model="form.name" class="input input-sm w-full" required maxlength="120">
          </label>
          <label class="form-control">
            <span class="label text-sm">{{ t('webhooks.url') }}</span>
            <input v-model="form.url" type="url" class="input input-sm w-full" required placeholder="https://" maxlength="2000">
          </label>
          <label class="form-control">
            <span class="label text-sm">{{ t('webhooks.headerName') }}</span>
            <input v-model="form.headerName" class="input input-sm w-full" placeholder="X-Api-Key" maxlength="64">
          </label>
          <label class="form-control">
            <span class="label text-sm">{{ t('webhooks.headerValue') }}</span>
            <input v-model="form.headerValue" type="password" autocomplete="off" class="input input-sm w-full" maxlength="512" :required="!!form.headerName">
          </label>
        </div>
        <p class="text-xs opacity-70">{{ t('webhooks.headerHelp') }}</p>
        <div class="flex justify-end"><button class="btn btn-primary btn-sm" :disabled="!available">{{ t('webhooks.add') }}</button></div>
      </div>
    </form>
  </div>
</template>
