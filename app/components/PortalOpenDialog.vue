<script setup lang="ts">
// «Revisa i obre'l» (client-portal B22): what goes out with the first opening, who will see it, and the one button that
// publishes and opens at once, or does nothing.
import { listNames, PORTAL_KIND_ICONS, type PortalDraft, type ProjectPortalView } from '~/utils/portal-team'
import { draftKey, PUBLISH_MAX } from '#shared/utils/portal-drafts'

const props = defineProps<{ projectId: string, portal: ProjectPortalView, items: PortalDraft[] }>()
const emit = defineEmits<{ close: [], opened: [], stale: [] }>()
const { t } = useI18n()
const message = useErrorMessage()

const readers = computed(() => props.portal.readers.map(r => r.name))
const invited = computed(() => props.portal.pending.flatMap(i => i.email ?? []))
const over = computed(() => Math.max(0, props.items.length - PUBLISH_MAX))

// One key per opening: a repeat after a lost answer publishes and sends nothing twice.
const key = newKey()
const busy = ref(false)
const error = ref('')
async function open() {
  busy.value = true
  error.value = ''
  try {
    const items = props.items.map(({ kind, id, revision }) => ({ kind, id, revision }))
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/publications` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { items, open: true } })
    emit('opened')
  }
  catch (e) {
    error.value = message(e)
    if (errorCode(e) === 'publication_stale') emit('stale')
  }
  finally { busy.value = false }
}
</script>

<template>
  <PortalDialog :title="t('portalSetup.review')" @close="emit('close')">
    <ul v-if="items.length" class="rows">
      <li v-for="d in items" :key="draftKey(d)" class="flex items-start gap-3">
        <span class="size-9 shrink-0 grid place-items-center rounded-field border border-(--edge) bg-base-200" aria-hidden="true"><AppIcon :name="PORTAL_KIND_ICONS[d.kind]" :size="16" /></span>
        <div class="min-w-0 flex-1">
          <p class="text-meta muted">{{ t(`portalTeam.kinds.${d.kind}`) }}<template v-if="!d.mine && d.authorName"> · {{ t('portalTeam.checkFirst', { name: d.authorName }) }}</template></p>
          <PortalDraftContent :draft="d" />
        </div>
      </li>
    </ul>
    <p v-else class="text-sm muted">{{ t('portalSetup.nothingPicked') }}</p>
    <div class="rounded-field border border-(--edge) bg-base-200 px-3 py-3 text-sm flex items-start gap-3">
      <AppIcon name="mail" :size="18" class="mt-0.5 shrink-0" />
      <div class="min-w-0 [overflow-wrap:anywhere]">
        <template v-if="readers.length">
          <p class="font-semibold">{{ t('portalTeam.willSee', { names: listNames(readers) }, readers.length) }}</p>
          <p class="muted">{{ t(portal.mailConfigured ? 'portalSetup.oneMail' : 'portalTeam.noSmtp') }}</p>
        </template>
        <template v-else>
          <p class="font-semibold">{{ t('portalTeam.nobodyTitle') }}</p>
          <p class="muted">{{ t('portalSetup.nobodyText') }}</p>
        </template>
        <p v-if="invited.length" class="muted">{{ t('portalTeam.pendingSees', { names: listNames(invited) }, invited.length) }}</p>
      </div>
    </div>
    <p v-if="over" id="open-over" role="status" class="alert alert-warning text-sm">{{ t('portalSetup.overLimit', { max: PUBLISH_MAX, n: over }, over) }}</p>
    <p v-if="error" role="alert" class="alert alert-warning text-sm">{{ error }}</p>
    <div class="flex flex-wrap items-center justify-end gap-2">
      <button type="button" class="btn btn-sm pointer-coarse:h-11" @click="emit('close')">{{ t('portalTeam.notYet') }}</button>
      <button type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="busy || !!over" :aria-describedby="over ? 'open-over' : undefined" @click="open">{{ t('portalSetup.openNow') }}</button>
    </div>
  </PortalDialog>
</template>
