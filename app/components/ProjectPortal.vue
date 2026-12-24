<script setup lang="ts">
// The project's «Portal» tab (v0.48.0, client-portal): whether the client can look in and who does, what is prepared
// and not published yet, and publishing it together. Writing needs only seeing the project; publishing, the permission.
import { PORTAL_KIND_ICONS, listNames, type PortalDraft, type PortalEntry, type ProjectPortalView } from '~/utils/portal-team'
import { draftKey } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, canPublish: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const [
  { data: portal, refresh, error },
  { data: history, refresh: refreshHistory },
] = await Promise.all([
  useRead<ProjectPortalView>(() => `/api/v1/projects/${props.projectId}/portal`),
  useRead<PortalEntry[]>(() => `/api/v1/projects/${props.projectId}/portal/publications`, { default: () => [] }),
])
/** «N canvis publicats», until anything else changes. */
const justPublished = ref(0)
const reload = async () => {
  justPublished.value = 0
  await Promise.all([refresh(), refreshHistory()])
  emit('changed')
}

const drafts = computed(() => portal.value?.drafts ?? [])
const readers = computed(() => portal.value?.readers.map(r => r.name) ?? [])

// ---- one dialog at a time; the editor opened from the review goes back to it with that draft ticked
type Open = { dialog: 'history' } | { dialog: 'review', opened?: string | null } | { dialog: 'editor', kind: 'info' | 'update', draft?: PortalDraft, fromReview?: boolean }
const open = ref<Open | null>(null)
const close = () => { open.value = null }
function write(kind: 'info' | 'update', draft?: PortalDraft, fromReview = false) {
  open.value = { dialog: 'editor', kind, draft: draft ?? (kind === 'info' ? drafts.value.find(d => d.kind === 'info') : undefined), fromReview }
}
async function saved(id: string) {
  const { kind, fromReview } = open.value as Extract<Open, { dialog: 'editor' }>
  open.value = null
  await reload()
  if (fromReview) open.value = { dialog: 'review', opened: draftKey({ kind, id }) }
  else toasts.success(t('common.saved'))
}
function closeEditor() {
  const { fromReview } = open.value as Extract<Open, { dialog: 'editor' }>
  open.value = fromReview ? { dialog: 'review' } : null
}
async function published(count: number) {
  open.value = null
  toasts.success(t('portalTeam.published', { n: count }, count))
  await reload()
  justPublished.value = count
}

