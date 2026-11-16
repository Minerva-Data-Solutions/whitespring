<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
useHead({ title: t('portal.title') })
const [{ data: who }, { data: projects }] = await Promise.all([useFetch('/api/v1/portal/me'), useFetch('/api/v1/portal/projects', { default: () => [] })])
const groups = computed(() => [
  { key: 'open', title: t('portal.projects'), list: projects.value.filter(p => !p.closed) },
  { key: 'closed', title: t('portal.closedProjects'), list: projects.value.filter(p => p.closed) },
].filter(g => g.key === 'open' || g.list.length))
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader v-if="who" :title="t('portal.welcome', { name: who.name })" :subtitle="t('portal.account', { client: who.client.name })" />
    <section v-for="g in groups" :key="g.key" class="flex flex-col gap-4" :aria-labelledby="`h-${g.key}`">
    <h2 :id="`h-${g.key}`" class="section-title">{{ g.title }}</h2>
    <p v-if="!g.list.length" class="muted">{{ t('portal.noProjects') }}</p>
    <ul class="grid gap-4 sm:grid-cols-2">
      <li v-for="p in g.list" :key="p.id">
        <NuxtLink :to="`/portal/projects/${p.id}`" class="card bg-base-100 h-full transition-[box-shadow,transform] duration-100 hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--shadow-ink)] motion-reduce:transition-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0">
          <div class="card-body gap-2">
            <div class="flex items-center gap-2"><span class="font-bold text-lg mr-auto">{{ p.name }}</span><span v-if="p.status" class="badge badge-sm">{{ t(`portalStatus.${p.status}`) }}</span></div>
            <p class="line-clamp-2">{{ p.objective ?? t('portal.noInfo') }}</p>
            <p v-if="p.publishedAt" class="text-meta muted">{{ t('portal.updated', { date: day(p.publishedAt) }) }}</p>
          </div>
        </NuxtLink>
      </li>
    </ul>
    </section>
  </div>
</template>
