<script setup lang="ts">
// Client user's notice preferences: which portal notices also arrive by email.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
useHead({ title: t('notify.title') })
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/portal" class="link text-sm">← {{ t('portal.back') }}</NuxtLink>
    <h1 class="text-2xl font-semibold">{{ t('notify.title') }}</h1>
    <NotificationPrefs base="/api/v1/portal" />
  </div>
</template>
