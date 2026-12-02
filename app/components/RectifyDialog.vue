<script setup lang="ts">
// «Rectifica» an issued invoice (accounting-invoicing OR-4): a credit-note draft, either for the whole invoice (it is
// cancelled when the credit note is issued) or for some of its lines. For a partial one the person starts from the
// invoice's own lines: ticks the ones to correct and says, for each, how much to take off its base (a positive amount,
// before taxes). The server builds the credit-note lines (same text and tax) and, while the person types, previews what
// it takes off the invoice and what is left (POST …/credit-notes/preview); nothing is computed here. The draft that
// comes out stays editable. Refusals about one line show under its amount; any other, in the summary. The preview
// answers only for what it was asked about: any change (an amount, unticking a line, the scope, closing the dialog)
// invalidates the answer on its way; while the new one comes the figures read «…» under «Recalculant…», and a failure
// says so with «Torna-ho a provar».
import type { InvoiceDocument } from '~/utils/documents'

interface Preview {
  netTotal: string, taxTotal: string | null, total: string | null
  reduction: string, remainingBefore: string, remainingAfter: string, cancels: boolean
}
const props = defineProps<{ invoice: InvoiceDocument }>()

const { t, locale } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()

const dialog = ref<HTMLDialogElement>()
const inv = computed(() => props.invoice)
/** A full correction only fits while nothing has been credited yet (the server refuses it otherwise). */
const fullPossible = computed(() => !inv.value.creditedTotal || inv.value.creditedTotal === '0.00')
/** The lines that can be reduced: those with a positive base (a deduction line has nothing to take off). */
const lines = computed(() => inv.value.lines.filter(l => l.id && !l.base.startsWith('-') && l.base !== '0.00'))
const taxName = (l: InvoiceDocument['lines'][number]) => {
  if (l.taxRateId) return `${inv.value.taxGroups.find(g => g.taxRateId === l.taxRateId)?.name ?? t('accounting.document.tax')} ${formatPercent(l.taxPercent!, locale.value)}`
  return inv.value.taxGroups.find(g => g.taxExemptionId === l.taxExemptionId)?.name ?? ''
}

const form = reactive({ open: false, reason: '', scope: 'full' as 'full' | 'partial', busy: false })
/** Per line id: ticked, and the reduction as typed. */
const picked = reactive<Record<string, { on: boolean, amount: string }>>({})
const error = ref<{ lineId: string | null, message: string } | null>(null)

defineExpose({ open })
function open() {
  Object.assign(form, { open: true, reason: '', scope: fullPossible.value ? 'full' : 'partial', busy: false })
  for (const k of Object.keys(picked)) delete picked[k]
  for (const l of lines.value) picked[l.id!] = { on: false, amount: '' }
  error.value = null
  preview.value = null
  previewState.value = 'idle'
  void nextTick(() => dialog.value?.showModal())
}

const AMOUNT = /^\d{1,12}([.,]\d{1,2})?$/
const chosen = computed(() => lines.value.filter(l => picked[l.id!]?.on).map(l => ({ invoiceLineId: l.id!, amount: picked[l.id!]!.amount.trim() })))
/** Every ticked line has an amount the API can read (the format only; the server checks the rest). */
const complete = computed(() => chosen.value.length > 0 && chosen.value.every(c => AMOUNT.test(c.amount) && !/^0+([.,]0+)?$/.test(c.amount)))

// ---- the server's preview, while typing: each answer is tied to the request it answers (`asked` and the key)
const preview = ref<Preview | null>(null)
const previewState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle')
let timer: ReturnType<typeof setTimeout> | undefined
let asked = 0
const previewKey = () => (form.open && form.scope === 'partial' && complete.value ? JSON.stringify(body()) : null)
watch(() => [form.open, form.scope, JSON.stringify(chosen.value)], () => {
  asked++
  clearTimeout(timer)
  error.value = null
  const key = previewKey()
  if (key === null) {
    preview.value = null
    previewState.value = 'idle'
    return
  }
  previewState.value = 'loading'
  timer = setTimeout(() => runPreview(key), 250)
})
async function runPreview(key: string | null = previewKey()) {
  if (key === null) return
  const n = ++asked
  previewState.value = 'loading'
  error.value = null
  try {
    const p = await $fetch<Preview>(`/api/v1/invoices/${inv.value.id}/credit-notes/preview` as string, { method: 'POST', body: { lines: JSON.parse(key) } })
    if (n !== asked || key !== previewKey()) return
    preview.value = p
    previewState.value = 'ready'
  }
  catch (e) {
    if (n !== asked || key !== previewKey()) return
    preview.value = null
    refused(e, false)
  }
}
const recalculating = computed(() => previewState.value === 'loading')
/** A figure of the preview, or «…» while a newer one is on its way (never the previous figure as if it were current). */
const fig = (v: string) => (recalculating.value ? '…' : money(v, inv.value.currency))
/** The credit note's amounts are negative; next to «Es redueix en» they read as what is taken off. Text only. */
const unsigned = (v: string | null) => (v ?? '0.00').replace(/^-/, '')
const body = () => chosen.value.map(c => ({ invoiceLineId: c.invoiceLineId, reduceBy: toApiAmount(c.amount) }))
onBeforeUnmount(() => clearTimeout(timer))

