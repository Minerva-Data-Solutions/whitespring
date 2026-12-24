<script setup lang="ts">
// Answering an ask from the portal (client-portal B14–B16): write, or add files one by one and send the ones that have
// arrived; then look at what was sent and take it back while the team has not looked.
import { takesFiles, type PortalAsk, type PortalFile } from '~/utils/portal-asks'
import { MAX_UPLOAD_BYTES, UPLOAD_ACCEPT } from '~/utils/portal-talks'
import { sentTimes } from '#shared/utils/sent-times'
import { IMAGE_TYPES, viewableAs } from '#shared/utils/viewable'

const props = defineProps<{ ask: PortalAsk, projectId: string }>()
const emit = defineEmits<{ close: [], changed: [] }>()
const { t } = useI18n()
const { when } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const message = useErrorMessage()

const photos = props.ask.kind === 'photos'
const files = takesFiles(props.ask.kind)
const fileHref = (id: string) => `/api/v1/portal/client-documents/${id}/file`

interface Item {
  key: string, name: string, size: number, type: string, status: 'queued' | 'uploading' | 'done' | 'failed'
  id?: string, file?: File, preview?: string, progress: number, error?: string, request?: XMLHttpRequest
  /** Taken out while on its way up: no longer shown, and withdrawn once it arrives. */
  removed?: boolean
}
const arrived = (f: PortalFile): Item => ({ ...f, key: f.id, status: 'done', progress: 100, preview: viewableAs(f) === 'image' ? `${fileHref(f.id)}?view=1` : undefined })
const items = ref<Item[]>((props.ask.draft?.files ?? []).map(arrived))
const shown = computed(() => items.value.filter(i => !i.removed))
/** Picked and not taken: said once, never sent. */
const refused = ref<string[]>([])
const text = ref(props.ask.draft?.body ?? '')
const ready = computed(() => shown.value.filter(i => i.status === 'done').length)
const uploading = computed(() => items.value.some(i => i.removed || i.status === 'queued' || i.status === 'uploading'))
/** The text as the server last had it: what differs is being written here. */
const saved = ref(text.value)

/** The response these files or this text belong to, opened the first time it is needed. */
let answer = props.ask.draft?.id
async function save(body?: string) {
  const held = await $fetch<{ id: string, revision: string }>(`/api/v1/portal/asks/${props.ask.id}/answers` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: body === undefined ? {} : { body } })
  answer = held.id
  if (body !== undefined) saved.value = body
  return held
}
const open = async () => answer ?? (await save()).id

/**
 * What the server holds for my response now (another tab, or an upload after this dialog was last open), plus what is
 * still on its way from here.
 */
async function reload() {
  const settled = new Set(items.value.filter(i => i.status === 'done').map(i => i.id))
  const now = (await $fetch<PortalAsk[]>(`/api/v1/portal/projects/${props.projectId}/asks` as string)).find(a => a.id === props.ask.id)
  if (!now || now.answer) return emit('changed')
  const held = now.draft?.files ?? []
  const here = new Map(items.value.map(i => [i.id, i]))
  answer = now.draft?.id
  items.value = [...held.map(f => here.get(f.id) ?? arrived(f)), ...items.value.filter(i => !settled.has(i.id) && !held.some(f => f.id === i.id))]
  if (text.value === saved.value) text.value = now.draft?.body ?? ''
  saved.value = now.draft?.body ?? ''
}
onMounted(() => { if (!props.ask.answer && props.ask.canAnswer) void reload().catch(toasts.error) })

/** `XMLHttpRequest` because `fetch` cannot say how much of a file has gone. */
function upload(item: Item, answerId: string) {
  return new Promise<void>((resolve) => {
    const request = item.request = new XMLHttpRequest()
    const failed = (why: string) => { item.status = 'failed'; item.error = why }
    request.upload.onprogress = (e) => { if (e.lengthComputable) item.progress = Math.round(e.loaded / e.total * 100) }
    request.onload = () => {
      let body: { id?: string } | undefined
      try { body = JSON.parse(request.responseText) }
      catch { /* a proxy's page, not ours */ }
      if (request.status === 200 && body?.id) Object.assign(item, { id: body.id, status: 'done', file: undefined })
      else failed(message({ data: body, statusCode: request.status }))
    }
    request.onerror = () => failed(t('portalAsks.cut'))
    request.onloadend = () => { forgetStaleReads(); resolve() }
    request.open('POST', `/api/v1/portal/ask-answers/${answerId}/files`)
    const form = new FormData()
    form.append('file', item.file!)
    request.send(form)
  })
}

