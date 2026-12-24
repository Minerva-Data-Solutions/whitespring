<script setup lang="ts">
// «Fitxers» of a project: what the team shared and what the client brought.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const pid = String(useRoute().params.id)
const [{ data: p, error, refresh }, { data: files, refresh: refreshFiles, error: filesError }] = await Promise.all([
  usePortalRead(`/api/v1/portal/projects/${pid}`),
  usePortalRead(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] }),
])
useHead({ title: () => (p.value ? `${t('portal.nav.files')} · ${p.value.name}` : t('portal.title')) })
</script>

<template>
  <div class="flex flex-col gap-4.5 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="t('portal.nav.files')" :subtitle="p.name">
        <template v-if="files.some(d => d.versions[0]!.file)" #actions><PortalDownloadAll :project-id="pid" /></template>
      </PageHeader>
      <section class="flex flex-col gap-3.5" aria-labelledby="h-shared">
        <h2 id="h-shared" class="section-title">{{ t('portal.files.shared') }}</h2>
        <LoadError v-if="filesError" compact @retry="refreshFiles()" />
        <p v-else-if="!files.length" class="muted">{{ t('portal.files.nothingShared') }}</p>
        <PortalFileCards v-else :project-id="pid" :files="files" states />
      </section>
      <PortalSent :project-id="pid" :project-name="p.name" :closed="p.closed" :names="p.alsoSeenBy" />
    </template>
  </div>
</template>
