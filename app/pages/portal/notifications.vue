<script setup lang="ts">
// Client user's notice preferences: which portal notices also arrive by email.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
useHead({ title: t('notify.title') })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <NuxtLink to="/portal" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1"><AppIcon name="back" :size="16" />{{ t('portal.back') }}</NuxtLink>
    <h1 class="page-title">{{ t('notify.title') }}</h1>
    <NotificationPrefs base="/api/v1/portal" />
  </div>
</template>
