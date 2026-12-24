<script setup lang="ts">
// «Què s'ha publicat»: what went out, who did it and what the client sees now; publishers take one thing back.
import { PORTAL_KIND_ICONS, listNames, type PortalEntry, type ProjectPortalView } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, portal: ProjectPortalView, entries: PortalEntry[], canPublish: boolean }>()
const emit = defineEmits<{ close: [], withdrawn: [] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()

const readers = computed(() => props.portal.readers.map(r => r.name))
const name = (e: PortalEntry) => (e.kind === 'info' ? (e.text ? `«${e.text}»` : t('portalTeam.noSentence'))
  : e.kind === 'version' ? t('portalTeam.versionTitle', { title: e.title, n: e.number })
    : e.title || t(e.kind === 'contact' ? 'portalTeam.noContact' : `portalTeam.kinds.${e.kind}`))

async function withdraw(e: PortalEntry) {
  const what = e.kind === 'info' ? (e.previous ? t('portalTeam.withdrawText.info', { previous: e.previous }) : t('portalTeam.withdrawText.infoEmpty')) : t(`portalTeam.withdrawText.${e.kind}`)
  const ok = await confirm({ title: t('portalTeam.withdrawTitle', { title: name(e) }), text: `${what} ${t('portalTeam.noMailSent')}`, confirmLabel: t('portalTeam.withdraw'), danger: true })
  if (!ok) return
  try {
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/withdraw` as string, { method: 'POST', body: { kind: e.kind, itemId: e.id } })
  }
  catch (err) { toasts.error(err) }
  emit('withdrawn')
}
</script>

<template>
  <PortalDialog :title="t('portalTeam.history')" :lead="portal.state === 'open' && readers.length ? t('portalTeam.seesNow', { names: listNames(readers) }, readers.length) : undefined" @close="emit('close')">
    <p v-if="!entries.length" class="text-sm muted">{{ t('portalTeam.historyEmpty') }}</p>
    <ul v-else class="flex flex-col divide-y divide-[var(--line)] border-y border-[var(--line)]">
      <li v-for="e in entries" :key="`${e.publicationId}-${e.kind}-${e.id}`" class="py-3 flex items-start gap-3">
        <AppIcon :name="PORTAL_KIND_ICONS[e.kind]" :size="16" class="mt-0.5" />
        <div class="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p class="text-sm font-semibold" :class="{ muted: e.state !== 'published' }">{{ name(e) }}</p>
          <p class="text-meta muted">
            {{ t(`portalTeam.kinds.${e.kind}`) }} · {{ t('portalTeam.publishedBy', { date: day(e.publishedAt), name: e.publishedByName }) }}
            <template v-if="e.kind === 'milestone' && e.shared === false"> · {{ t('portalTeam.hide') }}</template>
            <template v-else-if="e.state !== 'published'"> · {{ t(`portalTeam.${e.state}`) }}</template>
          </p>
        </div>
        <button v-if="canPublish && e.state === 'published'" type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="withdraw(e)">{{ t('portalTeam.withdraw') }}<span class="sr-only">: {{ name(e) }}</span></button>
      </li>
    </ul>
  </PortalDialog>
</template>
