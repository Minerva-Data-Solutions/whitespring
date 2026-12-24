<script setup lang="ts">
// The address of a request that notices and mails carry: its conversation lives in «Converses».
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const id = String(useRoute().params.id)
const { data: r, error, refresh } = await useRead(`/api/v1/portal/requests/${id}`)
useHead({ title: () => r.value?.title ?? t('portal.nav.chat') })
const open = async () => {
  if (r.value) await navigateTo(`/portal/projects/${r.value.projectId}/conversations?c=client_request:${id}`, { replace: true })
}
await open()
async function retry() {
  await refresh()
  await open()
}
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="retry" />
</template>
