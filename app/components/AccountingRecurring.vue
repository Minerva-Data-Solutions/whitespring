<script setup lang="ts">
// Accounting → Recurrents (accounting-expenses OR-6): subscriptions, rents and fees. Each row says what it is, how often,
// the next date and the estimate of each expense (the server's, document currency). The form opens on demand («Nova
// recurrent» or «Edita») with the focus on the supplier: company, supplier (SearchPicker), category (default the
// supplier's), concept, document kind, estimated tax lines (base, regime, a company rate or a percentage), withholding,
// period and «cada N», next date (today or later), days of notice and the project (SearchPicker) with «repercutible».
// On the next date the scheduler makes the expense «per confirmar»; it is confirmed from the expense page. Archived
// ones stay (with «Mostra els arxivats») and archiving asks first. Nothing is computed here.
import { PERCENT_PATTERN } from '~/utils/documents'
import { EXPENSE_DOCUMENT_KINDS, TAX_REGIMES, blankTaxLine, taxLineBody, type EditTaxLine, type ExpenseDocumentKind, type TaxRegime } from '~/utils/expenses'

interface Named { id: string, name: string }
interface Recurring {
  id: string, legalEntity: Named, supplier: Named | null, category: Named, description: string | null, documentKind: ExpenseDocumentKind, currency: string,
  lines: { base: string, regime: TaxRegime, taxRateId: string | null, percent: string | null }[], withholdingTypeId: string | null, estimatedTotal: string,
  periodUnit: 'month' | 'quarter' | 'year', every: number, nextOn: string, noticeDays: number, project: { id: string, name: string | null } | null,
  rebillable: boolean, active: boolean, version: number
}
interface Entity { id: string, name: string, currency: string, active: boolean }
interface Category { id: string, name: string, active: boolean }
interface Rate { id: string, name: string, percent: string, active: boolean }
interface Withholding { id: string, name: string, percent: string, active: boolean }
const PERIODS = ['month', 'quarter', 'year'] as const

const { t, locale } = useI18n()
const { money, day } = useFormat()
const toasts = useToasts()
const { confirm } = useConfirm()
const tz = useTz()

const showArchived = ref(false)
const query = computed(() => (showArchived.value ? {} : { active: 'true' }))
const [listReq, entitiesReq, categoriesReq] = await Promise.all([
  useRead<Recurring[]>('/api/v1/recurring-expenses', { query, default: () => [] }),
  useRead<Entity[]>('/api/v1/legal-entities', { default: () => [] }),
  useRead<Category[]>('/api/v1/expense-categories', { default: () => [] }),
])
const { data: items, refresh, error, status } = listReq
const entities = computed(() => entitiesReq.data.value.filter(e => e.active || e.id === form.editing?.legalEntity.id))

// ---- the form (text only)
const blank = () => ({
  legalEntityId: entitiesReq.data.value.filter(e => e.active).length === 1 ? entitiesReq.data.value.find(e => e.active)!.id : '',
  supplierId: '', categoryId: '', description: '', documentKind: 'full' as ExpenseDocumentKind, currency: '', withholdingTypeId: '',
  periodUnit: 'month' as typeof PERIODS[number], every: '1', nextOn: todayInTz(tz.value), noticeDays: '3', projectId: '', rebillable: false,
})
const form = reactive({ editing: null as Recurring | null, ...blank() })
const lines = ref<EditTaxLine[]>([blankTaxLine()])
const formOpen = ref(false)
const formEl = ref<HTMLFormElement | null>(null)
const newButton = ref<HTMLButtonElement>()
const linesList = ref<HTMLElement | null>(null)

const [{ data: rates }, { data: withholdings }] = await Promise.all([
  useRead<Rate[]>(() => `/api/v1/legal-entities/${form.legalEntityId || '00000000-0000-0000-0000-000000000000'}/tax-rates`, { default: () => [], immediate: !!form.legalEntityId, watch: [() => form.legalEntityId] }),
  useRead<Withholding[]>(() => `/api/v1/legal-entities/${form.legalEntityId || '00000000-0000-0000-0000-000000000000'}/withholding-types`, { default: () => [], immediate: !!form.legalEntityId, watch: [() => form.legalEntityId] }),
])
const categoryOptions = computed(() => categoriesReq.data.value.filter(c => c.active || c.id === form.categoryId))
const rateOptions = (l: EditTaxLine) => rates.value.filter(r => r.active || l.rate === `rate:${r.id}`)
const withholdingOptions = computed(() => withholdings.value.filter(w => w.active || w.id === form.withholdingTypeId))
const companyCurrency = computed(() => entitiesReq.data.value.find(e => e.id === form.legalEntityId)?.currency ?? '')
const noTax = (l: EditTaxLine) => l.regime === 'exempt' || l.regime === 'not_subject'
watch(() => form.projectId, (id) => { if (!id) form.rebillable = false })

