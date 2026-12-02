<script setup lang="ts">
// A new or saved expense (accounting-expenses OR-2). Short first, for the phone: supplier, date, total, category and
// document kind; «Desglossa l'impost» opens the tax lines (TaxLinesEditor) and «Altres dades» the rest (number,
// currency and rate, withholding, dates, notes). The form keeps the person's edits and asks the server for the totals
// while they type (POST /accounting/expense-preview, debounced); an answer to an older edit is dropped. Nothing is added
// up here. Saving sends the whole body through `onSave` (awaited). It reports unsaved edits (`dirty`) for the page's
// leave guard. A new expense takes the supplier's default category and withholding (if of this company) when chosen.
//
// A save refused with `409 stale` keeps every edit and compares, field by field, the version the edit started from, the
// current one and the edit (the lines count as one, and so do the withholding's type and base): what only the other
// side changed is taken, what only the person changed is kept, and what both changed is asked («Mantén el meu» /
// «Agafa el nou»); then the current version becomes the base (`rebase`) and «Desa» saves with its `version`.
//
// «Altres dades» also holds the project (OR-5, SearchPicker over GET /accounting/projects) and «Repercutible al client»,
// enabled only with a project: the server keeps the project's direct cost in step. A refusal about it (closed month,
// another currency, not a company project) is said under the field, and «Altres dades» opens to show it.
//
// `fiscalLocked` (OR-7, the expense is dated in its company's closed period): the fiscal fields (supplier, dates,
// category, document kind and number, total and lines, currency and rate, withholding, project) are shown read only and
// saving sends only the description, the due date and the notes; the page says why.
//
// Slot `first`: a field the page puts at the top of the main card (the new expense's receipt, OR-10).
import { EXPENSE_DOCUMENT_KINDS, RATE_SOURCES, blankTaxLine, editLineOf, taxLineBody, type EditTaxLine, type Expense, type ExpenseCalculation } from '~/utils/expenses'

interface Entity { id: string, name: string, currency: string, active: boolean }
interface Category { id: string, name: string, taxDeductiblePercent: string, active: boolean }
interface Rate { id: string, name: string, percent: string, active: boolean }
interface Withholding { id: string, name: string, percent: string, active: boolean }

const props = defineProps<{
  expense: Expense | null
  saving?: boolean
  /** Saves the body; resolves when the answer is in (the page replaces `expense` on success). */
  onSave: (body: Record<string, unknown>) => Promise<unknown>
  /** The last save's refusal; `stale` brings the current version, `data` the refused line. */
  saveError?: { code: string, message: string, data?: { position?: number, month?: string }, current?: Expense } | null
  readonly?: boolean
  /** The main button's text instead of «Desa» / «Registra», and it also sends an unchanged form (confirming, OR-6). */
  submitLabel?: string
  /** Dated in a closed period (OR-7): only the description, the due date and the notes can change. */
  fiscalLocked?: boolean
}>()
const emit = defineEmits<{ dirty: [dirty: boolean], rebase: [current: Expense] }>()
const { t, locale } = useI18n()
const { money } = useFormat()
const message = useErrorMessage()
const api = useApi()

// ---- options
const [entitiesReq, categoriesReq] = await Promise.all([
  useFetch<Entity[]>('/api/v1/legal-entities', { default: () => [] }),
  useFetch<Category[]>('/api/v1/expense-categories', { default: () => [] }),
])
const entities = computed(() => entitiesReq.data.value.filter(e => e.active || e.id === props.expense?.legalEntity.id))
const categories = computed(() => categoriesReq.data.value.filter(c => c.active || c.id === form.categoryId))

