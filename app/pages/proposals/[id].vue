<script setup lang="ts">
const { t } = useI18n()
const id = String(useRoute().params.id)
// Same key as ProposalDetail: one request, shared.
const { data } = await useFetch<{ title: string }>(`/api/v1/proposals/${id}`, { key: `proposal-${id}` })
useHead({ title: () => data.value?.title ?? t('proposals.title') })
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/proposals" class="link text-sm">← {{ t('proposals.title') }}</NuxtLink>
    <ProposalDetail :id="id" />
  </div>
</template>
