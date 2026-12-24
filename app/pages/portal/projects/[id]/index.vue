<script setup lang="ts">
definePageMeta({ layout: 'portal' })
const { t } = useI18n()
const { day } = useFormat()
const route = useRoute()
const pid = String(route.params.id)
const documents = useTemplateRef<{ reload: () => unknown }>('documents')
const [{ data: p, error, refresh }, { data: updates, error: updatesError, refresh: refreshUpdates }] = await Promise.all([
  useRead(`/api/v1/portal/projects/${pid}`),
  useRead(`/api/v1/portal/projects/${pid}/updates`, { default: () => [] }),
])
const { data: deliverables, refresh: refreshDeliverables, error: deliverablesError } = await useRead(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] })

/** What the latest version of a file waits for, in words and tone. */
function state(d: (typeof deliverables.value)[number]) {
  const v = d.versions[0]!
  if (!v.approvalRequested) return { label: t('portal.fileState.info'), tone: 'badge-ghost' }
  if (v.decision.state === 'approved') return { label: t('decision.state.approved'), tone: 'badge-success' }
  if (v.decision.state === 'changes_requested') return { label: t('decision.state.changes_requested'), tone: 'badge-info' }
  return v.canDecide ? { label: t('portal.fileState.yours'), tone: 'badge-warning' } : { label: t('portal.fileState.unanswered'), tone: 'badge-ghost' }
}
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
      <PortalAsks :project-id="pid" @changed="documents?.reload()" />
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
          <ul v-else class="rows">
            <li v-for="d in deliverables" :key="d.id">
              <NuxtLink :to="`/portal/projects/${pid}/files/${d.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 group">
                <span class="flex-1 min-w-40">
                  <span class="block font-bold break-words group-hover:underline underline-offset-4">{{ d.title }}</span>
                  <span class="text-meta muted">{{ t('portal.versionAt', { n: d.versions[0]!.number, date: day(d.versions[0]!.publishedAt) }) }}</span>
                </span>
                <span class="badge" :class="state(d).tone">{{ state(d).label }}</span>
                <AppIcon name="right" />
              </NuxtLink>
            </li>
          </ul>
        </div>
      </section>
      <PortalRequests :project-id="pid" :closed="p.closed" />
      <PortalDocuments ref="documents" :project-id="pid" :closed="p.closed" />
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
