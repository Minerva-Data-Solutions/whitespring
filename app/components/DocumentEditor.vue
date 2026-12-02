<script setup lang="ts">
// Editor of an invoice draft (OR-3) or a quote draft (OR-8: `kind="quote"` swaps the invoice-only dates for «valid until»).
// Only drafts are edited here; an issued or sent document is shown by `DocumentReadView`. The editor keeps the person's
// edits locally and asks the server for the totals while they type (POST /accounting/calculate, debounced); it never
// adds anything up itself. New lines ask the server for the proposed tax and adopt it, so what is saved is explicit.
// Saving sends the full body (lines replace the saved ones) through `onSave`, awaited, so the form is held while it goes.
//
// What comes back never wipes later edits: the editor remembers what it sent, and when the document changes (its own
// save, or another block such as the billing plan answering with the whole quote) it reloads only if nothing was typed
// since; otherwise it keeps the edits, takes the new saved state as the reference (still «unsaved») and gives the new
// lines the ids the server assigned. Leaving the page with unsaved edits asks first (in-app navigation and closing or
// reloading the tab). On a phone, «Desa», the save state and the total stay in a bar above the tab bar.
import type { SuggestedLine } from '~/components/SuggestLines.vue'
import { PERCENT_PATTERN, bankOption, groupedIban, plainDecimal, taxFields, taxValue, type DocumentTotals, type EditableDocument, type EditLine } from '~/utils/documents'

const props = withDefaults(defineProps<{
  kind: 'invoice' | 'quote'
  doc: EditableDocument
  /** Sent with every calculation so the server knows which saved document is being edited (e.g. `{ invoiceId }`). */
  calcExtra?: Record<string, string>
  saving?: boolean
  /** Saves the body; resolves when the answer is in (the page replaces `doc` on success). `next`: «Desa i …» was used. */
  onSave?: (body: Record<string, unknown>, next: boolean) => Promise<unknown>
  /** The last save's error, shown next to the field it is about (or under «Desa»). */
  saveError?: { code: string, message: string } | null
  /** «Desa i revisa l'emissió» / «Desa i envia»: shown while there are unsaved edits. */
  nextLabel?: string
  /** The client cannot change (a credit note, an invoice made from a quote or a month, a quote already sent once)… */
  fixedClient?: boolean
  /** …nor the currency (a credit note, an invoice made from a quote or a month). */
  fixedCurrency?: boolean
  /** A quote whose lines a model can propose (OR-10): shows «Proposa línies» when the installation has a model. */
  suggestFor?: string
  /** Ask before leaving with unsaved edits (off once the draft was deleted). */
  guard?: boolean
}>(), { guard: true })
const emit = defineEmits<{ dirty: [dirty: boolean] }>()
const { t } = useI18n()
const message = useErrorMessage()
const { confirm } = useConfirm()
const { money, day } = useFormat()

