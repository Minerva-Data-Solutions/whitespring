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
// lines the ids the server assigned. It reports whether it has unsaved edits (`dirty`); the page asks before leaving
// (`useLeaveGuard`, together with the billing plan). On a phone, «Desa», the save state and the total stay in a bar
// above the tab bar.
//
// A save refused with `409 stale` (someone saved the document meanwhile) keeps every edit and compares, field by field
// (the lines count as one field), the version the edit started from, the current one and the edit: what only the other
// side changed is taken, what only the person changed is kept, and what both changed is asked in a panel («Mantén el
// meu» / «Agafa el nou»). Then the current version becomes the base (`rebase`) and «Desa» saves with its `version`.
// The lines are chosen as a whole («Conserva totes les meves línies» / «Utilitza totes les línies actuals»), after
// «Compara les línies» shows both versions line by line with what differs; long notes can be read in full. While the
// panel is open, the save bar (and the page header, told by `conflict`) has one action, «Revisa el conflicte», that
// takes the focus to it. If the current version could not be read (`stale_unread`), it says so with «Torna-ho a
// provar» (`recover`) and nothing local changes.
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
  /** The last save's error, shown next to the field it is about (or under «Desa»); `stale` brings the current version. */
  saveError?: { code: string, message: string, current?: EditableDocument } | null
  /** The current version is being read again after a conflict (`recover`). */
  recovering?: boolean
  /** «Desa i revisa l'emissió» / «Desa i envia»: shown while there are unsaved edits. */
  nextLabel?: string
  /** The client cannot change (a credit note, an invoice made from a quote or a month, a quote already sent once)… */
  fixedClient?: boolean
  /** …nor the currency (a credit note, an invoice made from a quote or a month). */
  fixedCurrency?: boolean
  /** A quote whose lines a model can propose (OR-10): shows «Proposa línies» when the installation has a model. */
  suggestFor?: string
}>(), {})
const emit = defineEmits<{ dirty: [dirty: boolean], rebase: [current: EditableDocument], conflict: [open: boolean], recover: [] }>()
const { t } = useI18n()
const message = useErrorMessage()
const { money, day } = useFormat()