// ---- local edit state (text only)
type Form = {
  legalEntityId: string, supplierId: string, categoryId: string, documentKind: Expense['documentKind'], documentNumber: string, issueDate: string,
  description: string, currency: string, exchangeRate: string, rateSource: string, rateDate: string, withholdingTypeId: string, withholdingBase: string,
  operationDate: string, dueDate: string, notes: string, breakdown: boolean, total: string, projectId: string, rebillable: boolean
}
const tz = useTz()
const todayText = () => todayInTz(tz.value)
/** One normal line without a percentage nor tax: the short form (a total) shows it as is. */
const isShort = (e: Expense) => e.lines.length === 1 && e.lines[0]!.regime === 'normal' && !e.lines[0]!.taxRateId && e.lines[0]!.percent === null && e.lines[0]!.tax === '0.00'
const categoryPercentOf = (id: string) => categoriesReq.data.value.find(c => c.id === id)?.taxDeductiblePercent ?? null
function formOf(e: Expense | null): Form {
  return {
    legalEntityId: e?.legalEntity.id ?? (entities.value.length === 1 ? entities.value[0]!.id : ''), supplierId: e?.supplier?.id ?? '', categoryId: e?.category.id ?? '',
    documentKind: e?.documentKind ?? 'ticket', documentNumber: e?.documentNumber ?? '', issueDate: e?.issueDate ?? todayText(), description: e?.description ?? '',
    currency: e?.currency ?? '', exchangeRate: e?.exchangeRate ? plainDecimal(e.exchangeRate) : '', rateSource: e?.rateSource ?? '', rateDate: e?.rateDate ?? '',
    withholdingTypeId: e?.withholding?.typeId ?? '', withholdingBase: e?.withholding ? e.withholding.base : '',
    operationDate: e?.operationDate ?? '', dueDate: e?.dueDate ?? '', notes: e?.notes ?? '',
    breakdown: e ? !isShort(e) : false, total: e && isShort(e) ? e.lines[0]!.base : '',
    projectId: e?.project?.id ?? '', rebillable: e?.rebillable ?? false,
  }
}
const linesOf = (e: Expense | null) => (e && !isShort(e) ? e.lines.map(l => editLineOf(l, categoryPercentOf(e.category.id))) : [blankTaxLine('new-0')])
const form = reactive<Form>(formOf(props.expense))
const lines = ref<EditTaxLine[]>(linesOf(props.expense))

const entity = computed(() => entities.value.find(e => e.id === form.legalEntityId) ?? null)
const companyCurrency = computed(() => entity.value?.currency ?? props.expense?.companyCurrency ?? '')
const currency = computed(() => (form.currency.trim() || companyCurrency.value).toUpperCase())
const foreign = computed(() => !!companyCurrency.value && currency.value !== companyCurrency.value)

const { data: rates } = await useFetch<Rate[]>(() => `/api/v1/legal-entities/${form.legalEntityId || '00000000-0000-0000-0000-000000000000'}/tax-rates`, { default: () => [], immediate: !!form.legalEntityId, watch: [() => form.legalEntityId] })
const { data: withholdings } = await useFetch<Withholding[]>(() => `/api/v1/legal-entities/${form.legalEntityId || '00000000-0000-0000-0000-000000000000'}/withholding-types`, { default: () => [], immediate: !!form.legalEntityId, watch: [() => form.legalEntityId] })
const withholdingOptions = computed(() => withholdings.value.filter(w => w.active || w.id === form.withholdingTypeId))

// A new expense takes the supplier's defaults: its category (if none chosen) and its withholding (if of this company).
watch(() => form.supplierId, async (id) => {
  if (props.expense || !id) return
  try {
    const s = await api<{ defaultCategoryId: string | null, defaultWithholdingTypeId: string | null }>(`/api/v1/suppliers/${id}` as string)
    if (form.supplierId !== id) return
    if (!form.categoryId && s.defaultCategoryId) form.categoryId = s.defaultCategoryId
    form.withholdingTypeId = withholdings.value.some(w => w.id === s.defaultWithholdingTypeId && w.active) ? s.defaultWithholdingTypeId! : ''
  }
  catch { /* the defaults are a convenience: the form still works */ }
})
// Opening the breakdown starts from the total typed.
watch(() => form.breakdown, (on) => {
  if (on && lines.value.length === 1 && !lines.value[0]!.base && form.total.trim()) lines.value[0]!.base = form.total
  if (!on && !form.total.trim() && lines.value.length === 1) form.total = lines.value[0]!.base
})

