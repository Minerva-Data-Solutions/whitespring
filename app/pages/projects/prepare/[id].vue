<script setup lang="ts">
// «Prepara el projecte» for a project won from an offer and left to prepare later (v0.37.0, offer-to-project OR-7):
// the same chain as from the offer, previewed and created with `POST /projects/{id}/prepare` (all or nothing), then
// back to the project. Served at /projects/{id}/prepare: the file lives apart from `projects/[id].vue` so that page
// does not become its parent (Nuxt nests `[id]/…` under `[id].vue`).
import type { PlanAnswer, PlanBody } from '~/components/PrepareChain.vue'

definePageMeta({ path: '/projects/:id/prepare' })
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const id = String(route.params.id)
const { data: project, error, refresh } = await useFetch(`/api/v1/projects/${id}`)
useHead({ title: () => t('prepare.title') })

const preview = (body: PlanBody & { preview: true }) =>
  $fetch<PlanAnswer>(`/api/v1/projects/${id}/prepare` as string, { method: 'POST', body })
async function create(body: PlanBody, key: string) {
  await $fetch<unknown>(`/api/v1/projects/${id}/prepare` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { ...body, preview: false } })
  toasts.success(t('prepare.created'))
  await navigateTo(`/projects/${id}`)
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('prepare.title')" :back="{ to: `/projects/${id}`, label: project?.name ?? t('prepare.backToProject') }">
      <div v-if="project" class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span>{{ project.name }}</span>
        <NuxtLink v-if="project.client" :to="`/clients/${project.client.id}`" class="link link-hover">{{ project.client.name }}</NuxtLink>
      </div>
    </PageHeader>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="project && !project.needsPreparation" role="status" class="card bg-base-100"><div class="card-body gap-2">
      <p class="font-bold">{{ t('prepare.alreadyPrepared') }}</p>
      <NuxtLink :to="`/projects/${id}`" class="link w-fit">{{ t('prepare.openProject') }}</NuxtLink>
    </div></div>
    <PrepareChain v-else-if="project" :initial-start="project.startDate" :preview="preview" :create="create" />
  </div>
</template>