// ---- options (company data comes from the API; archived rates stay listed so saved lines keep their label)
const entityId = computed(() => props.doc.legalEntity.id)
const [ratesReq, exemptionsReq, banksReq, catalogReq] = await Promise.all([
  useFetch<{ id: string, name: string, percent: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-rates`, { default: () => [] }),
  useFetch<{ id: string, label: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-exemptions`, { default: () => [] }),
  useFetch<{ id: string, name: string, iban: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/bank-accounts`, { default: () => [] }),
  useFetch<{ id: string, name: string, description: string | null, unit: EditLine['unit'], unitPrice: string | null, currency: string }[]>('/api/v1/catalog-items', { query: { active: 'true' }, default: () => [] }),
])
const { data: rates } = ratesReq
const { data: exemptions } = exemptionsReq
const { data: banks } = banksReq
const { data: catalog } = catalogReq
const taxesFailed = computed(() => !!ratesReq.error.value || !!exemptionsReq.error.value)
const banksFailed = computed(() => !!banksReq.error.value)
const catalogFailed = computed(() => !!catalogReq.error.value)
/** «Torna-ho a provar»: reads again only what failed; what was already known stays. */
function retryOptions() {
  for (const r of [ratesReq, exemptionsReq, banksReq, catalogReq]) if (r.error.value) void r.refresh()
}

// ---- local edit state
type Form = {
  clientId: string, currency: string, issueDate: string, operationDate: string, dueDate: string, validUntil: string, dueTouched: boolean,
  bankAccountId: string, secondLocale: '' | 'es' | 'en', notes: string, discountKind: '' | 'percent' | 'amount', discountValue: string
}
const formOf = (d: EditableDocument): Form => ({
  clientId: d.client.id, currency: d.currency, issueDate: d.issueDate ?? '', operationDate: d.operationDate ?? '', dueDate: d.dueDate ?? '', validUntil: d.validUntil ?? '', dueTouched: false,
  bankAccountId: d.bankAccountId ?? '', secondLocale: d.secondLocale ?? '', notes: d.notes ?? '',
  discountKind: d.discount?.kind ?? '', discountValue: d.discount ? (d.discount.kind === 'percent' ? plainDecimal(d.discount.value) : d.discount.value) : '',
})
const linesOf = (d: EditableDocument, keyOf: (id: string | null, i: number) => string): EditLine[] => d.lines.map((l, i) => ({
  key: keyOf(l.id, i), id: l.id, catalogItemId: l.catalogItemId, description: l.description, quantity: plainDecimal(l.quantity), unit: l.unit,
  unitPrice: l.unitPrice, discountPercent: plainDecimal(l.discountPercent), tax: taxValue(l),
}))
const form = reactive<Form>(formOf(props.doc))
const lines = ref<EditLine[]>([])
const totals = ref<DocumentTotals | null>(null)
const calcState = ref<'idle' | 'pending' | 'invalid' | 'error'>('idle')
const calcError = ref('')
/** The saved document's body: the edit is dirty while what it would send differs. */
const pristine = ref('')
/** What the last save sent (and the keys of its lines, in order), to tell its answer apart from later edits. */
let sent: { json: string, keys: string[] } | null = null

// ---- the body sent to the API (text only: amounts go as typed, with a decimal point)
const QTY = /^-?\d{1,9}(\.\d{1,3})?$/
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/
const PCT = /^\d{1,3}(\.\d{1,3})?$/
const nul = (s: string) => (s.trim() ? s.trim() : null)
const lineBody = (l: EditLine) => ({
  ...(l.id ? { id: l.id } : {}), catalogItemId: l.catalogItemId, description: l.description.trim(), quantity: toApiAmount(l.quantity), unit: l.unit,
  unitPrice: toApiAmount(l.unitPrice), discountPercent: l.discountPercent.trim() ? toApiAmount(l.discountPercent) : null, ...taxFields(l.tax),
})
function bodyFrom(f: Form, ls: EditLine[]) {
  const discount = f.discountKind && f.discountValue.trim() ? { kind: f.discountKind, value: toApiAmount(f.discountValue) } : null
  return {
    clientId: f.clientId, currency: f.currency.trim().toUpperCase(), issueDate: nul(f.issueDate), discount,
    notes: nul(f.notes), secondLocale: f.secondLocale || null, bankAccountId: f.bankAccountId || null,
    ...(props.kind === 'invoice' ? { operationDate: nul(f.operationDate), ...(f.dueTouched ? { dueDate: nul(f.dueDate) } : {}) } : { validUntil: nul(f.validUntil) }),
    lines: ls.map(lineBody),
  }
}
const body = () => bodyFrom(form, lines.value)

/** Loads a saved document into the form. Lines keep their keys (so the focus and the rows stay put): by position when it answers our save, else by id. */
function load(d: EditableDocument, keys?: string[]) {
  const byId = new Map(lines.value.filter(l => l.id).map(l => [l.id!, l.key]))
  Object.assign(form, formOf(d))
  lines.value = linesOf(d, (id, i) => keys?.[i] ?? (id ? byId.get(id) ?? id : newKey()))
  totals.value = d
  calcState.value = 'idle'
  pristine.value = JSON.stringify(body())
  calculated = JSON.stringify(calcBody())
}

/** The document changed (our save answered, or another block replaced it): reload, unless that would drop newer edits. */
function reconcile(d: EditableDocument) {
  const local = JSON.stringify(body())
  const mine = sent
  sent = null
  if (local === pristine.value || (mine && local === mine.json)) return load(d, mine && local === mine.json && mine.keys.length === d.lines.length ? mine.keys : undefined)
  // Edits the server has not seen: keep them. Lines that were sent without an id take the one the server gave them.
  if (mine && mine.keys.length === d.lines.length) {
    mine.keys.forEach((key, i) => {
      const l = lines.value.find(x => x.key === key)
      if (l && !l.id) l.id = d.lines[i]!.id
    })
  }
  const keep = new Map(lines.value.filter(l => l.id).map(l => [l.id!, l.key]))
  pristine.value = JSON.stringify(bodyFrom(formOf(d), linesOf(d, id => (id ? keep.get(id) ?? id : newKey()))))
  schedule()
}

/** Whether the edit can be sent at all (the server validates for real; this only avoids sending half-typed values). */
const sendable = computed(() => lines.value.every(l => l.description.trim() && QTY.test(toApiAmount(l.quantity)) && AMOUNT.test(toApiAmount(l.unitPrice))
  && (!l.discountPercent.trim() || PCT.test(toApiAmount(l.discountPercent))))
  && (!form.discountKind || !form.discountValue.trim() || (form.discountKind === 'percent' ? PCT : AMOUNT).test(toApiAmount(form.discountValue)))
  && /^[A-Za-z]{3}$/.test(form.currency.trim()))
const dirty = computed(() => JSON.stringify(body()) !== pristine.value)
// The page holds actions on the saved document (issuing, sending): it must know when there are unsaved edits.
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
  if (!sendable.value) { calcState.value = 'invalid'; return }
  if (JSON.stringify(calcBody()) === calculated && calcState.value !== 'error') { calcState.value = 'idle'; return }
  calcState.value = 'pending'
  timer = setTimeout(calculate, 300)
}
async function calculate() {
  const n = ++seq
  const request = calcBody()
  try {
    const r = await $fetch<DocumentTotals>('/api/v1/accounting/calculate' as string, { method: 'POST', body: request })
    if (n !== seq) return
    totals.value = r
    calculated = JSON.stringify(request)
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
load(props.doc)
watch(() => props.doc, reconcile)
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

// ---- saving. «Desa» is never disabled (a focused button that turns disabled drops the focus, as it would after every
// save): with nothing to save, or while saving, pressing it does nothing. «Desa i …» saves, then the page goes on.
async function submit(ev: SubmitEvent) {
  if (!dirty.value || props.saving) return
  const b = body()
  sent = { json: JSON.stringify(b), keys: lines.value.map(l => l.key) }
  const before = props.doc
  await props.onSave?.(b, (ev.submitter as HTMLButtonElement | null)?.name === 'next')
  // Refused: nothing was saved, so a later change of the document must not be taken for its answer.
  if (props.doc === before) sent = null
}

// ---- errors of the last save, next to the field they are about
const FIELD_OF: Record<string, 'client' | 'bank' | 'discount'> = { invalid_client: 'client', client_fixed: 'client', credit_note_fixed: 'client', linked_invoice_fixed: 'client', invalid_bank_account: 'bank', discount_too_large: 'discount' }
const errorField = computed(() => (props.saveError ? FIELD_OF[props.saveError.code] ?? null : null))
const other = ref<HTMLDetailsElement | null>(null)
const otherOpen = ref(false)
watch(() => props.saveError, (e) => {
  const f = e && FIELD_OF[e.code]
  if (!f) return
  if (f !== 'client') otherOpen.value = true
  void nextTick(() => document.querySelector<HTMLElement>(f === 'client' ? '#doc-client select' : `#doc-${f}`)?.focus())
})
/** The browser checks the fields before saving: one inside the closed «Altres dades» is shown first. */
function reveal(e: Event) {
  if ((e.target as HTMLElement).closest('details') === other.value) otherOpen.value = true
}

// ---- leaving with unsaved edits
async function mayLeave() {
  if (!dirty.value || !props.guard) return true
  return confirm({ title: t('accounting.document.leaveTitle'), text: t('accounting.document.leaveText'), confirmLabel: t('accounting.document.leave'), danger: true })
}
onBeforeRouteLeave(mayLeave)
onBeforeRouteUpdate(mayLeave)
function beforeUnload(e: BeforeUnloadEvent) {
  if (!dirty.value || !props.guard) return
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

// ---- «Altres dades»: what is filled in shows on the closed summary
const bankOptions = computed(() => banks.value.filter(b => b.active || b.id === form.bankAccountId))
const bank = computed(() => banks.value.find(b => b.id === form.bankAccountId) ?? null)
const otherSummary = computed(() => {
  const parts = [
    props.kind === 'invoice' && form.operationDate ? `${t('accounting.document.operationDate')} ${day(form.operationDate)}` : '',
    bank.value ? bankOption(bank.value) : form.bankAccountId ? t('accounting.document.bankSaved') : '',
    form.secondLocale ? t(`accounting.document.secondLocales.${form.secondLocale}`) : '',
    form.discountKind && form.discountValue.trim() ? t('accounting.document.discountShort', { value: form.discountKind === 'percent' ? `${form.discountValue.trim()} %` : money(toApiAmount(form.discountValue), form.currency.toUpperCase()) }) : '',
    form.notes.trim() ? t('accounting.document.notes') : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : t('accounting.document.otherNone')
})

const saveState = computed(() => (props.saving ? t('common.saving') : dirty.value ? t('accounting.document.unsaved') : t('accounting.document.allSaved')))
const totalText = computed(() => (totals.value?.total == null ? t('accounting.document.unknownTotal') : money(totals.value.total, form.currency.toUpperCase())))
</script>

<template>
  <form class="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] items-start" v-submit="submit" @invalid.capture="reveal">
    <div class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-doc-header">
        <div class="card-body gap-3">
          <h2 id="h-doc-header" class="section-title">{{ t('accounting.document.header') }}</h2>
          <div class="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6.5rem] gap-x-3 gap-y-3 items-start">
            <div v-if="fixedClient" class="form-control" :class="fixedCurrency ? 'sm:col-span-2' : 'sm:col-span-3'">
              <p class="label">{{ t('common.client') }}</p>
              <p class="text-sm font-semibold min-h-9 flex items-center">{{ doc.client.name }}</p>
            </div>
            <div v-else class="sm:col-span-3">
              <ClientPicker id="doc-client" v-model="form.clientId" required :label="t('common.client')" :current="doc.client" select-class="w-full" />
              <p v-if="errorField === 'client'" role="alert" class="text-meta text-error font-semibold mt-1">{{ saveError!.message }}</p>
            </div>
            <div v-if="fixedCurrency" class="form-control">
              <p class="label">{{ t('accounting.document.currency') }}</p>
              <p class="text-sm font-semibold min-h-9 flex items-center">{{ doc.currency }}</p>
            </div>
            <label class="form-control"><span class="label">{{ t('accounting.document.issueDate') }}</span>
              <input v-model="form.issueDate" type="date" class="input input-sm w-full" aria-describedby="issue-help">
              <span id="issue-help" class="text-meta muted">{{ t(kind === 'quote' ? 'accounting.quotes.issueDateHelp' : 'accounting.document.issueDateHelp') }}</span>
            </label>
            <label v-if="kind === 'quote'" class="form-control"><span class="label">{{ t('accounting.quotes.validUntil') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.validUntil" type="date" class="input input-sm w-full" :min="form.issueDate || undefined">
            </label>
            <label v-else class="form-control"><span class="label">{{ t('accounting.document.dueDate') }}</span>
              <input v-model="form.dueDate" type="date" class="input input-sm w-full" aria-describedby="due-help" @input="form.dueTouched = true">
              <span id="due-help" class="text-meta muted">{{ t('accounting.document.dueDateHelp') }}</span>
            </label>
            <label v-if="!fixedCurrency" class="form-control"><span class="label">{{ t('accounting.document.currency') }}</span>
              <input v-model="form.currency" required pattern="[A-Za-z]{3}" maxlength="3" class="input input-sm w-full max-sm:w-24 uppercase">
            </label>
          </div>
        </div>
      </section>

      <LineTable
        v-model="lines" :currency="form.currency.toUpperCase()" :rates="rates" :exemptions="exemptions" :catalog="catalog"
        :amounts="calcState === 'idle' ? totals?.lines ?? null : null" :taxes-failed="taxesFailed" :catalog-failed="catalogFailed" @retry="retryOptions"
      />
      <SuggestLines v-if="suggestFor" :quote-id="suggestFor" :currency="form.currency.toUpperCase()" @add="addSuggested" />

      <details ref="other" class="card bg-base-100 group" :open="otherOpen" @toggle="otherOpen = ($event.target as HTMLDetailsElement).open">
        <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-[1.125rem] sm:px-6 py-4 flex items-center gap-3">
          <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          <span class="min-w-0 flex-1">
            <span class="section-title block">{{ t('accounting.document.other') }}</span>
            <span class="text-meta muted block truncate">{{ otherSummary }}</span>
          </span>
        </summary>
        <div class="grid sm:grid-cols-2 gap-3 px-[1.125rem] sm:px-6 pb-5 pt-1">
          <label v-if="kind === 'invoice'" class="form-control sm:col-span-2 sm:max-w-[calc(50%-0.375rem)]"><span class="label">{{ t('accounting.document.operationDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <input v-model="form.operationDate" type="date" class="input input-sm w-full">
          </label>
          <div class="form-control min-w-0">
            <label for="doc-bank" class="label">{{ t('accounting.document.bankAccount') }}</label>
            <select id="doc-bank" v-model="form.bankAccountId" class="select select-sm w-full" :aria-invalid="errorField === 'bank' || undefined" :aria-describedby="[bank ? 'doc-bank-iban' : '', errorField === 'bank' ? 'doc-bank-error' : ''].filter(Boolean).join(' ') || undefined">
              <option value="">{{ t('accounting.document.noBank') }}</option>
              <option v-if="form.bankAccountId && !bank" :value="form.bankAccountId">{{ t('accounting.document.bankSaved') }}</option>
              <option v-for="b in bankOptions" :key="b.id" :value="b.id">{{ bankOption(b) }}</option>
            </select>
            <span v-if="bank" id="doc-bank-iban" class="text-meta muted num break-all">{{ t('accounting.document.iban', { iban: groupedIban(bank.iban) }) }}</span>
            <span v-if="errorField === 'bank'" id="doc-bank-error" role="alert" class="text-meta text-error font-semibold">{{ saveError!.message }}</span>
            <LoadError v-if="banksFailed" compact :text="t('accounting.document.banksFailed')" @retry="retryOptions" />
          </div>
          <label class="form-control min-w-0"><span class="label">{{ t('accounting.document.secondLocale') }}</span>
            <select v-model="form.secondLocale" class="select select-sm w-full">
              <option value="">{{ t('accounting.document.secondLocales.none') }}</option>
              <option value="es">{{ t('accounting.document.secondLocales.es') }}</option>
              <option value="en">{{ t('accounting.document.secondLocales.en') }}</option>
            </select>
          </label>
          <div class="form-control sm:col-span-2" role="group" aria-labelledby="discount-label" aria-describedby="discount-help">
            <span id="discount-label" class="label">{{ t('accounting.document.discount') }}</span>
            <div class="flex flex-wrap gap-2">
              <select v-model="form.discountKind" class="select select-sm w-auto min-w-44" :aria-label="t('accounting.document.discount')">
                <option value="">{{ t('accounting.document.discountKinds.none') }}</option>
                <option value="percent">{{ t('accounting.document.discountKinds.percent') }}</option>
                <option value="amount">{{ t('accounting.document.discountKinds.amount') }}</option>
              </select>
              <input
                v-if="form.discountKind" id="doc-discount" v-model="form.discountValue" inputmode="decimal" :pattern="form.discountKind === 'percent' ? PERCENT_PATTERN : AMOUNT_PATTERN" class="input input-sm w-36 num"
                :aria-label="t('accounting.document.discountValue')" :aria-invalid="errorField === 'discount' || undefined" :aria-describedby="errorField === 'discount' ? 'doc-discount-error' : undefined"
              >
            </div>
            <span v-if="errorField === 'discount'" id="doc-discount-error" role="alert" class="text-meta text-error font-semibold">{{ saveError!.message }}</span>
            <span id="discount-help" class="text-meta muted">{{ t('accounting.document.discountHelp') }}</span>
          </div>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.document.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full min-h-16" />
          </label>
        </div>
      </details>
    </div>

    <!-- Below xl the totals and the save bar join the single column (the bar sticks above the phone's tab bar while the editor is on screen). -->
    <div class="max-xl:contents xl:flex xl:flex-col xl:gap-3 xl:sticky xl:top-20">
      <TotalsBox :totals="totals" :currency="form.currency.toUpperCase()" :state="calcState" :error="calcError" />
      <div
        class="z-10 flex flex-wrap items-center gap-x-3 gap-y-2 max-xl:sticky max-xl:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:max-xl:bottom-4
               max-xl:bg-base-100 max-xl:border-[1.5px] max-xl:border-base-content max-xl:rounded-box max-xl:raised max-xl:px-3 max-xl:py-2"
      >
        <div class="flex-1 min-w-36 xl:order-2 xl:basis-full">
          <p class="xl:hidden text-sm leading-tight"><span class="muted">{{ t('accounting.document.total') }}</span> <span class="num font-bold" :class="{ 'opacity-60': calcState !== 'idle' }">{{ totalText }}</span></p>
          <p class="text-meta" :class="dirty && !saving ? 'font-semibold' : 'muted'" role="status" aria-live="polite">{{ saveState }}</p>
        </div>
        <div class="flex flex-wrap gap-2 xl:order-1">
          <button class="btn btn-primary btn-sm" :aria-busy="saving || undefined">{{ saving ? t('common.saving') : t('common.save') }}</button>
          <button v-if="nextLabel && dirty" name="next" class="btn btn-sm">{{ nextLabel }}</button>
        </div>
        <p v-if="saveError && !errorField" role="alert" class="basis-full xl:order-3 text-sm text-error font-semibold">{{ saveError.message }}</p>
      </div>
    </div>
  </form>
</template>
