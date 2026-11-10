<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('requests.title') })
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-2xl font-semibold">{{ t('requests.title') }}</h1>
    <p class="text-sm opacity-70">{{ t('requests.inboxHelp') }}</p>
    <RequestList />
  </div>
</template>