// ---- options (company data comes from the API; archived rates stay listed so saved lines keep their label)
const entityId = computed(() => props.doc.legalEntity.id)
const [ratesReq, exemptionsReq, banksReq, catalogReq] = await Promise.all([
  useFetch<{ id: string, name: string, percent: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-rates`, { default: () => [] }),
  useFetch<{ id: string, label: string, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/tax-exemptions`, { default: () => [] }),
  useFetch<{ id: string, name: string, kind: 'bank' | 'cash' | 'card', iban: string | null, active: boolean }[]>(() => `/api/v1/legal-entities/${entityId.value}/bank-accounts`, { default: () => [] }),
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
/** The saved version the edit started from, field by field: the base of a conflict's comparison. */
let base = {} as Record<Field, string>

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

// ---- fields, as a conflict compares them: each header value, the discount (kind and value) and the lines as a whole
type Field = 'clientId' | 'currency' | 'issueDate' | 'operationDate' | 'dueDate' | 'validUntil' | 'bankAccountId' | 'secondLocale' | 'notes' | 'discount' | 'lines'
const FIELDS = computed<Field[]>(() => props.kind === 'invoice'
  ? ['clientId', 'currency', 'issueDate', 'operationDate', 'dueDate', 'bankAccountId', 'secondLocale', 'discount', 'notes', 'lines']
  : ['clientId', 'currency', 'issueDate', 'validUntil', 'bankAccountId', 'secondLocale', 'discount', 'notes', 'lines'])
function fieldsOf(f: Form, ls: EditLine[]): Record<Field, string> {
  const b = bodyFrom({ ...f, dueTouched: false }, ls)
  return {
    clientId: f.clientId, currency: b.currency, issueDate: f.issueDate, operationDate: f.operationDate, dueDate: f.dueDate, validUntil: f.validUntil,
    bankAccountId: f.bankAccountId, secondLocale: f.secondLocale, notes: f.notes.trim(), discount: JSON.stringify(b.discount), lines: JSON.stringify(b.lines),
  }
}

/** Loads a saved document into the form. Lines keep their keys (so the focus and the rows stay put): by position when it answers our save, else by id. */
function load(d: EditableDocument, keys?: string[]) {
  const byId = new Map(lines.value.filter(l => l.id).map(l => [l.id!, l.key]))
  Object.assign(form, formOf(d))
  lines.value = linesOf(d, (id, i) => keys?.[i] ?? (id ? byId.get(id) ?? id : newKey()))
  totals.value = d
  calcState.value = 'idle'
  pristine.value = JSON.stringify(body())
  base = fieldsOf(form, lines.value)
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
  const savedLines = linesOf(d, id => (id ? keep.get(id) ?? id : newKey()))
  pristine.value = JSON.stringify(bodyFrom(formOf(d), savedLines))
  base = fieldsOf(formOf(d), savedLines)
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
onBeforeUnmount(() => emit('dirty', false))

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
  // While a conflict is open, saving (Enter in a field) leads to it: the choices come first.
  if (conflict.value) { focusConflict(); return }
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
/** A refusal that has no field of its own (the conflict has its panel instead; a failed read of it has its retry). */
const otherError = computed(() => (props.saveError && !errorField.value && !['stale', 'stale_unread'].includes(props.saveError.code) ? props.saveError.message : null))
const unread = computed(() => props.saveError?.code === 'stale_unread')
const other = ref<HTMLDetailsElement | null>(null)
const otherOpen = ref(false)
watch(() => props.saveError, (e) => {
  const f = e && FIELD_OF[e.code]
  if (!f) return
  if (f !== 'client') otherOpen.value = true
  void nextTick(() => document.querySelector<HTMLElement>(f === 'client' ? '#doc-client [role="combobox"]' : `#doc-${f}`)?.focus())
})
// ---- a conflict (409 stale): the person's edits stay; only what both sides changed is asked
interface Conflict {
  current: EditableDocument, taken: Field[], fields: { field: Field, choice: 'mine' | 'theirs' }[]
  /** For «Compara les línies»: the lines of the version the edit started from, and the edit's lines the other side removed. */
  baseIds: string[], goneKeys: string[]
}
const conflict = ref<Conflict | null>(null)
const conflictPanel = ref<{ focus: () => void } | null>(null)
const focusConflict = () => conflictPanel.value?.focus()
watch(() => !!conflict.value, open => emit('conflict', open))
onBeforeUnmount(() => emit('conflict', false))
const formEl = ref<HTMLFormElement | null>(null)
/** The current version's lines, keeping the keys of the lines the edit already has (so rows and focus stay put). */
function theirLines(d: EditableDocument) {
  const keep = new Map(lines.value.filter(l => l.id).map(l => [l.id!, l.key]))
  return linesOf(d, id => (id ? keep.get(id) ?? id : newKey()))
}
/** Puts the current version's value of one field into the edit. */
function take(f: Field, d: EditableDocument) {
  const theirs = formOf(d)
  if (f === 'lines') lines.value = theirLines(d)
  else if (f === 'discount') Object.assign(form, { discountKind: theirs.discountKind, discountValue: theirs.discountValue })
  else Object.assign(form, { [f]: theirs[f] })
}
watch(() => props.saveError, (e) => {
  if (e?.code !== 'stale' || !e.current) return
  const cur = e.current
  const mine = fieldsOf(form, lines.value)
  const theirs = fieldsOf(formOf(cur), theirLines(cur))
  const baseIds = (JSON.parse(base.lines || '[]') as { id?: string }[]).map(l => l.id).filter((x): x is string => !!x)
  const c: Conflict = { current: cur, taken: [], fields: [], baseIds, goneKeys: [] }
  for (const f of FIELDS.value) {
    if (theirs[f] === base[f] || theirs[f] === mine[f]) continue
    if (mine[f] === base[f]) { take(f, cur); c.taken.push(f) }
    else c.fields.push({ field: f, choice: 'mine' })
  }
  // Lines the other side removed are no longer the document's: kept, they go as new lines (same text, price and tax).
  const ids = new Set(cur.lines.map(l => l.id))
  for (const l of lines.value) {
    if (l.id && !ids.has(l.id)) { l.id = null; c.goneKeys.push(l.key) }
  }
  conflict.value = c
  void nextTick(focusConflict)
})
/** «Desa amb aquesta tria» / «Continua editant»: applies the choices, takes the current version as the base, then maybe saves. */
async function settle(saveNow: boolean) {
  const c = conflict.value
  if (!c) return
  for (const x of c.fields) if (x.choice === 'theirs') take(x.field, c.current)
  conflict.value = null
  emit('rebase', c.current)
  await nextTick()
  // The panel's buttons are gone: the focus goes to «Desa» (which is saving, or ready for the next save).
  document.querySelector<HTMLElement>('#doc-save')?.focus()
  if (saveNow) formEl.value?.requestSubmit()
}
const fieldLabel = (f: Field) => ({
  clientId: t('common.client'), currency: t('accounting.document.currency'), issueDate: t('accounting.document.issueDate'), operationDate: t('accounting.document.operationDate'),
  dueDate: t('accounting.document.dueDate'), validUntil: t('accounting.quotes.validUntil'), bankAccountId: t('accounting.document.bankAccount'),
  secondLocale: t('accounting.document.secondLocale'), notes: t('accounting.document.notes'), discount: t('accounting.document.discount'), lines: t('accounting.document.lines'),
})[f]
const NOTE_PREVIEW = 140
/** Both notes in full, for «Llegeix les notes senceres» when one is longer than the panel shows. */
const fullNotes = computed(() => {
  const c = conflict.value
  if (!c) return null
  const mine = form.notes.trim()
  const theirs = (c.current.notes ?? '').trim()
  return mine.length > NOTE_PREVIEW || theirs.length > NOTE_PREVIEW ? { mine, theirs } : null
})
/** The edit's lines and the current version's, for «Compara les línies». */
const currentLines = computed(() => (conflict.value ? theirLines(conflict.value.current) : []))
/** How a value reads in the panel (text only). */
function shown(f: Field, side: 'mine' | 'theirs') {
  const c = conflict.value!
  const fv = side === 'mine' ? form : formOf(c.current)
  const empty = t('accounting.conflict.empty')
  switch (f) {
    case 'clientId': return side === 'theirs' ? c.current.client.name : fv.clientId === props.doc.client.id ? props.doc.client.name : t('accounting.conflict.yourClient')
    case 'issueDate': case 'operationDate': case 'dueDate': case 'validUntil': return fv[f] ? day(fv[f]) : empty
    case 'currency': return fv.currency.toUpperCase() || empty
    case 'bankAccountId': { const b = banks.value.find(x => x.id === fv.bankAccountId); return b ? bankOption(b) : fv.bankAccountId ? t('accounting.document.bankSaved') : empty }
    case 'secondLocale': return t(`accounting.document.secondLocales.${fv.secondLocale || 'none'}`)
    case 'notes': { const n = fv.notes.trim(); return n ? (n.length > NOTE_PREVIEW ? `${n.slice(0, NOTE_PREVIEW).trimEnd()}…` : n) : empty }
    case 'discount': return fv.discountKind && fv.discountValue.trim() ? (fv.discountKind === 'percent' ? `${fv.discountValue.trim()} %` : money(toApiAmount(fv.discountValue), fv.currency.toUpperCase())) : t('accounting.document.discountKinds.none')
    case 'lines': {
      const n = side === 'mine' ? lines.value.length : c.current.lines.length
      const total = side === 'mine' ? (calcState.value === 'idle' ? totals.value?.total : null) : c.current.total
      return total == null ? t('accounting.conflict.lines', n) : t('accounting.conflict.linesTotal', { n, total: money(total, fv.currency.toUpperCase()) }, n)
    }
  }
}

/** The browser checks the fields before saving: one inside the closed «Altres dades» is shown first. */
function reveal(e: Event) {
  if ((e.target as HTMLElement).closest('details') === other.value) otherOpen.value = true
}

// ---- «Altres dades»: what is filled in shows on the closed summary
// Only banks go on a document (accounting-treasury): cash and cards are never offered; the saved one stays visible.
const bankOptions = computed(() => banks.value.filter(b => (b.active && b.kind === 'bank') || b.id === form.bankAccountId))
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
/** A conflict's choice: «Mantén el meu» / «Agafa el nou», or for the lines, the whole set of each version. */
const choiceLabel = (f: Field, side: 'mine' | 'theirs') => (f === 'lines'
  ? t(side === 'mine' ? 'accounting.conflict.keepMyLines' : 'accounting.conflict.takeTheirLines')
  : t(side === 'mine' ? 'accounting.conflict.keepMine' : 'accounting.conflict.takeTheirs'))
const totalText = computed(() => (totals.value?.total == null ? t('accounting.document.unknownTotal') : money(totals.value.total, form.currency.toUpperCase())))
</script>

<template>
  <form ref="formEl" class="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] items-start" v-submit="submit" @invalid.capture="reveal">
    <div class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <!-- 409 stale: the edits are kept; what both sides changed is chosen here, then saved with the current version. -->
      <ConflictPanel v-if="conflict" id="conflict" ref="conflictPanel" :title="t('accounting.conflict.title')">
        <template #help>
          <p>
            {{ conflict.fields.length ? t('accounting.conflict.help') : t('accounting.conflict.helpNone') }}
            <template v-if="conflict.taken.length"> {{ t('accounting.conflict.taken', { fields: conflict.taken.map(fieldLabel).join(', ') }) }}</template>
          </p>
        </template>
        <div v-for="x in conflict.fields" :key="x.field" class="task-step">
          <div role="radiogroup" :aria-labelledby="`conflict-${x.field}`" class="flex flex-col gap-2.5">
            <p :id="`conflict-${x.field}`" class="task-step-title">{{ fieldLabel(x.field) }}</p>
            <div class="grid sm:grid-cols-2 gap-2">
              <label v-for="side in (['mine', 'theirs'] as const)" :key="side" class="flex items-start gap-2.5 rounded-box border border-(--edge) p-3 cursor-pointer has-[:checked]:border-[var(--brand)] min-w-0">
                <input v-model="x.choice" type="radio" :name="`conflict-${x.field}`" :value="side" class="radio radio-sm mt-0.5">
                <span class="flex flex-col gap-0.5 min-w-0">
                  <span class="text-sm font-semibold">{{ choiceLabel(x.field, side) }}</span>
                  <span class="text-meta muted break-words whitespace-pre-line">{{ shown(x.field, side) }}</span>
                </span>
              </label>
            </div>
          </div>
          <ConflictLines
            v-if="x.field === 'lines'" :mine="lines" :theirs="currentLines" :base-ids="conflict.baseIds" :gone-keys="conflict.goneKeys"
            :currency="form.currency.toUpperCase()" :rates="rates" :exemptions="exemptions"
          />
          <details v-if="x.field === 'notes' && fullNotes" class="group rounded-box border-[1.5px] border-[var(--line)]">
            <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-3 py-2 flex items-center gap-2 text-sm font-semibold min-h-9">
              <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />{{ t('accounting.conflict.readNotes') }}
            </summary>
            <div class="grid sm:grid-cols-2 gap-2 px-3 pb-3">
              <div v-for="side in (['mine', 'theirs'] as const)" :key="side" class="rounded-box bg-base-200 px-3 py-2 min-w-0 text-sm">
                <p class="text-meta font-semibold">{{ t(side === 'mine' ? 'accounting.conflict.mineNotes' : 'accounting.conflict.theirNotes') }}</p>
                <p class="break-words whitespace-pre-line">{{ fullNotes[side] || t('accounting.conflict.empty') }}</p>
              </div>
            </div>
          </details>
        </div>
        <template #actions>
          <button type="button" class="btn btn-primary btn-sm" @click="settle(true)">{{ t(conflict.fields.length ? 'accounting.conflict.saveChoice' : 'accounting.conflict.save') }}</button>
          <button type="button" class="btn btn-sm" @click="settle(false)">{{ t('accounting.conflict.keepEditing') }}</button>
        </template>
      </ConflictPanel>
      <section class="card bg-base-100" aria-labelledby="h-doc-header">
        <div class="card-body gap-3">
          <h2 id="h-doc-header" class="section-title">{{ t('accounting.document.header') }}</h2>
          <div class="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6.5rem] gap-x-3 gap-y-3 items-start">
            <div v-if="fixedClient" class="form-control" :class="fixedCurrency ? 'sm:col-span-2' : 'sm:col-span-3'">
              <p class="label">{{ t('common.client') }}</p>
              <p class="text-sm font-semibold min-h-9 flex items-center">{{ doc.client.name }}</p>
            </div>
            <div v-else class="sm:col-span-3">
              <SearchPicker source="clients" id="doc-client" v-model="form.clientId" required :label="t('common.client')" :current="doc.client" field-class="w-full" :error="errorField === 'client' ? saveError!.message : undefined" />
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
            <select id="doc-bank" v-model="form.bankAccountId" class="select select-sm w-full" :aria-invalid="errorField === 'bank' || undefined" :aria-describedby="[bank?.iban ? 'doc-bank-iban' : '', errorField === 'bank' ? 'doc-bank-error' : ''].filter(Boolean).join(' ') || undefined">
              <option value="">{{ t('accounting.document.noBank') }}</option>
              <option v-if="form.bankAccountId && !bank" :value="form.bankAccountId">{{ t('accounting.document.bankSaved') }}</option>
              <option v-for="b in bankOptions" :key="b.id" :value="b.id">{{ bankOption(b) }}</option>
            </select>
            <span v-if="bank?.iban" id="doc-bank-iban" class="text-meta muted num break-all">{{ t('accounting.document.iban', { iban: groupedIban(bank.iban) }) }}</span>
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
          <!-- While a conflict is open the state is the decision it waits for (on every width). -->
          <p id="doc-save-state" class="text-meta" :class="conflict || (dirty && !saving) ? 'font-semibold' : 'muted'" role="status" aria-live="polite">{{ conflict ? t('accounting.conflict.pending') : saveState }}</p>
        </div>
        <div class="flex flex-wrap gap-2 xl:order-1">
          <!-- A conflict has one way on: its panel. «Desa» comes back once it is settled. -->
          <button v-if="conflict" id="doc-review-conflict" type="button" class="btn btn-primary btn-sm" aria-describedby="doc-save-state" @click="focusConflict">{{ t('accounting.conflict.review') }}</button>
          <template v-else>
            <button id="doc-save" class="btn btn-primary btn-sm" :aria-busy="saving || undefined">{{ saving ? t('common.saving') : t('common.save') }}</button>
            <button v-if="nextLabel && dirty" name="next" class="btn btn-sm">{{ nextLabel }}</button>
          </template>
        </div>
        <div v-if="unread" class="basis-full xl:order-3">
          <LoadError compact :text="recovering ? t('accounting.conflict.recovering') : saveError!.message" @retry="recovering || emit('recover')" />
        </div>
        <p v-else-if="otherError" role="alert" class="basis-full xl:order-3 text-sm text-error font-semibold">{{ otherError }}</p>
      </div>
    </div>
  </form>
</template>
