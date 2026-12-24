<script setup lang="ts">
// «Novetats»: what the team told and the versions it shared, newest first. Only the version the client sees now can be opened.
import type { NewsItem } from '~/utils/portal-home'

defineProps<{ projectId: string, items: NewsItem[] }>()
const { t } = useI18n()
const { day } = useFormat()
</script>

<template>
  <section class="card bg-base-100 relative px-4 py-4 sm:px-6 sm:py-5" aria-labelledby="h-news">
    <PortalMark kind="update" section="add" :name="t('portal.news.title')" />
    <h2 id="h-news" class="section-title">{{ t('portal.news.title') }}</h2>
    <ul class="divide-y divide-(--line)">
      <li v-for="n in items" :key="n.id" class="team-host grid grid-cols-[2.125rem_minmax(0,1fr)] gap-x-3.5 py-4 first:pt-3 last:pb-0">
        <span class="size-8.5 rounded-field border border-(--edge) grid place-items-center" :class="n.kind === 'version' ? 'bg-(--tone-sand)' : 'bg-(--tone-sage)'" aria-hidden="true"><AppIcon :name="n.kind === 'version' ? 'image' : 'chat'" :size="16" /></span>
        <article class="min-w-0 [overflow-wrap:anywhere]">
          <h3 v-if="n.kind === 'version'" class="font-bold">{{ t('portal.news.version', { title: n.title, n: n.number }) }}</h3>
          <h3 v-else-if="n.title" class="font-bold">{{ n.title }}</h3>
          <!-- Rendered and sanitised on the server (services/markdown.ts): no raw HTML, images or scripts. -->
          <div v-if="n.bodyHtml" class="[&_a]:link [&_p+p]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" v-html="n.bodyHtml" />
          <p v-if="n.kind === 'version' && n.latest">
            <NuxtLink :to="`/portal/projects/${projectId}/files/${n.deliverableId}`" class="link font-semibold inline-flex items-center min-h-6 pointer-coarse:min-h-11">{{ t('portal.news.see') }}<span class="sr-only">: {{ n.title }}</span></NuxtLink>
          </p>
          <p class="text-meta muted">{{ day(n.publishedAt) }}</p>
          <PortalMark :kind="n.kind" :id="n.id" :name="n.title ?? undefined" />
        </article>
      </li>
    </ul>
  </section>
</template>
