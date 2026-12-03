<script setup lang="ts">
// «Dona de baixa» (accounting-assets OR-5): the day it left the company (today by default, never before the earliest
// day the server accepts: the start of depreciation, the month of the last revision, the day after the closed period),
// the kind, what was obtained and, for a sale, its invoice (SearchPicker over the issued invoices of the asset's
// company). The server checks everything, depreciates up to that day and answers the asset with the disposal's result,
// which the page shows. An asset entered by mistake is archived instead (said in the help, unless the closed period
// keeps it from being archived). While the person fills it in, the server answers what it would leave (the same POST
// with `preview: true`, debounced; an answer to an older edit is dropped): the net book value that day and the result,
// as a gain or a loss in words, before anything is confirmed. A sale needs what was obtained (0 is allowed).
import { ASSET_DISPOSAL_KINDS, firstDisposalDay, fiscalClosed, type Asset, type AssetDisposalKind } from '~/utils/assets'

const props = defineProps<{ asset: Asset }>()
const emit = defineEmits<{ saved: [asset: Asset] }>()

const { t } = useI18n()
const { day, money } = useFormat()
const message = useErrorMessage()
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, disposedOn: '', kind: 'sale' as AssetDisposalKind, proceeds: '', invoiceId: '', notes: '', busy: false })
const error = ref('')
const minDay = computed(() => firstDisposalDay(props.asset))

