<script setup lang="ts">
// The project's «Portal» tab (v0.48.0, client-portal): whether the client can look in and who does, what is prepared
// and not published yet, and publishing it together. Writing needs only seeing the project; publishing, the permission.
import { EDITABLE, PORTAL_KIND_ICONS, listNames, type LinkDraft, type PortalDraft, type PortalEntry, type PortalKind, type ProjectPortalView, type TeamDeliverable } from '~/utils/portal-team'
import type { TeamAsk } from '~/utils/portal-asks'
import { draftKey } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, canPublish: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const [
  { data: portal, refresh, error },
  { data: history, refresh: refreshHistory },
  { data: files, refresh: refreshFiles },
  { data: asks, refresh: refreshAsks },
] = await Promise.all([
  useRead<ProjectPortalView>(() => `/api/v1/projects/${props.projectId}/portal`),
  useRead<PortalEntry[]>(() => `/api/v1/projects/${props.projectId}/portal/publications`, { default: () => [] }),
  useRead<TeamDeliverable[]>(() => `/api/v1/projects/${props.projectId}/deliverables`, { default: () => [] }),
  useRead<TeamAsk[]>(() => `/api/v1/projects/${props.projectId}/asks`, { default: () => [] }),
])
/** «N canvis publicats», until anything else changes. */
const justPublished = ref(0)
const reload = async () => {
  justPublished.value = 0
  await Promise.all([refresh(), refreshHistory(), refreshFiles(), refreshAsks()])
  emit('changed')
}

const drafts = computed(() => portal.value?.drafts ?? [])
const readers = computed(() => portal.value?.readers.map(r => r.name) ?? [])

// ---- one dialog at a time; the editor opened from the review goes back to it with that draft ticked
type Open = { dialog: 'history' } | { dialog: 'review', opened?: string | null } | { dialog: 'editor', kind: 'info' | 'update', draft?: PortalDraft, fromReview?: boolean }
  | { dialog: 'version', deliverableId?: string, versionId?: string, fromReview?: boolean } | { dialog: 'ask', askId?: string, fromReview?: boolean }
  | { dialog: 'link', link?: LinkDraft, fromReview?: boolean } | { dialog: 'milestone' | 'contact', fromReview?: boolean }
type Editing = Exclude<Open, { dialog: 'history' | 'review' }>
const open = ref<Open | null>(null)
const editing = computed(() => {
  if (open.value?.dialog !== 'version') return {}
  const { deliverableId, versionId } = open.value
  const deliverable = files.value.find(d => (deliverableId ? d.id === deliverableId : d.versions.some(v => v.id === versionId)))
  return { deliverable, draft: deliverable?.versions.find(v => v.id === versionId) }
})
const close = () => { open.value = null }
function write(kind: 'info' | 'update', draft?: PortalDraft, fromReview = false) {
  open.value = { dialog: 'editor', kind, draft: draft ?? (kind === 'info' ? drafts.value.find(d => d.kind === 'info') : undefined), fromReview }
}
function edit(d: PortalDraft, fromReview = false) {
  if (d.kind === 'version') open.value = { dialog: 'version', versionId: d.id, fromReview }
  else if (d.kind === 'ask') open.value = { dialog: 'ask', askId: d.id, fromReview }
  else if (d.kind === 'link') open.value = { dialog: 'link', link: asLink(d), fromReview }
  else if (d.kind === 'info' || d.kind === 'update') write(d.kind, d, fromReview)
}
const asLink = (d: PortalDraft): LinkDraft => ({ id: d.id, title: d.title, url: d.url!, revision: d.revision })
/** A published link is changed through the replacement being prepared, if there is one already. */
function editPublishedLink(e: PortalEntry) {
  const draft = drafts.value.find(d => d.kind === 'link' && d.replacesId === e.id)
  open.value = { dialog: 'link', link: draft ? asLink(draft) : { id: e.id, title: e.title!, url: e.link!.url, revision: e.link!.version } }
}
/** `id` is the draft to show in the review again; none when the change left no draft. */
async function saved(id: string | undefined) {
  const was = open.value as Editing
  const kind: PortalKind = was.dialog === 'editor' ? was.kind : was.dialog
  const { fromReview } = was
  open.value = null
  await reload()
  if (fromReview) open.value = { dialog: 'review', opened: id ? draftKey({ kind, id }) : undefined }
  else toasts.success(t('common.saved'))
}
function closeEditor() {
  const { fromReview } = open.value as Editing
  open.value = fromReview ? { dialog: 'review' } : null
}
async function published(count: number) {
  open.value = null
  toasts.success(t('portalTeam.published', { n: count }, count))
  await reload()
  justPublished.value = count
}

