<script setup lang="ts">
// «El que ens heu enviat»: what the account brought to a project, on its own or for an ask, each with its receipt, and
// the way to send more. A file or a response can be taken back while the team has not looked (client-portal B16).
import { ASK_ICONS, ASK_TONES, type PortalAsk } from '~/utils/portal-asks'
import { sentTimes } from '#shared/utils/sent-times'
import { viewableAs } from '#shared/utils/viewable'

const props = defineProps<{ projectId: string, projectName: string, closed: boolean, names: string[] }>()
const { t } = useI18n()
const { when } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const [{ data: asks, refresh: refreshAsks, error: asksError }, { data: docs, refresh: refreshDocs, error: docsError }] = await Promise.all([
  usePortalRead<PortalAsk[]>(() => `/api/v1/portal/projects/${props.projectId}/asks`, { default: () => [] }),
  usePortalRead(`/api/v1/portal/projects/${props.projectId}/documents`, { default: () => [] }),
])
const refresh = () => Promise.all([refreshAsks(), refreshDocs()])

const who = (mine: boolean, name: string) => (mine ? t('portal.chat.you') : name)
const looked = (yes: boolean) => t(yes ? 'portalAsks.looked' : 'portalAsks.notLooked')
const rows = computed(() => {
  // The files of a response are shown inside it, not again one by one.
  const answered = new Set(asks.value.flatMap(a => a.answer?.files.map(f => f.id) ?? []))
  const loose = docs.value.filter(d => !answered.has(d.id))
  const times = sentTimes(loose, when, at => when(at, true))
  /** The name, and the time too when another file sent has the same one. */
  const said = (d: typeof loose[number]) => (loose.some(o => o.id !== d.id && o.name === d.name) ? `${d.name}, ${times.get(d.id)}` : d.name)
  return [
    ...asks.value.flatMap(a => (a.answer
      ? [{ id: a.id, ask: a.id, title: a.title, said: a.title, icon: ASK_ICONS[a.kind], tone: ASK_TONES[a.kind], at: a.answer.sentAt, meta: [who(a.answer.mine, a.answer.sentByName), when(a.answer.sentAt), looked(a.state === 'reviewed')] }]
      : [])),
    ...loose.map(d => ({
      id: d.id, ask: undefined, title: d.name, said: said(d), icon: d.type.startsWith('image/') ? 'image' as const : 'proposal' as const, tone: d.type.startsWith('image/') ? 'bg-(--tone-teal)' : 'bg-(--tone-sand)',
      at: d.createdAt, meta: [who(d.mine, d.uploadedByName), fileSize(d.size), times.get(d.id), looked(d.reviewStatus === 'reviewed')],
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))
})

const sending = ref(false)
const openId = ref<string>()
const askOpen = computed(() => asks.value.find(a => a.id === openId.value))
const docOpen = computed(() => docs.value.find(d => d.id === openId.value))
const fileUrl = usePortalFile()
const href = (id: string) => fileUrl('client-documents', id)

async function withdraw(d: { id: string, name: string }) {
  const name = rows.value.find(r => r.id === d.id)?.said ?? d.name
  if (!await confirm({ title: t('portalDocs.withdrawConfirm', { name }), confirmLabel: t('portalDocs.withdraw'), danger: true })) return
  try {
    await $fetch<unknown>(`/api/v1/portal/client-documents/${d.id}/withdraw` as string, { method: 'POST' })
    openId.value = undefined
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <section class="flex flex-col gap-3.5" aria-labelledby="h-sent">
    <div class="flex flex-wrap items-center gap-3">
      <h2 id="h-sent" class="section-title mr-auto">{{ t('portal.files.sent') }}</h2>
      <button v-if="!closed" type="button" class="btn gap-2 pointer-coarse:h-11" @click="sending = true"><AppIcon name="upload" :size="16" />{{ t('portal.files.send') }}</button>
    </div>
    <LoadError v-if="asksError || docsError" compact @retry="refresh()" />
    <p v-else-if="!rows.length" class="muted">{{ t('portal.files.nothingSent') }}</p>
    <ul v-else class="card bg-base-100 rows px-4 sm:px-5 py-1">
      <li v-for="r in rows" :key="r.id" class="flex items-center gap-3 py-3">
        <span class="size-10 shrink-0 grid place-items-center rounded-field border border-(--edge)" :class="r.tone" aria-hidden="true"><AppIcon :name="r.icon" :size="18" /></span>
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]"><b class="block">{{ r.title }}</b><span class="text-meta muted">{{ r.meta.join(' · ') }}</span></span>
        <button type="button" class="btn btn-sm shrink-0 pointer-coarse:h-11" @click="openId = r.id">{{ t('portalAsks.look') }}<span class="sr-only">: {{ r.said }}</span></button>
      </li>
    </ul>

    <PortalUpload v-if="sending" :project-id="projectId" :project-name="projectName" :names="names" @close="sending = false" @sent="refresh" />
    <PortalAnswerDialog v-if="askOpen" :key="askOpen.id" :ask="askOpen" :project-id="projectId" @close="openId = undefined" @changed="refresh" />
    <PortalDialog v-if="docOpen" :title="docOpen.name" @close="openId = undefined">
      <p class="text-sm muted">{{ rows.find(r => r.id === docOpen!.id)?.meta.join(' · ') }}</p>
      <img v-if="viewableAs(docOpen) === 'image'" :src="`${href(docOpen.id)}?view=1`" :alt="docOpen.name" class="max-h-[50vh] w-auto mx-auto rounded-field border border-(--edge)">
      <div class="flex flex-wrap items-center justify-end gap-2">
        <button v-if="docOpen.canWithdraw" type="button" class="btn mr-auto pointer-coarse:h-11" @click="withdraw(docOpen)">{{ t('portalDocs.withdraw') }}</button>
        <a v-if="docOpen.type === 'application/pdf'" :href="`${href(docOpen.id)}?view=1`" target="_blank" rel="noopener" class="btn gap-2 pointer-coarse:h-11">{{ t('portal.review.openPdf') }}<AppIcon name="external" :size="16" /></a>
        <a :href="href(docOpen.id)" download class="btn btn-primary gap-2 pointer-coarse:h-11"><AppIcon name="download" :size="16" />{{ t('portal.review.download') }}</a>
      </div>
    </PortalDialog>
  </section>
</template>
