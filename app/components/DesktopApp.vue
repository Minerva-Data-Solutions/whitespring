<script setup lang="ts">
// The Mac app (v0.32.0): what it does and how to install it, with this installation's address to type. Shown only when
// the operator sets where to download it (`NUXT_PUBLIC_DESKTOP_APP_URL`).
const { t } = useI18n()
const url = useRuntimeConfig().public.desktopAppUrl as string
const address = useRequestURL().host
</script>

<template>
  <div v-if="url" class="card bg-base-100">
    <div class="card-body gap-2">
      <h2 class="section-title">{{ t('desktopApp.title') }}</h2>
      <p class="text-sm">{{ t('desktopApp.text') }}</p>
      <i18n-t keypath="desktopApp.steps" tag="p" class="text-sm">
        <template #address><strong class="break-all">{{ address }}</strong></template>
      </i18n-t>
      <div><a :href="url" class="btn btn-sm" rel="noopener">{{ t('desktopApp.download') }}</a></div>
    </div>
  </div>
</template>
