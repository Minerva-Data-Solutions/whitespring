<script setup lang="ts">
// Internal view of the documents clients uploaded to a project: review, antivirus verdict, task links, archive.
interface Doc { id: string, fileId: string, name: string, size: number, type: string, scanStatus: 'clean' | 'not_scanned', uploadedByName: string, createdAt: string, reviewStatus: 'pending' | 'reviewed', reviewedByName: string | null, archivedAt: string | null, withdrawn: boolean, requestId: string | null, requestTitle: string | null, tasks: { id: string, title: string }[] }
const props = defineProps<{ projectId: string, tasks: { id: string, title: string }[], only?: string[] }>()
const { t } = useI18n()
const toasts = useToasts()
const showArchived = ref(false)
const { data: all, refresh, error } = await useRead<Doc[]>(() => `/api/v1/projects/${props.projectId}/client-documents`, { query: computed(() => ({ archived: showArchived.value ? 'true' : undefined })), default: () => [] })
// From «Ens toca», just what was brought then.
const docs = computed(() => (props.only ? all.value.filter(d => props.only!.includes(d.id)) : all.value))
const { day } = useFormat()
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const linkPick = reactive<Record<string, string>>({})
const linkFailed = reactive<Record<string, boolean>>({})
watch(docs, list => { for (const d of list) linkPick[d.id] ??= '' }, { immediate: true })
/** `true` when the server accepted it; either way the list is reloaded (a refusal shows what really is). */
async function act(fn: () => Promise<unknown>) {
  let ok = false
  try { await fn(); ok = true }
  catch (e) { toasts.error(e) }
  await refresh()
  return ok
}
const review = (d: Doc) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/review` as string, { method: 'POST' }))
const archive = (d: Doc) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/archive` as string, { method: 'POST', body: { archived: !d.archivedAt } }))
async function link(d: Doc) {
  if (!linkPick[d.id]) return
  // Only a link the server made closes the picker; a refused one leaves it open with the choice and a «retry».
  const ok = await act(async () => { await $fetch<unknown>(`/api/v1/client-documents/${d.id}/tasks/${linkPick[d.id]}` as string, { method: 'PUT' }); linkPick[d.id] = '' })
  linkFailed[d.id] = !ok
  if (ok) closeLink(d)
}
// The scan explanation is a real control (keyboard, touch), not a hover title; the task link opens on demand.
const help = ref<string | null>(null)
const linking = ref<string | null>(null)
function openLink(d: Doc) { linking.value = d.id; nextTick(() => document.getElementById(`link-${d.id}`)?.focus()) }
/** The select goes away: the focus goes back to the button that opened it, never to the page. */
function closeLink(d: Doc) { linking.value = null; linkFailed[d.id] = false; nextTick(() => document.getElementById(`link-btn-${d.id}`)?.focus()) }
const unlink = (d: Doc, taskId: string) => act(() => $fetch<unknown>(`/api/v1/client-documents/${d.id}/tasks/${taskId}` as string, { method: 'DELETE' }))
</script>