function openForm() {
  formOpen.value = true
  void nextTick(() => formEl.value?.querySelector<HTMLElement>('input, select')?.focus())
}
function openNew() {
  if (formOpen.value && !form.editing) return closeForm()
  Object.assign(form, { editing: null, ...blank() })
  lines.value = [blankTaxLine()]
  openForm()
}
function edit(r: Recurring) {
  Object.assign(form, {
    editing: r, legalEntityId: r.legalEntity.id, supplierId: r.supplier?.id ?? '', categoryId: r.category.id, description: r.description ?? '',
    documentKind: r.documentKind, currency: r.currency, withholdingTypeId: r.withholdingTypeId ?? '', periodUnit: r.periodUnit, every: String(r.every),
    nextOn: r.nextOn, noticeDays: String(r.noticeDays), projectId: r.project?.id ?? '', rebillable: r.rebillable,
  })
  lines.value = r.lines.map((l, i) => ({
    ...blankTaxLine(`saved-${i}`), base: l.base, regime: l.regime,
    rate: l.taxRateId ? `rate:${l.taxRateId}` : l.percent ? 'free' : '', percent: l.taxRateId ? '' : plainDecimal(l.percent),
  }))
  openForm()
}
function closeForm() {
  Object.assign(form, { editing: null, ...blank() })
  formOpen.value = false
  void nextTick(() => newButton.value?.focus())
}
const focusLine = (i: number) => void nextTick(() => linesList.value?.querySelectorAll<HTMLElement>('[data-line-first]')[i]?.focus())
function addLine() {
  lines.value.push(blankTaxLine())
  focusLine(lines.value.length - 1)
}
function removeLine(i: number) {
  lines.value = lines.value.filter((_, k) => k !== i)
  focusLine(Math.max(0, Math.min(i, lines.value.length - 1)))
}

const nul = (s: string) => (s.trim() ? s.trim() : null)
const saving = ref(false)
async function save() {
  if (saving.value) return
  const target = form.editing
  const body = {
    supplierId: form.supplierId || null, ...(form.categoryId ? { categoryId: form.categoryId } : {}), description: nul(form.description),
    documentKind: form.documentKind, ...(form.currency.trim() ? { currency: form.currency.trim().toUpperCase() } : {}),
    lines: lines.value.map(l => taxLineBody({ ...l, tax: '', deductiblePercent: '' })), withholdingTypeId: form.withholdingTypeId || null,
    periodUnit: form.periodUnit, every: Number(form.every), noticeDays: Number(form.noticeDays), projectId: form.projectId || null, rebillable: form.rebillable,
    // An unchanged date is not sent again: one already past would be refused.
    ...(target?.nextOn === form.nextOn ? {} : { nextOn: form.nextOn }),
  }
  saving.value = true
  try {
    if (target) await $fetch<Recurring>(`/api/v1/recurring-expenses/${target.id}` as string, { method: 'PATCH', body: { ...body, version: target.version } })
    else await $fetch<Recurring>('/api/v1/recurring-expenses' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...body, legalEntityId: form.legalEntityId || undefined } })
    await refresh()
    toasts.success(t('common.saved'))
    closeForm()
  }
  catch (e) { toasts.error(e); await refresh() }
  finally { saving.value = false }
}

async function setActive(r: Recurring, active: boolean) {
  if (!active && !(await confirm({ title: t('accounting.recurring.archiveTitle', { name: who(r) }), text: t('accounting.recurring.archiveText'), confirmLabel: t('accounting.archive') }))) return
  try { await $fetch<unknown>(`/api/v1/recurring-expenses/${r.id}` as string, { method: 'PATCH', body: { active, version: r.version } }) }
  catch (e) { toasts.error(e) }
  await refresh()
}

