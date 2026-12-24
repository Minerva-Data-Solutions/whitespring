<script setup lang="ts">
// «Documents del client» in the portal: what the account brought to this project, with review state.
interface Doc { id: string, name: string, size: number, type: string, uploadedByName: string, createdAt: string, reviewStatus: 'pending' | 'reviewed', canWithdraw: boolean }
const props = defineProps<{ projectId: string, closed: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
/** An answer to an ask adds to this list. */
defineExpose({ reload: () => refresh() })
const { data: docs, refresh } = await useRead<Doc[]>(() => `/api/v1/portal/projects/${props.projectId}/documents`, { default: () => [] })
const { day } = useFormat()
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
async function withdraw(d: Doc) {
  if (!await confirm({ title: t('portalDocs.withdrawConfirm', { name: d.name }), confirmLabel: t('portalDocs.withdraw'), danger: true })) return
  try { await $fetch<unknown>(`/api/v1/portal/client-documents/${d.id}/withdraw` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-docs">
    <div class="card-body gap-3">
      <h2 id="h-docs" class="card-title">{{ t('portalDocs.title') }}</h2>
      <p class="text-sm opacity-80">{{ t('portalDocs.help') }}</p>
      <PortalDocumentUpload v-if="!closed" :project-id="projectId" @uploaded="refresh" />
      <p v-if="!docs.length" class="text-sm muted">{{ t('portalDocs.empty') }}</p>
      <ul v-else class="rows">
        <li v-for="d in docs" :key="d.id" class="flex flex-wrap items-center gap-2 text-sm">
          <a :href="`/api/v1/portal/client-documents/${d.id}/file`" class="link mr-auto">{{ d.name }}</a>
          <span class="muted">{{ kb(d.size) }} · {{ d.uploadedByName }} · {{ day(d.createdAt) }}</span>
          <span class="badge badge-sm" :class="d.reviewStatus === 'reviewed' ? 'badge-success' : 'badge-ghost'">{{ t(`portalDocs.review.${d.reviewStatus}`) }}</span>
          <button v-if="d.canWithdraw" type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('portalDocs.withdraw')}: ${d.name}`" @click="withdraw(d)">{{ t('portalDocs.withdraw') }}</button>
        </li>
      </ul>
    </div>
  </section>
</template>