// ---- the body sent to the API
const nul = (s: string) => (s.trim() ? s.trim() : null)
function bodyFrom(f: Form, ls: EditTaxLine[]) {
  const shortLine = { base: toApiAmount(f.total), regime: 'normal' as const }
  const hasRate = foreign.value && !!f.exchangeRate.trim()
  return {
    ...(props.expense ? {} : { legalEntityId: f.legalEntityId || undefined }),
    supplierId: f.supplierId || null, ...(f.categoryId ? { categoryId: f.categoryId } : {}), documentKind: f.documentKind, documentNumber: nul(f.documentNumber),
    issueDate: f.issueDate, description: nul(f.description), operationDate: nul(f.operationDate), dueDate: nul(f.dueDate), notes: nul(f.notes),
    currency: (f.currency.trim() || companyCurrency.value).toUpperCase(), exchangeRate: hasRate ? toApiAmount(f.exchangeRate) : null,
    rateSource: hasRate ? f.rateSource || null : null, rateDate: hasRate ? nul(f.rateDate) : null,
    withholdingTypeId: f.withholdingTypeId || null, withholdingBase: f.withholdingTypeId && f.withholdingBase.trim() ? toApiAmount(f.withholdingBase) : null,
    lines: f.breakdown ? ls.map(taxLineBody) : [shortLine],
    projectId: f.projectId || null, rebillable: !!f.projectId && f.rebillable,
  }
}
const body = () => bodyFrom(form, lines.value)
const pristine = ref('')
let sent: string | null = null
let base = {} as Record<string, string>
/** The fields a `409 stale` compares; the withholding's type and base are one (a base belongs to its type). */
function fieldsOf(f: Form, ls: EditTaxLine[]): Record<string, string> {
  const { legalEntityId: _entity, withholdingTypeId, withholdingBase, ...b } = bodyFrom(f, ls) as Record<string, unknown>
  return Object.fromEntries(Object.entries({ ...b, withholding: [withholdingTypeId, withholdingBase] }).map(([k, v]) => [k, JSON.stringify(v ?? null)]))
}
function load(e: Expense | null) {
  Object.assign(form, formOf(e))
  lines.value = linesOf(e)
  pristine.value = JSON.stringify(body())
  base = fieldsOf(form, lines.value)
}
function reconcile(e: Expense | null) {
  const local = JSON.stringify(body())
  const mine = sent
  sent = null
  if (local === pristine.value || local === mine) return load(e)
  // Edits the server has not seen stay; the new saved state is the reference from now on.
  pristine.value = JSON.stringify(bodyFrom(formOf(e), linesOf(e)))
  base = fieldsOf(formOf(e), linesOf(e))
  schedule()
}

const AMOUNT = /^\d{1,12}([.,]\d{1,2})?$/
const PCT = /^\d{1,3}([.,]\d{1,3})?$/
const sendable = computed(() => !!form.legalEntityId && /^\d{4}-\d{2}-\d{2}$/.test(form.issueDate) && /^[A-Za-z]{3}$/.test(currency.value)
  && (!foreign.value || !form.exchangeRate.trim() || /^\d{1,10}([.,]\d{1,8})?$/.test(form.exchangeRate.trim()))
  && (form.breakdown
    ? lines.value.every(l => AMOUNT.test(l.base.trim()) && (!l.tax.trim() || AMOUNT.test(l.tax.trim())) && (l.rate !== 'free' || PCT.test(l.percent.trim())) && (!l.deductiblePercent.trim() || PCT.test(l.deductiblePercent.trim())))
    : AMOUNT.test(form.total.trim())))
const dirty = computed(() => JSON.stringify(body()) !== pristine.value)
watch(dirty, d => emit('dirty', d), { immediate: true })
onBeforeUnmount(() => emit('dirty', false))

