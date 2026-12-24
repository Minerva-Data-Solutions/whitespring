<script setup lang="ts">
// The files shared with the client as cards: a picture when there is one, the version and, while the project is open,
// what it waits for. Each opens the file's page.
import type { SharedFile } from '~/utils/portal-home'

defineProps<{ projectId: string, files: SharedFile[], states?: boolean }>()
const { t } = useI18n()
const { day } = useFormat()
const fileUrl = usePortalFile()

function state(v: SharedFile['versions'][number]) {
  if (!v.approvalRequested) return { label: t('portal.fileState.info'), tone: '' }
  if (v.decision.state === 'approved') return { label: t('decision.state.approved'), tone: 'bg-(--tone-sage)', icon: 'check' as const }
  if (v.decision.state === 'changes_requested') return { label: t('decision.state.changes_requested'), tone: 'bg-(--tone-sky)' }
  return v.canDecide ? { label: t('portal.fileState.yours'), tone: 'bg-(--tone-sand)' } : { label: t('portal.fileState.unanswered'), tone: '' }
}
</script>

<template>
  <ul class="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-3 sm:gap-4.5">
    <li v-for="d in files" :key="d.id" class="team-host min-w-0 flex flex-col gap-2">
      <NuxtLink :to="`/portal/projects/${projectId}/files/${d.id}`" class="card bg-base-100 flex-1 overflow-hidden flex flex-col hover:shadow-[3px_3px_0_var(--shadow-ink)]">
        <span class="h-28 sm:h-33 grid place-items-center bg-base-200 border-b border-(--edge) overflow-hidden" aria-hidden="true">
          <img v-if="d.versions[0]!.view === 'image'" :src="`${fileUrl('deliverable-versions', d.versions[0]!.id)}?view=1`" alt="" loading="lazy" class="size-full object-cover">
          <AppIcon v-else :name="d.versions[0]!.url ? 'external' : d.versions[0]!.view === 'pdf' ? 'invoice' : 'proposal'" :size="28" />
        </span>
        <span class="flex flex-col items-start gap-1 px-3.5 pt-3 pb-3.5 [overflow-wrap:anywhere]">
          <b>{{ d.title }}</b>
          <span class="text-meta muted">{{ t('portal.versionAt', { n: d.versions[0]!.number, date: day(d.versions[0]!.publishedAt) }) }}</span>
          <span v-if="states" class="badge h-auto whitespace-normal gap-1 mt-1" :class="state(d.versions[0]!).tone">
            <AppIcon v-if="state(d.versions[0]!).icon" name="check" :size="12" />{{ state(d.versions[0]!).label }}
          </span>
        </span>
      </NuxtLink>
      <PortalMark kind="version" :id="d.versions[0]!.id" :name="d.title" />
    </li>
  </ul>
</template>
