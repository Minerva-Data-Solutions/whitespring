<script setup lang="ts">
// What the client sees of this project (publish permission). Drafts stay private until "Publish".
interface Portal { enabled: boolean, clientObjective: string | null, clientStatus: string | null, published: { objective: string | null, status: string | null, at: string, byName: string | null } | null }

const props = defineProps<{ projectId: string, version: number, portal: Portal, eligible: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const statuses = ['planned', 'in_progress', 'on_hold', 'in_review', 'delivered'] as const
const draft = reactive({ objective: '', status: '' })
// The draft follows the server only while it has no unsaved edits (a reload caused by another card never overwrites
// what was typed); `copied` is what it was last copied from. If the server's draft changes meanwhile, say so.
const copied = reactive({ objective: '', status: '' })
const serverChanged = ref(false)
const server = () => ({ objective: props.portal.clientObjective ?? '', status: props.portal.clientStatus ?? '' })
function sync() {
  Object.assign(draft, server())
  Object.assign(copied, server())
  serverChanged.value = false
}
const dirty = computed(() => draft.objective !== copied.objective || draft.status !== copied.status)
watch(() => [props.portal.clientObjective, props.portal.clientStatus], () => {
  const now = server()
  if (!dirty.value || (draft.objective === now.objective && draft.status === now.status)) sync()
  else serverChanged.value = true
}, { immediate: true })
useUnsavedForm(() => dirty.value)
const published = computed(() => ({ objective: props.portal.published?.objective ?? '', status: props.portal.published?.status ?? '' }))
/** A saved draft not yet published: what «Publica» would send (only once there are no unsaved edits). */
const unpublished = computed(() => !props.portal.published || server().objective !== published.value.objective || server().status !== published.value.status)
/** What is on screen now (saved or not) differs from what the client sees: show the published version beside it. */
const formDiffers = computed(() => !!props.portal.published && (draft.objective !== published.value.objective || draft.status !== published.value.status))

async function run(fn: () => Promise<unknown>) {
  try { await fn(); toasts.success(t('common.saved')) }
  catch (e) { toasts.error(e) }
  emit('changed')
}
const base = computed(() => `/api/v1/projects/${props.projectId}/portal`)
const toggle = () => run(() => $fetch<unknown>(base.value as string, { method: 'PATCH', body: { version: props.version, enabled: !props.portal.enabled } }))
const saveDraft = () => run(() => $fetch<unknown>(base.value as string, { method: 'PATCH', body: { version: props.version, clientObjective: draft.objective || null, clientStatus: draft.status || null } }))
const publish = () => run(() => $fetch<unknown>(`${base.value}/publish` as string, { method: 'POST', body: { version: props.version } }))
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="portal-heading">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="portal-heading" class="card-title mr-auto">{{ t('portalCard.title') }}</h2>
        <span class="badge badge-sm" :class="portal.enabled ? 'badge-info' : 'badge-ghost'">{{ portal.enabled ? t('portalCard.on') : t('portalCard.off') }}</span>
        <button v-if="eligible || portal.enabled" class="btn btn-sm" @click="toggle">{{ portal.enabled ? t('portalCard.disable') : t('portalCard.enable') }}</button>
      </div>
      <p v-if="!eligible" class="text-sm muted">{{ t('portalCard.notEligible') }}</p>
      <p class="text-sm muted">{{ t('portalCard.help') }}</p>

      <div v-if="serverChanged" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm">
        <p class="font-medium">{{ t('projectView.portalServerChanged') }}</p>
        <button type="button" class="btn btn-sm" @click="sync">{{ t('projectView.loadServer') }}</button>
      </div>
      <!-- Draft (what is being prepared) and, when they differ, what the client sees right now. -->
      <div class="grid gap-4" :class="{ 'lg:grid-cols-2': formDiffers }">
        <form class="flex flex-col gap-3" :aria-label="t('projectView.portalDraft')" v-submit="saveDraft">
          <h3 class="font-semibold">{{ t('projectView.portalDraft') }}</h3>
          <label class="form-control"><span class="label">{{ t('portalCard.objective') }}</span><textarea v-model="draft.objective" rows="3" maxlength="2000" class="textarea textarea-sm w-full" /></label>
          <label class="form-control max-w-xs"><span class="label">{{ t('portalCard.status') }}</span>
            <select v-model="draft.status" class="select select-sm w-full"><option value="">—</option><option v-for="st in statuses" :key="st" :value="st">{{ t(`portalStatus.${st}`) }}</option></select>
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <button class="btn btn-sm" :class="{ 'btn-primary': dirty }" :disabled="!dirty">{{ t('portalCard.saveDraft') }}</button>
            <button type="button" class="btn btn-sm" :class="{ 'btn-primary': !dirty && unpublished }" :disabled="dirty || !unpublished" aria-describedby="portal-publish-help" @click="publish">{{ t('portalCard.publish') }}</button>
            <span id="portal-publish-help" class="text-sm" :class="dirty ? 'font-semibold' : 'muted'">{{ dirty ? t('projectView.saveBeforePublish') : !unpublished ? t('projectView.nothingToPublish') : t('portalCard.pending') }}</span>
          </div>
        </form>
        <section v-if="portal.published && formDiffers" class="rounded-field border border-base-300 bg-base-200 p-3 sm:p-4 flex flex-col gap-2 text-sm" aria-labelledby="portal-live">
          <h3 id="portal-live" class="font-semibold">{{ t('projectView.portalLive') }}</h3>
          <dl class="flex flex-col gap-2">
            <div><dt class="muted">{{ t('portalCard.objective') }}</dt><dd class="whitespace-pre-line break-words">{{ portal.published.objective || '—' }}</dd></div>
            <div><dt class="muted">{{ t('portalCard.status') }}</dt><dd>{{ portal.published.status ? t(`portalStatus.${portal.published.status}`) : '—' }}</dd></div>
          </dl>
        </section>
      </div>
      <p class="text-meta muted">
        <template v-if="portal.published">{{ t('portalCard.publishedBy', { date: day(portal.published.at), name: portal.published.byName ?? '—' }) }}</template>
        <template v-else>{{ t('portalCard.neverPublished') }}</template>
      </p>
    </div>
  </section>
</template>
