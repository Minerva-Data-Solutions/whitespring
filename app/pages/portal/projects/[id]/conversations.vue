<script setup lang="ts">
// «Converses» of a project: what the client asked the team, and a new message.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const pid = String(useRoute().params.id)
const { data: p, error, refresh } = await useRead(`/api/v1/portal/projects/${pid}`)
useHead({ title: () => (p.value ? `${t('portal.nav.chat')} · ${p.value.name}` : t('portal.title')) })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="t('portal.nav.chat')" :subtitle="p.name" />
      <PortalRequests :project-id="pid" :closed="p.closed" />
    </template>
  </div>
</template>
