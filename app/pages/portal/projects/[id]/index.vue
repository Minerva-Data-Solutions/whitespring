<script setup lang="ts">
// One project's home (client-portal OR-4): what waits for the client, where the project stands and who to talk to. A
// finished one is what the client keeps. Only what is published is drawn: nothing missing leaves a gap (B36).
import type { NewsItem, PortalHome, ProjectHome } from '~/utils/portal-home'

definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
const pid = String(useRoute().params.id)
const [{ data: p, error, refresh }, { data: home, refresh: refreshHome, error: homeError }, { data: news, refresh: refreshNews, error: newsError }, { data: files, refresh: refreshFiles }] = await Promise.all([
  useRead<ProjectHome>(`/api/v1/portal/projects/${pid}`),
  useRead<PortalHome>('/api/v1/portal/home'),
  useRead<NewsItem[]>(`/api/v1/portal/projects/${pid}/news`, { default: () => [] }),
  useRead(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] }),
])
const waiting = computed(() => home.value?.waiting.filter(w => w.projectId === pid) ?? [])
const preparing = computed(() => home.value?.projects.find(x => x.id === pid)?.preparing[0])
// With one project there is nothing to go back to: «Els teus projectes» would bring the client straight here.
const several = computed(() => (home.value?.projects.length ?? 0) > 1)
const changed = () => Promise.all([refreshHome(), refreshFiles()])
const address = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
useHead({ title: () => p.value?.name ?? t('portal.title') })
</script>

