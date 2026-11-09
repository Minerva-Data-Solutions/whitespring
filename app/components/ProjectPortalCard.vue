<script setup lang="ts">
// What the client sees of this project (publish permission). Drafts stay private until "Publish".
interface Portal { enabled: boolean, clientObjective: string | null, clientStatus: string | null, published: { objective: string | null, status: string | null, at: string, byName: string | null } | null }

const props = defineProps<{ projectId: string, version: number, portal: Portal, eligible: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const statuses = ['planned', 'in_progress', 'on_hold', 'in_review', 'delivered'] as const
const draft = reactive({ objective: '', status: '' })
watchEffect(() => {
  draft.objective = props.portal.clientObjective ?? ''
  draft.status = props.portal.clientStatus ?? ''
})
const dirty = computed(() => draft.objective !== (props.portal.clientObjective ?? '') || draft.status !== (props.portal.clientStatus ?? ''))
const unpublished = computed(() => !props.portal.published || props.portal.published.objective !== props.portal.clientObjective || props.portal.published.status !== props.portal.clientStatus)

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
  <section class="card bg-base-100 border border-base-300 lg:col-span-2">
    <div class="card-body p-4 gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="card-title text-base mr-auto">{{ t('portalCard.title') }}</h2>
        <span class="badge badge-sm" :class="portal.enabled ? 'badge-primary' : 'badge-ghost'">{{ portal.enabled ? t('portalCard.on') : t('portalCard.off') }}</span>
        <button v-if="eligible || portal.enabled" class="btn btn-sm" @click="toggle">{{ portal.enabled ? t('portalCard.disable') : t('portalCard.enable') }}</button>
      </div>
      <p v-if="!eligible" class="text-sm opacity-70">{{ t('portalCard.notEligible') }}</p>
      <p class="text-sm opacity-70">{{ t('portalCard.help') }}</p>

      <form class="grid sm:grid-cols-[1fr_auto] gap-2" @submit.prevent="saveDraft">
        <label class="form-control sm:col-span-2"><span class="label text-sm">{{ t('portalCard.objective') }}</span><textarea v-model="draft.objective" rows="2" maxlength="2000" class="textarea textarea-sm w-full" /></label>
        <label class="form-control"><span class="label text-sm">{{ t('portalCard.status') }}</span>
          <select v-model="draft.status" class="select select-sm w-full"><option value="">—</option><option v-for="s in statuses" :key="s" :value="s">{{ t(`portalStatus.${s}`) }}</option></select>
        </label>
        <div class="flex gap-2 items-end">
          <button class="btn btn-sm" :disabled="!dirty">{{ t('portalCard.saveDraft') }}</button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="dirty || !unpublished" @click="publish">{{ t('portalCard.publish') }}</button>
        </div>
      </form>
      <p class="text-xs opacity-70">
        <template v-if="portal.published">{{ t('portalCard.publishedBy', { date: String(portal.published.at).slice(0, 10), name: portal.published.byName ?? '—' }) }}</template>
        <template v-else>{{ t('portalCard.neverPublished') }}</template>
        <template v-if="portal.published && unpublished"> · {{ t('portalCard.pending') }}</template>
      </p>
    </div>
  </section>
</template>
