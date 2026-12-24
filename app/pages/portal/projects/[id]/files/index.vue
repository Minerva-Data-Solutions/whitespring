<script setup lang="ts">
// «Fitxers» of a project: what the team shared and what the client brought.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
const pid = String(useRoute().params.id)
const documents = useTemplateRef<{ reload: () => unknown }>('documents')
const [{ data: p, error, refresh }, { data: deliverables, refresh: refreshDeliverables, error: deliverablesError }] = await Promise.all([
  useRead(`/api/v1/portal/projects/${pid}`),
  useRead(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] }),
])

/** What the latest version of a file waits for, in words and tone. */
function state(d: (typeof deliverables.value)[number]) {
  const v = d.versions[0]!
  if (!v.approvalRequested) return { label: t('portal.fileState.info'), tone: 'badge-ghost' }
  if (v.decision.state === 'approved') return { label: t('decision.state.approved'), tone: 'badge-success' }
  if (v.decision.state === 'changes_requested') return { label: t('decision.state.changes_requested'), tone: 'badge-info' }
  return v.canDecide ? { label: t('portal.fileState.yours'), tone: 'badge-warning' } : { label: t('portal.fileState.unanswered'), tone: 'badge-ghost' }
}
useHead({ title: () => (p.value ? `${t('portal.nav.files')} · ${p.value.name}` : t('portal.title')) })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="t('portal.nav.files')" :subtitle="p.name" />
      <section class="card bg-base-100" aria-labelledby="h-del">
        <div class="card-body gap-3">
          <h2 id="h-del" class="card-title">{{ t('portal.deliverables') }}</h2>
          <LoadError v-if="deliverablesError" compact @retry="refreshDeliverables()" />
          <p v-else-if="!deliverables.length" class="text-sm muted">{{ t('portal.noDeliverables') }}</p>
          <ul v-else class="rows">
            <li v-for="d in deliverables" :key="d.id">
              <NuxtLink :to="`/portal/projects/${pid}/files/${d.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 group">
                <span class="flex-1 min-w-40">
                  <span class="block font-bold break-words group-hover:underline underline-offset-4">{{ d.title }}</span>
                  <span class="text-meta muted">{{ t('portal.versionAt', { n: d.versions[0]!.number, date: day(d.versions[0]!.publishedAt) }) }}</span>
                </span>
                <span class="badge" :class="state(d).tone">{{ state(d).label }}</span>
                <AppIcon name="right" />
              </NuxtLink>
            </li>
          </ul>
        </div>
      </section>
      <PortalSent :project-id="pid" @changed="documents?.reload()" />
      <PortalDocuments ref="documents" :project-id="pid" :closed="p.closed" />
    </template>
  </div>
</template>
