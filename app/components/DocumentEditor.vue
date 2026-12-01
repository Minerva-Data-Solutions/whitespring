<script setup lang="ts">
// Editor of an invoice draft (OR-3) or a quote draft (OR-8: `kind="quote"` swaps the invoice-only dates for «valid until»).
// The editor keeps the person's edits locally and asks the server for the totals while they type
// (POST /accounting/calculate, debounced); it never adds anything up itself. New lines ask the server for the proposed
// tax and adopt it, so what is saved is explicit. Saving emits the full body (lines replace the saved ones).
import type { SuggestedLine } from '~/components/SuggestLines.vue'
import { PERCENT_PATTERN, plainDecimal, taxFields, taxValue, type DocumentTotals, type EditableDocument, type EditLine } from '~/utils/documents'

const props = defineProps<{
  kind: 'invoice' | 'quote'
  doc: EditableDocument
  readonly?: boolean
  /** Sent with every calculation so the server knows which saved document is being edited (e.g. `{ invoiceId }`). */
  calcExtra?: Record<string, string>
  saving?: boolean
  /** A quote whose lines a model can propose (OR-10): shows «Proposa línies» when the installation has a model. */
  suggestFor?: string
}>()
const emit = defineEmits<{ save: [body: Record<string, unknown>], dirty: [dirty: boolean] }>()
const { t } = useI18n()
const message = useErrorMessage()

