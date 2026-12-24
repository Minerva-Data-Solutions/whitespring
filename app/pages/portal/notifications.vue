<script setup lang="ts">
// Client user's notice preferences: which portal notices also arrive by email.
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
useHead({ title: t('notify.title') })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <NuxtLink to="/portal" class="link link-hover text-sm font-medium w-fit inline-flex items-center gap-1 pointer-coarse:min-h-11"><AppIcon name="back" :size="16" />{{ t('portal.back') }}</NuxtLink>
    <h1 class="page-title">{{ t('notify.title') }}</h1>
    <NotificationPrefs base="/api/v1/portal" />
    <InstallApp v-slot="{ open }">
      <section class="card bg-base-100 browser-only" aria-labelledby="install-entry">
        <div class="card-body gap-3 sm:flex-row sm:items-center">
          <div class="flex-1 min-w-0">
            <h2 id="install-entry" class="section-title">{{ t('install.title') }}</h2>
            <p class="muted text-sm">{{ t('install.portalHelp') }}</p>
          </div>
          <button type="button" class="btn btn-sm gap-2 shrink-0" aria-haspopup="dialog" @click="open"><AppIcon name="download" :size="16" />{{ t('install.title') }}</button>
        </div>
      </section>
    </InstallApp>
  </div>
</template>