<template>
  <div class="flex flex-col gap-4.5 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="p.name" :back="several ? { to: '/portal', label: t('portal.back') } : undefined" />

      <template v-if="p.closed">
        <section class="flex items-center gap-4 rounded-box border-[1.5px] border-(--edge) bg-[color-mix(in_oklab,var(--tone-sage)_45%,var(--color-base-100))] px-4 py-4 sm:px-6" aria-labelledby="h-done">
          <span class="size-10 shrink-0 grid place-items-center rounded-full border border-(--edge) bg-(--tone-sage)" aria-hidden="true"><AppIcon name="check" :size="22" /></span>
          <div>
            <h2 id="h-done" class="section-title">{{ t('portal.finished.title') }}</h2>
            <p>{{ t('portal.finished.text') }}</p>
          </div>
        </section>
        <section v-if="files.length" class="flex flex-col gap-4" aria-labelledby="h-final">
          <h2 id="h-final" class="section-title">{{ t('portal.finished.files') }}</h2>
          <ul class="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-3 sm:gap-4.5">
            <li v-for="d in files" :key="d.id">
              <NuxtLink :to="`/portal/projects/${pid}/files/${d.id}`" class="card bg-base-100 h-full overflow-hidden flex flex-col hover:shadow-[3px_3px_0_var(--shadow-ink)]">
                <span class="h-28 sm:h-33 grid place-items-center bg-base-200 border-b border-(--edge) overflow-hidden" aria-hidden="true">
                  <img v-if="d.versions[0]!.view === 'image'" :src="`/api/v1/portal/deliverable-versions/${d.versions[0]!.id}/file?view=1`" alt="" loading="lazy" class="size-full object-cover">
                  <AppIcon v-else :name="d.versions[0]!.url ? 'external' : d.versions[0]!.view === 'pdf' ? 'invoice' : 'upload'" :size="28" />
                </span>
                <span class="px-3.5 pt-3 pb-3.5 [overflow-wrap:anywhere]">
                  <b class="block">{{ d.title }}</b>
                  <span class="text-meta muted">{{ t('portal.versionAt', { n: d.versions[0]!.number, date: day(d.versions[0]!.publishedAt) }) }}</span>
                </span>
              </NuxtLink>
            </li>
          </ul>
        </section>
        <!-- Only a finished project shows an address: the contact's, or else the company's support one (B37). -->
        <section v-if="p.contactEmail" class="card bg-base-100 flex !flex-row flex-wrap items-center gap-4 px-4 py-5 sm:px-6" aria-labelledby="h-more">
          <AvatarDot v-if="p.contact" :name="p.contact.name" size="lg" />
          <div class="mr-auto min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
            <h2 id="h-more" class="font-bold">{{ t('portal.finished.more', { project: p.name }) }}</h2>
            <p class="muted">{{ p.contact ? t('portal.finished.mail', { name: p.contact.name }) : t('portal.finished.mailUs') }}</p>
          </div>
          <a :href="`mailto:${p.contactEmail}`" class="btn max-sm:w-full h-auto min-h-11 py-2 [overflow-wrap:anywhere]"><AppIcon name="mail" :size="16" />{{ p.contactEmail }}</a>
        </section>
        <LoadError v-if="newsError" compact @retry="refreshNews()" />
        <PortalNews v-else-if="news.length" :project-id="pid" :items="news" />
      </template>

      <template v-else>
        <LoadError v-if="homeError" compact @retry="refreshHome()" />
        <template v-else>
          <PortalYourTurn :items="waiting" @changed="changed" />
          <PortalCalm v-if="!waiting.length" :preparing="preparing" />
        </template>

        <section v-if="p.objective || p.milestones.length" class="card bg-base-100 flex flex-col gap-6 px-4 py-4 sm:px-6 sm:py-5" :aria-label="t('portal.path.title')">
          <div v-if="p.objective" class="flex items-start gap-3">
            <AvatarDot v-if="p.contact" :name="p.contact.name" size="md" />
            <div class="min-w-0 [overflow-wrap:anywhere]">
              <p class="whitespace-pre-line text-[1.0625rem] leading-relaxed">{{ p.objective }}</p>
              <p v-if="p.publishedAt" class="text-meta muted">{{ day(p.publishedAt) }}</p>
            </div>
          </div>
          <PortalPath v-if="p.milestones.length" :steps="p.milestones" :current-id="p.currentMilestoneId" />
        </section>

        <div class="grid gap-4.5 sm:gap-6 items-start" :class="news.length || newsError ? 'min-[861px]:grid-cols-[minmax(0,1fr)_18.75rem]' : ''">
          <LoadError v-if="newsError" compact @retry="refreshNews()" />
          <PortalNews v-else-if="news.length" :project-id="pid" :items="news" />
          <div class="grid gap-4.5 sm:gap-6 items-start min-w-0" :class="news.length || newsError ? '' : 'sm:grid-cols-2'">
            <section class="card bg-base-100 flex flex-col gap-3.5 px-4 py-4 sm:px-6 sm:py-5" :aria-label="t('portal.contact.label')">
              <div v-if="p.contact" class="flex items-center gap-3">
                <AvatarDot :name="p.contact.name" size="lg" />
                <p class="min-w-0 [overflow-wrap:anywhere]"><b class="block">{{ p.contact.name }}</b><span class="text-meta muted">{{ t('portal.contact.leads') }}</span></p>
              </div>
              <NuxtLink :to="`/portal/projects/${pid}/conversations?new=1`" class="btn w-full pointer-coarse:h-11"><AppIcon name="chat" :size="16" />{{ t('portal.contact.write') }}</NuxtLink>
            </section>
            <section v-if="p.links.length" class="card bg-base-100 px-4 py-4 sm:px-6 sm:py-5" aria-labelledby="h-links">
              <h2 id="h-links" class="section-title">{{ t('portal.links.title') }}</h2>
              <ul class="divide-y divide-(--line)">
                <li v-for="l in p.links" :key="l.id">
                  <a :href="l.url" target="_blank" rel="noopener noreferrer" class="flex items-center gap-3 py-3 min-h-11 group">
                    <AppIcon name="link" :size="18" class="shrink-0" />
                    <span class="mr-auto min-w-0 [overflow-wrap:anywhere]"><b class="block group-hover:underline underline-offset-4">{{ l.title }}</b><span class="text-meta muted">{{ address(l.url) }}</span></span>
                    <AppIcon name="external" :size="15" class="shrink-0" /><span class="sr-only">{{ t('portal.links.newTab') }}</span>
                  </a>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