// ---- options (company data comes from the API; archived rates stay listed so saved lines keep their label)
const entityId = computed(() => props.doc.legalEntity.id)
const [{ data: clients }, { data: rates }, { data: exemptions }, { data: banks }, { data: catalog }] = await Promise.all([
  useFetch<{ id: string, name: string, status: string }[]>('/api/v1/accounting/clients', { default: () => [] }),
  useFetch<{ id: string, name: string, percent: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-rates`, { default: () => [] }),
  useFetch<{ id: string, label: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-exemptions`, { default: () => [] }),
  useFetch<{ id: string, name: string, iban: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/bank-accounts`, { default: () => [] }),
  useFetch<{ id: string, name: string, description: string | null, unit: EditLine['unit'], unitPrice: string | null, currency: string }[]>('/api/v1/catalog-items', { query: { active: 'true' }, default: () => [] }),
])

// ---- local edit state
const form = reactive({
  clientId: '', currency: '', issueDate: '', operationDate: '', dueDate: '', validUntil: '', dueTouched: false, bankAccountId: '', secondLocale: '' as '' | 'es' | 'en',
  notes: '', discountKind: '' as '' | 'percent' | 'amount', discountValue: '',
})
const lines = ref<EditLine[]>([])
const totals = ref<DocumentTotals | null>(null)
const calcState = ref<'idle' | 'pending' | 'invalid' | 'error'>('idle')
const calcError = ref('')
const pristine = ref('')

function load(d: EditableDocument) {
  Object.assign(form, {
    clientId: d.client.id, currency: d.currency, issueDate: d.issueDate ?? '', operationDate: d.operationDate ?? '', dueDate: d.dueDate ?? '', validUntil: d.validUntil ?? '', dueTouched: false,
    bankAccountId: d.bankAccountId ?? '', secondLocale: d.secondLocale ?? '', notes: d.notes ?? '',
    discountKind: d.discount?.kind ?? '', discountValue: d.discount ? (d.discount.kind === 'percent' ? plainDecimal(d.discount.value) : d.discount.value) : '',
  })
  lines.value = d.lines.map(l => ({
    key: l.id ?? newKey(), id: l.id, catalogItemId: l.catalogItemId, description: l.description, quantity: plainDecimal(l.quantity), unit: l.unit,
    unitPrice: l.unitPrice, discountPercent: plainDecimal(l.discountPercent), tax: taxValue(l),
  }))
  totals.value = d
  calcState.value = 'idle'
  pristine.value = JSON.stringify(body())
  calculated = JSON.stringify(calcBody())
}

// ---- the body sent to the API (text only: amounts go as typed, with a decimal point)
const QTY = /^-?\d{1,9}(\.\d{1,3})?$/
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/
const PCT = /^\d{1,3}(\.\d{1,3})?$/
const nul = (s: string) => (s.trim() ? s.trim() : null)
const lineBody = (l: EditLine) => ({
  ...(l.id ? { id: l.id } : {}), catalogItemId: l.catalogItemId, description: l.description.trim(), quantity: toApiAmount(l.quantity), unit: l.unit,
  unitPrice: toApiAmount(l.unitPrice), discountPercent: l.discountPercent.trim() ? toApiAmount(l.discountPercent) : null, ...taxFields(l.tax),
})
const discount = () => (form.discountKind && form.discountValue.trim() ? { kind: form.discountKind, value: toApiAmount(form.discountValue) } : null)
function body() {
  return {
    clientId: form.clientId, currency: form.currency.trim().toUpperCase(), issueDate: nul(form.issueDate), discount: discount(),
    notes: nul(form.notes), secondLocale: form.secondLocale || null, bankAccountId: form.bankAccountId || null,
    ...(props.kind === 'invoice' ? { operationDate: nul(form.operationDate), ...(form.dueTouched ? { dueDate: nul(form.dueDate) } : {}) } : { validUntil: nul(form.validUntil) }),
    lines: lines.value.map(lineBody),
  }
}
/** Whether the edit can be sent at all (the server validates for real; this only avoids sending half-typed values). */
const sendable = computed(() => lines.value.every(l => l.description.trim() && QTY.test(toApiAmount(l.quantity)) && AMOUNT.test(toApiAmount(l.unitPrice))
  && (!l.discountPercent.trim() || PCT.test(toApiAmount(l.discountPercent))))
  && (!form.discountKind || !form.discountValue.trim() || (form.discountKind === 'percent' ? PCT : AMOUNT).test(toApiAmount(form.discountValue)))
  && /^[A-Za-z]{3}$/.test(form.currency.trim()))
const dirty = computed(() => JSON.stringify(body()) !== pristine.value)
// The page holds actions on the saved document (issuing): it must know when there are unsaved edits.
watch(dirty, d => emit('dirty', d), { immediate: true })

// ---- the server's calculation while editing
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** What the totals depend on (not the notes, the due date or the bank account). */
let calculated = ''
function calcBody() {
  const b = body()
  return { ...props.calcExtra, legalEntityId: entityId.value, clientId: b.clientId, currency: b.currency, issueDate: b.issueDate, ...('operationDate' in b ? { operationDate: b.operationDate } : {}), discount: b.discount, lines: b.lines }
}
function schedule() {
  seq++
  clearTimeout(timer)
  if (props.readonly) return
  if (!sendable.value) { calcState.value = 'invalid'; return }
  if (JSON.stringify(calcBody()) === calculated && calcState.value !== 'error') { calcState.value = 'idle'; return }
  calcState.value = 'pending'
  timer = setTimeout(calculate, 300)
}
async function calculate() {
  const n = ++seq
  const sent = calcBody()
  try {
    const r = await $fetch<DocumentTotals>('/api/v1/accounting/calculate' as string, { method: 'POST', body: sent })
    if (n !== seq) return
    totals.value = r
    calculated = JSON.stringify(sent)
    calcState.value = 'idle'
    // New lines asked for the proposed tax: adopt it so it is saved explicitly (and shown in the select).
    r.lines.forEach((rl, i) => {
      const l = lines.value[i]
      if (l && l.tax === undefined) l.tax = taxValue(rl)
    })
  }
  catch (e) {
    if (n !== seq) return
    calcState.value = 'error'
    calcError.value = message(e)
  }
}
watch(() => props.doc, load, { immediate: true })
watch([form, lines], schedule, { deep: true })
onBeforeUnmount(() => clearTimeout(timer))

// «Proposa línies»: the picked proposals join the draft as new lines (the server proposes their tax); prices only
// from the catalogue, an unknown one stays empty to type.
function addSuggested(found: SuggestedLine[]) {
  lines.value.push(...found.map(l => ({
    key: newKey(), id: null, catalogItemId: l.catalogItemId, description: l.description, quantity: plainDecimal(l.quantity), unit: l.unit,
    unitPrice: l.unitPrice ?? '', discountPercent: '', tax: undefined,
  })))
}

// «Desa» is never disabled (a focused button that turns disabled drops the focus, as it would after every save): with
// nothing to save, or while saving, pressing it does nothing.
function submit() {
  if (dirty.value && !props.saving) emit('save', body())
}

const clientOptions = computed(() => clients.value.filter(c => c.status === 'active' || c.id === form.clientId))
const bankOptions = computed(() => banks.value.filter(b => b.active || b.id === form.bankAccountId))
</script>

<template>
  <form class="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] items-start" v-submit="submit">
    <div class="flex flex-col gap-4 sm:gap-6 min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-doc-header">
        <fieldset :disabled="readonly" class="card-body gap-3">
          <legend class="sr-only">{{ t('accounting.document.header') }}</legend>
          <h2 id="h-doc-header" class="section-title">{{ t('accounting.document.header') }}</h2>
          <div class="grid sm:grid-cols-2 gap-3">
            <label class="form-control sm:col-span-2"><span class="label">{{ t('common.client') }}</span>
              <select v-model="form.clientId" required class="select select-sm w-full">
                <option v-for="c in clientOptions" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.issueDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.issueDate" type="date" class="input input-sm w-full" aria-describedby="issue-help">
              <span id="issue-help" class="text-meta muted mt-1">{{ t(kind === 'quote' ? 'accounting.quotes.issueDateHelp' : 'accounting.document.issueDateHelp') }}</span>
            </label>
            <label v-if="kind === 'quote'" class="form-control"><span class="label">{{ t('accounting.quotes.validUntil') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.validUntil" type="date" class="input input-sm w-full" :min="form.issueDate || undefined">
            </label>
            <label v-if="kind === 'invoice'" class="form-control"><span class="label">{{ t('accounting.document.operationDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.operationDate" type="date" class="input input-sm w-full">
            </label>
            <label v-if="kind === 'invoice'" class="form-control"><span class="label">{{ t('accounting.document.dueDate') }}</span>
              <input v-model="form.dueDate" type="date" class="input input-sm w-full" aria-describedby="due-help" @input="form.dueTouched = true">
              <span id="due-help" class="text-meta muted mt-1">{{ t('accounting.document.dueDateHelp') }}</span>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.currency') }}</span>
              <input v-model="form.currency" required pattern="[A-Za-z]{3}" maxlength="3" class="input input-sm w-24 uppercase">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.bankAccount') }}</span>
              <select v-model="form.bankAccountId" class="select select-sm w-full">
                <option value="">{{ t('accounting.document.noBank') }}</option>
                <option v-for="b in bankOptions" :key="b.id" :value="b.id">{{ b.name }} · {{ b.iban }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.document.secondLocale') }}</span>
              <select v-model="form.secondLocale" class="select select-sm w-full">
                <option value="">{{ t('accounting.document.secondLocales.none') }}</option>
                <option value="es">{{ t('accounting.document.secondLocales.es') }}</option>
                <option value="en">{{ t('accounting.document.secondLocales.en') }}</option>
              </select>
            </label>
            <div class="form-control grid grid-cols-[auto_1fr] gap-x-3 sm:col-span-2" role="group" aria-labelledby="discount-label" aria-describedby="discount-help">
              <span id="discount-label" class="label col-span-2">{{ t('accounting.document.discount') }}</span>
              <select v-model="form.discountKind" class="select select-sm" :aria-label="t('accounting.document.discount')">
                <option value="">{{ t('accounting.document.discountKinds.none') }}</option>
                <option value="percent">{{ t('accounting.document.discountKinds.percent') }}</option>
                <option value="amount">{{ t('accounting.document.discountKinds.amount') }}</option>
              </select>
              <input v-if="form.discountKind" v-model="form.discountValue" inputmode="decimal" :pattern="form.discountKind === 'percent' ? PERCENT_PATTERN : AMOUNT_PATTERN" class="input input-sm w-40 num" :aria-label="t('accounting.document.discountValue')">
              <span id="discount-help" class="text-meta muted col-span-2">{{ t('accounting.document.discountHelp') }}</span>
            </div>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.document.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" />
            </label>
          </div>
        </fieldset>
      </section>

      <LineTable v-model="lines" :currency="form.currency.toUpperCase()" :rates="rates" :exemptions="exemptions" :catalog="catalog" :amounts="calcState === 'idle' ? totals?.lines ?? null : null" :readonly="readonly" />
      <SuggestLines v-if="suggestFor && !readonly" :quote-id="suggestFor" :currency="form.currency.toUpperCase()" @add="addSuggested" />
    </div>

    <div class="flex flex-col gap-3 lg:sticky lg:top-4">
      <TotalsBox :totals="totals" :currency="form.currency.toUpperCase()" :state="calcState" :error="calcError" />
      <div v-if="!readonly" class="flex flex-wrap items-center gap-2">
        <button class="btn btn-primary btn-sm" :aria-busy="saving || undefined">{{ saving ? t('common.saving') : t('common.save') }}</button>
        <span v-if="dirty" class="text-meta muted" role="status">{{ t('accounting.document.unsaved') }}</span>
      </div>
    </div>
  </form>
</template>
