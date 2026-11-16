<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
const route = useRoute()
const pid = String(route.params.id)
const [{ data: p, error, refresh }, { data: updates, error: updatesError, refresh: refreshUpdates }] = await Promise.all([
  useFetch(`/api/v1/portal/projects/${pid}`),
  useFetch(`/api/v1/portal/projects/${pid}/updates`, { default: () => [] }),
])
const { data: deliverables, refresh: refreshDeliverables, error: deliverablesError } = await useFetch(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] })
// A decision with a comment adds to the client thread: remount the threads so they show it.
const threadKey = ref(0)
async function decided() { await refreshDeliverables(); threadKey.value++ }
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
useHead({ title: () => p.value?.name ?? t('portal.title') })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageError v-if="error" :error="error" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh()" />
    <template v-else-if="p">
      <PageHeader :title="p.name" :back="{ to: '/portal', label: t('portal.back') }">
        <template v-if="p.status" #actions><span class="badge">{{ t(`portalStatus.${p.status}`) }}</span></template>
      </PageHeader>
      <div v-if="p.closed" role="status" class="alert alert-info"><span>{{ t('portal.closedNotice') }}</span></div>
      <section class="card bg-base-100">
        <div class="card-body gap-2">
          <p class="whitespace-pre-line text-lg">{{ p.objective ?? t('portal.noInfo') }}</p>
          <p v-if="p.publishedAt" class="text-meta muted">{{ t('portal.updated', { date: day(p.publishedAt) }) }}</p>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-del">
        <div class="card-body gap-3">
          <h2 id="h-del" class="card-title">{{ t('portal.deliverables') }}</h2>
          <LoadError v-if="deliverablesError" compact @retry="refreshDeliverables()" />
          <p v-else-if="!deliverables.length" class="text-sm muted">{{ t('portal.noDeliverables') }}</p>
          <div v-for="d in deliverables" :key="d.id">
            <h3 class="font-bold">{{ d.title }}</h3>
            <ul class="flex flex-col gap-2 mt-1">
              <li v-for="(v, i) in d.versions" :key="v.id" class="text-sm">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-mono">v{{ v.number }}</span>
                  <span v-if="i === 0" class="badge badge-sm badge-primary">{{ t('portal.latest') }}</span>
                  <a v-if="v.file" :href="`/api/v1/portal/deliverable-versions/${v.id}/file`" class="link">{{ t('portal.download') }} {{ v.file.name }}</a>
                  <span v-if="v.file" class="muted">{{ kb(v.file.size) }}</span>
                  <span class="text-meta muted">{{ day(v.publishedAt) }}</span>
                </div>
                <!-- Rendered and sanitised on the server (services/markdown.ts). -->
                <div v-if="v.noteHtml" class="mt-1 [&_a]:link" v-html="v.noteHtml" />
                <VersionDecision v-if="i === 0 || v.decision.state !== 'pending'" class="mt-2" :version-id="v.id" :number="v.number" :decision="v.decision" :can-decide="v.canDecide" @decided="decided" />
              </li>
            </ul>
            <details class="mt-2">
              <summary class="cursor-pointer text-sm opacity-80">{{ t('comments.title') }}</summary>
              <PortalComments :key="`${d.id}-${threadKey}`" :deliverable-id="d.id" :read-only="p.closed" />
            </details>
          </div>
        </div>
      </section>
      <PortalRequests :project-id="pid" :closed="p.closed" />
      <PortalDocuments :project-id="pid" :closed="p.closed" />
      <section class="card bg-base-100" aria-labelledby="h-up">
        <div class="card-body gap-3">
          <h2 id="h-up" class="card-title">{{ t('portal.updates') }}</h2>
          <LoadError v-if="updatesError" compact @retry="refreshUpdates()" />
          <p v-else-if="!updates.length" class="text-sm muted">{{ t('portal.noUpdates') }}</p>
          <article v-for="u in updates" :key="u.id" class="border-b border-[var(--line)] pb-4 last:border-0 last:pb-0">
            <h3 v-if="u.title" class="font-bold">{{ u.title }}</h3>
            <p class="text-meta muted">{{ day(u.publishedAt) }}</p>
            <!-- Rendered and sanitised on the server (services/markdown.ts): no raw HTML, images or scripts. -->
            <div class="prose-sm mt-1 [&_a]:link" v-html="u.bodyHtml" />
          </article>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-ms">
        <div class="card-body">
          <h2 id="h-ms" class="card-title">{{ t('portal.milestones') }}</h2>
          <p v-if="!p.milestones.length" class="text-sm muted">{{ t('portal.noMilestones') }}</p>
          <ol v-else class="rows">
            <li v-for="m in p.milestones" :key="m.id" class="flex items-center gap-3">
              <span class="badge badge-sm" :class="m.done ? 'badge-success' : 'badge-ghost'">{{ m.done ? t('portal.done') : day(m.dueDate) }}</span>
              <span :class="{ 'line-through opacity-70': m.done }">{{ m.title }}</span>
            </li>
          </ol>
        </div>
      </section>
    </template>
  </div>
</template>