/** One file at a time, so a phone's connection is not split and limits are met in order. */
let pumping = false
async function pump() {
  if (pumping) return
  pumping = true
  for (let next; (next = items.value.find(i => i.status === 'queued'));) {
    next.status = 'uploading'
    try {
      const id = await open()
      if (!next.removed) await upload(next, id)
    }
    catch (e) { Object.assign(next, { status: 'failed', error: message(e) }) }
    if (next.removed) await (next.id ? remove(next) : drop(next))
  }
  pumping = false
}

function pick(event: Event) {
  const input = event.target as HTMLInputElement
  refused.value = []
  for (const file of input.files ?? []) {
    if (photos && !IMAGE_TYPES.includes(file.type)) refused.value.push(t(file.type.startsWith('video/') ? 'portalAsks.isVideo' : 'portalAsks.notPhoto', { name: file.name }))
    else if (file.size > MAX_UPLOAD_BYTES) refused.value.push(t('portalAsks.tooLarge', { name: file.name }))
    else items.value.push({ key: newKey(), name: file.name, size: file.size, type: file.type, status: 'queued', file, progress: 0, preview: viewableAs(file) === 'image' ? URL.createObjectURL(file) : undefined })
  }
  input.value = ''
  void pump()
}

function retry(item: Item) {
  Object.assign(item, { status: 'queued', error: undefined, progress: 0 })
  void pump()
}
function drop(item: Item) {
  if (item.preview?.startsWith('blob:')) URL.revokeObjectURL(item.preview)
  items.value = items.value.filter(i => i.key !== item.key)
}
async function remove(item: Item) {
  // Cutting the connection would not say whether the file got in: let it arrive, then withdraw it.
  if (item.status === 'uploading' && !item.id) {
    item.removed = true
    return
  }
  if (item.id) {
    try { await $fetch<unknown>(`/api/v1/portal/client-documents/${item.id}/withdraw` as string, { method: 'POST' }) }
    catch (e) {
      item.removed = false
      return toasts.error(e)
    }
    emit('changed')
  }
  drop(item)
}
onBeforeUnmount(() => {
  // One already taken out goes on, so that it is withdrawn when it arrives.
  for (const i of items.value.filter(i => !i.removed)) {
    i.status = 'done' // nothing left for the queue
    i.request?.abort()
    if (i.preview?.startsWith('blob:')) URL.revokeObjectURL(i.preview)
  }
})

const sending = ref(false)
/** How many files went, once sent: the receipt. */
const received = ref<number>()
const key = newKey()
async function send() {
  sending.value = true
  try {
    const fileIds = shown.value.filter(i => i.status === 'done').map(i => i.id!)
    // A text goes as it was just saved: if another screen saves over it meanwhile, nothing is sent.
    const { id, revision } = files ? { id: await open(), revision: undefined } : await save(text.value)
    const receipt = await $fetch<{ files: number }>(`/api/v1/portal/ask-answers/${id}/submit` as string, { method: 'POST', headers: { 'Idempotency-Key': key }, body: { fileIds, revision } })
    received.value = receipt.files
    emit('changed')
  }
  catch (e) {
    toasts.error(e)
    await reload().catch(toasts.error)
    emit('changed')
  }
  finally { sending.value = false }
}

/** The answer just sent, read again so it can be looked at from the receipt. */
const latest = ref<PortalAsk>()
const current = computed(() => latest.value ?? props.ask)
const done = useTemplateRef<HTMLButtonElement>('done')
async function readLatest() {
  latest.value = (await $fetch<PortalAsk[]>(`/api/v1/portal/projects/${props.projectId}/asks` as string)).find(a => a.id === props.ask.id)
}
async function look() {
  try { await readLatest() }
  catch (e) { return toasts.error(e) }
  received.value = undefined
  await nextTick()
  done.value?.focus()
}

const times = computed(() => sentTimes(current.value.answer?.files ?? [], when, at => when(at, true)))
/** A sent file said apart from the others of its group, also when two share a name. */
const label = (f: PortalFile) => `${f.name}, ${times.value.get(f.id)}`

