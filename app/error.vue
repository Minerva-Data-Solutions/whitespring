<script setup lang="ts">
// Catalan error page. Never shows internal details; a hidden resource and a missing one look the same.
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const { t } = useI18n()
const me = useMe()
const status = computed(() => props.error.statusCode ?? 500)
const home = computed(() => (!me.value ? '/login' : me.value.role === 'client' ? '/portal' : '/today'))
useHead({ title: status.value === 404 ? t('errorPage.notFound') : t('errorPage.generic') })
if (import.meta.server && status.value >= 500) console.error('[error-page]', status.value)
</script>

<template>
  <main class="min-h-screen bg-base-200 flex items-center justify-center p-4">
    <div class="card bg-base-100 border border-base-300 max-w-md w-full">
      <div class="card-body gap-3">
        <p class="text-sm font-mono opacity-60">{{ status }}</p>
        <h1 class="text-xl font-semibold">{{ status === 404 || status === 403 ? t('errorPage.notFound') : status === 401 ? t('errors.unauthenticated') : t('errorPage.generic') }}</h1>
        <div><button class="btn btn-primary btn-sm" @click="clearError({ redirect: status === 401 ? '/login' : home })">{{ status === 401 ? t('errorPage.signIn') : t('errorPage.back') }}</button></div>
      </div>
    </div>
  </main>
</template>
