<script setup lang="ts">
// Internal view of the documents clients uploaded to a project: review, antivirus verdict, task links, archive.
interface Doc { id: string, fileId: string, name: string, size: number, type: string, scanStatus: 'clean' | 'not_scanned', uploadedByName: string, createdAt: string, reviewStatus: 'pending' | 'reviewed', reviewedByName: string | null, archivedAt: string | null, requestId: string | null, requestTitle: string | null, tasks: { id: string, title: string }[] }
const props = defineProps<{ projectId: string, tasks: { id: string, title: string }[] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()
const showArchived = ref(false)
const { data: docs, refresh } = await useFetch<Doc[]>(() => `/api/v1/projects/${props.projectId}/client-documents`, { query: computed(() => ({ archived: showArchived.value ? 'true' : undefined })), default: () => [] })
const day = (iso: string) => toZoned(iso, tz.value).date
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const linkPick = reactive<Record<string, string>>({})
watch(docs, list => { for (const d of list) linkPick[d.id] ??= '' }, { immediate: true })
async function act(fn: () => Promise<unknown>) {
  try { await fn() }
  catch (e) { toasts.error(e) }
  await refresh()
}
const review = (d: Doc) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/review` as string, { method: 'POST' }))
const archive = (d: Doc) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/archive` as string, { method: 'POST', body: { archived: !d.archivedAt } }))
const link = (d: Doc) => linkPick[d.id] && act(async () => { await $fetch<unknown>(`/api/v1/client-documents/${d.id}/tasks/${linkPick[d.id]}` as string, { method: 'PUT' }); linkPick[d.id] = '' })
const unlink = (d: Doc, taskId: string) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/tasks/${taskId}` as string, { method: 'DELETE' }))
</script>

<template>
  <section class="card bg-base-100 border border-base-300" aria-labelledby="h-cdocs">
    <div class="card-body p-4 gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="h-cdocs" class="card-title text-base mr-auto">{{ t('clientDocs.title') }}</h2>
        <label class="label cursor-pointer gap-2 text-sm"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('clientDocs.showArchived') }}</label>
      </div>
      <p class="text-xs opacity-70">{{ t('clientDocs.help') }}</p>
      <p v-if="!docs.length" class="text-sm opacity-70">{{ t('clientDocs.empty') }}</p>
      <ul v-else class="flex flex-col divide-y divide-base-200">
        <li v-for="d in docs" :key="d.id" class="py-2 flex flex-col gap-1 text-sm" :class="{ 'opacity-70': d.archivedAt }">
          <div class="flex flex-wrap items-center gap-2">
            <a :href="`/api/v1/files/${d.fileId}`" class="link font-medium mr-auto">{{ d.name }}</a>
            <span class="badge badge-sm" :class="d.reviewStatus === 'reviewed' ? 'badge-success' : 'badge-warning'">{{ t(`clientDocs.review.${d.reviewStatus}`) }}</span>
            <span class="badge badge-sm badge-outline" :title="t(`clientDocs.scanHelp.${d.scanStatus}`)">{{ t(`clientDocs.scan.${d.scanStatus}`) }}</span>
            <span v-if="d.archivedAt" class="badge badge-sm">{{ t('deliverables.archived') }}</span>
          </div>
          <p class="opacity-80">
            {{ kb(d.size) }} · {{ d.uploadedByName }} · {{ day(d.createdAt) }}
            <template v-if="d.requestId"> · <NuxtLink :to="`/requests/${d.requestId}`" class="link">{{ d.requestTitle }}</NuxtLink></template>
            <template v-if="d.reviewedByName"> · {{ t('clientDocs.reviewedBy', { name: d.reviewedByName }) }}</template>
          </p>
          <div class="flex flex-wrap items-center gap-2">
            <span v-for="x in d.tasks" :key="x.id" class="badge badge-sm gap-1">{{ x.title }}<button type="button" class="ml-1" :aria-label="`${t('requests.unlink')}: ${x.title}`" @click="unlink(d, x.id)">×</button></span>
            <select v-model="linkPick[d.id]" class="select select-xs w-48" :aria-label="`${t('clientDocs.linkTask')}: ${d.name}`" @change="link(d)">
              <option value="">{{ t('clientDocs.linkTask') }}…</option>
              <option v-for="x in tasks.filter(x => !d.tasks.some(y => y.id === x.id))" :key="x.id" :value="x.id">{{ x.title }}</option>
            </select>
            <button v-if="d.reviewStatus === 'pending'" type="button" class="btn btn-primary btn-xs" @click="review(d)">{{ t('clientDocs.markReviewed') }}</button>
            <button type="button" class="btn btn-ghost btn-xs" @click="archive(d)">{{ d.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
