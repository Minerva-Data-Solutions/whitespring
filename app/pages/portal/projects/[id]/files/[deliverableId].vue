<script setup lang="ts">
// The client's page for one file of a project (client-portal OR-2): look at it, then approve it or ask for changes.
// Every document and every version uses this page. What is typed and not sent stays in memory only.
definePageMeta({ layout: 'portal', bare: true })
const { t } = useI18n()
const { when } = useFormat()
const due = useDueWords()
const toasts = useToasts()
const route = useRoute()
const pid = String(route.params.id)
const did = String(route.params.deliverableId)
const home = `/portal/projects/${pid}`
const [{ data: project, error, refresh }, { data: files, error: filesError, refresh: refreshFiles }] = await Promise.all([
  usePortalRead(`/api/v1/portal/projects/${pid}`),
  usePortalRead(`/api/v1/portal/projects/${pid}/deliverables`, { default: () => [] }),
])

const file = computed(() => files.value.find(d => d.id === did))
const latest = computed(() => file.value?.versions[0])
/** The older version being looked at; unset = the latest. */
const viewing = ref<number>()
const shown = computed(() => file.value?.versions.find(v => v.number === viewing.value) ?? latest.value)
const old = computed(() => shown.value?.id !== latest.value?.id)
const older = computed(() => file.value?.versions[file.value.versions.indexOf(shown.value!) + 1])
const before = computed(() => file.value?.versions.slice(1).find(v => v.approvalRequested && v.decision.state !== 'pending'))
/** Another file of the project waiting for my answer. */
const next = computed(() => files.value.find(d => d.id !== did && d.versions[0]!.canDecide && d.versions[0]!.decision.state === 'pending'))

// Unfinished texts survive looking at older versions, zooming and going back; answers and comments go to the latest.
const typed = useState<Record<string, string>>('review-drafts', () => ({}))
const unfinished = (kind: 'changes' | 'comment') => computed({
  get: () => typed.value[`${kind}:${latest.value?.id}`] ?? '',
  set: (value: string) => { typed.value[`${kind}:${latest.value?.id}`] = value },
})
const changes = unfinished('changes')
const comment = unfinished('comment')

const mode = ref<'' | 'asking' | 'revising'>(changes.value ? 'asking' : '')
const answer = computed(() => (latest.value?.decision.state === 'pending' ? undefined : latest.value?.decision.state))
const choosing = computed(() => !old.value && !!latest.value?.canDecide && (!!mode.value || !answer.value))

const busy = ref(false)
const receipt = useTemplateRef<HTMLElement>('receipt')
const changesBox = useTemplateRef<HTMLTextAreaElement>('changesBox')
const threadKey = ref(0)

async function askForChanges() {
  mode.value = 'asking'
  await nextTick()
  changesBox.value?.focus()
}

// The box goes away while an older version is looked at: coming back gives it the focus and the caret again.
let caret: [number, number] = [0, 0]
watch(viewing, () => {
  if (changesBox.value) caret = [changesBox.value.selectionStart, changesBox.value.selectionEnd]
})
async function backToLatest() {
  viewing.value = undefined
  if (mode.value !== 'asking') return
  await nextTick()
  changesBox.value?.focus()
  changesBox.value?.setSelectionRange(...caret)
}

async function decide(decision: 'approved' | 'changes_requested') {
  busy.value = true
  try {
    await $fetch<unknown>(`/api/v1/portal/deliverable-versions/${latest.value!.id}/decision` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { decision, comment: decision === 'changes_requested' ? changes.value : null },
    })
    changes.value = ''
    mode.value = ''
    await refreshFiles()
    threadKey.value++
    await nextTick()
    receipt.value?.focus()
  }
  catch (e) {
    toasts.error(e)
    // A newer version, or the project closing, changes what can be answered.
    await refreshFiles()
  }
  finally { busy.value = false }
}

const portalFile = usePortalFile()
const fileUrl = (versionId: string) => portalFile('deliverable-versions', versionId)
const preview = usePreviewView()
const zoomed = useTemplateRef<HTMLDialogElement>('zoomed')
const textLink = 'inline-flex items-center gap-1.5 min-h-11 font-semibold underline underline-offset-4 cursor-pointer'
// Its thread is on this page: opening it reads its notices.
const readTalk = useReadTalk(pid)
onMounted(() => { if (file.value) void readTalk('deliverable', did) })
useHead({ title: () => file.value?.title ?? t('portal.title') })
</script>

