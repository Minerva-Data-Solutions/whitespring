<script setup lang="ts">
// «Revisa i publica» (client-portal R10): every draft with what it would send, the ones to publish ticked, and who
// will see them. A colleague's draft is never ticked on its own (J10). It is also where drafts are edited or thrown
// away, by whoever cannot publish too.
import { EDITABLE, PORTAL_KIND_ICONS, listNames, type PortalDraft, type ProjectPortalView } from '~/utils/portal-team'
import { draftKey, PUBLISH_MAX } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, portal: ProjectPortalView, canPublish: boolean }>()
const emit = defineEmits<{ close: [], edit: [draft: PortalDraft], discard: [draft: PortalDraft], copy: [versionId: string], published: [count: number], stale: [] }>()
const { t } = useI18n()
const message = useErrorMessage()

const drafts = computed(() => props.portal.drafts)
// Kept by the parent: the review is closed while one of its drafts is edited.
const picked = defineModel<Set<string>>('picked', { required: true })
const chosen = computed(() => drafts.value.filter(d => picked.value.has(draftKey(d))))
const over = computed(() => Math.max(0, chosen.value.length - PUBLISH_MAX))
const mine = computed(() => drafts.value.filter(d => d.mine && !d.newerPublished))
const onlyMine = computed(() => chosen.value.length === mine.value.length && chosen.value.every(d => d.mine))
function toggle(d: PortalDraft, on: boolean) {
  if (on) picked.value.add(draftKey(d))
  else picked.value.delete(draftKey(d))
}
const pickMine = () => { picked.value = new Set(mine.value.map(draftKey)) }

const readers = computed(() => props.portal.readers.map(r => r.name))
const pending = computed(() => props.portal.pending.flatMap(i => i.email ?? []))

// One key per selection: a repeat after a lost answer publishes and sends nothing twice.
const key = ref(newKey())
watch(chosen, (now, before) => { if (now.map(draftKey).join() !== before.map(draftKey).join()) key.value = newKey() })
const busy = ref(false)
const error = ref('')
async function publish() {
  busy.value = true
  error.value = ''
  try {
    const items = chosen.value.map(({ kind, id, revision }) => ({ kind, id, revision }))
    const done = await $fetch<{ published: number }>(`/api/v1/projects/${props.projectId}/portal/publications` as string, { method: 'POST', headers: { 'Idempotency-Key': key.value }, body: { items } })
    emit('published', done.published)
  }
  catch (e) {
    error.value = message(e)
    // Something changed: nothing went out. Its tick goes, so it is read again before publishing.
    if (errorCode(e) === 'publication_stale') {
      for (const item of (e as { data?: { data?: { items?: { kind: string, id: string }[] } } }).data?.data?.items ?? []) picked.value.delete(draftKey(item))
      emit('stale')
    }
  }
  finally { busy.value = false }
}
</script>