<template>
  <div class="flex flex-col gap-3">
    <label v-if="!only" class="label cursor-pointer gap-2 text-sm self-end min-h-11"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('clientDocs.showArchived') }}</label>
    <details class="text-sm">
      <summary class="disclosure">{{ t('projectView.aboutDocs') }}</summary>
      <p class="muted mt-1">{{ t('clientDocs.help') }}</p>
    </details>
    <LoadError v-if="error" compact @retry="refresh()" />
    <p v-else-if="!docs.length" class="text-sm muted">{{ t('clientDocs.empty') }}</p>
    <ul v-else class="flex flex-col rows">
      <li v-for="d in docs" :key="d.id" class="flex flex-col gap-1.5 text-sm" :class="{ 'opacity-70': d.archivedAt }">
        <div class="flex flex-wrap items-center gap-2">
          <a :href="`/api/v1/files/${d.fileId}`" class="link font-semibold mr-auto break-all">{{ d.name }}</a>
          <span class="badge badge-sm" :class="d.reviewStatus === 'reviewed' ? 'badge-success' : 'badge-warning'">{{ t(`clientDocs.review.${d.reviewStatus}`) }}</span>
          <span v-if="d.withdrawn" class="badge badge-sm">{{ t('clientDocs.withdrawn') }}</span>
          <span v-else-if="d.archivedAt" class="badge badge-sm">{{ t('deliverables.archived') }}</span>
        </div>
        <p class="muted flex flex-wrap items-center gap-x-1.5">
          <span>{{ kb(d.size) }} · {{ d.uploadedByName }} · {{ day(d.createdAt) }}</span>
          <template v-if="d.requestId"><span aria-hidden="true">·</span><NuxtLink :to="`/requests/${d.requestId}`" class="link">{{ d.requestTitle }}</NuxtLink></template>
          <template v-if="d.reviewedByName"><span aria-hidden="true">·</span><span>{{ t('clientDocs.reviewedBy', { name: d.reviewedByName }) }}</span></template>
          <span aria-hidden="true">·</span>
          <span class="inline-flex items-center gap-1">{{ t(`clientDocs.scan.${d.scanStatus}`) }}
            <button type="button" class="btn btn-ghost btn-sm btn-circle pointer-coarse:size-11" :aria-expanded="help === d.id" :aria-controls="`scan-${d.id}`" :aria-label="t('projectView.scanWhat', { state: t(`clientDocs.scan.${d.scanStatus}`) })" @click="help = help === d.id ? null : d.id"><AppIcon name="help" :size="16" /></button>
          </span>
        </p>
        <p v-if="help === d.id" :id="`scan-${d.id}`" class="rounded-field border border-(--edge) bg-base-200 px-3 py-2">{{ t(`clientDocs.scanHelp.${d.scanStatus}`) }}</p>
        <div v-if="d.tasks.length" class="flex flex-wrap items-center gap-2">
          <span class="muted">{{ t('projectView.linked') }}:</span>
          <span v-for="x in d.tasks" :key="x.id" class="badge badge-sm gap-1 h-auto py-0.5">{{ x.title }}<button type="button" class="btn btn-ghost btn-sm btn-circle -my-1 -mr-2 pointer-coarse:size-11" :aria-label="`${t('requests.unlink')}: ${x.title}`" @click="unlink(d, x.id)"><AppIcon name="close" :size="12" /></button></span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button v-if="d.reviewStatus === 'pending' && !d.withdrawn" type="button" class="btn btn-sm gap-1.5 pointer-coarse:h-11" @click="review(d)"><AppIcon name="check" :size="16" />{{ t('clientDocs.markReviewed') }}</button>
          <select v-if="linking === d.id" :id="`link-${d.id}`" v-model="linkPick[d.id]" class="select select-sm w-full sm:w-64 pointer-coarse:h-11" :aria-label="t('projectView.linkToOf', { name: d.name })" @change="link(d)" @keydown.esc.prevent="closeLink(d)">
            <option value="">{{ t('clientDocs.linkTask') }}…</option>
            <option v-for="x in tasks.filter(x => !d.tasks.some(y => y.id === x.id))" :key="x.id" :value="x.id">{{ x.title }}</option>
          </select>
          <button v-else-if="tasks.length" :id="`link-btn-${d.id}`" type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" :aria-label="`${t('projectView.linkTo')}: ${d.name}`" @click="openLink(d)">{{ t('projectView.linkTo') }}</button>
          <button v-if="linking === d.id && linkFailed[d.id] && linkPick[d.id]" type="button" class="btn btn-sm pointer-coarse:h-11" @click="link(d)">{{ t('common.retry') }}</button>
          <button v-if="!d.withdrawn" type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="archive(d)">{{ d.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
        </div>
      </li>
    </ul>
  </div>
</template>
