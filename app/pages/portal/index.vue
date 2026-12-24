<script setup lang="ts">
// «Els teus projectes» (client-portal OR-4): what waits for the client across them, and each one with where it stands.
// A client with a single project lands straight in it.
import { longDay } from '#shared/utils/due-words'
import type { HomeProject, PortalHome } from '~/utils/portal-home'

definePageMeta({ layout: 'portal' })
const { t, locale } = useI18n()
useHead({ title: t('portal.title') })
const [{ data: who }, { data: home, error, refresh }] = await Promise.all([useRead('/api/v1/portal/me'), useRead<PortalHome>('/api/v1/portal/home')])
if (home.value?.projects.length === 1) await navigateTo(`/portal/projects/${home.value.projects[0]!.id}`, { replace: true })

const open = computed(() => home.value?.projects.filter(p => !p.closed) ?? [])
const finished = computed(() => home.value?.projects.filter(p => p.closed) ?? [])
const nameOf = (id: string) => home.value?.projects.find(p => p.id === id)?.name
const waitingFor = (id: string) => home.value?.waiting.filter(w => w.projectId === id) ?? []
const current = (p: HomeProject) => p.milestones.find(m => m.id === p.currentMilestoneId)

/** What happens next on a project: what we are preparing, what we wait for, or the step after the current one. */
function next(p: HomeProject) {
  const [preparing] = p.preparing
  if (preparing) return t('portal.home.preparing', { n: preparing.number, title: preparing.title })
  const version = waitingFor(p.id).find(w => w.type === 'version')
  if (version?.type === 'version') return t('portal.home.awaiting', { title: version.title })
  const after = p.milestones.slice(p.milestones.findIndex(m => m.id === p.currentMilestoneId) + 1).find(m => !m.done)
  if (!current(p) || !after) return null
  if (!after.dueDate) return t('portal.home.then', { title: after.title })
  const { date, elided } = longDay(after.dueDate, locale.value)
  return t(`portal.home.thenOn${elided}`, { title: after.title, date })
}
</script>

<template>
  <div class="flex flex-col gap-4.5 sm:gap-6">
    <h1 class="page-title">{{ who ? t('portal.welcome', { name: who.name.split(' ')[0]! }) : t('portal.title') }}</h1>
    <PageError v-if="error" :error="error" @retry="refresh()" />
    <p v-else-if="home && !home.projects.length" class="muted">{{ t('portal.noProjects') }}</p>
    <template v-else-if="home">
      <PortalYourTurn :items="home.waiting" :project-name="nameOf" @changed="refresh()" />
      <PortalCalm v-if="open.length && !home.waiting.length" />
      <section v-if="open.length" class="flex flex-col gap-4" aria-labelledby="h-projects">
        <h2 id="h-projects" class="section-title">{{ t('portal.projects') }}</h2>
        <ul class="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(18.75rem,1fr))]">
          <li v-for="p in open" :key="p.id">
            <NuxtLink :to="`/portal/projects/${p.id}`" class="card bg-base-100 h-full flex flex-col gap-3 px-5 py-5 hover:shadow-[4px_4px_0_var(--shadow-ink)] [overflow-wrap:anywhere]">
              <span class="flex items-start gap-3">
                <span class="mr-auto text-lg font-bold">{{ p.name }}</span>
                <span class="badge shrink-0" :class="waitingFor(p.id).length ? 'bg-(--tone-sand)' : 'bg-(--tone-sage)'">{{ t(waitingFor(p.id).length ? 'portalAsks.yourTurn' : 'portal.home.ourTurn') }}</span>
              </span>
              <span v-if="p.milestones.length" class="flex gap-1.5" aria-hidden="true">
                <i v-for="m in p.milestones" :key="m.id" class="h-2 flex-1 rounded-full border border-(--edge)" :class="m.done ? 'bg-(--ink)' : m.id === p.currentMilestoneId ? 'bg-(--tone-sky)' : 'bg-base-100'" />
              </span>
              <span v-if="current(p) || next(p)">
                <b v-if="current(p)">{{ current(p)!.title }}</b><span v-if="next(p)" class="muted"><template v-if="current(p)"> · </template>{{ next(p) }}</span>
              </span>
              <span v-else-if="p.objective" class="line-clamp-2 muted">{{ p.objective }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
      <ul v-if="finished.length" class="flex flex-col gap-4" :aria-label="t('portal.closedProjects')">
        <li v-for="p in finished" :key="p.id">
          <NuxtLink :to="`/portal/projects/${p.id}`" class="card bg-base-100 flex !flex-row items-center gap-4 px-5 py-4 hover:shadow-[4px_4px_0_var(--shadow-ink)]">
            <span class="size-10 shrink-0 grid place-items-center rounded-field border border-(--edge) bg-(--tone-sage)" aria-hidden="true"><AppIcon name="check" :size="20" /></span>
            <span class="mr-auto min-w-0 [overflow-wrap:anywhere]"><b class="block">{{ p.name }}</b><span class="text-meta muted">{{ t('portal.home.finished') }}</span></span>
            <AppIcon name="right" class="shrink-0" />
          </NuxtLink>
        </li>
      </ul>
    </template>
  </div>
</template>
