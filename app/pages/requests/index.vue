<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('requests.title') })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('requests.title')" :subtitle="t('requests.inboxHelp')" />
    <RequestList />
  </div>
</template>