defineExpose({ open })
function open() {
  const today = todayInTz(tz.value)
  error.value = ''
  Object.assign(form, { open: true, disposedOn: today > minDay.value ? today : minDay.value, kind: 'sale', proceeds: '', invoiceId: '', notes: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
}

// ---- the result before confirming (POST …/disposal with `preview`; writes nothing)
const preview = shallowRef<Asset['disposal']>(null)
const previewState = ref<'idle' | 'pending' | 'invalid' | 'error'>('invalid')
const previewError = ref('')
let previewTimer: ReturnType<typeof setTimeout> | undefined
let previewSeq = 0
const body = () => {
  const proceeds = toApiAmount(form.proceeds)
  return { disposedOn: form.disposedOn, kind: form.kind, proceeds: proceeds || null, invoiceId: form.kind === 'sale' && form.invoiceId ? form.invoiceId : null, notes: form.notes.trim() || null, version: props.asset.version }
}
function askPreview() {
  clearTimeout(previewTimer)
  const seq = ++previewSeq
  if (!form.open || !/^\d{4}-\d{2}-\d{2}$/.test(form.disposedOn) || form.disposedOn < minDay.value || (form.kind === 'sale' && !form.proceeds.trim()) || (form.proceeds.trim() && !AMOUNT_RE.test(form.proceeds.trim()))) {
    preview.value = null
    previewState.value = 'invalid'
    return
  }
  previewState.value = 'pending'
  previewTimer = setTimeout(async () => {
    try {
      const r = await $fetch<Asset>(`/api/v1/assets/${props.asset.id}/disposal` as string, { method: 'POST', body: { ...body(), notes: null, preview: true } })
      if (seq !== previewSeq) return
      preview.value = r.disposal
      previewState.value = 'idle'
    }
    catch (e) {
      if (seq !== previewSeq) return
      preview.value = null
      previewError.value = message(e)
      previewState.value = 'error'
    }
  }, 250)
}
watch(() => [form.open, form.disposedOn, form.proceeds, form.kind], askPreview)
onBeforeUnmount(() => clearTimeout(previewTimer))
/** «Benefici de 37,50 €», «Pèrdua de 62,50 €» or «Sense benefici ni pèrdua»: in words, not only by colour. */
function resultText(r: string | null) {
  if (r == null) return t('accounting.assets.unknownValue')
  if (Number(r) === 0) return t('accounting.assets.disposal.even')
  return t(r.startsWith('-') ? 'accounting.assets.disposal.loss' : 'accounting.assets.disposal.gain', { amount: money(r.replace(/^-/, ''), props.asset.currency) })
}

async function save() {
  const a = props.asset
  form.busy = true
  error.value = ''
  try {
    const saved = await $fetch<Asset>(`/api/v1/assets/${a.id}/disposal` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: body() })
    dialog.value?.close()
    emit('saved', saved)
  }
  catch (e) { error.value = message(e) }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="dispose-asset-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="save">
        <div>
          <h2 id="dispose-asset-title" class="section-title">{{ t('accounting.assets.dispose.title', { name: `${asset.inventoryNumber} · ${asset.name}` }) }}</h2>
          <p class="text-sm muted mt-1">{{ t(fiscalClosed(asset) ? 'accounting.assets.dispose.helpClosed' : 'accounting.assets.dispose.help') }}</p>
        </div>
        <div class="grid grid-cols-2 gap-3 items-start">
          <label class="form-control"><span class="label">{{ t('accounting.assets.dispose.date') }}</span>
            <input v-model="form.disposedOn" type="date" required :min="minDay" class="input input-sm w-full" aria-describedby="dispose-date-help">
            <span id="dispose-date-help" class="text-meta muted">{{ t('accounting.assets.dispose.dateHelp', { date: day(minDay) }) }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.assets.dispose.kind') }}</span>
            <select v-model="form.kind" class="select select-sm w-full">
              <option v-for="k in ASSET_DISPOSAL_KINDS" :key="k" :value="k">{{ t(`accounting.assets.dispose.kinds.${k}`) }}</option>
            </select>
          </label>
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.assets.dispose.proceeds', { currency: asset.currency }) }} <span v-if="form.kind !== 'sale'" class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input v-model="form.proceeds" inputmode="decimal" :pattern="AMOUNT_PATTERN" :required="form.kind === 'sale'" placeholder="0" class="input input-sm w-full num" aria-describedby="dispose-proceeds-help">
          <span id="dispose-proceeds-help" class="text-meta muted">{{ t(form.kind === 'sale' ? 'accounting.assets.dispose.proceedsHelpSale' : 'accounting.assets.dispose.proceedsHelp') }}</span>
        </label>
        <SearchPicker
          v-if="form.kind === 'sale'" v-model="form.invoiceId" source="invoices" :params="{ legalEntityId: asset.legalEntity.id }"
          :label="t('accounting.assets.dispose.invoice')" :none-label="t('accounting.assets.dispose.noInvoice')" :placeholder="t('accounting.invoicePicker.placeholder')"
          :help="t('accounting.assets.dispose.invoiceHelp', { entity: asset.legalEntity.name })" field-class="w-full"
        />
        <label class="form-control"><span class="label">{{ t('accounting.assets.dispose.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <textarea v-model="form.notes" maxlength="2000" rows="2" class="textarea textarea-sm w-full" />
        </label>
        <section class="rounded-box border-[1.5px] border-base-content p-3 flex flex-col gap-1.5" aria-labelledby="dispose-preview-title">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 id="dispose-preview-title" class="text-sm font-semibold">{{ t('accounting.assets.dispose.previewTitle') }}</h3>
            <p class="text-meta" :class="previewState === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite">
              <template v-if="previewState === 'pending'">{{ t('accounting.document.calculating') }}</template>
              <template v-else-if="previewState === 'invalid'">{{ t('accounting.document.calcPending') }}</template>
              <template v-else-if="previewState === 'error'">{{ previewError }}</template>
            </p>
          </div>
          <dl v-if="preview" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm" :aria-busy="previewState === 'pending' || undefined">
            <dt>{{ t('accounting.assets.disposal.netBookValue') }}</dt><dd class="num text-right">{{ preview.netBookValue == null ? t('accounting.assets.unknownValue') : money(preview.netBookValue, asset.currency) }}</dd>
            <dt>{{ t('accounting.assets.disposal.proceeds') }}</dt><dd class="num text-right">{{ preview.proceeds ? money(preview.proceeds, asset.currency) : t('accounting.assets.disposal.noProceeds') }}</dd>
            <dt class="font-semibold">{{ t('accounting.assets.disposal.result') }}</dt><dd class="num text-right font-semibold">{{ resultText(preview.result) }}</dd>
          </dl>
          <p v-if="preview && asset.proration === 'daily'" class="text-meta muted">{{ t('accounting.assets.dispose.dailyNote') }}</p>
        </section>
        <p v-if="error" role="alert" class="text-sm text-error font-semibold">{{ error }}</p>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-error btn-sm" :disabled="form.busy" :aria-busy="form.busy || undefined">{{ t('accounting.assets.dispose.submit') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
