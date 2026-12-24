<script setup lang="ts">
// «Fitxer o web» (client-portal OR-2): a new file of the project, its next version, or the draft of one. A version is
// a file or a website; nothing reaches the client until it is published.
import type { TeamDeliverable, TeamVersion } from '~/utils/portal-team'
import { addDays } from '#shared/utils/tz'

const props = defineProps<{ projectId: string, deliverable?: TeamDeliverable, draft?: TeamVersion }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t } = useI18n()
const toasts = useToasts()
const tz = useTz()

/** The version before the one being written: what it asked, and what the client answered. */
const previous = props.deliverable?.versions.find(v => v.id !== props.draft?.id && v.number < (props.draft?.number ?? Infinity))
const number = props.draft?.number ?? (props.deliverable?.versions[0]?.number ?? 0) + 1

const start = {
  title: '',
  kind: (props.draft?.url ?? (props.draft ? null : previous?.url)) ? 'site' as const : 'file' as const,
  url: props.draft?.url ?? '',
  note: props.draft?.note ?? '',
  approval: props.draft?.approvalRequested ?? previous?.approvalRequested ?? true,
  due: props.draft?.dueDate ?? '',
}
const form = reactive<{ title: string, kind: 'file' | 'site', url: string, note: string, approval: boolean, due: string }>({ ...start })
const file = ref<File>()
const dirty = computed(() => !!file.value || (Object.keys(start) as (keyof typeof start)[]).some(k => form[k] !== start[k]))
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

const complete = computed(() => {
  if (!props.deliverable && !form.title.trim()) return false
  if (form.kind === 'site') return !!form.url.trim()
  // A draft keeps the file it has; one with only a note (from before) can be saved as it is.
  return !!file.value || !!props.draft?.file || (!!props.draft && !props.draft.url && !!form.note.trim())
})

const asked = ref<{ decidedByName: string, number: number, comment: string | null }>()
onMounted(async () => {
  if (!props.deliverable || previous?.decision?.state !== 'changes_requested') return
  try {
    const all = await $fetch<{ versionId: string, number: number, decidedByName: string, comment: string | null }[]>(`/api/v1/deliverables/${props.deliverable.id}/decisions` as string)
    asked.value = all.find(d => d.versionId === previous.id)
  }
  catch (e) { toasts.error(e) }
})

const quickDates = [1, 2, 3].map(weeks => ({ weeks, date: addDays(todayInTz(tz.value), weeks * 7) }))

const saving = ref(false)
/** The new deliverable, once created: a retry after a failed upload does not create it twice. */
let created: string | undefined