async function takeBack() {
  if (!await confirm({ title: t('portalAsks.takeBackTitle'), text: t('portalAsks.takeBackText'), confirmLabel: t('portalAsks.takeBack'), danger: true })) return
  try {
    await $fetch<unknown>(`/api/v1/portal/ask-answers/${current.value.answer!.id}/withdraw` as string, { method: 'POST' })
    toasts.success(t('portalAsks.takenBack'))
    emit('close')
  }
  catch (e) { toasts.error(e) }
  emit('changed')
}
async function takeBackFile(f: PortalFile) {
  const { id } = f
  const name = label(f)
  if (!await confirm({ title: t('portalDocs.withdrawConfirm', { name }), confirmLabel: t('portalDocs.withdraw'), danger: true })) return
  try {
    await $fetch<unknown>(`/api/v1/portal/client-documents/${id}/withdraw` as string, { method: 'POST' })
    if (latest.value) await readLatest()
  }
  catch (e) { toasts.error(e) }
  emit('changed')
}

// Files already up stay until sent; what would be lost is a text being written or an upload half way.
const discard = useDiscard()
const dirty = computed(() => received.value === undefined && !current.value.answer && (uploading.value || text.value !== saved.value))
useUnsavedForm(() => dirty.value)
async function close() { if (await discard(dirty.value)) emit('close') }

const picker = ref<HTMLInputElement>()
const title = computed(() => (received.value === undefined ? props.ask.title
  : photos ? t('portalAsks.receivedPhotos', { n: received.value }, received.value) : files ? t('portalAsks.receivedFiles', { n: received.value }, received.value) : t('portalAsks.receivedText')))
</script>