<template>
  <div class="flex flex-col flex-1">
    <div v-if="error || filesError" class="p-4 sm:p-8"><PageError :error="(error ?? filesError)!" :back="{ to: '/portal', label: t('portal.back') }" @retry="refresh(); refreshFiles()" /></div>

    <div v-else-if="!file || !latest || !shown" class="w-full max-w-xl mx-auto p-4 sm:p-8 flex flex-col items-start gap-3">
      <!-- In the preview's «live» view, a file that is still a draft (B25). -->
      <h1 class="page-title">{{ t(preview ? 'portal.review.unpublished' : 'portal.review.gone') }}</h1>
      <p v-if="!preview">{{ t('portal.review.goneText') }}</p>
      <NuxtLink :to="home" class="btn">{{ t('portal.review.backHome') }}</NuxtLink>
    </div>

    <template v-else-if="project">
      <header class="sticky top-0 z-10 flex items-center gap-2 sm:gap-4 px-2 sm:px-6 min-h-16 bg-base-100 border-b border-(--edge)">
        <NuxtLink :to="home" class="btn btn-ghost gap-2 px-2 shrink-0"><AppIcon name="back" />{{ t('portal.review.home') }}</NuxtLink>
        <h1 class="flex-1 min-w-0 truncate font-bold">{{ file.title }}</h1>
        <a v-if="shown.url" :href="shown.url" target="_blank" rel="noopener noreferrer" class="btn gap-2 max-sm:btn-square shrink-0">
          <AppIcon name="external" /><span class="max-sm:sr-only">{{ t('portal.review.openSite') }}</span>
        </a>
        <a v-else-if="shown.file" :href="fileUrl(shown.id)" download class="btn gap-2 max-sm:btn-square shrink-0">
          <AppIcon name="download" /><span class="max-sm:sr-only">{{ t('portal.review.download') }}</span>
        </a>
      </header>

      <!-- One column on a phone, with the answer stuck to the bottom; the file and a side panel from 900 px. -->
      <div class="flex-1 flex flex-col min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1fr)_23.75rem] min-[900px]:grid-rows-[auto_1fr]">
        <section class="min-w-0 flex flex-col gap-4 px-4 py-5 sm:px-8 min-[900px]:row-span-2" :aria-label="file.title">
          <div v-if="old" role="status" class="w-full max-w-3xl mx-auto flex flex-wrap items-center gap-3 rounded-box border border-(--edge) bg-(--tone-sand) px-4 py-2.5">
            <AppIcon name="time" />
            <p class="flex-1 min-w-48 font-bold">{{ t('portal.review.oldBanner', { n: shown.number }) }}</p>
            <button type="button" class="btn btn-sm max-sm:min-h-11" data-nav @click="backToLatest">{{ mode === 'asking' ? t('portal.review.backToTyping') : t('portal.review.backTo', { n: latest.number }) }}</button>
          </div>

          <div class="w-full max-w-3xl mx-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <span v-if="!old" class="badge badge-warning">{{ t(file.versions.length > 1 ? 'portal.review.latest' : 'portal.review.version', { n: shown.number }) }}</span>
            <!-- Rendered and sanitised on the server (services/markdown.ts). -->
            <div v-if="shown.noteHtml" class="flex-1 min-w-48 muted break-words [&_a]:link" v-html="shown.noteHtml" />
            <span v-else class="flex-1" />
            <button v-if="shown.view === 'image'" type="button" :class="textLink" data-nav @click="zoomed?.showModal()"><AppIcon name="zoom" :size="16" />{{ t('portal.review.zoom') }}</button>
            <button v-if="older" type="button" :class="textLink" data-nav @click="viewing = older.number">{{ t(shown.view === 'image' && !old ? 'portal.review.compare' : 'portal.review.see', { n: older.number }) }}</button>
          </div>

          <div class="w-full max-w-3xl mx-auto">
            <img v-if="shown.view === 'image'" :src="`${fileUrl(shown.id)}?view=1`" :alt="t('portal.review.imageAlt', { title: file.title, n: shown.number })" class="w-full h-auto rounded-box border border-(--edge) bg-base-100">
            <div v-else-if="shown.url" class="card bg-base-100">
              <div class="card-body items-start gap-3">
                <p class="text-meta muted">{{ t('portal.review.address') }}</p>
                <p class="font-mono break-all">{{ shown.url }}</p>
                <a :href="shown.url" target="_blank" rel="noopener noreferrer" class="btn btn-primary gap-2">{{ old ? t('portal.review.openSiteVersion', { n: shown.number }) : t('portal.review.openSite') }}<AppIcon name="external" /></a>
                <p class="text-meta muted">{{ t('portal.review.newTab') }}</p>
              </div>
            </div>
            <div v-else-if="shown.file" class="card bg-base-100">
              <div class="card-body items-start gap-3">
                <p class="flex items-center gap-2 font-bold break-all"><AppIcon name="proposal" />{{ shown.file.name }}</p>
                <p class="text-meta muted">{{ fileSize(shown.file.size) }}</p>
                <a v-if="shown.view === 'pdf'" :href="`${fileUrl(shown.id)}?view=1`" target="_blank" rel="noopener" class="btn btn-primary gap-2">{{ t('portal.review.openPdf') }}<AppIcon name="external" /></a>
                <a v-else :href="fileUrl(shown.id)" download class="btn btn-primary gap-2"><AppIcon name="download" />{{ t('portal.review.download') }}</a>
              </div>
            </div>
          </div>
        </section>

        <div
          class="flex flex-col gap-3 bg-base-100 border-(--edge) min-[900px]:border-l min-[900px]:col-start-2 px-4 sm:px-6"
          :class="choosing ? 'stuck-panel max-[899px]:order-last max-[899px]:sticky max-[899px]:bottom-0 max-[899px]:z-10 max-[899px]:mt-auto max-[899px]:border-t py-3 min-[900px]:py-5' : 'max-[899px]:border-t py-5'"
        >
          <template v-if="old">
            <h2 class="section-title">{{ t('portal.review.oldTitle', { n: shown.number }) }}</h2>
            <p class="muted">{{ t('portal.review.oldText', { n: latest.number }) }}</p>
            <button type="button" class="btn self-start" data-nav @click="backToLatest">{{ t('portal.review.backTo', { n: latest.number }) }}</button>
          </template>

          <template v-else-if="!latest.approvalRequested">
            <h2 class="section-title">{{ t('portal.review.onlyTitle') }}</h2>
            <p class="muted">{{ t('portal.review.onlyText') }}</p>
          </template>

          <template v-else-if="answer && !mode">
            <div ref="receipt" tabindex="-1" class="flex flex-col items-start gap-2 rounded-box border border-(--edge) p-4" :class="answer === 'approved' ? 'bg-(--tone-sage)' : 'bg-(--tone-sand)'">
              <AppIcon :name="answer === 'approved' ? 'check' : 'edit'" :size="24" />
              <h2 class="text-xl font-extrabold leading-tight">{{ t(`portal.review.receipt.${latest.decision.mine ? 'mine' : 'other'}.${answer}`, { n: latest.number, name: latest.decision.decidedByName }) }}</h2>
              <p class="text-meta">{{ latest.decision.decidedByName }} · {{ when(latest.decision.decidedAt) }}</p>
              <p>{{ t(`portal.review.after.${answer}`, { n: latest.number + 1 }) }}</p>
              <button v-if="latest.canDecide" type="button" class="btn btn-sm max-sm:min-h-11" @click="mode = 'revising'">{{ t('portal.review.revise') }}</button>
            </div>
            <NuxtLink v-if="next" :to="`${home}/files/${next.id}`" class="card bg-base-100 p-4 flex-row items-center gap-3">
              <span class="flex-1 min-w-0"><span class="block text-meta muted">{{ t('portal.review.nextLabel') }}</span><span class="block font-bold break-words">{{ t('portal.review.next', { title: next.title }) }}</span></span>
              <AppIcon name="right" />
            </NuxtLink>
            <NuxtLink v-else :to="home" class="btn">{{ t('portal.review.backHome') }}</NuxtLink>
          </template>

          <form v-else-if="choosing && mode === 'asking'" v-submit="() => decide('changes_requested')" class="flex flex-col gap-3">
            <label class="flex flex-col gap-2">
              <span class="text-lg font-extrabold leading-tight">{{ t('portal.review.ask', { n: latest.number }) }}</span>
              <textarea ref="changesBox" v-model="changes" required maxlength="5000" rows="3" class="textarea w-full" :placeholder="t('portal.review.askPlaceholder')" />
            </label>
            <div class="flex items-center gap-2">
              <button type="button" class="btn btn-ghost" @click="mode = answer ? 'revising' : ''">{{ t('portal.review.cancel') }}</button>
              <button class="btn btn-primary ml-auto" :disabled="busy || !changes.trim()">{{ t('portal.review.send') }}</button>
            </div>
          </form>

          <template v-else-if="choosing">
            <h2 class="text-xl font-extrabold max-[899px]:sr-only">{{ t('portal.review.question', { n: latest.number }) }}</h2>
            <p v-if="answer">{{ t(`portal.review.stands.${answer}`) }}</p>
            <p v-else-if="before" class="muted max-[899px]:hidden">{{ t(`portal.review.before.${before.decision.mine ? 'mine' : 'other'}.${before.decision.state}`, { n: before.number, name: before.decision.decidedByName }) }}</p>
            <p v-if="latest.dueDate && !answer" class="font-semibold" :class="{ 'text-(--late)': due(latest.dueDate).late }">{{ due(latest.dueDate).text }}</p>
            <div class="grid grid-cols-2 min-[900px]:grid-cols-1 gap-2">
              <button type="button" class="btn btn-primary min-h-13 gap-2 px-2" :disabled="busy" @click="decide('approved')">
                <AppIcon name="check" /><span class="min-[900px]:hidden">{{ t('portal.review.approveShort', { n: latest.number }) }}</span><span class="max-[899px]:hidden">{{ t('portal.review.approve', { n: latest.number }) }}</span>
              </button>
              <button type="button" class="btn min-h-13 gap-2 px-2" :disabled="busy" @click="askForChanges"><AppIcon name="edit" />{{ t('portal.review.want') }}</button>
            </div>
            <button v-if="answer" type="button" class="btn btn-ghost" @click="mode = ''">{{ t('portal.review.leave') }}</button>
            <p v-else class="text-meta muted">{{ t('portal.review.note') }}</p>
          </template>

          <p v-else class="muted">{{ t('portal.review.unanswered') }}</p>
        </div>

        <section class="flex flex-col gap-3 bg-base-100 border-(--edge) min-[900px]:border-l min-[900px]:col-start-2 px-4 sm:px-6 py-5 max-[899px]:border-t" aria-labelledby="h-comments">
          <h2 id="h-comments" class="section-title">{{ t('portal.review.comments') }}</h2>
          <PortalComments :key="threadKey" v-model="comment" :deliverable-id="did" :writable="!old && !project.closed && mode !== 'asking'" :names="project.alsoSeenBy" />
          <button v-if="old" type="button" class="btn self-start" data-nav @click="viewing = undefined">{{ t('portal.review.commentOn', { n: latest.number }) }}</button>
        </section>
      </div>

      <dialog ref="zoomed" class="m-0 w-screen h-dvh max-w-none max-h-none overflow-auto bg-base-200 text-base-content p-4 pt-20" :aria-label="t('portal.review.imageAlt', { title: file.title, n: shown.number })">
        <button type="button" class="btn gap-2 fixed top-3 right-3" autofocus data-nav @click="zoomed?.close()"><AppIcon name="close" />{{ t('portal.review.closeZoom') }}</button>
        <!-- Wider than a phone on purpose: the image is panned, not shrunk. -->
        <img v-if="shown.view === 'image'" :src="`${fileUrl(shown.id)}?view=1`" alt="" class="mx-auto h-auto w-[max(100%,54rem)] max-w-[70rem]">
      </dialog>
    </template>
  </div>
</template>
