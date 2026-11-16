<script setup lang="ts">
const { t } = useI18n()
const id = String(useRoute().params.id)
// Same key as ProposalDetail: one request, shared.
const { data } = await useFetch<{ title: string }>(`/api/v1/proposals/${id}`, { key: `proposal-${id}` })
useHead({ title: () => data.value?.title ?? t('proposals.title') })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <NuxtLink to="/proposals" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ t('proposals.title') }}</NuxtLink>
    <ProposalDetail :id="id" />
  </div>
</template>