<template>
  <PortalDialog :title="title" @close="close">
    <template v-if="received !== undefined">
      <p class="text-sm" role="status">{{ t('portalAsks.receivedLead') }}</p>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn btn-sm pointer-coarse:h-11 mr-auto" @click="look">{{ t('portalAsks.lookSent') }}</button>
        <button type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" @click="emit('close')">{{ t('portalAsks.done') }}</button>
      </div>
    </template>

    <template v-else-if="current.answer">
      <p v-if="current.detail" class="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{{ current.detail }}</p>
      <p class="text-sm muted">
        {{ current.answer.mine ? t('portalAsks.sentByYou', { date: when(current.answer.sentAt) }) : t('portalAsks.sentBy', { name: current.answer.sentByName, date: when(current.answer.sentAt) }) }}
        · {{ t(current.state === 'reviewed' ? 'portalAsks.looked' : 'portalAsks.notLooked') }}
      </p>
      <p v-if="current.answer.body" class="rounded-field border border-(--edge) bg-base-200 px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{{ current.answer.body }}</p>
      <ul v-if="current.answer.files.length" class="rows">
        <li v-for="f in current.answer.files" :key="f.id" class="flex items-center gap-3 text-sm">
          <img v-if="viewableAs(f) === 'image'" :src="`${fileHref(f.id)}?view=1`" alt="" loading="lazy" class="size-12 shrink-0 rounded-field border border-(--edge) object-cover">
          <AppIcon v-else name="upload" :size="20" class="shrink-0" />
          <!-- When it arrived goes under the name: said to the second, it would leave a narrow phone no room for both. -->
          <div class="min-w-0 flex-1">
            <a :href="fileHref(f.id)" class="link break-all min-h-11 flex items-center">{{ f.name }}</a>
            <p class="muted text-meta">{{ fileSize(f.size) }} · {{ times.get(f.id) }}</p>
          </div>
          <button v-if="current.answer.canWithdraw && current.answer.files.length > 1" type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11" :aria-label="`${t('portalDocs.withdraw')}: ${label(f)}`" @click="takeBackFile(f)"><AppIcon name="close" :size="16" /></button>
        </li>
      </ul>
      <div class="flex flex-wrap justify-end gap-2">
        <button v-if="current.answer.canWithdraw" type="button" class="btn btn-sm pointer-coarse:h-11 mr-auto" @click="takeBack">{{ t('portalAsks.takeBack') }}</button>
        <button ref="done" type="button" class="btn btn-sm btn-primary pointer-coarse:h-11" @click="emit('close')">{{ t('portalAsks.done') }}</button>
      </div>
    </template>

    <p v-else-if="!ask.canAnswer" class="text-sm muted">{{ t('portal.closedNotice') }}</p>

    <form v-else v-submit="send" class="flex flex-col gap-3">
      <p v-if="ask.detail" class="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{{ ask.detail }}</p>

      <template v-if="files">
        <p class="text-meta muted">{{ t(photos ? 'portalAsks.photoRules' : 'portalAsks.fileRules') }}</p>
        <ul v-if="shown.length" :class="photos ? 'grid grid-cols-3 sm:grid-cols-4 gap-2' : 'rows'">
          <li v-for="item in shown" :key="item.key" :class="photos ? 'relative flex flex-col gap-1 min-w-0' : 'flex flex-wrap items-center gap-x-3 gap-y-1'">
            <template v-if="photos">
              <span class="aspect-square rounded-field border border-(--edge) overflow-hidden grid place-items-center" :class="{ 'bg-(--tone-rose)': item.status === 'failed' }">
                <img v-if="item.preview" :src="item.preview" :alt="item.name" class="size-full object-cover" :class="{ 'opacity-50': item.status !== 'done' }">
                <span v-else class="text-meta break-all p-1 text-center">{{ item.name }}</span>
              </span>
              <button type="button" class="btn btn-circle btn-sm pointer-coarse:size-11 absolute top-1 right-1 bg-base-100!" :aria-label="`${t('portalAsks.remove')}: ${item.name}`" @click="remove(item)"><AppIcon name="close" :size="14" /></button>
            </template>
            <template v-else>
              <AppIcon :name="item.status === 'failed' ? 'warn' : 'upload'" :size="20" class="shrink-0" />
              <span class="min-w-0 flex-1 basis-32 text-sm font-semibold break-all">{{ item.name }}</span>
              <button type="button" class="btn btn-ghost btn-sm btn-square pointer-coarse:size-11 order-last" :aria-label="`${t('portalAsks.remove')}: ${item.name}`" @click="remove(item)"><AppIcon name="close" :size="16" /></button>
            </template>
            <progress v-if="item.status === 'uploading' || item.status === 'queued'" class="progress w-full" :value="item.progress" max="100" :aria-label="t('portalAsks.uploading', { name: item.name })" />
            <template v-else-if="item.status === 'failed'">
              <p role="alert" class="text-meta font-semibold w-full">{{ t('portalAsks.notArrived', { why: item.error }) }}</p>
              <button v-if="item.file" type="button" class="btn btn-sm pointer-coarse:h-11" @click="retry(item)">{{ t('portalAsks.retry') }}<span class="sr-only">: {{ item.name }}</span></button>
            </template>
          </li>
        </ul>
        <div v-if="refused.length" role="alert" class="alert alert-error text-sm flex items-start gap-2">
          <AppIcon name="warn" :size="18" class="shrink-0 mt-0.5" />
          <ul class="min-w-0"><li v-for="r in refused" :key="r" class="[overflow-wrap:anywhere]">{{ r }}</li></ul>
        </div>
        <p v-if="photos" role="note" class="text-meta muted">{{ t('portalDocs.exifWarning') }}</p>
        <input ref="picker" type="file" multiple class="hidden" :accept="photos ? IMAGE_TYPES.join(',') : UPLOAD_ACCEPT" @change="pick">
      </template>
      <label v-else class="form-control">
        <span class="label">{{ t(ask.kind === 'text' ? 'portalAsks.yourText' : 'portalAsks.yourAnswer') }}</span>
        <textarea v-model="text" :rows="ask.kind === 'text' ? 6 : 3" maxlength="5000" class="textarea w-full" :placeholder="t('portalAsks.textPlaceholder')" autofocus />
      </label>

      <div class="flex flex-wrap items-center justify-end gap-2">
        <button v-if="files" type="button" class="btn btn-sm pointer-coarse:h-11 mr-auto gap-2" @click="picker?.click()">
          <AppIcon :name="photos ? 'image' : 'upload'" :size="16" />{{ t(shown.length ? 'portalAsks.addMore' : photos ? 'portalAsks.pickPhotos' : 'portalAsks.pickFiles') }}
        </button>
        <button class="btn btn-sm btn-primary pointer-coarse:h-11" :disabled="sending || uploading || (files ? !ready : !text.trim())">
          {{ files && ready ? t(photos ? 'portalAsks.sendPhotos' : 'portalAsks.sendFiles', { n: ready }, ready) : t('portalAsks.send') }}
        </button>
      </div>
      <p class="text-meta muted">{{ t('portalAsks.whoSees') }}</p>
    </form>
  </PortalDialog>
</template>