async function save() {
  saving.value = true
  const fields = {
    note: form.note.trim(), approvalRequested: form.approval, dueDate: form.approval && form.due ? form.due : null,
    ...(form.kind === 'site' ? { url: form.url.trim() } : {}),
    ...(props.draft ? { revision: props.draft.revision } : {}),
  }
  let body: FormData | typeof fields = fields
  if (form.kind === 'file' && file.value) {
    body = new FormData()
    for (const [name, value] of Object.entries(fields)) body.append(name, value === null ? '' : String(value))
    body.append('file', file.value)
  }
  try {
    let version: { id: string }
    if (props.draft) version = await $fetch<{ id: string }>(`/api/v1/deliverable-versions/${props.draft.id}` as string, { method: 'PATCH', body })
    else {
      const deliverableId = props.deliverable?.id ?? (created ??= (await $fetch<{ id: string }>(`/api/v1/projects/${props.projectId}/deliverables` as string, { method: 'POST', body: { title: form.title.trim() } })).id)
      version = await $fetch<{ id: string }>(`/api/v1/deliverables/${deliverableId}/versions` as string, { method: 'POST', body })
    }
    emit('saved', version.id)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}

const title = computed(() => (props.draft ? t('portalTeam.versionForm.editTitle', { n: number })
  : props.deliverable ? t('portalTeam.versionForm.nextTitle', { n: number, title: props.deliverable.title }) : t('portalTeam.versionForm.newTitle')))
</script>

<template>
  <PortalDialog :title="title" :lead="t('portalTeam.versionForm.lead')" @close="close">
    <form v-submit="save" class="flex flex-col gap-3">
      <blockquote v-if="asked?.comment" class="rounded-field bg-(--tone-sand) border border-(--edge) px-3 py-2 text-sm">
        <p class="font-semibold">{{ t('portalTeam.versionForm.asked', { name: asked.decidedByName, n: asked.number }) }}</p>
        <p class="whitespace-pre-line break-words">{{ asked.comment }}</p>
      </blockquote>
      <label v-if="!deliverable" class="form-control">
        <span class="label">{{ t('portalTeam.versionForm.name') }}</span>
        <input v-model="form.title" required maxlength="200" class="input w-full" :placeholder="t('portalTeam.versionForm.namePlaceholder')" autofocus>
      </label>
      <fieldset class="join">
        <legend class="sr-only">{{ t('portalTeam.versionForm.what') }}</legend>
        <input v-model="form.kind" type="radio" name="version-kind" value="file" class="join-item btn btn-sm pointer-coarse:h-11" :class="{ 'pick-on': form.kind === 'file' }" :aria-label="t('portalTeam.versionForm.kindFile')">
        <input v-model="form.kind" type="radio" name="version-kind" value="site" class="join-item btn btn-sm pointer-coarse:h-11" :class="{ 'pick-on': form.kind === 'site' }" :aria-label="t('portalTeam.versionForm.kindSite')">
      </fieldset>
      <label v-if="form.kind === 'file'" class="form-control min-w-0">
        <span class="label">{{ t('portalTeam.versionForm.file') }}</span>
        <input type="file" class="file-input w-full" :required="!draft" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.zip,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv" @change="file = ($event.target as HTMLInputElement).files?.[0]">
        <span v-if="draft?.file" class="text-meta muted break-all">{{ t('portalTeam.versionForm.currentFile', { name: draft.file.name }) }}</span>
      </label>
      <label v-else class="form-control">
        <span class="label">{{ t('portalTeam.versionForm.address') }}</span>
        <input v-model="form.url" type="url" inputmode="url" required maxlength="2000" class="input w-full" :placeholder="t('portalTeam.versionForm.addressPlaceholder')">
      </label>
      <label class="form-control">
        <span class="label">{{ t(number > 1 ? 'portalTeam.versionForm.changed' : 'portalTeam.versionForm.look') }}</span>
        <textarea v-model="form.note" rows="2" maxlength="5000" class="textarea w-full" />
        <span class="text-meta muted">{{ t('portalTeam.versionForm.noteHelp') }}</span>
      </label>
      <label class="flex items-start gap-3 cursor-pointer min-h-11">
        <input v-model="form.approval" type="checkbox" role="switch" class="toggle mt-0.5">
        <span><span class="block font-semibold text-sm">{{ t('portalTeam.versionForm.approval') }}</span><span class="block text-meta muted">{{ t('portalTeam.versionForm.approvalHelp') }}</span></span>
      </label>
      <div v-if="form.approval" class="flex flex-col gap-2">
        <label class="form-control"><span class="label">{{ t('portalTeam.versionForm.due') }}</span><input v-model="form.due" type="date" class="input w-full sm:w-56"></label>
        <div class="flex flex-wrap gap-2">
          <button v-for="q in quickDates" :key="q.weeks" type="button" class="btn btn-xs pointer-coarse:h-11" :class="{ 'pick-on': form.due === q.date }" :aria-pressed="form.due === q.date" @click="form.due = q.date">{{ t('portalTeam.versionForm.weeks', { n: q.weeks }, q.weeks) }}</button>
          <button type="button" class="btn btn-xs btn-ghost pointer-coarse:h-11" :aria-pressed="!form.due" @click="form.due = ''">{{ t('portalTeam.versionForm.noDue') }}</button>
        </div>
      </div>
      <p v-if="previous?.status === 'published'" class="text-meta muted">{{ t('portalTeam.versionForm.willReplace', { n: previous.number }) }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="close">{{ t('common.cancel') }}</button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="saving || !dirty || !complete">{{ saving ? t('deliverables.uploading') : t('portalTeam.saveDraft') }}</button>
      </div>
    </form>
  </PortalDialog>
</template>
