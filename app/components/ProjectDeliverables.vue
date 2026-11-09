<script setup lang="ts">
// Deliverables and versions. Anyone on the project uploads drafts; the publish permission publishes or withdraws one
// version at a time. Files are downloaded through the API (never a static URL).
interface Version { id: string, number: number, note: string | null, status: 'draft' | 'published' | 'withdrawn', authorName: string, createdAt: string, publishedAt: string | null, file: { id: string, name: string, type: string, size: number } | null }
interface Deliverable { id: string, title: string, description: string | null, archivedAt: string | null, versions: Version[] }

const props = defineProps<{ projectId: string, canPublish: boolean, portalEnabled: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: list, refresh } = await useFetch<Deliverable[]>(() => `/api/v1/projects/${props.projectId}/deliverables`, { default: () => [] })

const fresh = reactive({ title: '', description: '' })
const uploading = ref<string | null>(null)
const notes = reactive<Record<string, string>>({})

async function act(fn: () => Promise<unknown>) {
  try { await fn(); toasts.success(t('common.saved')) }
  catch (e) { toasts.error(e) }
  await refresh()
}
const create = () => act(async () => {
  await $fetch<unknown>(`/api/v1/projects/${props.projectId}/deliverables` as string, { method: 'POST', body: { title: fresh.title, description: fresh.description || null } })
  fresh.title = ''
  fresh.description = ''
})
async function upload(d: Deliverable, e: Event) {
  const form = e.target as HTMLFormElement
  const data = new FormData(form)
  if (!(data.get('file') as File | null)?.size) data.delete('file')
  uploading.value = d.id
  await act(async () => {
    await $fetch<unknown>(`/api/v1/deliverables/${d.id}/versions` as string, { method: 'POST', body: data })
    form.reset()
    notes[d.id] = ''
  })
  uploading.value = null
}
const publish = (v: Version) => act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/publish` as string, { method: 'POST' }))
const withdraw = (v: Version) => act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/withdraw` as string, { method: 'POST' }))
const archive = (d: Deliverable) => act(() => $fetch<unknown>(`/api/v1/deliverables/${d.id}` as string, { method: 'PATCH', body: { archived: !d.archivedAt } }))
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const badge = { draft: 'badge-ghost', published: 'badge-primary', withdrawn: 'badge-outline' } as const
</script>

<template>
  <div class="flex flex-col gap-4">
    <p v-if="!portalEnabled" class="text-sm opacity-70">{{ t('deliverables.portalOff') }}</p>
    <section v-for="d in list" :key="d.id" class="card bg-base-100 border border-base-300" :class="{ 'opacity-60': d.archivedAt }">
      <div class="card-body p-4 gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="card-title text-base mr-auto">{{ d.title }}</h2>
          <span v-if="d.archivedAt" class="badge badge-sm">{{ t('deliverables.archived') }}</span>
          <button class="btn btn-ghost btn-xs" @click="archive(d)">{{ d.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
        </div>
        <p v-if="d.description" class="text-sm opacity-70 whitespace-pre-line">{{ d.description }}</p>
        <ul class="flex flex-col gap-2">
          <li v-for="v in d.versions" :key="v.id" class="flex flex-wrap items-center gap-2 text-sm">
            <span class="font-mono">v{{ v.number }}</span>
            <span class="badge badge-sm" :class="badge[v.status]">{{ t(`updates.status.${v.status}`) }}</span>
            <a v-if="v.file" :href="`/api/v1/files/${v.file.id}`" class="link">{{ v.file.name }}</a>
            <span v-if="v.file" class="opacity-60">{{ kb(v.file.size) }}</span>
            <span class="opacity-60 flex-1 min-w-0 truncate">{{ v.note }}</span>
            <span class="text-xs opacity-60">{{ v.authorName }} · {{ String(v.createdAt).slice(0, 10) }}</span>
            <button v-if="canPublish && v.status === 'draft'" class="btn btn-primary btn-xs" @click="publish(v)">{{ t('portalCard.publish') }}</button>
            <button v-if="canPublish && v.status === 'published'" class="btn btn-ghost btn-xs" @click="withdraw(v)">{{ t('updates.withdraw') }}</button>
          </li>
        </ul>
        <details class="text-sm">
          <summary class="cursor-pointer opacity-80">{{ t('comments.title') }}</summary>
          <DeliverableComments :deliverable-id="d.id" :can-publish="canPublish" />
        </details>
        <form v-if="!d.archivedAt" class="flex flex-wrap gap-2 items-end border-t border-base-300 pt-3" @submit.prevent="upload(d, $event)">
          <label class="form-control"><span class="label text-sm">{{ t('deliverables.file') }}</span><input name="file" type="file" class="file-input file-input-sm" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.zip,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv"></label>
          <label class="form-control flex-1 min-w-48"><span class="label text-sm">{{ t('deliverables.note') }} ({{ t('common.optional') }})</span><input v-model="notes[d.id]" name="note" maxlength="5000" class="input input-sm w-full"></label>
          <button class="btn btn-sm" :disabled="uploading === d.id">{{ uploading === d.id ? t('deliverables.uploading') : t('deliverables.newVersion') }}</button>
        </form>
      </div>
    </section>
    <p v-if="!list.length" class="text-sm opacity-70">{{ t('deliverables.empty') }}</p>
    <form class="card bg-base-100 border border-base-300" @submit.prevent="create">
      <div class="card-body p-4 gap-2">
        <h2 class="card-title text-base">{{ t('deliverables.new') }}</h2>
        <input v-model="fresh.title" required maxlength="200" class="input input-sm" :placeholder="t('updates.title')" :aria-label="t('updates.title')">
        <textarea v-model="fresh.description" rows="2" maxlength="5000" class="textarea textarea-sm" :placeholder="t('deliverables.description')" :aria-label="t('deliverables.description')" />
        <p class="text-xs opacity-60">{{ t('deliverables.help') }}</p>
        <div><button class="btn btn-sm">{{ t('common.create') }}</button></div>
      </div>
    </form>
  </div>
</template>
