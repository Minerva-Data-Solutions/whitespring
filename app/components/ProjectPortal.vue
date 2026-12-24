<script setup lang="ts">
// The project's «Portal» tab (v0.48.0, client-portal): who can look in, what is ours to do and what we wait for, adding
// to it and publishing, beside the portal as the client sees it. Writing needs only seeing the project; publishing and
// opening, the permission.
import { listNames, PORTAL_KIND_ICONS, type DoneItem, type LinkDraft, type PortalDraft, type PortalEntry, type PortalHistory, type PortalKind, type ProjectPortalView, type TeamDeliverable, type TeamTurn, type ThreadType, type WaitingTurn } from '~/utils/portal-team'
import type { PreviewMark, PreviewView } from '~/utils/portal-preview'
import type { TeamAsk } from '~/utils/portal-asks'
import { preselectedDrafts } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, canPublish: boolean, clientId?: string, tasks: { id: string, title: string }[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { confirm } = useConfirm()
const [
  { data: portal, refresh, error },
  { data: history, refresh: refreshHistory },
  { data: files, refresh: refreshFiles },
  { data: asks, refresh: refreshAsks },
  { data: assistant },
] = await Promise.all([
  useRead<ProjectPortalView>(() => `/api/v1/projects/${props.projectId}/portal`),
  useRead<PortalHistory>(() => `/api/v1/projects/${props.projectId}/portal/publications`, { default: () => ({ items: [], nextCursor: null }) }),
  useRead<TeamDeliverable[]>(() => `/api/v1/projects/${props.projectId}/deliverables`, { default: () => [] }),
  useRead<TeamAsk[]>(() => `/api/v1/projects/${props.projectId}/asks`, { default: () => [] }),
  useRead('/api/v1/assistant'),
])

const drafts = computed(() => portal.value?.drafts ?? [])
const readers = computed(() => portal.value?.readers.map(r => r.name) ?? [])
const view = ref<PreviewView>(drafts.value.length ? 'draft' : 'live')
/** On a narrow screen, which half is on screen. */
const half = ref<'work' | 'page'>('work')
const preview = useTemplateRef<{ refresh: () => void }>('preview')

/** «N canvis publicats», until anything else changes. */
const justPublished = ref(0)
const reload = async () => {
  justPublished.value = 0
  await Promise.all([refresh(), refreshHistory(), refreshFiles(), refreshAsks()])
  preview.value?.refresh()
  emit('changed')
}

// ---- one dialog at a time; the editor opened from the review goes back to it
type Open = { dialog: 'history' | 'requests' | 'review' } | { dialog: 'editor', kind: 'info' | 'update', draft?: PortalDraft, fromReview?: boolean }
  | { dialog: 'version', deliverableId?: string, versionId?: string, fromReview?: boolean } | { dialog: 'ask', askId?: string, fromReview?: boolean }
  | { dialog: 'link', link?: LinkDraft, fromReview?: boolean } | { dialog: 'milestone' | 'contact', fromReview?: boolean }
  | { dialog: 'reply', type: ThreadType, id: string, title: string, at?: string, gone?: string | null, answer?: boolean }
  | { dialog: 'response', askId: string } | { dialog: 'documents', only?: string[] } | { dialog: 'manage', item: WaitingTurn } | { dialog: 'file', id: string } | { dialog: 'access' }
type Editing = Extract<Open, { fromReview?: boolean }>
const open = ref<Open | null>(null)
/** What will be published. It is kept here so editing a draft and coming back changes none of it. */
const ticks = useDraftTicks(drafts)
function startReview() {
  ticks.start(preselectedDrafts(drafts.value))
  open.value = { dialog: 'review' }
}
const editing = computed(() => {
  if (open.value?.dialog !== 'version') return {}
  const { deliverableId, versionId } = open.value
  const deliverable = files.value.find(d => (deliverableId ? d.id === deliverableId : d.versions.some(v => v.id === versionId)))
  return { deliverable, draft: deliverable?.versions.find(v => v.id === versionId) }
})
const fileOpen = computed(() => {
  const shown = open.value
  return shown?.dialog === 'file' ? files.value.find(d => d.id === shown.id) : undefined
})
const responding = computed(() => {
  const shown = open.value
  return shown?.dialog === 'response' ? asks.value.find(a => a.id === shown.askId && a.answer) : undefined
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
  else open.value = { dialog: d.kind, fromReview }
}
const asLink = (d: PortalDraft): LinkDraft => ({ id: d.id, title: d.title, url: d.url!, revision: d.revision })
/** A published link is changed through the replacement being prepared, if there is one already. */
function editPublishedLink(e: PortalEntry) {
  const draft = drafts.value.find(d => d.kind === 'link' && d.replacesId === e.id)
  open.value = { dialog: 'link', link: draft ? asLink(draft) : { id: e.id, title: e.title!, url: e.link!.url, revision: e.link!.version } }
}
/** The drafts an editor writes. The sentence and the contact are the project's; milestones are ticked in one dialog. */
function writes(e: Editing, d: PortalDraft) {
  if (e.dialog === 'version') return d.id === e.versionId
  if (e.dialog === 'ask') return d.id === e.askId
  if (e.dialog === 'link') return d.id === e.link?.id
  if (e.dialog === 'editor') return e.kind === 'info' ? d.kind === 'info' : d.id === e.draft?.id
  return d.kind === e.dialog
}
async function saved() {
  const editor = open.value as Editing
  const { fromReview } = editor
  open.value = null
  await ticks.keeping(d => writes(editor, d), reload)
  if (fromReview) open.value = { dialog: 'review' }
  else {
    // What was just prepared is what the preview shows.
    view.value = 'draft'
    toasts.success(t('common.saved'))
  }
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
  view.value = 'live'
}

/** A new draft from an earlier, withdrawn or left-behind version. */
async function copy(versionId: string, fromReview = false) {
  open.value = null
  let made: { id: string, number: number } | undefined
  try { made = await $fetch<{ id: string, number: number }>(`/api/v1/deliverable-versions/${versionId}/copy` as string, { method: 'POST' }) }
  catch (e) { toasts.error(e) }
  await reload()
  if (made) toasts.success(t('portalTeam.copied', { n: made.number }))
  if (fromReview) open.value = { dialog: 'review' }
}

async function discardDraft(d: PortalDraft) {
  open.value = null
  if (await confirm({ title: t('portalTeam.discardTitle'), text: t(`portalTeam.discardText.${d.kind}`), confirmLabel: t('portalTeam.discard'), danger: true })) {
    try { await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/drafts/${d.kind}/${d.id}` as string, { method: 'DELETE', query: { revision: d.revision } }) }
    catch (e) { toasts.error(e) }
    await reload()
  }
  open.value = { dialog: 'review' }
}

// ---- whose turn it is
function act(x: TeamTurn) {
  if (x.kind === 'reply' || x.kind === 'undelivered') {
    if (x.kind === 'undelivered' && !readers.value.length && props.clientId) return navigateTo(`/clients/${props.clientId}?tab=portal`)
    open.value = { dialog: 'reply', type: x.type, id: x.id, title: x.title, at: x.at, gone: x.gone, answer: x.kind === 'reply' }
  }
  else if (x.kind === 'changes' && x.draft) startReview()
  else if (x.kind === 'changes') open.value = { dialog: 'version', deliverableId: x.id }
  else if (x.kind === 'answer') open.value = { dialog: 'response', askId: x.askId }
  else open.value = { dialog: 'documents', only: x.ids }
}
function openDone(d: DoneItem) {
  if (d.kind === 'thread') open.value = { dialog: 'reply', type: 'client_request', id: d.id, title: d.title }
  else if (d.kind === 'answer') open.value = { dialog: 'response', askId: d.askId }
  else if (d.kind === 'document') open.value = { dialog: 'documents', only: d.archived ? undefined : [d.id] }
  else open.value = { dialog: 'file', id: d.id }
}
/** A team mark pressed inside the preview. */
function mark({ action, kind, id }: PreviewMark) {
  if (kind === 'file') open.value = { dialog: 'file', id: id! }
  else if (action === 'manage') {
    const item = portal.value?.waiting.find(w => w.id === id)
    if (item) open.value = { dialog: 'manage', item }
  }
  else {
    const draft = drafts.value.find(d => d.kind === kind && (!id || d.id === id))
    if (draft) edit(draft)
    else if (kind === 'info' || kind === 'update') write(kind)
    else if (kind === 'link' || kind === 'contact' || kind === 'milestone') open.value = { dialog: kind }
  }
}

// ---- pausing and reopening (a first opening has its own screen, PortalSetup)
const switching = ref(false)
async function switchOpen() {
  const enabled = portal.value!.state !== 'open'
  const to = enabled ? 'reopen' : 'pause'
  open.value = null
  if (!await confirm({ title: t(`portalTeam.${to}Title`), text: t(`portalTeam.${to}Text`), confirmLabel: t(`portalTeam.${enabled ? 'open' : 'pause'}`) })) return
  switching.value = true
  try { await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal` as string, { method: 'PATCH', body: { version: portal.value!.version, enabled } }) }
  catch (e) { toasts.error(e) }
  finally { switching.value = false }
  await reload()
}

const { ask: askAssistant } = useAssistant()
const canAsk = computed(() => !!assistant.value?.enabled && assistant.value.vias.some(v => v.via === 'api' || v.connected))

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
const halfButton = 'btn btn-sm join-item flex-1 pointer-coarse:h-11'
</script>

<template>
  <LoadError v-if="error" @retry="refresh()" />
  <div v-else-if="portal && !portal.eligible" class="flex flex-col gap-3 sm:gap-4">
    <div class="card bg-base-100 card-body items-start gap-2">
      <p class="font-semibold">{{ t('portalTeam.noPortalTitle') }}</p>
      <p class="text-sm">{{ t(clientId ? 'portalTeam.noPortalPersonal' : 'portalTeam.noPortalNoClient') }}</p>
      <NuxtLink :to="{ query: { tab: 'settings' } }" class="btn btn-sm pointer-coarse:h-11">{{ t('portalTeam.toSettings') }}</NuxtLink>
    </div>
    <!-- A project that lost its client or moved to a personal area keeps what it had, drafts and past publications included. -->
    <div v-if="drafts.length || history.items.length" class="flex flex-wrap gap-2">
      <button v-if="drafts.length" type="button" class="btn btn-sm pointer-coarse:h-11" @click="startReview">{{ t('portalTeam.seeDrafts') }} ({{ drafts.length }})</button>
      <button v-if="history.items.length" type="button" class="btn btn-sm pointer-coarse:h-11" @click="open = { dialog: 'history' }">{{ t('portalTeam.history') }}</button>
    </div>
    <PortalTurns v-if="portal.done.length" class="max-w-md" :portal="portal" @act="act" @open="openDone" @file="id => open = { dialog: 'file', id }" @documents="open = { dialog: 'documents' }" @requests="open = { dialog: 'requests' }" />
  </div>
  <PortalSetup
    v-else-if="portal?.state === 'not_open' && clientId" :project-id="projectId" :client-id="clientId" :portal="portal" :can-publish="canPublish" :published="history.items.length" :ticks="ticks" :reload="reload"
    @history="open = { dialog: 'history' }" @write="kind => write(kind)" @add="dialog => open = { dialog }" @edit="d => edit(d)" @changed="reload" @opened="reload"
  >
    <PortalPreview ref="preview" v-model:view="view" :project-id="projectId" :drafts="drafts.length" :state="portal.state" :sample="!readers.length" @mark="mark" />
  </PortalSetup>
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
          <button v-if="canPublish && clientId" type="button" class="btn btn-sm gap-1.5 pointer-coarse:h-11" @click="open = { dialog: 'access' }">
            <AppIcon name="user" :size="14" />{{ t('portalAccess.who') }}
          </button>
        </div>
        <span class="muted flex items-center gap-1.5"><AppIcon name="lock" :size="14" />{{ t('portalTeam.neverShown') }}</span>
      </div>
    </section>

    <div v-if="portal.state === 'paused'" class="alert flex flex-wrap items-center gap-3" role="status">
      <AppIcon name="pause" :size="16" />
      <p class="mr-auto basis-56 flex-1 text-sm"><b>{{ t('portalTeam.pausedTitle') }}.</b> {{ t('portalTeam.pausedKeep') }}</p>
      <button v-if="canPublish" type="button" class="btn btn-sm btn-primary gap-1.5 pointer-coarse:h-11" :disabled="switching" @click="switchOpen"><AppIcon name="play" :size="14" />{{ t('portalTeam.open') }}</button>
    </div>

    <div v-if="lostContact" class="alert alert-warning flex flex-wrap items-center gap-3" role="status">
      <AppIcon name="warn" :size="16" />
      <p class="mr-auto basis-56 flex-1 text-sm">{{ t('portalTeam.contactForm.lost', { name: lostContact.name }) }}</p>
      <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="open = { dialog: 'contact' }">{{ t('portalTeam.contactForm.choose') }}</button>
    </div>

    <!-- With something to publish it stays in reach on a phone, above the app's bottom bar. -->
    <div class="rounded-box bg-base-content text-base-100 px-4 py-3 flex flex-wrap items-center gap-3" :class="{ 'stuck-bar max-sm:order-last max-sm:sticky max-sm:bottom-20 max-sm:z-10': drafts.length }">
      <p class="mr-auto basis-56 flex-1 max-sm:basis-40" role="status">
        <template v-if="justPublished">
          <span class="font-semibold inline-flex items-center gap-1.5"><AppIcon name="check" :size="16" />{{ t('portalTeam.published', { n: justPublished }, justPublished) }}</span>
          <span v-if="drafts.length"> · {{ t('portalTeam.left', { n: drafts.length }) }}</span>
        </template>
        <span v-else-if="drafts.length" class="font-semibold">{{ t('portalTeam.prepared', { n: drafts.length }, drafts.length) }}</span>
        <span v-else>{{ t('portalTeam.allPublished') }}</span>
      </p>
      <button type="button" class="btn btn-sm btn-ghost !text-base-100 underline underline-offset-4 pointer-coarse:h-11" :class="{ 'max-sm:hidden': drafts.length }" @click="open = { dialog: 'history' }">{{ t('portalTeam.history') }}</button>
      <button v-if="drafts.length" type="button" class="btn btn-sm pointer-coarse:h-11" :class="{ 'btn-primary': canPublish }" @click="startReview">{{ t(canPublish ? 'portalTeam.review' : 'portalTeam.seeDrafts') }}</button>
    </div>

    <div class="join xl:hidden" role="group" :aria-label="t('portalTeam.halves')">
      <button type="button" :class="[halfButton, { 'pick-on': half === 'work' }]" :aria-pressed="half === 'work'" @click="half = 'work'">{{ t('portalTeam.work') }}<span v-if="portal.ours.length"> ({{ portal.ours.length }})</span></button>
      <button type="button" :class="[halfButton, { 'pick-on': half === 'page' }]" :aria-pressed="half === 'page'" @click="half = 'page'">{{ t('portalTeam.preview.title') }}</button>
    </div>

    <div class="grid gap-3 sm:gap-4 items-start xl:grid-cols-[20rem_minmax(0,1fr)]">
      <PortalTurns :class="{ 'max-xl:hidden': half !== 'work' }" :portal="portal" @act="act" @open="openDone" @manage="item => open = { dialog: 'manage', item }" @file="id => open = { dialog: 'file', id }" @documents="open = { dialog: 'documents' }" @requests="open = { dialog: 'requests' }">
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
            <!-- The result is a draft: the assistant saves it, a person publishes it. -->
            <button v-if="canAsk" type="button" class="btn btn-ghost btn-sm h-auto min-h-11 whitespace-normal gap-2" @click="askAssistant(t('portalTeam.weeklyPrompt'))"><AppIcon name="robot" :size="16" />{{ t('portalTeam.weekly') }}</button>
          </div>
        </section>
      </PortalTurns>
      <PortalPreview
        ref="preview" v-model:view="view" class="xl:sticky xl:top-20" :class="{ 'max-xl:hidden': half !== 'page' }"
        :project-id="projectId" :drafts="drafts.length" :state="portal.state" :sample="!readers.length" @mark="mark"
      />
    </div>
    <!-- On a phone the bar that stays in reach is kept short; the history is here. -->
    <button v-if="drafts.length" type="button" class="btn sm:hidden" :class="{ hidden: half !== 'work' }" @click="open = { dialog: 'history' }">{{ t('portalTeam.history') }}</button>
  </div>

  <!-- Dialogs that a project without a portal needs too: what it already has stays reachable. -->
  <template v-if="portal">
    <PortalAccessDialog
      v-if="open?.dialog === 'access' && clientId && portal.state !== 'not_open'" :project-id="projectId" :client-id="clientId" :state="portal.state"
      @close="close" @changed="reload" @switch="switchOpen"
    />
    <PortalHistoryDialog
      v-else-if="open?.dialog === 'history'" :project-id="projectId" :portal="portal" :history="history" :files="files" :can-publish="canPublish"
      @close="close" @changed="reload" @next="deliverableId => open = { dialog: 'version', deliverableId }" @copy="id => copy(id)" @link="editPublishedLink"
    />
    <PortalDraftEditor v-else-if="open?.dialog === 'editor'" :project-id="projectId" :kind="open.kind" :portal="portal" :draft="open.draft" @close="closeEditor" @saved="saved" />
    <PortalAskDialog v-else-if="open?.dialog === 'ask'" :project-id="projectId" :ask="asks.find(a => a.id === (open as { askId?: string }).askId)" :readers="readers" @close="closeEditor" @saved="saved" />
    <PortalVersionDialog v-else-if="open?.dialog === 'version'" :project-id="projectId" :deliverable="editing.deliverable" :draft="editing.draft" @close="closeEditor" @saved="saved" />
    <PortalPublishDialog
      v-else-if="open?.dialog === 'review'" :project-id="projectId" :portal="portal" :can-publish="canPublish && portal.eligible" :ticks="ticks"
      @close="close" @edit="d => edit(d, true)" @discard="discardDraft" @copy="id => copy(id, true)" @published="published" @stale="reload"
    />
    <PortalMilestonesDialog v-else-if="open?.dialog === 'milestone'" :project-id="projectId" @close="closeEditor" @saved="saved" />
    <PortalLinkDialog v-else-if="open?.dialog === 'link'" :project-id="projectId" :link="open.link" @close="closeEditor" @saved="saved" />
    <PortalContactDialog v-else-if="open?.dialog === 'contact'" :project-id="projectId" :portal="portal" @close="closeEditor" @saved="saved" />
    <PortalReplyDialog
      v-else-if="open?.dialog === 'reply'" :key="open.id" :project-id="projectId" :type="open.type" :id="open.id" :title="open.title" :at="open.at" :gone="open.gone" :answer="open.answer"
      :readers="readers" :can-publish="canPublish" @close="close" @changed="reload"
    />
    <PortalResponseDialog v-else-if="responding" :ask="responding" @close="close" @reviewed="() => { close(); toasts.success(t('common.saved')); reload() }" />
    <PortalManageDialog
      v-else-if="open?.dialog === 'manage'" :key="open.item.id" :item="open.item" :portal="portal" :files="files" :can-publish="canPublish"
      @close="close" @changed="() => { close(); reload() }" @next="deliverableId => open = { dialog: 'version', deliverableId }" @file="id => open = { dialog: 'file', id }"
    />
    <PortalFileDialog v-else-if="fileOpen" :key="fileOpen.id" :file="fileOpen" :can-publish="canPublish" @close="close" @changed="reload" @version="versionId => open = { dialog: 'version', deliverableId: fileOpen!.id, versionId }" />
    <PortalDialog v-else-if="open?.dialog === 'documents'" :title="t('clientDocs.title')" wide @close="() => { close(); reload() }">
      <ClientDocuments :project-id="projectId" :tasks="tasks" :only="open.only" />
    </PortalDialog>
    <PortalDialog v-else-if="open?.dialog === 'requests'" :title="t('portalTeam.requests')" wide @close="() => { close(); reload() }">
      <RequestList :project-id="projectId" :can-publish="canPublish" />
    </PortalDialog>
  </template>
</template>
