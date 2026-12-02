<script setup lang="ts">
// «Enllaços per compartir» (accounting-invoicing OR-7): signed links that open the document's stored PDF without signing
// in. On the page, a compact card: the active links (expiry, uses, «Revoca») and «Comparteix un enllaç». That button —
// and the sending dialog, and a quote's «Més accions», through `open()` — opens one dialog with two steps: «Crea un
// enllaç» (with its expiry) and, only once it exists, «Comparteix-lo» with «Copia» and «Obre». The URL comes only in the
// create response, so it is shown once; if the browser refuses to copy it, the dialog says so and selects it for copying
// by hand. `base` is the document's API path (`/api/v1/invoices/<id>` or `/api/v1/quotes/<id>`).
interface ShareLink { id: string, status: 'active' | 'expired' | 'revoked', expiresAt: string, lastUsedAt: string | null, uses: number, createdAt: string }
const props = defineProps<{ base: string, number?: string | null }>()

const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const { day, when } = useFormat()
const { confirm } = useConfirm()

const { data: links, error, refresh } = await useFetch<ShareLink[]>(() => `${props.base}/share-links` as string, { default: () => [] })
const active = computed(() => links.value.filter(l => l.status === 'active'))

const DAYS = [1, 7, 14, 30] as const
const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, expiresInDays: 7, busy: false })
const created = ref<{ url: string, expiresAt: string } | null>(null)
const createError = ref<string | null>(null)
const urlInput = ref<HTMLInputElement>()
const copyFailed = ref(false)

defineExpose({ open })
/** Opens the dialog on its first step (a URL shown before is not shown again). */
function open() {
  Object.assign(form, { open: true, expiresInDays: 7, busy: false })
  created.value = null
  createError.value = null
  copyFailed.value = false
  void nextTick(() => dialog.value?.showModal())
}
async function create() {
  form.busy = true
  createError.value = null
  try {
    const link = await $fetch<ShareLink & { url: string }>(`${props.base}/share-links` as string, { method: 'POST', body: { expiresInDays: Number(form.expiresInDays) } })
    created.value = { url: link.url, expiresAt: link.expiresAt }
    copyFailed.value = false
    toasts.success(t('accounting.share.created'))
    // The «create» step is done: the focus goes to the link, the start of «share it».
    void nextTick(() => urlInput.value?.focus())
    await refresh()
  }
  catch (e) { createError.value = message(e) }
  finally { form.busy = false }
}
/** Copy the link; if the browser refuses, say so and select it so it can be copied by hand. */
async function copy(text: string) {
  copyFailed.value = false
  try { await navigator.clipboard.writeText(text); toasts.success(t('accounting.share.copied')) }
  catch {
    copyFailed.value = true
    urlInput.value?.focus()
    urlInput.value?.select()
  }
}
async function revoke(l: ShareLink) {
  if (!await confirm({ title: t('accounting.share.revokeTitle'), text: t('accounting.share.revokeText'), confirmLabel: t('accounting.share.revoke'), danger: true })) return
  try {
    await $fetch(`/api/v1/share-links/${l.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.share.revoked'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-share">
    <div class="card-body gap-2 py-4">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div class="flex-1 min-w-48">
          <h2 id="h-share" class="section-title">{{ t('accounting.share.title') }}</h2>
          <p v-if="!error" class="text-sm muted mt-0.5">{{ active.length ? t('accounting.share.activeCount', active.length) : t('accounting.share.none') }}</p>
        </div>
        <button type="button" class="btn btn-sm" @click="open">{{ t('accounting.share.action') }}</button>
      </div>
      <LoadError v-if="error" compact :text="t('accounting.share.loadFailed')" @retry="refresh()" />
      <ul v-else-if="active.length" class="rows" :aria-label="t('accounting.share.active')">
        <li v-for="l in active" :key="l.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div class="flex-1 min-w-48 text-sm">
            <span class="font-semibold">{{ t('accounting.share.expires', { date: day(l.expiresAt) }) }}</span>
            · {{ t('accounting.share.uses', l.uses) }}<template v-if="l.lastUsedAt">, {{ t('accounting.share.lastUsed', { when: when(l.lastUsedAt) }) }}</template>
          </div>
          <button type="button" class="btn btn-ghost btn-sm text-error" :aria-label="t('accounting.share.revokeLabel', { date: day(l.expiresAt) })" @click="revoke(l)">{{ t('accounting.share.revoke') }}</button>
        </li>
      </ul>
    </div>

    <Teleport to="body">
      <dialog ref="dialog" class="modal" aria-labelledby="share-title" aria-describedby="share-help" @close="form.open = false; created = null">
        <div v-if="form.open" class="modal-box max-w-lg flex flex-col gap-4">
          <div>
            <h2 id="share-title" class="section-title">{{ number ? t('accounting.share.dialogTitleNumber', { number }) : t('accounting.share.dialogTitle') }}</h2>
            <p id="share-help" class="text-sm muted mt-1">{{ t('accounting.share.help') }}</p>
          </div>
          <form class="task-step" aria-labelledby="share-step-create" v-submit="create">
            <h3 id="share-step-create" class="task-step-title"><span class="task-step-n" aria-hidden="true">1</span>{{ t('accounting.share.stepCreate') }}</h3>
            <p v-if="created" class="text-sm">{{ t('accounting.share.createdUntil', { date: day(created.expiresAt) }) }}</p>
            <div v-else class="flex flex-wrap gap-2 items-end">
              <label class="form-control"><span class="label">{{ t('accounting.share.expiresIn') }}</span>
                <select v-model="form.expiresInDays" class="select select-sm">
                  <option v-for="n in DAYS" :key="n" :value="n">{{ t('accounting.share.days', n) }}</option>
                </select>
              </label>
              <button class="btn btn-primary btn-sm" :aria-busy="form.busy || undefined" :aria-describedby="createError ? 'share-create-error' : undefined">{{ t('accounting.share.create') }}</button>
            </div>
            <p v-if="createError" id="share-create-error" role="alert" class="text-sm text-error font-semibold">{{ createError }}</p>
          </form>
          <!-- The second step exists only once there is a link to share. -->
          <section v-if="created" class="task-step" aria-labelledby="share-step-share">
            <h3 id="share-step-share" class="task-step-title"><span class="task-step-n" aria-hidden="true">2</span>{{ t('accounting.share.stepShare') }}</h3>
            <input
              ref="urlInput" :value="created.url" readonly class="input input-sm w-full font-mono text-base-content" :aria-label="t('accounting.share.url')"
              :aria-describedby="copyFailed ? 'share-once share-copy-failed' : 'share-once'" @focus="($event.target as HTMLInputElement).select()"
            >
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary btn-sm" @click="copy(created.url)">{{ t('accounting.share.copy') }}</button>
              <a :href="created.url" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-ghost">{{ t('accounting.share.open') }}<span class="sr-only"> {{ t('accounting.share.newTab') }}</span></a>
            </div>
            <p v-if="copyFailed" id="share-copy-failed" role="alert" class="text-meta font-semibold">{{ t('accounting.share.copyFailed') }}</p>
            <p id="share-once" class="text-meta">{{ t('accounting.share.once') }}</p>
          </section>
          <div class="modal-action mt-0">
            <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ created ? t('accounting.share.done') : t('common.cancel') }}</button>
          </div>
        </div>
        <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
      </dialog>
    </Teleport>
  </section>
</template>
