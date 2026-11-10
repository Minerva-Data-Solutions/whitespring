<script setup lang="ts">
// Terms of use and privacy of this installation (configured by the admin). Public: reachable before signing in.
definePageMeta({ layout: false })
const { t } = useI18n()
const { data } = await useFetch('/api/v1/legal')
useHead({ title: t('legal.title') })
const tz = useTz()
const updated = computed(() => (data.value?.updatedAt ? toZoned(data.value.updatedAt, tz.value).date : null))
</script>

<template>
  <main class="min-h-screen bg-base-200 p-4 sm:p-8">
    <article class="card bg-base-100 border border-base-300 max-w-3xl mx-auto">
      <div class="card-body gap-4">
        <p class="text-sm opacity-70">{{ data?.brandName }}</p>
        <h1 class="text-2xl font-semibold">{{ t('legal.title') }}</h1>
        <!-- Rendered on the server by markdown-it with raw HTML disabled (services/markdown). -->
        <div v-if="data?.html" class="text-sm leading-relaxed [&_a]:link [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h3]:font-semibold [&_h3]:mt-3 [&_p]:my-2 [&_ul]:list-disc [&_ul]:ml-5 [&_ol]:list-decimal [&_ol]:ml-5" v-html="data.html" />
        <p v-else class="opacity-70">{{ t('legal.notConfigured', { company: data?.companyName ?? '' }) }}</p>
        <p v-if="updated" class="text-xs opacity-60">{{ t('legal.updated', { date: updated }) }}</p>
        <NuxtLink to="/login" class="link text-sm">{{ t('legal.back') }}</NuxtLink>
      </div>
    </article>
  </main>
</template>