async function discardDraft(d: PortalDraft) {
  if (!await confirm({ title: t('portalTeam.discardTitle'), text: t(`portalTeam.discardText.${d.kind}`), confirmLabel: t('portalTeam.discard'), danger: true })) return
  try { await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/drafts/${d.kind}/${d.id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await reload()
}
const title = (d: PortalDraft) => (d.kind === 'info' ? d.text ?? t('portalTeam.noSentence') : d.kind === 'contact' ? d.title || t('portalTeam.noContact') : d.title || t(`portalTeam.kinds.${d.kind}`))
</script>

<template>
  <LoadError v-if="error" @retry="refresh()" />
  <p v-else-if="portal && !portal.eligible" class="card bg-base-100 card-body text-sm">{{ t('portalTeam.notEligible') }}</p>
  <div v-else-if="portal" class="flex flex-col gap-3 sm:gap-4">
    <section class="card bg-base-100" :aria-label="t('projectView.leaves.portal')">
      <div class="card-body !flex-row flex-wrap items-center gap-x-4 gap-y-2 !py-3 text-sm">
        <span class="badge gap-1" :class="portal.state === 'open' ? 'badge-success' : portal.state === 'paused' ? 'badge-error' : 'badge-ghost'">
          <AppIcon :name="portal.state === 'open' ? 'check' : portal.state === 'paused' ? 'pause' : 'lock'" :size="12" />{{ t(`portalTeam.state.${portal.state}`) }}
        </span>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 flex-1 basis-56">
          <span v-if="readers.length" class="flex -space-x-1.5"><AvatarDot v-for="(n, i) in readers.slice(0, 4)" :key="i" :name="n" /></span>
          <span class="[overflow-wrap:anywhere]">{{ !readers.length ? t('portalTeam.nobody') : t(portal.state === 'open' ? 'portalTeam.enters' : 'portalTeam.willEnter', { names: listNames(readers) }, readers.length) }}</span>
          <span v-if="portal.pending.length" class="muted">{{ t('portalTeam.pending', { n: portal.pending.length }, portal.pending.length) }}</span>
          <NuxtLink v-if="portal.state !== 'open' && canPublish" :to="{ query: { ...$route.query, tab: 'portalCard' } }" class="link font-medium">{{ t('portalTeam.activate') }}</NuxtLink>
        </div>
        <span class="muted flex items-center gap-1.5"><AppIcon name="lock" :size="14" />{{ t('portalTeam.neverShown') }}</span>
      </div>
    </section>

    <div class="rounded-box bg-base-content text-base-100 px-4 py-3 flex flex-wrap items-center gap-3">
      <p class="mr-auto basis-56 flex-1" role="status">
        <template v-if="justPublished">
          <span class="font-semibold inline-flex items-center gap-1.5"><AppIcon name="check" :size="16" />{{ t('portalTeam.published', { n: justPublished }, justPublished) }}</span>
          <span v-if="drafts.length"> · {{ t('portalTeam.left', { n: drafts.length }) }}</span>
        </template>
        <span v-else-if="drafts.length" class="font-semibold">{{ t('portalTeam.prepared', { n: drafts.length }, drafts.length) }}</span>
        <span v-else>{{ t('portalTeam.allPublished') }}</span>
        <span v-if="drafts.length && !canPublish" class="block text-sm opacity-80">{{ t('portalTeam.onlyPublishers') }}</span>
      </p>
      <button type="button" class="btn btn-sm btn-ghost !text-base-100 underline underline-offset-4 pointer-coarse:h-11" @click="open = { dialog: 'history' }">{{ t('portalTeam.history') }}</button>
      <button v-if="canPublish && drafts.length" type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" @click="open = { dialog: 'review' }">{{ t('portalTeam.review') }}</button>
    </div>

    <div class="grid gap-3 sm:gap-4 items-start lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section class="card bg-base-100" aria-labelledby="portal-add">
        <div class="card-body gap-3">
          <h2 id="portal-add" class="card-title">{{ t('portalTeam.add') }}</h2>
          <div class="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
            <button type="button" class="btn h-auto py-3 flex-col items-start gap-1 text-left" @click="write('info')">
              <span class="flex items-center gap-1.5 font-semibold"><AppIcon :name="PORTAL_KIND_ICONS.info" :size="16" />{{ t('portalTeam.say') }}</span>
              <span class="text-meta muted font-normal">{{ t('portalTeam.sayHelp') }}</span>
            </button>
            <button type="button" class="btn h-auto py-3 flex-col items-start gap-1 text-left" @click="write('update')">
              <span class="flex items-center gap-1.5 font-semibold"><AppIcon :name="PORTAL_KIND_ICONS.update" :size="16" />{{ t('portalTeam.news') }}</span>
              <span class="text-meta muted font-normal">{{ t('portalTeam.newsHelp') }}</span>
            </button>
          </div>
        </div>
      </section>
      <section class="card bg-base-100 min-w-0" aria-labelledby="portal-drafts">
        <div class="card-body gap-1">
          <h2 id="portal-drafts" class="card-title">{{ t('portalTeam.drafts') }}</h2>
          <p v-if="!drafts.length" class="text-sm muted">{{ t('portalTeam.noDrafts') }}</p>
          <ul v-else class="rows">
            <li v-for="d in drafts" :key="draftKey(d)" class="flex flex-wrap items-start gap-x-3 gap-y-2">
              <AppIcon :name="PORTAL_KIND_ICONS[d.kind]" :size="16" class="mt-0.5" />
              <div class="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
                <p class="text-sm font-semibold line-clamp-2">{{ title(d) }}</p>
                <p class="text-meta muted">{{ t(`portalTeam.kinds.${d.kind}`) }}<template v-if="d.mine"> · {{ t('portalTeam.yours') }}</template><template v-else-if="d.authorName"> · {{ t('portalTeam.of', { name: d.authorName }) }}</template></p>
              </div>
              <div class="flex gap-1 ml-auto">
                <button v-if="d.kind === 'info' || d.kind === 'update'" type="button" class="btn btn-sm pointer-coarse:h-11" @click="write(d.kind, d)">{{ t('common.edit') }}<span class="sr-only">: {{ title(d) }}</span></button>
                <button type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="discardDraft(d)">{{ t('portalTeam.discard') }}<span class="sr-only">: {{ title(d) }}</span></button>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </div>

    <PortalDraftEditor v-if="open?.dialog === 'editor'" :project-id="projectId" :kind="open.kind" :portal="portal" :draft="open.draft" @close="closeEditor" @saved="saved" />
    <PortalPublishDialog
      v-else-if="open?.dialog === 'review'" :project-id="projectId" :portal="portal" :opened="open.opened"
      @close="close" @edit="d => write(d.kind as 'info' | 'update', d, true)" @published="published" @stale="reload"
    />
    <PortalHistoryDialog v-else-if="open?.dialog === 'history'" :project-id="projectId" :portal="portal" :entries="history" :can-publish="canPublish" @close="close" @withdrawn="reload" />
  </div>
</template>