// ---- the server's calculation while editing; an answer to an older edit is dropped
const preview = ref<ExpenseCalculation | null>(null)
const calcState = ref<'idle' | 'pending' | 'invalid' | 'error'>('idle')
const calcError = ref<{ message: string, position: number | null } | null>(null)
let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined
/** What the totals depend on (not the texts, the dates other than the document's, or the rate's source). */
function calcBody() {
  const b = body()
  return {
    ...(props.expense ? { expenseId: props.expense.id, legalEntityId: props.expense.legalEntity.id } : { legalEntityId: b.legalEntityId }),
    supplierId: b.supplierId, categoryId: b.categoryId, documentKind: b.documentKind, issueDate: b.issueDate, currency: b.currency,
    exchangeRate: b.exchangeRate, withholdingTypeId: b.withholdingTypeId, withholdingBase: b.withholdingBase, lines: b.lines,
  }
}
let calculated = ''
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
    const r = await $fetch<ExpenseCalculation>('/api/v1/accounting/expense-preview' as string, { method: 'POST', body: request })
    if (n !== seq) return
    preview.value = r
    calculated = JSON.stringify(request)
    calcState.value = 'idle'
    calcError.value = null
  }
  catch (e) {
    if (n !== seq) return
    calcState.value = 'error'
    const position = (e as { data?: { data?: { position?: number } } }).data?.data?.position
    calcError.value = { message: message(e), position: typeof position === 'number' ? position : null }
  }
}
load(props.expense)
if (props.expense) preview.value = { ...props.expense, legalEntityId: props.expense.legalEntity.id, categoryId: props.expense.category.id }
calculated = props.expense ? JSON.stringify(calcBody()) : ''
watch(() => props.expense, reconcile)
watch([form, lines], schedule, { deep: true })
onMounted(() => { if (!props.expense) schedule() })
onBeforeUnmount(() => clearTimeout(timer))

// ---- saving: «Desa» is never disabled (a focused button that turns disabled drops the focus)
async function submit() {
  if (conflict.value) { conflictPanel.value?.focus(); return }
  if (props.readonly || props.saving || (props.expense && !dirty.value && !props.submitLabel)) return
  const b = body()
  sent = JSON.stringify(b)
  const before = props.expense
  await props.onSave(props.fiscalLocked ? { description: b.description, dueDate: b.dueDate, notes: b.notes } : b)
  if (props.expense === before) sent = null
}
const lineError = computed(() => {
  const e = props.saveError
  if (e && typeof e.data?.position === 'number') return { position: e.data.position, message: e.message }
  if (calcError.value?.position != null) return { position: calcError.value.position, message: calcError.value.message }
  return null
})
/** Refusals about the project's direct cost, said under the project field. */
const PROJECT_ERRORS = ['period_locked', 'currency_mismatch', 'invalid_project']
const projectError = computed(() => {
  const e = props.saveError
  if (!e || !PROJECT_ERRORS.includes(e.code)) return undefined
  if (e.code === 'period_locked') return e.data?.month ? t('accounting.expenses.projectErrors.period_locked', { month: e.data.month }) : t('accounting.expenses.projectErrors.period_locked_any')
  return t(`accounting.expenses.projectErrors.${e.code}`)
})
const otherError = computed(() => {
  if (projectError.value) return t('accounting.expenses.projectErrors.seeField')
  return props.saveError && !['stale'].includes(props.saveError.code) && lineError.value?.message !== props.saveError.message ? props.saveError.message : null
})
const otherOpen = ref(false)
watch(projectError, (e) => { if (e) otherOpen.value = true })
/** The chosen project's name, for the summary of «Altres dades». */
const currentProject = computed(() => {
  const p = props.expense?.project
  return p ? { id: p.id, name: p.name ?? t('accounting.expenses.projectHidden') } : null
})
const projectName = ref(currentProject.value?.name ?? '')
watch(currentProject, (p) => { if (p && p.id === form.projectId) projectName.value = p.name })
watch(() => form.projectId, (id) => { if (!id) form.rebillable = false })