<template>
  <PortalDialog :title="t(canPublish ? 'portalTeam.review' : 'portalTeam.drafts')" :lead="t(canPublish ? 'portalTeam.reviewLead' : 'portalTeam.onlyPublishers')" @close="emit('close')">
    <p v-if="!drafts.length" class="text-sm muted">{{ t('portalTeam.noDrafts') }}</p>
    <button v-if="canPublish && mine.length > 1 && !onlyMine" type="button" class="btn btn-xs self-start pointer-coarse:h-11" @click="pickMine">{{ t('portalTeam.pickMine', { n: mine.length }) }}</button>
    <ul class="flex flex-col divide-y divide-[var(--line)] border-y border-[var(--line)]">
      <li v-for="d in drafts" :key="draftKey(d)" class="py-3 flex items-start gap-3">
        <AppIcon v-if="d.newerPublished" name="warn" :size="16" class="mt-0.5" />
        <input
          v-else-if="canPublish" :id="`pick-${draftKey(d)}`" type="checkbox" class="checkbox checkbox-sm mt-0.5 pointer-coarse:checkbox-md" :checked="picked.has(draftKey(d))"
          @change="toggle(d, ($event.target as HTMLInputElement).checked)"
        >
        <div class="relative flex flex-col gap-1 min-w-0 flex-1">
          <!-- The label covers the whole draft, so a finger ticks it anywhere on its text; what it holds to press sits above. -->
          <label :for="`pick-${draftKey(d)}`" class="flex items-center gap-1.5 text-meta muted cursor-pointer" :class="{ 'after:absolute after:inset-0': canPublish && !d.newerPublished }">
            <AppIcon :name="PORTAL_KIND_ICONS[d.kind]" :size="14" />
            <span>{{ t(`portalTeam.kinds.${d.kind}`) }} · {{ d.mine ? t('portalTeam.yours') : d.authorName ? t('portalTeam.checkFirst', { name: d.authorName }) : '' }}</span>
          </label>
          <PortalDraftContent :draft="d" />
          <template v-if="d.newerPublished">
            <p class="font-semibold text-sm">{{ t('portalTeam.blocked', { n: d.newerPublished }) }}</p>
            <button type="button" class="btn btn-xs self-start pointer-coarse:h-11" @click="emit('copy', d.id)">{{ t('portalTeam.makeVersion', { n: d.nextNumber }) }}</button>
          </template>
        </div>
        <div class="flex flex-col items-end gap-1">
          <button v-if="!d.newerPublished && EDITABLE.includes(d.kind)" type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="emit('edit', d)">{{ t('common.edit') }}<span class="sr-only">: {{ d.title || t(`portalTeam.kinds.${d.kind}`) }}</span></button>
          <button type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="emit('discard', d)">{{ t('portalTeam.discard') }}<span class="sr-only">: {{ d.title || t(`portalTeam.kinds.${d.kind}`) }}</span></button>
        </div>
      </li>
    </ul>

    <div v-if="canPublish" class="rounded-field border border-(--edge) bg-base-200 px-3 py-2 text-sm flex items-start gap-2">
      <AppIcon :name="portal.state === 'paused' ? 'pause' : readers.length ? 'inbox' : 'warn'" :size="16" class="mt-0.5" />
      <div class="min-w-0 [overflow-wrap:anywhere]">
        <template v-if="portal.state !== 'open'">
          <p class="font-semibold">{{ t('portalTeam.pausedTitle') }}</p>
          <p class="muted">{{ t('portalTeam.nobodyText') }}</p>
        </template>
        <template v-else-if="readers.length">
          <p class="font-semibold">{{ t('portalTeam.willSee', { names: listNames(readers) }, readers.length) }}</p>
          <p class="muted">{{ t(portal.mailConfigured ? 'portalTeam.oneMail' : 'portalTeam.noSmtp') }}</p>
        </template>
        <template v-else>
          <p class="font-semibold">{{ t('portalTeam.nobodyTitle') }}</p>
          <p class="muted">{{ t('portalTeam.nobodyText') }}</p>
        </template>
        <p v-if="portal.state === 'open' && !readers.length && pending.length" class="muted">{{ t('portalTeam.pendingSees', { names: listNames(pending) }, pending.length) }}</p>
      </div>
    </div>
    <p v-if="error" role="alert" class="alert alert-warning text-sm">{{ error }}</p>

    <!-- Always in reach, however long the list is. -->
    <div v-if="canPublish" class="stuck-footer sticky -bottom-6 -mb-6 bg-(--surface-raised) border-t border-[var(--line)] py-3 flex flex-wrap items-center justify-end gap-2">
      <p v-if="over" id="publish-over" role="status" class="w-full text-sm font-semibold">{{ t('portalTeam.overLimit', { max: PUBLISH_MAX, n: over }, over) }}</p>
      <span v-if="chosen.length && drafts.length > chosen.length" class="text-meta muted mr-auto">{{ t('portalTeam.stays', { n: drafts.length - chosen.length }, drafts.length - chosen.length) }}</span>
      <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="emit('close')">{{ t('portalTeam.notYet') }}</button>
      <button type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="busy || !chosen.length || !!over" :aria-describedby="over ? 'publish-over' : undefined" @click="publish">
        {{ chosen.length ? t('portalTeam.publishN', { n: chosen.length }, chosen.length) : t('portalTeam.pickSome') }}
      </button>
    </div>
  </PortalDialog>
</template>
