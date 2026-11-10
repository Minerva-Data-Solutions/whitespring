<script setup lang="ts">
// Requests of a project in the portal (portal-client 02): everyone on the account who sees the project sees them.
interface Row { id: string, kind: 'question' | 'change' | 'issue', title: string, status: 'new' | 'in_progress' | 'resolved' | 'discarded', createdByName: string, updatedAt: string }
const props = defineProps<{ projectId: string, closed: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const { data: rows, refresh } = await useFetch<Row[]>(() => `/api/v1/portal/projects/${props.projectId}/requests`, { default: () => [] })
const day = (iso: string) => toZoned(iso, tz.value).date
const badge = { new: 'badge-info', in_progress: 'badge-warning', resolved: 'badge-success', discarded: 'badge-ghost' } as const
const fresh = reactive({ open: false, kind: 'question' as Row['kind'], title: '', body: '' })
const busy = ref(false)
async function create() {
  busy.value = true
  try {
    const r = await $fetch<{ id: string }>(`/api/v1/portal/projects/${props.projectId}/requests` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { kind: fresh.kind, title: fresh.title, body: fresh.body } })
    Object.assign(fresh, { open: false, title: '', body: '' })
    toasts.success(t('portalRequests.sent'))
    await refresh()
    await navigateTo(`/portal/requests/${r.id}`)
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <section class="card bg-base-100 border border-base-300" aria-labelledby="h-req">
    <div class="card-body p-4 gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="h-req" class="card-title text-base mr-auto">{{ t('portalRequests.title') }}</h2>
        <button v-if="!closed" type="button" class="btn btn-sm btn-primary" :aria-expanded="fresh.open" @click="fresh.open = !fresh.open">{{ t('portalRequests.new') }}</button>
      </div>
      <form v-if="fresh.open" class="flex flex-col gap-2 border border-base-300 rounded-box p-3" @submit.prevent="create">
        <fieldset class="flex flex-wrap gap-3">
          <legend class="text-sm mb-1">{{ t('portalRequests.kindQuestion') }}</legend>
          <label v-for="k in (['question', 'change', 'issue'] as const)" :key="k" class="label cursor-pointer gap-2 text-sm">
            <input v-model="fresh.kind" type="radio" name="kind" :value="k" class="radio radio-sm"> {{ t(`requests.kind.${k}`) }}
          </label>
        </fieldset>
        <label class="form-control"><span class="label text-sm">{{ t('requests.titleLabel') }}</span><input v-model="fresh.title" required maxlength="200" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('portalRequests.body') }}</span><textarea v-model="fresh.body" required maxlength="5000" rows="4" class="textarea textarea-sm w-full" /></label>
        <p class="text-xs opacity-70">{{ t('portalRequests.help') }}</p>
        <div class="flex gap-2">
          <button class="btn btn-sm btn-primary" :disabled="busy">{{ t('portalRequests.send') }}</button>
          <button type="button" class="btn btn-sm btn-ghost" @click="fresh.open = false">{{ t('common.cancel') }}</button>
        </div>
      </form>
      <p v-if="!rows.length" class="text-sm opacity-70">{{ t('portalRequests.empty') }}</p>
      <ul v-else class="divide-y divide-base-200">
        <li v-for="r in rows" :key="r.id" class="py-2 flex flex-wrap items-center gap-2">
          <NuxtLink :to="`/portal/requests/${r.id}`" class="link link-hover font-medium mr-auto">{{ r.title }}</NuxtLink>
          <span class="text-xs opacity-70">{{ t(`requests.kind.${r.kind}`) }} · {{ r.createdByName }} · {{ day(r.updatedAt) }}</span>
          <span class="badge badge-sm" :class="badge[r.status]">{{ t(`requests.status.${r.status}`) }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>
