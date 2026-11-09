<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const route = useRoute()
const { data: p, error } = await useFetch(`/api/v1/portal/projects/${String(route.params.id)}`)
useHead({ title: () => p.value?.name ?? t('portal.title') })
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/portal" class="link text-sm">← {{ t('portal.back') }}</NuxtLink>
    <div v-if="error" role="alert" class="alert">{{ t('errors.not_found') }}</div>
    <template v-else-if="p">
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-semibold mr-auto">{{ p.name }}</h1>
        <span v-if="p.status" class="badge">{{ t(`portalStatus.${p.status}`) }}</span>
      </div>
      <section class="card bg-base-100 border border-base-300">
        <div class="card-body p-4 gap-1">
          <p class="whitespace-pre-line">{{ p.objective ?? t('portal.noInfo') }}</p>
          <p v-if="p.publishedAt" class="text-xs opacity-60">{{ t('portal.updated', { date: String(p.publishedAt).slice(0, 10) }) }}</p>
        </div>
      </section>
      <section class="card bg-base-100 border border-base-300" aria-labelledby="h-ms">
        <div class="card-body p-4">
          <h2 id="h-ms" class="card-title text-base">{{ t('portal.milestones') }}</h2>
          <p v-if="!p.milestones.length" class="text-sm opacity-70">{{ t('portal.noMilestones') }}</p>
          <ol v-else class="flex flex-col gap-2">
            <li v-for="m in p.milestones" :key="m.id" class="flex items-center gap-2">
              <span class="badge badge-sm" :class="m.done ? 'badge-success' : 'badge-ghost'">{{ m.done ? t('portal.done') : (m.dueDate ?? '—') }}</span>
              <span :class="{ 'line-through opacity-70': m.done }">{{ m.title }}</span>
            </li>
          </ol>
        </div>
      </section>
    </template>
  </div>
</template>