// ---- 409 stale: only what both sides changed is asked
const FIELD_LABELS: Record<string, string> = {
  supplierId: 'accounting.expenses.supplier', categoryId: 'accounting.expenses.category', documentKind: 'accounting.expenses.documentKind',
  documentNumber: 'accounting.expenses.documentNumber', issueDate: 'accounting.expenses.issueDate', description: 'accounting.expenses.description',
  operationDate: 'accounting.expenses.operationDate', dueDate: 'accounting.expenses.dueDate', notes: 'accounting.expenses.notes', currency: 'accounting.document.currency',
  exchangeRate: 'accounting.expenses.exchangeRate', rateSource: 'accounting.expenses.rateSource', rateDate: 'accounting.expenses.rateDate',
  withholding: 'accounting.expenses.withholding', lines: 'accounting.expenses.lines.title',
  projectId: 'accounting.expenses.project', rebillable: 'accounting.expenses.rebillable',
}
const conflict = ref<{ current: Expense, taken: string[], fields: { field: string, choice: 'mine' | 'theirs' }[] } | null>(null)
const conflictPanel = ref<{ focus: () => void } | null>(null)
/** Puts the current version's value of one field into the edit (the lines and the total go together, as the withholding's type and base). */
function take(f: string, cur: Expense) {
  const theirs = formOf(cur)
  if (f === 'lines') {
    Object.assign(form, { breakdown: theirs.breakdown, total: theirs.total })
    lines.value = linesOf(cur)
  }
  else if (f === 'withholding') Object.assign(form, { withholdingTypeId: theirs.withholdingTypeId, withholdingBase: theirs.withholdingBase })
  else if (f in theirs) Object.assign(form, { [f]: theirs[f as keyof Form] })
}
watch(() => props.saveError, (e) => {
  if (e?.code !== 'stale' || !e.current) return
  const cur = e.current
  const mine = fieldsOf(form, lines.value)
  const theirs = fieldsOf(formOf(cur), linesOf(cur))
  const c = { current: cur, taken: [] as string[], fields: [] as { field: string, choice: 'mine' | 'theirs' }[] }
  for (const f of Object.keys(theirs)) {
    if (theirs[f] === base[f] || theirs[f] === mine[f]) continue
    if (mine[f] === base[f]) { take(f, cur); c.taken.push(f) }
    else c.fields.push({ field: f, choice: 'mine' })
  }
  conflict.value = c
  void nextTick(() => conflictPanel.value?.focus())
})
async function settle(saveNow: boolean) {
  const c = conflict.value
  if (!c) return
  for (const x of c.fields) if (x.choice === 'theirs') take(x.field, c.current)
  conflict.value = null
  emit('rebase', c.current)
  await nextTick()
  document.querySelector<HTMLElement>('#expense-save')?.focus()
  if (saveNow) formEl.value?.requestSubmit()
}
const fieldLabel = (f: string) => t(FIELD_LABELS[f] ?? f)
const formEl = ref<HTMLFormElement | null>(null)

const otherSummary = computed(() => [
  form.documentNumber.trim() ? t('accounting.expenses.numberShort', { number: form.documentNumber.trim() }) : '',
  foreign.value ? currency.value : '',
  form.withholdingTypeId ? withholdings.value.find(w => w.id === form.withholdingTypeId)?.name ?? t('accounting.expenses.withholding') : '',
  form.projectId ? (projectName.value ? t('accounting.expenses.projectShort', { name: projectName.value }) : t('accounting.expenses.project')) : '',
  form.dueDate ? t('accounting.expenses.dueShort') : '',
  form.notes.trim() ? t('accounting.expenses.notes') : '',
].filter(Boolean).join(' · ') || t('accounting.document.otherNone'))
const saveState = computed(() => (props.saving ? t('common.saving') : !props.expense ? t('accounting.expenses.notRecorded') : dirty.value ? t('accounting.document.unsaved') : t('accounting.document.allSaved')))
const shown = computed(() => (calcState.value === 'idle' || calcState.value === 'pending' ? preview.value : null))
const m = (v: string | null | undefined) => (v == null ? t('accounting.document.unknownTotal') : money(v, companyCurrency.value))
</script>