/** A refusal: under the line it is about (with the focus there when submitting), else in the summary. */
function refused(e: unknown, focus: boolean) {
  const data = (e as { data?: { data?: { code?: string, invoiceLineId?: string, lineId?: string } } }).data?.data
  const lineId = data?.code === 'credit_exceeds_line' ? data.invoiceLineId ?? null : data?.code === 'invalid_line' ? data.lineId ?? null : null
  const code = errorCode(e)
  previewState.value = lineId || ['credit_exceeds_invoice', 'not_creditable'].includes(code) ? 'idle' : 'error'
  error.value = { lineId, message: message(e) }
  if (focus) void nextTick(() => document.getElementById(lineId ? `rectify-amount-${lineId}` : 'rectify-summary')?.focus())
}

function toggle(id: string) {
  // Ticking a line moves to its amount, the next thing to fill in.
  if (picked[id]?.on) void nextTick(() => document.getElementById(`rectify-amount-${id}`)?.focus())
}

async function create() {
  if (form.scope === 'partial' && !chosen.value.length) {
    error.value = { lineId: null, message: t('accounting.rectify.pickLine') }
    void nextTick(() => document.querySelector<HTMLElement>('[data-rectify-line]')?.focus())
    return
  }
  form.busy = true
  try {
    const cn = await $fetch<InvoiceDocument>(`/api/v1/invoices/${inv.value.id}/credit-notes` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { reason: form.reason.trim(), ...(form.scope === 'full' ? { full: true } : { lines: body() }) },
    })
    dialog.value?.close()
    toasts.success(t('accounting.rectify.created'))
    await navigateTo(docLink(`/accounting/invoices/${cn.id}`, `/accounting/invoices/${inv.value.id}`))
  }
  catch (e) {
    if (form.scope === 'partial') refused(e, true)
    else toasts.error(e)
  }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="rectify-title" aria-describedby="rectify-intro" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-2xl flex flex-col gap-4" v-submit="create">
        <div>
          <h2 id="rectify-title" class="section-title">{{ t('accounting.rectify.title', { number: invoice.number }) }}</h2>
          <p id="rectify-intro" class="text-sm muted mt-1">{{ t('accounting.rectify.intro') }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.rectify.reason') }}</span>
          <textarea v-model="form.reason" required maxlength="1000" rows="2" class="textarea textarea-sm w-full" aria-describedby="rectify-reason-help" />
          <span id="rectify-reason-help" class="text-meta muted mt-1">{{ t('accounting.rectify.reasonHelp') }}</span>
        </label>

        <fieldset class="flex flex-col gap-2">
          <legend class="label">{{ t('accounting.rectify.scope') }}</legend>
          <label class="flex items-start gap-2.5 rounded-box border border-base-300 p-3 cursor-pointer has-[:checked]:border-[var(--brand)]" :class="{ 'opacity-70 cursor-not-allowed': !fullPossible }">
            <input v-model="form.scope" type="radio" value="full" class="radio radio-sm mt-0.5" :disabled="!fullPossible" aria-describedby="rectify-full-help">
            <span class="flex flex-col gap-0.5">
              <span class="text-sm font-semibold">{{ t('accounting.rectify.full') }}</span>
              <span id="rectify-full-help" class="text-meta muted">{{ fullPossible ? t('accounting.rectify.fullHelp', { amount: money(invoice.remainingTotal ?? invoice.total, invoice.currency) }) : t('accounting.rectify.fullUnavailable') }}</span>
            </span>
          </label>
          <label class="flex items-start gap-2.5 rounded-box border border-base-300 p-3 cursor-pointer has-[:checked]:border-[var(--brand)]">
            <input v-model="form.scope" type="radio" value="partial" class="radio radio-sm mt-0.5" aria-describedby="rectify-partial-help">
            <span class="flex flex-col gap-0.5">
              <span class="text-sm font-semibold">{{ t('accounting.rectify.partial') }}</span>
              <span id="rectify-partial-help" class="text-meta muted">{{ t('accounting.rectify.partialHelp') }}</span>
            </span>
          </label>
        </fieldset>

        <template v-if="form.scope === 'partial'">
          <fieldset class="flex flex-col gap-2">
            <legend class="label">{{ t('accounting.rectify.linesLegend') }}</legend>
            <p v-if="!lines.length" class="text-sm muted">{{ t('accounting.rectify.noLines') }}</p>
            <ul v-else class="flex flex-col gap-2">
              <li v-for="l in lines" :key="l.id!" class="rounded-box border border-base-300 p-3 flex flex-col gap-2.5" :class="{ 'border-[var(--brand)]': picked[l.id!]?.on }">
                <label class="flex items-start gap-2.5 cursor-pointer">
                  <input v-model="picked[l.id!]!.on" data-rectify-line type="checkbox" class="checkbox checkbox-sm mt-0.5" :aria-describedby="`rectify-line-${l.id}`" @change="toggle(l.id!)">
                  <span class="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span class="text-sm font-semibold break-words line-clamp-3">{{ l.description }}</span>
                    <span :id="`rectify-line-${l.id}`" class="text-meta muted">
                      {{ t('accounting.rectify.lineBase', { amount: money(l.base, invoice.currency) }) }}<template v-if="taxName(l)"> · {{ taxName(l) }}</template>
                    </span>
                  </span>
                </label>
                <div v-if="picked[l.id!]?.on" class="flex flex-col gap-1 pl-7">
                  <label class="form-control max-w-56"><span class="label">{{ t('accounting.rectify.reduceBy', { currency: invoice.currency }) }}</span>
                    <input
                      :id="`rectify-amount-${l.id}`" v-model="picked[l.id!]!.amount" required inputmode="decimal" pattern="\d{1,12}([.,]\d{1,2})?" autocomplete="off"
                      class="input input-sm w-full num" :aria-invalid="error?.lineId === l.id || undefined"
                      :aria-describedby="[`rectify-amount-help-${l.id}`, error?.lineId === l.id ? `rectify-amount-error-${l.id}` : ''].filter(Boolean).join(' ')"
                    >
                  </label>
                  <p :id="`rectify-amount-help-${l.id}`" class="text-meta muted">{{ t('accounting.rectify.reduceByHelp', { max: money(l.base, invoice.currency) }) }}</p>
                  <p v-if="error?.lineId === l.id" :id="`rectify-amount-error-${l.id}`" role="alert" class="text-sm text-error font-semibold">{{ error.message }}</p>
                </div>
              </li>
            </ul>
          </fieldset>
        </template>

        <!-- What it does to the invoice: the server's figures (the full one is the invoice's own total). -->
        <section id="rectify-summary" tabindex="-1" class="rounded-box bg-base-200 px-4 py-3 flex flex-col gap-2 outline-offset-2" aria-labelledby="rectify-summary-title">
          <h3 id="rectify-summary-title" class="text-sm font-semibold">{{ t('accounting.rectify.summary') }}</h3>
          <div role="status" aria-live="polite" class="flex flex-col gap-2">
            <template v-if="form.scope === 'full'">
              <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                <dt>{{ t('accounting.rectify.reduction') }}</dt>
                <dd class="num text-right font-semibold">−{{ money(invoice.remainingTotal ?? invoice.total, invoice.currency) }}</dd>
              </dl>
              <p class="text-meta">{{ t('accounting.rectify.fullCancels', { number: invoice.number ?? '' }) }}</p>
            </template>
            <template v-else-if="error && !error.lineId">
              <p class="text-sm text-error font-semibold">{{ error.message }}</p>
              <button v-if="previewState === 'error'" type="button" class="btn btn-sm self-start" @click="runPreview()">{{ t('common.retry') }}</button>
            </template>
            <p v-else-if="!chosen.length" class="text-sm muted">{{ t('accounting.rectify.pickLine') }}</p>
            <p v-else-if="!complete" class="text-sm muted">{{ t('accounting.rectify.fillAmounts') }}</p>
            <p v-else-if="recalculating && !preview" class="text-sm muted">{{ t('accounting.rectify.recalculating') }}</p>
            <template v-else-if="preview">
              <p v-if="recalculating" class="text-meta muted">{{ t('accounting.rectify.recalculating') }}</p>
              <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" :aria-busy="recalculating || undefined">
                <dt>{{ t('accounting.rectify.reduction') }}</dt>
                <dd class="num text-right font-semibold">{{ recalculating ? '…' : `−${money(preview.reduction, invoice.currency)}` }}</dd>
                <dd v-if="!recalculating" class="col-span-2 text-meta muted -mt-0.5">{{ t('accounting.rectify.reductionDetail', { base: money(unsigned(preview.netTotal), invoice.currency), tax: money(unsigned(preview.taxTotal), invoice.currency) }) }}</dd>
                <dt>{{ t('accounting.rectify.remainingBefore') }}</dt>
                <dd class="num text-right">{{ fig(preview.remainingBefore) }}</dd>
                <dt class="font-semibold">{{ t('accounting.rectify.remainingAfter') }}</dt>
                <dd class="num text-right font-semibold">{{ fig(preview.remainingAfter) }}</dd>
              </dl>
              <p v-if="preview.cancels && !recalculating" class="text-meta">{{ t('accounting.rectify.willCancel') }}</p>
            </template>
            <p v-else-if="error?.lineId" class="text-sm muted">{{ t('accounting.rectify.fixLine') }}</p>
          </div>
        </section>
        <p class="text-meta muted -mt-1">{{ t('accounting.rectify.editLater') }}</p>

        <div class="modal-action mt-0">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy">{{ t('accounting.rectify.create') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
