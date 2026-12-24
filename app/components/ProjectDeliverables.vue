<script setup lang="ts">
// Deliverables and versions. Anyone on the project uploads drafts; the publish permission publishes or withdraws one
// version at a time. Files are downloaded through the API (never a static URL).
import { withdrawalText, type TeamDeliverable as Deliverable, type TeamVersion as Version } from '~/utils/portal-team'

interface DecisionRow { id: string, number: number, decision: 'approved' | 'changes_requested', decidedAt: string, decidedByName: string, comment: string | null, withdrawn: boolean }

const props = defineProps<{ projectId: string, canPublish: boolean, portalEnabled: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const { data: list, refresh, error } = await useRead<Deliverable[]>(() => `/api/v1/projects/${props.projectId}/deliverables`, { default: () => [] })

const fresh = reactive({ title: '', description: '' })
const uploading = ref<string | null>(null)
const notes = reactive<Record<string, string>>({})
// Forms open on demand: «Nou lliurable» and «Puja una versió» per deliverable. The work already there leads the page.
const creating = ref(false)
const uploadFor = ref<string | null>(null)
const longNote = reactive<Record<string, boolean>>({})
function openCreate() { creating.value = true; nextTick(() => document.getElementById('deliverable-title')?.focus()) }
function closeCreate() { creating.value = false; nextTick(() => document.getElementById('deliverable-new')?.focus()) }
async function openUpload(d: Deliverable) {
  if (uploadFor.value && uploadFor.value !== d.id) {
    if (!await discard(uploadDirty.value)) return
    notes[uploadFor.value] = ''
  }
  fileChosen.value = false
  uploadFor.value = d.id
  nextTick(() => document.getElementById(`upload-file-${d.id}`)?.focus())
}
function closeUpload(d: Deliverable) { uploadFor.value = null; fileChosen.value = false; nextTick(() => document.getElementById(`upload-${d.id}`)?.focus()) }
// Unsaved: a new deliverable with text, or a version with a file or a note chosen (the page asks before discarding them).
const fileChosen = ref(false)
const createDirty = computed(() => creating.value && !!(fresh.title || fresh.description))
const uploadDirty = computed(() => !!uploadFor.value && (fileChosen.value || !!notes[uploadFor.value]))
useUnsavedForm(() => createDirty.value || uploadDirty.value)
// Another deliverable's upload over a chosen file or note, or Esc: ask before discarding.
const discard = useDiscard()
async function escCreate() { if (await discard(createDirty.value)) closeCreate() }
async function escUpload(d: Deliverable) { if (await discard(uploadDirty.value)) { notes[d.id] = ''; closeUpload(d) } }

async function act(fn: () => Promise<unknown>) {
  try { await fn(); toasts.success(t('common.saved')); return true }
  catch (e) { toasts.error(e); return false }
  finally { await refresh() }
}
const create = async () => {
  const ok = await act(async () => {
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/deliverables` as string, { method: 'POST', body: { title: fresh.title, description: fresh.description || null } })
    fresh.title = ''
    fresh.description = ''
  })
  if (ok) closeCreate()
}
async function upload(d: Deliverable, e: Event) {
  const form = e.target as HTMLFormElement
  const data = new FormData(form)
  if (!(data.get('file') as File | null)?.size) data.delete('file')
  uploading.value = d.id
  const ok = await act(async () => {
    await $fetch<unknown>(`/api/v1/deliverables/${d.id}/versions` as string, { method: 'POST', body: data })
    form.reset()
    notes[d.id] = ''
  })
  uploading.value = null
  if (ok) closeUpload(d)
}
const publish = (v: Version) => act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/publish` as string, { method: 'POST' }))
const { confirm } = useConfirm()
async function withdraw(d: Deliverable, v: Version) {
  const ok = await confirm({ title: t('portalTeam.withdrawTitle', { title: t('portalTeam.versionTitle', { title: d.title, n: v.number }) }), text: withdrawalText(t, v.number, v.withdrawal!), confirmLabel: t('portalTeam.withdraw'), danger: true })
  if (ok) await act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/withdraw` as string, { method: 'POST' }))
}
const copy = (v: Version) => act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/copy` as string, { method: 'POST' }))
const archive = (d: Deliverable) => act(() => $fetch<unknown>(`/api/v1/deliverables/${d.id}` as string, { method: 'PATCH', body: { archived: !d.archivedAt } }))
// Published is a state: the sky tone and the word, never the action colour.
const badge = { draft: 'badge-ghost', published: 'badge-info', withdrawn: 'badge-outline' } as const
const { day } = useFormat()
const history = reactive<Record<string, DecisionRow[]>>({})
async function loadHistory(d: Deliverable, e: Event) {
  if (!(e.target as HTMLDetailsElement).open) return
  try { history[d.id] = await $fetch<DecisionRow[]>(`/api/v1/deliverables/${d.id}/decisions` as string) }
  catch (err) { toasts.error(err) }
}
</script>

<template>
  <div class="flex flex-col gap-3 sm:gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <p class="text-sm muted flex-1 basis-64">{{ portalEnabled ? t('deliverables.help') : t('deliverables.portalOff') }}</p>
      <button v-if="!creating" id="deliverable-new" type="button" class="btn btn-sm gap-2" :aria-expanded="creating" aria-controls="deliverable-form" @click="openCreate"><AppIcon name="plus" :size="16" />{{ t('deliverables.new') }}</button>
    </div>
    <form v-if="creating" id="deliverable-form" class="unfold card raised bg-base-100" v-submit="create" @keydown.esc.prevent="escCreate">
      <div class="card-body gap-3">
        <h2 class="card-title">{{ t('deliverables.new') }}</h2>
        <p class="text-sm muted">{{ t('projectView.newDeliverableHelp') }}</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control"><span class="label">{{ t('updates.title') }}</span><input id="deliverable-title" v-model="fresh.title" required maxlength="200" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('deliverables.description') }} ({{ t('common.optional') }})</span><textarea v-model="fresh.description" rows="2" maxlength="5000" class="textarea textarea-sm w-full" /></label>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeCreate">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>
    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></div>
    <p v-else-if="!list.length && !creating" class="text-sm muted">{{ t('deliverables.empty') }}</p>
    <section v-for="d in list" :key="d.id" class="card bg-base-100" :class="{ 'opacity-70': d.archivedAt }" :aria-labelledby="`deliv-${d.id}`">
      <div class="card-body gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <h2 :id="`deliv-${d.id}`" class="card-title mr-auto break-words">{{ d.title }}</h2>
          <span v-if="d.archivedAt" class="badge badge-sm">{{ t('deliverables.archived') }}</span>
          <button v-if="!d.archivedAt && uploadFor !== d.id" :id="`upload-${d.id}`" type="button" class="btn btn-sm gap-2" :aria-expanded="false" @click="openUpload(d)"><AppIcon name="upload" :size="16" />{{ t('deliverables.newVersion') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="archive(d)">{{ d.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
        </div>
        <p v-if="d.description" class="text-sm muted whitespace-pre-line">{{ d.description }}</p>
        <form v-if="uploadFor === d.id" class="flex flex-col gap-3 rounded-field border border-(--edge) p-3 sm:p-4" :aria-label="t('projectView.uploadTitle', { title: d.title })" v-submit="ev => upload(d, ev)" @keydown.esc.prevent="escUpload(d)">
          <p class="font-semibold text-sm">{{ t('projectView.uploadTitle', { title: d.title }) }}</p>
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="form-control min-w-0"><span class="label">{{ t('deliverables.file') }}</span><input :id="`upload-file-${d.id}`" name="file" type="file" class="file-input file-input-sm w-full" @change="fileChosen = !!($event.target as HTMLInputElement).files?.length" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.zip,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv"></label>
            <label class="form-control"><span class="label">{{ t('deliverables.note') }} ({{ t('common.optional') }})</span><textarea v-model="notes[d.id]" name="note" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
          </div>
          <div class="flex gap-2">
            <button class="btn btn-primary btn-sm" :disabled="uploading === d.id">{{ uploading === d.id ? t('deliverables.uploading') : t('deliverables.newVersion') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" @click="closeUpload(d)">{{ t('common.cancel') }}</button>
          </div>
        </form>
        <p v-if="!d.versions.length" class="text-sm muted">{{ t('projectView.noVersions') }}</p>
        <!-- One version: version and states; file and details; the note in full; its own actions. -->
        <ul v-else class="rows">
          <li v-for="v in d.versions" :key="v.id" class="flex flex-col gap-1.5 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-semibold">v{{ v.number }}</span>
              <span class="badge badge-sm" :class="badge[v.status]">{{ t(`updates.status.${v.status}`) }}</span>
              <span v-if="v.decision && (v.status === 'published' || v.decision.state !== 'pending')" class="badge badge-sm" :class="{ 'badge-success': v.decision.state === 'approved', 'badge-warning': v.decision.state === 'changes_requested', 'badge-ghost': v.decision.state === 'pending' }">
                {{ t(`decision.state.${v.decision.state}`) }}
              </span>
              <span v-if="v.decision?.decidedByName" class="text-meta muted">{{ t('decision.by', { name: v.decision.decidedByName, date: day(v.decision.decidedAt!) }) }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <a v-if="v.file" :href="`/api/v1/files/${v.file.id}`" class="link font-medium break-all">{{ v.file.name }}</a>
              <span v-if="v.file" class="muted num">{{ fileSize(v.file.size) }}</span>
              <a v-if="v.url" :href="v.url" target="_blank" rel="noopener noreferrer" class="link font-medium break-all">{{ v.url }}</a>
              <span v-if="v.status !== 'withdrawn' && (!v.approvalRequested || v.dueDate)" class="text-meta muted">{{ v.approvalRequested ? t('portalTeam.needsApprovalBy', { date: day(v.dueDate!) }) : t('portalTeam.onlyInfo') }}</span>
              <span class="text-meta muted">{{ t('projectView.uploadedBy', { name: v.authorName, date: day(v.createdAt) }) }}</span>
            </div>
            <template v-if="v.note">
              <p class="whitespace-pre-line break-words" :class="{ 'line-clamp-3': !longNote[v.id] && v.note.length > 240 }">{{ v.note }}</p>
              <button v-if="v.note.length > 240" type="button" class="btn btn-ghost btn-sm self-start" :aria-expanded="!!longNote[v.id]" @click="longNote[v.id] = !longNote[v.id]">{{ longNote[v.id] ? t('projectView.noteLess') : t('projectView.noteMore') }}</button>
            </template>
            <p v-if="v.newerPublished" class="flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-1 shrink-0" />{{ t('portalTeam.blocked', { n: v.newerPublished }) }}</p>
            <div class="flex flex-wrap gap-2 empty:hidden">
              <button v-if="v.newerPublished" type="button" class="btn btn-sm" @click="copy(v)">{{ t('portalTeam.makeVersion', { n: v.nextNumber }) }}</button>
              <button v-else-if="v.status === 'withdrawn' && !d.archivedAt" type="button" class="btn btn-ghost btn-sm" @click="copy(v)">{{ t('portalTeam.copyVersion') }}</button>
              <button v-if="canPublish && v.status === 'draft' && !v.newerPublished" type="button" class="btn btn-primary btn-sm" @click="publish(v)">{{ t('portalCard.publish') }}</button>
              <button v-if="canPublish && v.status === 'published'" type="button" class="btn btn-ghost btn-sm" @click="withdraw(d, v)">{{ t('updates.withdraw') }}</button>
            </div>
          </li>
        </ul>
        <details v-if="d.versions.some(v => v.decision && v.decision.state !== 'pending')" class="text-sm" @toggle="loadHistory(d, $event)">
          <summary class="disclosure">{{ t('decision.history') }}</summary>
          <ul class="mt-2 flex flex-col gap-1">
            <li v-for="h in history[d.id] ?? []" :key="h.id">
              <span class="font-mono">v{{ h.number }}</span> · {{ t(`decision.state.${h.decision}`) }} · {{ h.decidedByName }} · {{ day(h.decidedAt) }}<template v-if="h.withdrawn"> · {{ t('portalTeam.versionWithdrawn') }}</template>
              <span v-if="h.comment" class="block muted whitespace-pre-line">{{ h.comment }}</span>
            </li>
          </ul>
        </details>
        <details class="text-sm">
          <summary class="disclosure">{{ t('comments.title') }}</summary>
          <DeliverableComments :deliverable-id="d.id" :can-publish="canPublish" />
        </details>
      </div>
    </section>
  </div>
</template>
