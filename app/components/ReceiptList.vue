<script setup lang="ts">
// «Justificants» of an expense (accounting-expenses OR-4): the receipts (GET /expenses/{id}/files) with their origin in
// text (photo, scan, electronic original), who uploaded them and a download link. «Afegeix» sends one file with
// POST /expenses/{id}/files (multipart; `accept="image/*,application/pdf"` so a phone offers the camera) and an origin
// (automatic by default: a picture is a photo, a PDF the original), with a progress bar and the error in text. «Retira»
// asks first: the receipt is detached, never deleted, and «Mostra els retirats» lists those too. A photo is a working
// copy: the hint says to keep the paper. An archived expense lists its receipts read only. `added` tells the page a
// receipt went up (it clears its «could not upload» notice, OR-10).
interface ExpenseFile {
  id: string, name: string, mimeType: string, sizeBytes: number, origin: 'photo' | 'scan' | 'electronic_original', sha256: string,
  createdAt: string, createdByName: string, detachedAt: string | null
}
const props = defineProps<{ expenseId: string, readonly?: boolean }>()
const emit = defineEmits<{ added: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const message = useErrorMessage()
const { confirm } = useConfirm()
const { day } = useFormat()

const showDetached = ref(false)
const { data: receipts, refresh, error, status } = await useFetch<ExpenseFile[]>(() => `/api/v1/expenses/${props.expenseId}/files`, {
  query: computed(() => (showDetached.value ? { includeDetached: 'true' } : {})), default: () => [],
})
const active = computed(() => receipts.value.filter(r => !r.detachedAt))
const kb = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

// ---- upload, with progress (XMLHttpRequest: fetch cannot report how much of the body has gone)
const ORIGINS = ['photo', 'scan', 'electronic_original'] as const
const MAX_BYTES = 50 * 1024 * 1024
const input = ref<HTMLInputElement>()
const picked = ref<File | null>(null)
const origin = ref<'' | typeof ORIGINS[number]>('')
const progress = ref<number | null>(null)
const uploadError = ref('')
function pick(e: Event) {
  picked.value = (e.target as HTMLInputElement).files?.[0] ?? null
  uploadError.value = ''
}
function post(body: FormData) {
  return new Promise<ExpenseFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/v1/expenses/${props.expenseId}/files`)
    xhr.responseType = 'json'
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) progress.value = Math.round((e.loaded / e.total) * 100) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.response as ExpenseFile) : reject({ statusCode: xhr.status, data: xhr.response }))
    xhr.onerror = () => reject({ data: { data: { code: 'offline' } } })
    xhr.send(body)
  })
}
async function upload() {
  const file = picked.value
  if (!file || progress.value !== null) return
  if (file.size > MAX_BYTES) { uploadError.value = t('errors.file_too_large'); return }
  uploadError.value = ''
  progress.value = 0
  const body = new FormData()
  if (origin.value) body.append('origin', origin.value)
  body.append('file', file)
  try {
    const saved = await post(body)
    toasts.success(t('accounting.expenses.receipts.added', { name: saved.name }))
    picked.value = null
    origin.value = ''
    if (input.value) input.value.value = ''
    emit('added')
    await refresh()
  }
  catch (e) { uploadError.value = message(e) }
  finally { progress.value = null }
}

// ---- withdraw (confirmed); the focus goes to the list heading, the row is gone
const heading = ref<HTMLElement>()
async function detach(r: ExpenseFile) {
  if (!await confirm({ title: t('accounting.expenses.receipts.detachTitle'), text: t('accounting.expenses.receipts.detachText', { name: r.name }), confirmLabel: t('accounting.expenses.receipts.detach'), danger: true })) return
  try {
    await $fetch(`/api/v1/expense-files/${r.id}` as string, { method: 'DELETE' })
    toasts.success(t('accounting.expenses.receipts.detached'))
    await refresh()
    void nextTick(() => heading.value?.focus())
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-expense-receipts">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-expense-receipts" ref="heading" tabindex="-1" class="section-title flex flex-wrap items-center gap-2">{{ t('accounting.expenses.receipts.title') }}
          <span v-if="!active.length && status !== 'pending' && !error" class="badge badge-sm badge-outline gap-1"><AppIcon name="warn" :size="12" aria-hidden="true" />{{ t('accounting.expenses.receipts.none') }}</span>
        </h2>
        <label class="flex items-center gap-2 text-sm cursor-pointer"><input v-model="showDetached" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.expenses.receipts.showDetached') }}</label>
      </div>

      <LoadError v-if="error" compact :text="t('accounting.expenses.receipts.loadFailed')" @retry="refresh()" />
      <p v-else-if="!receipts.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.expenses.receipts.loading') }}</p>
      <p v-else-if="!receipts.length" class="text-sm muted">{{ t('accounting.expenses.receipts.empty') }}</p>
      <ul v-else class="flex flex-col gap-2 text-sm">
        <li v-for="r in receipts" :key="r.id" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a :href="`/api/v1/expense-files/${r.id}`" class="link font-medium break-all" :aria-label="t('accounting.expenses.receipts.download', { name: r.name })"><AppIcon name="download" :size="14" class="inline align-text-bottom mr-1" aria-hidden="true" />{{ r.name }}</a>
          <span class="badge badge-sm badge-outline">{{ t(`accounting.expenses.receipts.origins.${r.origin}`) }}</span>
          <span class="text-meta muted">{{ kb(r.sizeBytes) }} · {{ t('accounting.expenses.receipts.uploadedBy', { name: r.createdByName, when: day(r.createdAt) }) }}</span>
          <span v-if="r.detachedAt" class="badge badge-sm status-pill pstatus-archived">{{ t('accounting.expenses.receipts.detachedOn', { when: day(r.detachedAt) }) }}</span>
          <button v-else-if="!readonly" type="button" class="btn btn-ghost btn-xs ml-auto" :aria-label="t('accounting.expenses.receipts.detachNamed', { name: r.name })" @click="detach(r)">{{ t('accounting.expenses.receipts.detach') }}</button>
        </li>
      </ul>

      <form v-if="!readonly" class="flex flex-col gap-2 border-t border-[var(--line)] pt-3" :aria-busy="progress !== null || undefined" v-submit="upload">
        <div class="flex flex-wrap items-end gap-2">
          <label class="form-control min-w-0 w-full sm:w-auto"><span class="label">{{ t('accounting.expenses.receipts.file') }}</span>
            <input ref="input" type="file" name="file" accept="image/*,application/pdf" class="file-input file-input-sm w-full" aria-describedby="receipt-hint" :aria-invalid="uploadError ? 'true' : undefined" @change="pick">
          </label>
          <label class="form-control w-full sm:w-52"><span class="label">{{ t('accounting.expenses.receipts.origin') }}</span>
            <select v-model="origin" class="select select-sm w-full">
              <option value="">{{ t('accounting.expenses.receipts.originAuto') }}</option>
              <option v-for="o in ORIGINS" :key="o" :value="o">{{ t(`accounting.expenses.receipts.origins.${o}`) }}</option>
            </select>
          </label>
          <button class="btn btn-sm gap-1" :disabled="!picked || progress !== null"><AppIcon name="upload" :size="14" />{{ progress !== null ? t('accounting.expenses.receipts.uploading') : t('accounting.expenses.receipts.upload') }}</button>
        </div>
        <progress v-if="progress !== null" class="progress w-full max-w-sm" max="100" :value="progress" :aria-label="t('accounting.expenses.receipts.progress')" :aria-valuetext="`${progress} %`" />
        <p v-if="uploadError" class="text-sm font-semibold" role="alert">{{ uploadError }}</p>
        <p id="receipt-hint" class="text-meta muted">{{ t('accounting.expenses.receipts.allowed') }} {{ t('accounting.expenses.receipts.photoHint') }}</p>
      </form>
    </div>
  </section>
</template>
