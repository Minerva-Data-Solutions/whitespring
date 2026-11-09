<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
useHead({ title: t('portal.title') })
const { data: who } = await useFetch('/api/v1/portal/me')
</script>

<template>
  <div v-if="who" class="flex flex-col gap-2">
    <h1 class="text-2xl font-semibold">{{ t('portal.welcome', { name: who.name }) }}</h1>
    <p class="opacity-70">{{ t('portal.account', { client: who.client.name }) }}</p>
    <p class="text-sm">{{ t('portal.soon') }}</p>
  </div>
</template>