/** A new draft from an earlier, withdrawn or left-behind version. */
async function copy(versionId: string, fromReview = false) {
  open.value = null
  let made: { id: string, number: number } | undefined
  try { made = await $fetch<{ id: string, number: number }>(`/api/v1/deliverable-versions/${versionId}/copy` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
  await reload()
  if (made) toasts.success(t('portalTeam.copied', { n: made.number }))
  if (fromReview) open.value = { dialog: 'review', opened: made && draftKey({ kind: 'version', id: made.id }) }
}
const peeked = ref<PortalDraft | null>(null)

async function discardDraft(d: PortalDraft) {
  if (!await confirm({ title: t('portalTeam.discardTitle'), text: t(`portalTeam.discardText.${d.kind}`), confirmLabel: t('portalTeam.discard'), danger: true })) return
  try { await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/drafts/${d.kind}/${d.id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await reload()
}
/** The person the client should see, or is about to, who can no longer be named. */
const lostContact = computed(() => [portal.value?.contact.draft, portal.value?.contact.published].find(c => c && !c.valid))
const TILES: { label: string, kind: PortalKind, tone: string, start: () => void }[] = [
  { label: 'say', kind: 'info', tone: 'bg-base-200', start: () => write('info') },
  { label: 'news', kind: 'update', tone: 'bg-(--tone-sage)', start: () => write('update') },
  { label: 'file', kind: 'version', tone: 'bg-(--tone-sand)', start: () => { open.value = { dialog: 'version' } } },
  { label: 'kinds.ask', kind: 'ask', tone: 'bg-(--tone-lilac)', start: () => { open.value = { dialog: 'ask' } } },
  { label: 'kinds.milestone', kind: 'milestone', tone: 'bg-(--tone-sky)', start: () => { open.value = { dialog: 'milestone' } } },
  { label: 'linkForm.tile', kind: 'link', tone: 'bg-(--tone-teal)', start: () => { open.value = { dialog: 'link' } } },
  { label: 'kinds.contact', kind: 'contact', tone: 'bg-(--tone-rose)', start: () => { open.value = { dialog: 'contact' } } },
]
const title = (d: PortalDraft) => (d.kind === 'info' ? d.text ?? t('portalTeam.noSentence') : d.kind === 'contact' ? d.title || t('portalTeam.noContact')
  : d.kind === 'version' ? t('portalTeam.versionTitle', { title: d.title, n: d.number }) : d.title || t(`portalTeam.kinds.${d.kind}`))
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

    <div v-if="lostContact" class="alert alert-warning flex flex-wrap items-center gap-3" role="status">
      <AppIcon name="warn" :size="16" />
      <p class="mr-auto basis-56 flex-1 text-sm">{{ t('portalTeam.contactForm.lost', { name: lostContact.name }) }}</p>
      <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="open = { dialog: 'contact' }">{{ t('portalTeam.contactForm.choose') }}</button>
    </div>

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
      <PortalTurns :asks="asks" :files="files" :portal="portal" :can-publish="canPublish" @changed="reload">
        <section class="card bg-base-100" aria-labelledby="portal-add">
          <div class="card-body gap-3">
            <h2 id="portal-add" class="card-title">{{ t('portalTeam.add') }}</h2>
            <ul class="grid grid-cols-3 gap-2">
              <li v-for="tile in TILES" :key="tile.kind" class="first:col-span-3">
                <button type="button" class="btn h-full w-full min-h-20 py-2 px-1 flex-col gap-1.5 [li:first-child>&]:min-h-11 [li:first-child>&]:flex-row" @click="tile.start()">
                  <span class="grid place-items-center size-8 shrink-0 rounded-field border border-(--edge)" :class="tile.tone"><AppIcon :name="PORTAL_KIND_ICONS[tile.kind]" :size="16" /></span>
                  <span class="text-meta font-semibold text-center leading-tight">{{ t(`portalTeam.${tile.label}`) }}</span>
                </button>
              </li>
            </ul>
          </div>
        </section>
      </PortalTurns>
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
                <p v-if="d.newerPublished" class="text-meta flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ t('portalTeam.blocked', { n: d.newerPublished }) }}</p>
              </div>
              <div class="flex flex-wrap gap-1 ml-auto">
                <button v-if="d.newerPublished" type="button" class="btn btn-sm pointer-coarse:h-11" @click="copy(d.id)">{{ t('portalTeam.makeVersion', { n: d.nextNumber }) }}<span class="sr-only">: {{ title(d) }}</span></button>
                <template v-else>
                  <button v-if="d.kind === 'version' && (d.file || d.url)" type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="peeked = d">{{ t('portalTeam.peek') }}<span class="sr-only">: {{ title(d) }}</span></button>
                  <button v-if="EDITABLE.includes(d.kind)" type="button" class="btn btn-sm pointer-coarse:h-11" @click="edit(d)">{{ t('common.edit') }}<span class="sr-only">: {{ title(d) }}</span></button>
                </template>
                <button type="button" class="btn btn-ghost btn-sm pointer-coarse:h-11" @click="discardDraft(d)">{{ t('portalTeam.discard') }}<span class="sr-only">: {{ title(d) }}</span></button>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </div>

    <PortalPeekDialog v-if="peeked" :title="title(peeked)" :url="peeked.url" :file="peeked.file" @close="peeked = null" />
    <PortalDraftEditor v-if="open?.dialog === 'editor'" :project-id="projectId" :kind="open.kind" :portal="portal" :draft="open.draft" @close="closeEditor" @saved="saved" />
    <PortalAskDialog v-else-if="open?.dialog === 'ask'" :project-id="projectId" :ask="asks.find(a => a.id === (open as { askId?: string }).askId)" :readers="readers" @close="closeEditor" @saved="saved" />
    <PortalVersionDialog v-else-if="open?.dialog === 'version'" :project-id="projectId" :deliverable="editing.deliverable" :draft="editing.draft" @close="closeEditor" @saved="saved" />
    <PortalPublishDialog
      v-else-if="open?.dialog === 'review'" :project-id="projectId" :portal="portal" :opened="open.opened"
      @close="close" @edit="d => edit(d, true)" @copy="id => copy(id, true)" @published="published" @stale="reload"
    />
    <PortalMilestonesDialog v-else-if="open?.dialog === 'milestone'" :project-id="projectId" @close="closeEditor" @saved="saved" />
    <PortalLinkDialog v-else-if="open?.dialog === 'link'" :project-id="projectId" :link="open.link" @close="closeEditor" @saved="saved" />
    <PortalContactDialog v-else-if="open?.dialog === 'contact'" :project-id="projectId" :portal="portal" @close="closeEditor" @saved="saved" />
    <PortalHistoryDialog
      v-else-if="open?.dialog === 'history'" :project-id="projectId" :portal="portal" :entries="history" :files="files" :can-publish="canPublish"
      @close="close" @changed="reload" @next="deliverableId => open = { dialog: 'version', deliverableId }" @copy="id => copy(id)" @link="editPublishedLink"
    />
  </div>
</template>
