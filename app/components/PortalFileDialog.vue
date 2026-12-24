<script setup lang="ts">
// Everything about one file of the project (client-portal, «on va a parar»): its internal description, its versions and
// what the client answered to each, both comment threads and archiving.
import { withdrawalText, type TeamDeliverable, type TeamVersion } from '~/utils/portal-team'

interface DecisionRow { id: string, number: number, decision: 'approved' | 'changes_requested', decidedAt: string, decidedByName: string, comment: string | null, withdrawn: boolean }
const props = defineProps<{ file: TeamDeliverable, canPublish: boolean }>()
const emit = defineEmits<{ close: [], changed: [], version: [versionId?: string] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()

const description = ref(props.file.description ?? '')
const dirty = computed(() => description.value !== (props.file.description ?? ''))
useUnsavedForm(() => dirty.value)
const discard = useDiscard()
async function close() { if (await discard(dirty.value)) emit('close') }

const busy = ref(false)
async function act(fn: () => Promise<unknown>) {
  busy.value = true
  try { await fn(); toasts.success(t('common.saved')) }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
  emit('changed')
}
const patch = (body: Record<string, unknown>) => act(() => $fetch<unknown>(`/api/v1/deliverables/${props.file.id}` as string, { method: 'PATCH', body }))
// Publishing names the revision on screen: a draft someone has changed since is not the one being published.
const post = (v: TeamVersion, what: 'publish' | 'withdraw' | 'copy') => act(() => $fetch<unknown>(`/api/v1/deliverable-versions/${v.id}/${what}` as string, { method: 'POST', query: what === 'publish' ? { revision: v.revision } : {} }))
async function withdraw(v: TeamVersion) {
  const ok = await confirm({ title: t('portalTeam.withdrawTitle', { title: t('portalTeam.versionTitle', { title: props.file.title, n: v.number }) }), text: withdrawalText(t, v.number, v.withdrawal!), confirmLabel: t('portalTeam.withdraw'), danger: true })
  if (ok) await post(v, 'withdraw')
}
const history = ref<DecisionRow[]>([])
async function loadHistory() {
  try { history.value = await $fetch<DecisionRow[]>(`/api/v1/deliverables/${props.file.id}/decisions` as string) }
  catch (e) { toasts.error(e) }
}
onMounted(loadHistory)
const badge = { draft: 'badge-neutral', published: 'badge-info', withdrawn: 'badge-outline' } as const
const button = 'btn btn-sm pointer-coarse:h-11'
</script>

<template>
  <PortalDialog :title="file.title" :lead="file.archivedAt ? t('portalTeam.done.archived') : undefined" wide @close="close">
    <form v-submit="() => patch({ description: description.trim() || null })" class="flex flex-col gap-2">
      <label class="form-control"><span class="label">{{ t('deliverables.description') }}</span><textarea v-model="description" rows="2" maxlength="5000" class="textarea w-full" /></label>
      <button v-if="dirty" :class="[button, 'self-start']" :disabled="busy">{{ t('common.save') }}</button>
    </form>

    <p v-if="!file.versions.length" class="text-sm muted">{{ t('projectView.noVersions') }}</p>
    <ul v-else class="rows">
      <li v-for="v in file.versions" :key="v.id" class="flex flex-col gap-1.5 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <b class="inline-block first-letter:uppercase">{{ t('portalTeam.waiting.version', { n: v.number }) }}</b>
          <span class="badge badge-sm" :class="badge[v.status]">{{ t(`updates.status.${v.status}`) }}</span>
          <span v-if="v.decision && v.decision.state !== 'pending'" class="badge badge-sm" :class="v.decision.state === 'approved' ? 'badge-success' : 'badge-warning'">{{ t(`decision.state.${v.decision.state}`) }}</span>
          <span v-if="v.decision?.decidedByName" class="text-meta muted">{{ t('decision.by', { name: v.decision.decidedByName, date: day(v.decision.decidedAt!) }) }}</span>
        </div>
        <PortalVersionFacts class="text-meta" :title="file.title" :url="v.url" :file="v.file" :approval-requested="v.approvalRequested" :due-date="v.dueDate" />
        <p v-if="v.note" class="whitespace-pre-line [overflow-wrap:anywhere]">{{ v.note }}</p>
        <p class="text-meta muted">{{ t('projectView.uploadedBy', { name: v.authorName, date: day(v.createdAt) }) }}</p>
        <p v-if="v.newerPublished" class="flex items-start gap-1.5"><AppIcon name="warn" :size="14" class="mt-0.5 shrink-0" />{{ t('portalTeam.blocked', { n: v.newerPublished }) }}</p>
        <div v-if="!file.archivedAt" class="flex flex-wrap gap-2 empty:hidden">
          <template v-if="v.status === 'draft' && !v.newerPublished">
            <button type="button" :class="button" @click="emit('version', v.id)">{{ t('common.edit') }}</button>
            <button v-if="canPublish" type="button" :class="button" :disabled="busy" @click="post(v, 'publish')">{{ t('portalTeam.publish') }}</button>
          </template>
          <button v-else-if="v.newerPublished || v.status === 'withdrawn'" type="button" :class="button" :disabled="busy" @click="post(v, 'copy')">{{ v.newerPublished ? t('portalTeam.makeVersion', { n: v.nextNumber }) : t('portalTeam.copyVersion') }}</button>
          <button v-if="canPublish && v.status === 'published'" type="button" :class="[button, 'btn-ghost']" :disabled="busy" @click="withdraw(v)">{{ t('portalTeam.withdraw') }}</button>
        </div>
      </li>
    </ul>

    <details v-if="history.length" class="text-sm">
      <summary class="disclosure">{{ t('decision.history') }}</summary>
      <ul class="mt-2 flex flex-col gap-1">
        <li v-for="h in history" :key="h.id">
          {{ t('portalTeam.waiting.version', { n: h.number }) }} · {{ t(`decision.state.${h.decision}`) }} · {{ h.decidedByName }} · {{ day(h.decidedAt) }}<template v-if="h.withdrawn"> · {{ t('portalTeam.versionWithdrawn') }}</template>
          <span v-if="h.comment" class="block muted whitespace-pre-line">{{ h.comment }}</span>
        </li>
      </ul>
    </details>
    <details class="text-sm">
      <summary class="disclosure">{{ t('comments.title') }}</summary>
      <DeliverableComments :deliverable-id="file.id" :can-publish="canPublish" />
    </details>

    <div class="flex flex-wrap items-center gap-2 border-t border-(--line) pt-3">
      <button v-if="!file.archivedAt" type="button" :class="[button, 'btn-primary']" @click="emit('version')">{{ t('portalTeam.nextVersion', { n: (file.versions[0]?.number ?? 0) + 1 }) }}</button>
      <button v-if="canPublish || !file.versions.some(v => v.status === 'published')" type="button" :class="[button, 'btn-ghost', 'ml-auto']" :disabled="busy" @click="patch({ archived: !file.archivedAt })">{{ file.archivedAt ? t('settings.unarchive') : t('settings.archive') }}</button>
    </div>
  </PortalDialog>
</template>
