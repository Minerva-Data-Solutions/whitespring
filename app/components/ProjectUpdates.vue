<script setup lang="ts">
// Updates for the client: anyone on the project drafts; people with the publish permission publish and withdraw.
interface Update { id: string, title: string | null, body: string, status: 'draft' | 'published' | 'withdrawn', version: number, authorName: string, createdAt: string, publishedAt: string | null, publishedByName: string | null, withdrawnAt: string | null }

const props = defineProps<{ projectId: string, canPublish: boolean, portalEnabled: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: updates, refresh } = await useFetch<Update[]>(() => `/api/v1/projects/${props.projectId}/updates`, { default: () => [] })

const editing = ref<Update | null>(null)
const form = reactive({ title: '', body: '' })
function startNew() { editing.value = null; form.title = ''; form.body = '' }
function edit(u: Update) { editing.value = u; form.title = u.title ?? ''; form.body = u.body }

async function act(fn: () => Promise<unknown>) {
  try { await fn(); toasts.success(t('common.saved')) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const save = () => act(async () => {
  const body = { title: form.title || null, body: form.body }
  if (editing.value) await $fetch<unknown>(`/api/v1/updates/${editing.value.id}` as string, { method: 'PATCH', body: { ...body, version: editing.value.version } })
  else await $fetch<unknown>(`/api/v1/projects/${props.projectId}/updates` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
  startNew()
})
const publish = (u: Update) => act(() => $fetch<unknown>(`/api/v1/updates/${u.id}/publish` as string, { method: 'POST', body: { version: u.version } }))
const withdraw = (u: Update) => act(() => $fetch<unknown>(`/api/v1/updates/${u.id}/withdraw` as string, { method: 'POST', body: { version: u.version } }))
const badge = { draft: 'badge-ghost', published: 'badge-primary', withdrawn: 'badge-outline' } as const
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-[1fr_22rem]">
    <section class="card bg-base-100 border border-base-300">
      <div class="card-body p-4 gap-3">
        <h2 class="sr-only">{{ t('updates.tab') }}</h2>
        <p v-if="!portalEnabled" class="text-sm opacity-70">{{ t('updates.portalOff') }}</p>
        <p v-if="!updates.length" class="text-sm opacity-70">{{ t('updates.empty') }}</p>
        <article v-for="u in updates" :key="u.id" class="border-b border-base-200 pb-3 last:border-0">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-medium mr-auto">{{ u.title ?? t('updates.untitled') }}</h3>
            <span class="badge badge-sm" :class="badge[u.status]">{{ t(`updates.status.${u.status}`) }}</span>
            <button v-if="u.status === 'draft'" class="btn btn-ghost btn-xs" @click="edit(u)">{{ t('common.edit') }}</button>
            <button v-if="canPublish && u.status === 'draft'" class="btn btn-primary btn-xs" @click="publish(u)">{{ t('portalCard.publish') }}</button>
            <button v-if="canPublish && u.status === 'published'" class="btn btn-ghost btn-xs" @click="withdraw(u)">{{ t('updates.withdraw') }}</button>
          </div>
          <p class="text-sm whitespace-pre-line mt-1">{{ u.body }}</p>
          <p class="text-xs opacity-70 mt-1">
            {{ t('updates.by', { name: u.authorName, date: String(u.createdAt).slice(0, 10) }) }}
            <template v-if="u.publishedAt"> · {{ t('portalCard.publishedBy', { date: String(u.publishedAt).slice(0, 10), name: u.publishedByName ?? '—' }) }}</template>
            <template v-if="u.withdrawnAt"> · {{ t('updates.withdrawnOn', { date: String(u.withdrawnAt).slice(0, 10) }) }}</template>
          </p>
        </article>
      </div>
    </section>
    <form class="card bg-base-100 border border-base-300 self-start" @submit.prevent="save">
      <div class="card-body p-4 gap-2">
        <h2 class="card-title text-base">{{ editing ? t('updates.editDraft') : t('updates.new') }}</h2>
        <label class="form-control"><span class="label text-sm">{{ t('updates.title') }} ({{ t('common.optional') }})</span><input v-model="form.title" maxlength="200" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('updates.body') }}</span><textarea v-model="form.body" required rows="6" maxlength="20000" class="textarea textarea-sm w-full" /></label>
        <p class="text-xs opacity-70">{{ t('updates.markdown') }}</p>
        <div class="flex gap-2">
          <button class="btn btn-sm">{{ t('updates.saveDraft') }}</button>
          <button v-if="editing" type="button" class="btn btn-ghost btn-sm" @click="startNew">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>
  </div>
</template>
