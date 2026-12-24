<script setup lang="ts">
// «Què s'ha publicat»: what went out, who did it and what the client sees now; publishers take one thing back.
// Versions also say what they are, and go on from here (client-portal OR-2).
import { SNAPSHOT_TEXT_MAX } from '#shared/utils/portal-drafts'
import { PORTAL_KIND_ICONS, listNames, nextNumber, withdrawalText, type PortalEntry, type PortalHistory, type ProjectPortalView, type TeamDeliverable } from '~/utils/portal-team'

const props = defineProps<{ projectId: string, portal: ProjectPortalView, history: PortalHistory, files: TeamDeliverable[], canPublish: boolean }>()
const emit = defineEmits<{ close: [], changed: [], next: [deliverableId: string], copy: [versionId: string], link: [entry: PortalEntry] }>()
const { t } = useI18n()
const { day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()

const older = ref<PortalHistory[]>([])
const entries = computed(() => [props.history, ...older.value].flatMap(page => page.items))
const cursor = computed(() => (older.value.at(-1) ?? props.history).nextCursor)
const readPage = (from: string) => $fetch<PortalHistory>(`/api/v1/projects/${props.projectId}/portal/publications` as string, { query: { cursor: from } })
const reading = ref(false)
async function more() {
  reading.value = true
  try { older.value.push(await readPage(cursor.value!)) }
  catch (err) { toasts.error(err) }
  reading.value = false
}
// After a change the older pages on screen are read again: what the client sees of them may have moved.
watch(() => props.history, async (history) => {
  const pages: PortalHistory[] = []
  let from = history.nextCursor
  try {
    while (from && pages.length < older.value.length) {
      pages.push(await readPage(from))
      from = pages.at(-1)!.nextCursor
    }
  }
  catch (err) { toasts.error(err) }
  older.value = pages
})

/** Cut at the limit, or one unit short of it not to break a character. */
const isStart = (text: string) => text.length >= SNAPSHOT_TEXT_MAX - 1
/** The whole text of news items, by id: the history keeps only how each one starts. */
const whole = ref<Record<string, string>>({})
async function readWhole() {
  try { whole.value = Object.fromEntries((await $fetch<{ id: string, body: string }[]>(`/api/v1/projects/${props.projectId}/updates` as string)).map(u => [u.id, u.body])) }
  catch (err) { toasts.error(err) }
}

const fileOf = (deliverableId: string) => props.files.find(d => d.id === deliverableId)
const readers = computed(() => props.portal.readers.map(r => r.name))
const name = (e: PortalEntry) => (e.kind === 'info' ? (e.text ? `«${e.text}»` : t('portalTeam.noSentence'))
  : e.kind === 'version' ? t('portalTeam.versionTitle', { title: e.title, n: e.number })
    : e.title || t(e.kind === 'contact' ? 'portalTeam.noContact' : `portalTeam.kinds.${e.kind}`))

function withdrawText(e: PortalEntry) {
  if (e.version?.withdrawal) return withdrawalText(t, e.number!, e.version.withdrawal)
  const what = e.kind === 'info' ? (e.previous ? t('portalTeam.withdrawText.info', { previous: e.previous }) : t('portalTeam.withdrawText.infoEmpty')) : t(`portalTeam.withdrawText.${e.kind}`)
  return `${what} ${t('portalTeam.noMailSent')}`
}
async function withdraw(e: PortalEntry) {
  const ok = await confirm({ title: t('portalTeam.withdrawTitle', { title: name(e) }), text: withdrawText(e), confirmLabel: t('portalTeam.withdraw'), danger: true })
  if (!ok) return
  try {
    await $fetch<unknown>(`/api/v1/projects/${props.projectId}/portal/withdraw` as string, { method: 'POST', body: { kind: e.kind, itemId: e.id, publicationId: e.publicationId } })
  }
  catch (err) { toasts.error(err) }
  emit('changed')
}

/** The version whose date is being changed. */
const dating = ref<string>()
const date = ref('')
function changeDate(e: PortalEntry) {
  dating.value = e.id
  date.value = e.version!.dueDate ?? ''
}
async function saveDate(e: PortalEntry) {
  try {
    await $fetch<unknown>(`/api/v1/deliverable-versions/${e.id}` as string, { method: 'PATCH', body: { revision: e.version!.revision, dueDate: date.value || null } })
    toasts.success(t('common.saved'))
    dating.value = undefined
  }
  catch (err) { toasts.error(err) }
  emit('changed')
}
</script>

<template>
  <PortalDialog :title="t('portalTeam.history')" :lead="portal.state === 'open' && readers.length ? t('portalTeam.seesNow', { names: listNames(readers) }, readers.length) : undefined" @close="emit('close')">
    <p v-if="!entries.length" class="text-sm muted">{{ t('portalTeam.historyEmpty') }}</p>
    <ul v-else class="flex flex-col divide-y divide-[var(--line)] border-y border-[var(--line)]">
      <li v-for="e in entries" :key="`${e.publicationId}-${e.kind}-${e.id}`" class="py-3 flex items-start gap-3">
        <AppIcon :name="PORTAL_KIND_ICONS[e.kind]" :size="16" class="mt-0.5" />
        <div class="min-w-0 flex-1 flex flex-col gap-1.5 [overflow-wrap:anywhere]">
          <div>
            <p class="text-sm font-semibold" :class="{ muted: e.state !== 'published' }">{{ name(e) }}</p>
            <p class="text-meta muted">
              {{ t(`portalTeam.kinds.${e.kind}`) }} · {{ t('portalTeam.publishedBy', { date: day(e.publishedAt), name: e.publishedByName }) }}
              <template v-if="e.kind === 'milestone' && e.shared === false"> · {{ t('portalTeam.hide') }}</template>
              <template v-else-if="e.state !== 'published'"> · {{ t(`portalTeam.${e.state}`) }}</template>
            </p>
          </div>
          <template v-if="e.kind === 'update' && e.text">
            <p class="text-sm whitespace-pre-line" :class="{ muted: e.state !== 'published' }">{{ whole[e.id] ?? e.text }}{{ !whole[e.id] && isStart(e.text) ? '…' : '' }}</p>
            <button v-if="!whole[e.id] && isStart(e.text)" type="button" class="btn btn-xs self-start pointer-coarse:h-11" @click="readWhole">{{ t('portalTeam.readWhole') }}<span class="sr-only">: {{ name(e) }}</span></button>
          </template>
          <template v-if="e.version">
            <PortalVersionFacts class="text-meta" :title="name(e)" :url="e.version.url" :file="e.version.file" :approval-requested="e.version.approvalRequested" :due-date="e.version.dueDate" />
            <form v-if="dating === e.id" v-submit="() => saveDate(e)" class="flex flex-wrap items-end gap-2">
              <label class="form-control"><span class="label">{{ t('portalTeam.newDate') }}</span><input v-model="date" type="date" class="input input-sm pointer-coarse:h-11" autofocus></label>
              <button class="btn btn-sm btn-primary pointer-coarse:h-11">{{ t('portalTeam.saveDate') }}</button>
              <button type="button" class="btn btn-sm btn-ghost pointer-coarse:h-11" @click="dating = undefined">{{ t('common.cancel') }}</button>
            </form>
            <div v-else class="flex flex-wrap gap-2">
              <template v-if="e.state === 'published'">
                <button type="button" class="btn btn-xs pointer-coarse:h-11" @click="emit('next', e.version.deliverableId)">{{ t('portalTeam.nextVersion', { n: nextNumber(fileOf(e.version.deliverableId)) }) }}<span class="sr-only">: {{ e.title }}</span></button>
                <button v-if="canPublish && e.version.approvalRequested" type="button" class="btn btn-xs pointer-coarse:h-11" @click="changeDate(e)">{{ t('portalTeam.changeDate') }}<span class="sr-only">: {{ name(e) }}</span></button>
              </template>
              <button v-else type="button" class="btn btn-xs pointer-coarse:h-11" @click="emit('copy', e.id)">{{ t('portalTeam.copyVersion') }}<span class="sr-only">: {{ name(e) }}</span></button>
            </div>
          </template>
        </div>
        <button v-if="e.kind === 'link' && e.link && e.state === 'published'" type="button" class="btn btn-xs pointer-coarse:h-11" @click="emit('link', e)">{{ t('common.edit') }}<span class="sr-only">: {{ name(e) }}</span></button>
        <button v-if="canPublish && e.state === 'published'" type="button" class="btn btn-ghost btn-xs pointer-coarse:h-11" @click="withdraw(e)">{{ t('portalTeam.withdraw') }}<span class="sr-only">: {{ name(e) }}</span></button>
      </li>
    </ul>
    <button v-if="cursor" type="button" class="btn btn-sm self-center pointer-coarse:h-11" :disabled="reading" @click="more">{{ t('portalTeam.historyMore') }}</button>
  </PortalDialog>
</template>