<template>
  <form ref="formEl" class="grid gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] items-start" v-submit="submit">
    <fieldset :disabled="readonly" class="flex flex-col gap-4 sm:gap-5 min-w-0">
      <ConflictPanel v-if="conflict" id="expense-conflict" ref="conflictPanel" :title="t('accounting.conflict.title')">
        <template #help>
          <p>
            {{ conflict.fields.length ? t('accounting.conflict.help') : t('accounting.conflict.helpNone') }}
            <template v-if="conflict.taken.length"> {{ t('accounting.conflict.taken', { fields: conflict.taken.map(fieldLabel).join(', ') }) }}</template>
          </p>
        </template>
        <div v-for="x in conflict.fields" :key="x.field" role="radiogroup" :aria-labelledby="`expense-conflict-${x.field}`" class="flex flex-col gap-2">
          <p :id="`expense-conflict-${x.field}`" class="task-step-title">{{ fieldLabel(x.field) }}</p>
          <div class="grid sm:grid-cols-2 gap-2">
            <label v-for="side in (['mine', 'theirs'] as const)" :key="side" class="flex items-start gap-2.5 rounded-box border border-base-300 p-3 cursor-pointer has-[:checked]:border-[var(--brand)]">
              <input v-model="x.choice" type="radio" :name="`expense-conflict-${x.field}`" :value="side" class="radio radio-sm mt-0.5">
              <span class="text-sm font-semibold">{{ t(side === 'mine' ? 'accounting.conflict.keepMine' : 'accounting.conflict.takeTheirs') }}</span>
            </label>
          </div>
        </div>
        <template #actions>
          <button type="button" class="btn btn-primary btn-sm" @click="settle(true)">{{ t(conflict.fields.length ? 'accounting.conflict.saveChoice' : 'accounting.conflict.save') }}</button>
          <button type="button" class="btn btn-sm" @click="settle(false)">{{ t('accounting.conflict.keepEditing') }}</button>
        </template>
      </ConflictPanel>

      <section class="card bg-base-100" aria-labelledby="h-expense-main">
        <div class="card-body gap-3">
          <h2 id="h-expense-main" class="section-title">{{ t('accounting.expenses.main') }}</h2>
          <div class="grid sm:grid-cols-2 gap-3 items-start">
            <slot name="first" />
            <label v-if="!expense && entities.length > 1" class="form-control sm:col-span-2"><span class="label">{{ t('accounting.entity') }}</span>
              <select v-model="form.legalEntityId" required class="select select-sm w-full">
                <option value="" disabled>{{ t('accounting.expenses.pickEntity') }}</option>
                <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
              </select>
            </label>
            <fieldset :disabled="fiscalLocked" class="min-w-0">
              <SearchPicker source="suppliers" v-model="form.supplierId" :label="t('accounting.expenses.supplier')" :current="expense?.supplier ?? null" :placeholder="t('accounting.expenses.supplierPlaceholder')" field-class="w-full" />
            </fieldset>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.issueDate') }}</span>
              <input v-model="form.issueDate" type="date" required :disabled="fiscalLocked" class="input input-sm w-full">
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.category') }}</span>
              <select v-model="form.categoryId" :disabled="fiscalLocked" class="select select-sm w-full" aria-describedby="expense-category-help">
                <option value="">{{ t('accounting.expenses.pickCategory') }}</option>
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
              <span id="expense-category-help" class="text-meta muted">{{ t('accounting.expenses.categoryHelp') }}</span>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.documentKind') }}</span>
              <select v-model="form.documentKind" :disabled="fiscalLocked" class="select select-sm w-full" aria-describedby="expense-kind-help">
                <option v-for="k in EXPENSE_DOCUMENT_KINDS" :key="k" :value="k">{{ t(`accounting.expenses.kinds.${k}`) }}</option>
              </select>
              <span id="expense-kind-help" class="text-meta muted">{{ t('accounting.expenses.documentKindHelp') }}</span>
            </label>
            <label v-if="!form.breakdown" class="form-control"><span class="label">{{ currency ? t('accounting.expenses.totalIn', { currency }) : t('accounting.expenses.total') }}</span>
              <input v-model="form.total" required inputmode="decimal" :pattern="AMOUNT_PATTERN" :disabled="fiscalLocked" class="input input-sm w-full num" aria-describedby="expense-total-help">
              <span id="expense-total-help" class="text-meta muted">{{ t('accounting.expenses.totalHelp') }}</span>
            </label>
            <label class="form-control" :class="{ 'sm:col-span-2': form.breakdown }"><span class="label">{{ t('accounting.expenses.description') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <input v-model="form.description" maxlength="500" class="input input-sm w-full">
            </label>
            <label class="sm:col-span-2 flex items-center gap-2 text-sm cursor-pointer">
              <input v-model="form.breakdown" type="checkbox" :disabled="fiscalLocked" class="checkbox checkbox-sm">{{ t('accounting.expenses.breakdown') }}
            </label>
          </div>
        </div>
      </section>

      <fieldset v-if="form.breakdown" :disabled="fiscalLocked" class="min-w-0">
        <TaxLinesEditor
          v-model="lines" :currency="currency" :rates="rates" :amounts="calcState === 'idle' ? preview?.lines ?? null : null"
          :category-percent="categoryPercentOf(form.categoryId)" :line-error="lineError"
        />
      </fieldset>

      <details class="card bg-base-100 group" :open="otherOpen" @toggle="otherOpen = ($event.target as HTMLDetailsElement).open">
        <summary class="list-none [&::-webkit-details-marker]:hidden cursor-pointer rounded-box px-[1.125rem] sm:px-6 py-4 flex items-center gap-3">
          <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          <span class="min-w-0 flex-1">
            <span class="section-title block">{{ t('accounting.document.other') }}</span>
            <span class="text-meta muted block truncate">{{ otherSummary }}</span>
          </span>
        </summary>
        <div class="grid sm:grid-cols-2 gap-3 px-[1.125rem] sm:px-6 pb-5 pt-1">
          <fieldset :disabled="fiscalLocked" class="contents">
          <label class="form-control"><span class="label">{{ t('accounting.expenses.documentNumber') }}</span>
            <input v-model="form.documentNumber" maxlength="100" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.operationDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <input v-model="form.operationDate" type="date" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.document.currency') }}</span>
            <input v-model="form.currency" pattern="[A-Za-z]{3}" maxlength="3" :placeholder="companyCurrency" class="input input-sm w-24 uppercase" aria-describedby="expense-currency-help">
            <span id="expense-currency-help" class="text-meta muted">{{ t('accounting.expenses.currencyHelp', { currency: companyCurrency }) }}</span>
          </label>
          <template v-if="foreign">
            <label class="form-control"><span class="label">{{ t('accounting.expenses.exchangeRate', { from: currency, to: companyCurrency }) }}</span>
              <input v-model="form.exchangeRate" inputmode="decimal" class="input input-sm w-full num" aria-describedby="expense-rate-help">
              <span id="expense-rate-help" class="text-meta muted">{{ t('accounting.expenses.exchangeRateHelp') }}</span>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.rateSource') }}</span>
              <select v-model="form.rateSource" class="select select-sm w-full">
                <option value="">{{ t('accounting.expenses.rateSources.manual') }}</option>
                <option v-for="s in RATE_SOURCES.filter(x => x !== 'manual')" :key="s" :value="s">{{ t(`accounting.expenses.rateSources.${s}`) }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.expenses.rateDate') }}</span>
              <input v-model="form.rateDate" type="date" class="input input-sm w-full">
            </label>
          </template>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.withholding') }}</span>
            <select v-model="form.withholdingTypeId" class="select select-sm w-full">
              <option value="">{{ t('accounting.expenses.noWithholding') }}</option>
              <option v-for="w in withholdingOptions" :key="w.id" :value="w.id">{{ w.name }} · {{ formatPercent(w.percent, locale) }}</option>
            </select>
          </label>
          <label v-if="form.withholdingTypeId" class="form-control"><span class="label">{{ t('accounting.expenses.withholdingBase') }}</span>
            <input v-model="form.withholdingBase" inputmode="decimal" :pattern="AMOUNT_PATTERN" :placeholder="preview?.withholding?.base ?? ''" class="input input-sm w-full num" aria-describedby="expense-wbase-help">
            <span id="expense-wbase-help" class="text-meta muted">{{ t('accounting.expenses.withholdingBaseHelp') }}</span>
          </label>
          <SearchPicker source="projects"
            v-model="form.projectId" :label="t('accounting.expenses.project')" :none-label="t('accounting.expenses.projectNone')" :current="currentProject"
            :help="t('accounting.expenses.projectHelp')" :error="projectError" field-class="w-full" @picked="projectName = $event.name"
          />
          <div class="form-control justify-end">
            <label class="flex items-center gap-2 text-sm" :class="form.projectId ? 'cursor-pointer' : 'muted'">
              <input v-model="form.rebillable" type="checkbox" class="checkbox checkbox-sm" :disabled="!form.projectId" aria-describedby="expense-rebillable-help">{{ t('accounting.expenses.rebillable') }}
            </label>
            <span id="expense-rebillable-help" class="text-meta muted">{{ t('accounting.expenses.rebillableHelp') }}</span>
          </div>
          </fieldset>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.dueDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <input v-model="form.dueDate" type="date" class="input input-sm w-full">
          </label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.expenses.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full min-h-16" />
          </label>
        </div>
      </details>
    </fieldset>

    <div class="max-xl:contents xl:flex xl:flex-col xl:gap-3 xl:sticky xl:top-20">
      <section class="card bg-base-100" aria-labelledby="h-expense-totals">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id="h-expense-totals" class="section-title">{{ t('accounting.document.totals') }}</h2>
            <p class="text-meta" :class="calcState === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite">
              <template v-if="calcState === 'pending'">{{ t('accounting.document.calculating') }}</template>
              <template v-else-if="calcState === 'invalid'">{{ t('accounting.document.calcPending') }}</template>
              <template v-else-if="calcState === 'error'">{{ calcError?.message }}</template>
            </p>
          </div>
          <dl v-if="shown" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm" :class="{ 'opacity-60': calcState !== 'idle' }">
            <template v-if="foreign">
              <dt class="muted">{{ t('accounting.expenses.totals.document', { currency }) }}</dt><dd class="num text-right muted">{{ money(shown.documentTotal, currency) }}</dd>
            </template>
            <dt>{{ t('accounting.expenses.totals.base') }}</dt><dd class="num text-right">{{ m(shown.baseTotal) }}</dd>
            <dt>{{ t('accounting.expenses.totals.tax') }}</dt><dd class="num text-right">{{ m(shown.taxTotal) }}</dd>
            <template v-if="shown.selfAssessedTax && shown.selfAssessedTax !== '0.00'">
              <dt class="text-meta muted pl-3">{{ t('accounting.expenses.totals.selfAssessed') }}</dt><dd class="text-meta muted num text-right">{{ m(shown.selfAssessedTax) }}</dd>
            </template>
            <dt class="text-meta muted pl-3">{{ t('accounting.expenses.totals.deductible') }}</dt><dd class="text-meta muted num text-right">{{ m(shown.deductibleTax) }}</dd>
            <dt class="text-meta muted pl-3">{{ t('accounting.expenses.totals.nonDeductible') }}</dt><dd class="text-meta muted num text-right">{{ m(shown.nonDeductibleTax) }}</dd>
            <div class="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-t border-base-content pt-2 mt-1">
              <dt class="text-lg font-bold">{{ t('accounting.document.total') }}</dt>
              <dd class="num text-right text-xl font-bold">{{ m(shown.total) }}</dd>
            </div>
            <template v-if="shown.withholding">
              <dt>{{ t('accounting.expenses.totals.withholding', { percent: formatPercent(shown.withholding.percent, locale) }) }}</dt><dd class="num text-right">−{{ m(shown.withholdingAmount) }}</dd>
              <dt class="font-semibold">{{ t('accounting.expenses.totals.payable') }}</dt><dd class="num text-right font-semibold">{{ m(shown.payable) }}</dd>
            </template>
            <dt class="muted">{{ t('accounting.expenses.totals.cost') }}</dt><dd class="num text-right muted">{{ m(shown.cost) }}</dd>
          </dl>
          <p v-if="shown && !shown.complete" class="text-sm"><AppIcon name="warn" :size="16" class="inline align-text-bottom" /> {{ t('accounting.expenses.incompleteHelp') }}</p>
        </div>
      </section>
      <div
        v-if="!readonly"
        class="z-10 flex flex-wrap items-center gap-x-3 gap-y-2 max-xl:sticky max-xl:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:max-xl:bottom-4
               max-xl:bg-base-100 max-xl:border-[1.5px] max-xl:border-base-content max-xl:rounded-box max-xl:raised max-xl:px-3 max-xl:py-2"
      >
        <p id="expense-save-state" class="flex-1 min-w-36 xl:order-2 xl:basis-full text-meta" :class="conflict || (dirty && !saving) ? 'font-semibold' : 'muted'" role="status" aria-live="polite">
          {{ conflict ? t('accounting.conflict.pending') : saveState }}
        </p>
        <button v-if="conflict" type="button" class="btn btn-primary btn-sm xl:order-1" @click="conflictPanel?.focus()">{{ t('accounting.conflict.review') }}</button>
        <button v-else id="expense-save" class="btn btn-primary btn-sm xl:order-1" :aria-busy="saving || undefined">{{ saving ? t('common.saving') : submitLabel ?? (expense ? t('common.save') : t('accounting.expenses.record')) }}</button>
        <p v-if="otherError" role="alert" class="basis-full xl:order-3 text-sm text-error font-semibold">{{ otherError }}</p>
      </div>
    </div>
  </form>
</template>