const who = (r: Recurring) => r.supplier?.name ?? r.description ?? r.category.name
const periodText = (r: Pick<Recurring, 'periodUnit' | 'every'>) => t(`accounting.recurring.every.${r.periodUnit}`, { n: r.every }, r.every)
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-recurring">
    <div class="card-body gap-4">
      <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div class="flex-1 min-w-48"><h2 id="h-recurring" class="section-title">{{ t('accounting.recurring.title') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.recurring.help') }}</p></div>
        <button ref="newButton" type="button" class="btn btn-primary btn-sm gap-2" :aria-expanded="formOpen && !form.editing" aria-controls="recurring-form" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('accounting.recurring.new') }}</button>
      </div>

      <form v-if="formOpen" id="recurring-form" ref="formEl" class="unfold flex flex-col gap-4 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-recurring-form" v-submit="save" @keydown.esc="closeForm">
        <h3 id="h-recurring-form" class="font-semibold">{{ form.editing ? t('accounting.recurring.edit', { name: who(form.editing) }) : t('accounting.recurring.new') }}</h3>
        <div class="grid sm:grid-cols-2 gap-3">
          <label v-if="!form.editing && entities.length > 1" class="form-control"><span class="label">{{ t('accounting.entity') }}</span>
            <select v-model="form.legalEntityId" required class="select select-sm w-full">
              <option value="" disabled>{{ t('accounting.expenses.pickEntity') }}</option>
              <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <SearchPicker source="suppliers" v-model="form.supplierId" :label="t('accounting.expenses.supplier')" :placeholder="t('accounting.expenses.supplierPlaceholder')" :current="form.editing?.supplier ?? null" field-class="w-full" />
          <label class="form-control"><span class="label">{{ t('accounting.expenses.category') }}</span>
            <select v-model="form.categoryId" class="select select-sm w-full">
              <option value="">{{ t('accounting.expenses.pickCategory') }}</option>
              <option v-for="c in categoryOptions" :key="c.id" :value="c.id">{{ c.name }}{{ c.active ? '' : ` (${t('accounting.archived')})` }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.description') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.description" maxlength="500" class="input input-sm w-full" autocomplete="off"></label>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.documentKind') }}</span>
            <select v-model="form.documentKind" class="select select-sm w-full">
              <option v-for="k in EXPENSE_DOCUMENT_KINDS" :key="k" :value="k">{{ t(`accounting.expenses.kinds.${k}`) }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.recurring.currency') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
            <input v-model="form.currency" pattern="[A-Za-z]{3}" maxlength="3" class="input input-sm w-24 uppercase" autocomplete="off" aria-describedby="recurring-currency-help">
            <span id="recurring-currency-help" class="text-meta muted">{{ companyCurrency ? t('accounting.expenses.currencyHelp', { currency: companyCurrency }) : '' }}</span>
          </label>
        </div>

        <fieldset ref="linesList" class="flex flex-col gap-2">
          <legend class="font-semibold text-sm mb-1">{{ t('accounting.recurring.lines') }}</legend>
          <p id="recurring-lines-help" class="text-meta muted">{{ t('accounting.recurring.linesHelp') }}</p>
          <ol class="flex flex-col gap-2">
            <li v-for="(l, i) in lines" :key="l.key" class="rounded-box border border-(--edge) p-3">
              <fieldset class="grid grid-cols-2 sm:grid-cols-[minmax(6.5rem,1fr)_minmax(9rem,1.3fr)_minmax(10rem,1.6fr)_auto] gap-2 items-end" aria-describedby="recurring-lines-help">
                <legend class="sr-only">{{ t('accounting.expenses.lines.label', { n: i + 1 }) }}</legend>
                <label class="form-control min-w-0"><span class="label">{{ t('accounting.recurring.base') }}</span>
                  <input v-model="l.base" data-line-first required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num">
                </label>
                <label class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.regime') }}</span>
                  <select v-model="l.regime" class="select select-sm w-full">
                    <option v-for="r in TAX_REGIMES" :key="r" :value="r">{{ t(`accounting.expenses.regimes.${r}`) }}</option>
                  </select>
                </label>
                <label v-if="!noTax(l)" class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.rate') }}</span>
                  <select v-model="l.rate" class="select select-sm w-full">
                    <option value="">{{ l.regime === 'reverse_charge' ? t('accounting.expenses.lines.defaultRate') : t('accounting.expenses.lines.noRate') }}</option>
                    <option v-for="r in rateOptions(l)" :key="r.id" :value="`rate:${r.id}`">{{ r.name }} · {{ formatPercent(r.percent, locale) }}</option>
                    <option value="free">{{ t('accounting.expenses.lines.freeRate') }}</option>
                  </select>
                </label>
                <label v-if="!noTax(l) && l.rate === 'free'" class="form-control min-w-0"><span class="label">{{ t('accounting.expenses.lines.percent') }}</span>
                  <input v-model="l.percent" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-full num">
                </label>
                <button v-if="lines.length > 1" type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('accounting.expenses.lines.remove', { n: i + 1 })" @click="removeLine(i)"><AppIcon name="trash" :size="16" /></button>
              </fieldset>
            </li>
          </ol>
          <button type="button" class="btn btn-ghost btn-sm self-start gap-2" @click="addLine"><AppIcon name="plus" :size="16" />{{ t('accounting.expenses.lines.add') }}</button>
        </fieldset>

        <div class="grid sm:grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('accounting.expenses.withholding') }}</span>
            <select v-model="form.withholdingTypeId" class="select select-sm w-full">
              <option value="">{{ t('accounting.expenses.noWithholding') }}</option>
              <option v-for="w in withholdingOptions" :key="w.id" :value="w.id">{{ w.name }} · {{ formatPercent(w.percent, locale) }}</option>
            </select>
          </label>
          <div class="grid grid-cols-2 gap-2">
            <label class="form-control"><span class="label">{{ t('accounting.recurring.period') }}</span>
              <select v-model="form.periodUnit" class="select select-sm w-full">
                <option v-for="p in PERIODS" :key="p" :value="p">{{ t(`accounting.recurring.periods.${p}`) }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.recurring.everyLabel') }}</span>
              <input v-model="form.every" type="number" min="1" max="24" step="1" required class="input input-sm w-full num">
            </label>
          </div>
          <label class="form-control"><span class="label">{{ t('accounting.recurring.nextOn') }}</span>
            <input v-model="form.nextOn" type="date" required :min="form.editing?.nextOn === form.nextOn ? undefined : todayInTz(tz)" class="input input-sm w-full" aria-describedby="recurring-next-help">
            <span id="recurring-next-help" class="text-meta muted">{{ t('accounting.recurring.nextOnHelp') }}</span>
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.recurring.noticeDays') }}</span>
            <input v-model="form.noticeDays" type="number" min="0" max="30" step="1" required class="input input-sm w-full num" aria-describedby="recurring-notice-help">
            <span id="recurring-notice-help" class="text-meta muted">{{ t('accounting.recurring.noticeDaysHelp') }}</span>
          </label>
          <SearchPicker source="projects"
            v-model="form.projectId" :label="t('accounting.expenses.project')" :none-label="t('accounting.expenses.projectNone')"
            :current="form.editing?.project ? { id: form.editing.project.id, name: form.editing.project.name ?? t('accounting.expenses.projectHidden') } : null" field-class="w-full"
          />
          <div class="form-control justify-end">
            <label class="flex items-center gap-2 text-sm" :class="form.projectId ? 'cursor-pointer' : 'muted'">
              <input v-model="form.rebillable" type="checkbox" class="checkbox checkbox-sm" :disabled="!form.projectId">{{ t('accounting.expenses.rebillable') }}
            </label>
          </div>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm" :aria-busy="saving || undefined">{{ form.editing ? t('common.save') : t('common.add') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="closeForm">{{ t('common.cancel') }}</button>
        </div>
      </form>

      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="showArchived" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.showArchived') }}</label>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!items.length && status === 'pending'" class="text-sm muted" role="status">{{ t('accounting.recurring.loading') }}</p>
      <p v-else-if="!items.length" class="text-sm muted" role="status">{{ t('accounting.recurring.none') }}</p>
      <ul v-else class="rows">
        <li v-for="r in items" :key="r.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !r.active }">
          <div class="flex-1 min-w-56">
            <div class="font-semibold">{{ who(r) }}
              <span v-if="!r.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
            </div>
            <div class="text-meta muted">{{ [r.category.name, r.supplier ? r.description : null, periodText(r)].filter(Boolean).join(' · ') }}</div>
            <div class="text-meta muted">
              {{ r.active ? t('accounting.recurring.nextLine', { date: day(r.nextOn) }) : t('accounting.recurring.stopped') }}<template v-if="r.project"> · {{ t('accounting.expenses.projectShort', { name: r.project.name ?? t('accounting.expenses.projectHidden') }) }}</template>
            </div>
          </div>
          <div class="text-right">
            <div class="num font-semibold">{{ money(r.estimatedTotal, r.currency) }}</div>
            <div class="text-meta muted">{{ t('accounting.recurring.estimate') }}</div>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${who(r)}`" :aria-expanded="formOpen && form.editing?.id === r.id" aria-controls="recurring-form" @click="edit(r)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${r.active ? t('accounting.archive') : t('accounting.unarchive')}: ${who(r)}`" @click="setActive(r, !r.active)">{{ r.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
