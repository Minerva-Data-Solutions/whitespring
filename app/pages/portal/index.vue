<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
useHead({ title: t('portal.title') })
const [{ data: who }, { data: projects }] = await Promise.all([useFetch('/api/v1/portal/me'), useFetch('/api/v1/portal/projects', { default: () => [] })])
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="who">
      <h1 class="text-2xl font-semibold">{{ t('portal.welcome', { name: who.name }) }}</h1>
      <p class="opacity-70">{{ t('portal.account', { client: who.client.name }) }}</p>
    </div>
    <h2 class="text-lg font-medium">{{ t('portal.projects') }}</h2>
    <p v-if="!projects.length" class="opacity-70">{{ t('portal.noProjects') }}</p>
    <ul class="grid gap-3 sm:grid-cols-2">
      <li v-for="p in projects" :key="p.id">
        <NuxtLink :to="`/portal/projects/${p.id}`" class="card bg-base-100 border border-base-300 hover:border-primary focus-visible:outline-2 h-full">
          <div class="card-body p-4 gap-1">
            <div class="flex items-center gap-2"><span class="font-medium mr-auto">{{ p.name }}</span><span v-if="p.status" class="badge badge-sm">{{ t(`portalStatus.${p.status}`) }}</span></div>
            <p class="text-sm opacity-80 line-clamp-2">{{ p.objective ?? t('portal.noInfo') }}</p>
            <p v-if="p.publishedAt" class="text-xs opacity-70">{{ t('portal.updated', { date: String(p.publishedAt).slice(0, 10) }) }}</p>
          </div>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
