<script setup lang="ts">
// A payroll, new or being edited (payroll-dividends 4–10): what the payslip says — employee, month, kind, gross, CASS,
// IRPF, other deductions — and, once paid, the day and the account the net left from. Whitespring does not compute a
// payroll: the percentages proposed are the company's (Configuració), a CASS amount typed wins over base × percent,
// and the server works out the CASS, the net and the cost for the company while the person types (POST
// /accounting/payroll-preview, `useServerCalc`); saving checks the same. Esc or «Cancel·la» close it.
import type { PaymentAccount } from '~/composables/usePaymentAccounts'
import { accountLabel, choices, PAYROLL_KINDS, type Choice, type Payroll, type PayrollCalculation, type PeopleEntity } from '~/utils/payroll'

const props = defineProps<{
  entity: PeopleEntity, payroll: Payroll | null, employees: Choice[], accounts: (currentId?: string | null) => PaymentAccount[]
  settings: { workerCassPercent: string, employerCassPercent: string } | null
}>()
const emit = defineEmits<{ saved: [payroll: Payroll], cancel: [] }>()
const { t, locale } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()
const tz = useTz()
const today = computed(() => todayInTz(tz.value))

const blank = () => ({
  employeeId: '', period: today.value.slice(0, 7), kind: 'ordinary' as Payroll['kind'], gross: '', cassBase: '',
  workerCassPercent: plainDecimal(props.settings?.workerCassPercent ?? ''), employerCassPercent: plainDecimal(props.settings?.employerCassPercent ?? ''),
  workerCass: '', employerCass: '', irpf: '', other: '', concept: '', paid: false, paidOn: today.value, bankAccountId: '', notes: '',
})
const form = reactive(blank())
const formEl = ref<HTMLFormElement>()
/** Typed amounts as the API takes them; '' stays '' (not said). */
const amount = (typed: string) => (typed.trim() ? toApiAmount(typed) : '')
const typedOk = (typed: string) => !typed.trim() || AMOUNT_RE.test(typed.trim())

/** The amounts as typed, or null while the gross (or another amount) is not a valid amount yet. */
function figures() {
  if (!AMOUNT_RE.test(form.gross.trim()) || ![form.cassBase, form.workerCass, form.employerCass, form.irpf, form.other].every(typedOk)) return null
  return {
    gross: amount(form.gross), cassBase: amount(form.cassBase) || null,
    workerCassPercent: form.workerCassPercent.trim() ? toApiAmount(form.workerCassPercent) : null,
    employerCassPercent: form.employerCassPercent.trim() ? toApiAmount(form.employerCassPercent) : null,
    workerCass: amount(form.workerCass) || null, employerCass: amount(form.employerCass) || null,
    irpfWithholding: amount(form.irpf) || null, otherDeductions: amount(form.other) || null,
  }
}
const calc = useServerCalc<PayrollCalculation>('/api/v1/accounting/payroll-preview', () => {
  const f = figures()
  return f && { legalEntityId: props.entity.id, ...f }
})
const shown = computed(() => (calc.state.value === 'idle' || calc.state.value === 'pending' ? calc.result.value : null))
const m = (v: string | null | undefined) => money(v, props.entity.currency)

/** Editing: the payroll's values. A CASS amount shows as typed only when it is not base × percent (the payslip's own). */
async function load(p: Payroll | null) {
  Object.assign(form, blank())
  if (!p) return
  const differs = (a: string, b: string) => toApiAmount(a) !== toApiAmount(b)
  Object.assign(form, {
    employeeId: p.employee.id, period: p.period, kind: p.kind, gross: plainDecimal(p.gross),
    cassBase: differs(p.cassBase, p.gross) ? plainDecimal(p.cassBase) : '',
    workerCassPercent: plainDecimal(p.workerCassPercent), employerCassPercent: plainDecimal(p.employerCassPercent),
    irpf: amountSign(p.irpfWithholding) ? plainDecimal(p.irpfWithholding) : '', other: amountSign(p.otherDeductions) ? plainDecimal(p.otherDeductions) : '',
    concept: p.otherDeductionsConcept ?? '', paid: !!p.paidOn, paidOn: p.paidOn ?? today.value, bankAccountId: p.bankAccount?.id ?? '', notes: p.notes ?? '',
  })
  try {
    const computed = await $fetch<PayrollCalculation>('/api/v1/accounting/payroll-preview' as string, {
      method: 'POST', body: { legalEntityId: props.entity.id, ...figures(), workerCass: null, employerCass: null, irpfWithholding: null, otherDeductions: null },
    })
    if (computed.workerCass !== p.workerCass) form.workerCass = plainDecimal(p.workerCass)
    if (computed.employerCass !== p.employerCass) form.employerCass = plainDecimal(p.employerCass)
  }
  catch { /* the calculation below says what is wrong */ }
}
void load(props.payroll)
watch(() => props.payroll?.id, () => load(props.payroll))
watch(() => props.settings, (s) => {
  if (!props.payroll && s) Object.assign(form, { workerCassPercent: plainDecimal(s.workerCassPercent), employerCassPercent: plainDecimal(s.employerCassPercent) })
})
// One account in the company's currency: proposed.
watch(() => form.paid, (paid) => {
  const options = props.accounts()
  if (paid && !form.bankAccountId && options.length === 1) form.bankAccountId = options[0]!.id
})
onMounted(() => formEl.value?.querySelector<HTMLElement>('select, input')?.focus())

const employeeOptions = computed(() => choices(props.employees, props.payroll?.employee.id))
const accountOptions = computed(() => props.accounts(props.payroll?.bankAccount?.id))
const saving = ref(false)
async function save() {
  const amounts = figures()
  if (!amounts) return
  const body = {
    employeeId: form.employeeId, period: form.period, kind: form.kind, ...amounts,
    // Editing, an empty field means 0 or «computed»: never «keep what it was».
    irpfWithholding: amounts.irpfWithholding ?? '0', otherDeductions: amounts.otherDeductions ?? '0',
    otherDeductionsConcept: form.concept.trim() || null,
    paidOn: form.paid ? form.paidOn : null, bankAccountId: form.paid ? form.bankAccountId : null, notes: form.notes.trim() || null,
  }
  saving.value = true
  try {
    const saved = props.payroll
      ? await $fetch<Payroll>(`/api/v1/payrolls/${props.payroll.id}` as string, { method: 'PATCH', body: { ...body, version: props.payroll.version } })
      : await $fetch<Payroll>('/api/v1/payrolls' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    emit('saved', saved)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
const title = computed(() => (props.payroll ? t('accounting.payrolls.edit', { name: props.payroll.employee.name, month: formatMonth(props.payroll.period, locale.value) }) : t('accounting.payrolls.new')))
</script>

<template>
  <form id="payroll-form" ref="formEl" class="flex flex-col gap-4 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-payroll-form" v-submit="save" @keydown.esc="emit('cancel')">
    <h3 id="h-payroll-form" class="font-semibold">{{ title }}</h3>
    <div class="grid sm:grid-cols-3 gap-3">
      <label class="form-control sm:col-span-3"><span class="label">{{ t('accounting.payrolls.employee') }}</span>
        <select v-model="form.employeeId" required class="select select-sm w-full">
          <option value="" disabled>{{ t('accounting.payrolls.pickEmployee') }}</option>
          <option v-for="e in employeeOptions" :key="e.id" :value="e.id">{{ e.name }}{{ e.active ? '' : ` (${t('accounting.archived')})` }}</option>
        </select>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.period') }}</span><input v-model="form.period" type="month" required class="input input-sm w-full"></label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.kind') }}</span>
        <select v-model="form.kind" class="select select-sm w-full"><option v-for="k in PAYROLL_KINDS" :key="k" :value="k">{{ t(`accounting.payrolls.kinds.${k}`) }}</option></select>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.gross') }}</span>
        <span class="flex items-center gap-2"><input v-model="form.gross" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num"><span aria-hidden="true">{{ entity.currency }}</span></span>
      </label>
    </div>

    <fieldset class="grid sm:grid-cols-3 gap-3">
      <legend class="font-semibold text-sm mb-2">{{ t('accounting.payrolls.cass') }}</legend>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.cassBase') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.cassBase" inputmode="decimal" :pattern="AMOUNT_PATTERN" :placeholder="form.gross" class="input input-sm w-full num" aria-describedby="payroll-base-help">
        <span id="payroll-base-help" class="text-meta muted">{{ t('accounting.payrolls.cassBaseHelp') }}</span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.workerPercent') }}</span>
        <span class="flex items-center gap-2"><input v-model="form.workerCassPercent" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-24 num"><span aria-hidden="true">%</span></span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.employerPercent') }}</span>
        <span class="flex items-center gap-2"><input v-model="form.employerCassPercent" required inputmode="decimal" :pattern="PERCENT_PATTERN" class="input input-sm w-24 num"><span aria-hidden="true">%</span></span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.workerCass') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.workerCass" inputmode="decimal" :pattern="AMOUNT_PATTERN" :placeholder="calc.result.value?.workerCass ?? ''" class="input input-sm w-full num" aria-describedby="payroll-cass-help">
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.employerCass') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.employerCass" inputmode="decimal" :pattern="AMOUNT_PATTERN" :placeholder="calc.result.value?.employerCass ?? ''" class="input input-sm w-full num" aria-describedby="payroll-cass-help">
      </label>
      <p id="payroll-cass-help" class="text-meta muted sm:self-end">{{ t('accounting.payrolls.cassHelp') }}</p>
    </fieldset>

    <fieldset class="grid sm:grid-cols-3 gap-3">
      <legend class="font-semibold text-sm mb-2">{{ t('accounting.payrolls.deductions') }}</legend>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.irpf') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.irpf" inputmode="decimal" :pattern="AMOUNT_PATTERN" placeholder="0" class="input input-sm w-full num" aria-describedby="payroll-irpf-help">
        <span id="payroll-irpf-help" class="text-meta muted">{{ t('accounting.payrolls.irpfHelp') }}</span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.other') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.other" inputmode="decimal" :pattern="AMOUNT_PATTERN" placeholder="0" class="input input-sm w-full num">
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.payrolls.otherConcept') }}<template v-if="!amountSign(amount(form.other))"> <span class="font-normal muted">({{ t('common.optional') }})</span></template></span>
        <input v-model="form.concept" :required="amountSign(amount(form.other)) > 0" maxlength="200" class="input input-sm w-full" autocomplete="off">
      </label>
    </fieldset>

    <!-- the server's calculation -->
    <div class="rounded-box bg-base-200 p-3 text-sm" aria-live="polite" aria-atomic="true">
      <p v-if="calc.state.value === 'invalid'" class="muted">{{ t('accounting.payrolls.calcWaiting') }}</p>
      <p v-else-if="calc.state.value === 'error'" class="font-semibold" role="alert">{{ message(calc.error.value) }}</p>
      <dl v-else-if="shown" class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1" :aria-busy="calc.state.value === 'pending'">
        <dt>{{ t('accounting.payrolls.gross') }}</dt><dd class="num text-right">{{ m(shown.gross) }}</dd>
        <dt>{{ t('accounting.payrolls.workerCassOf', { percent: formatPercent(shown.workerCassPercent, locale) }) }}</dt><dd class="num text-right">−{{ m(shown.workerCass) }}</dd>
        <template v-if="amountSign(shown.irpfWithholding)"><dt>{{ t('accounting.payrolls.irpf') }}</dt><dd class="num text-right">−{{ m(shown.irpfWithholding) }}</dd></template>
        <template v-if="amountSign(shown.otherDeductions)"><dt>{{ t('accounting.payrolls.other') }}</dt><dd class="num text-right">−{{ m(shown.otherDeductions) }}</dd></template>
        <dt class="font-semibold">{{ t('accounting.payrolls.net') }}</dt><dd class="num text-right font-semibold">{{ m(shown.net) }}</dd>
        <dt class="pt-2">{{ t('accounting.payrolls.employerCassOf', { percent: formatPercent(shown.employerCassPercent, locale) }) }}</dt><dd class="num text-right pt-2">{{ m(shown.employerCass) }}</dd>
        <dt class="font-semibold">{{ t('accounting.payrolls.cost') }}</dt><dd class="num text-right font-semibold">{{ m(shown.employerCost) }}</dd>
      </dl>
    </div>

    <fieldset class="flex flex-col gap-3">
      <legend class="sr-only">{{ t('accounting.payrolls.payment') }}</legend>
      <label class="flex items-center gap-2 cursor-pointer text-sm min-h-8 self-start"><input v-model="form.paid" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.payrolls.paid') }}</label>
      <div v-if="form.paid" class="grid sm:grid-cols-3 gap-3">
        <label class="form-control"><span class="label">{{ t('accounting.payrolls.paidOn') }}</span><input v-model="form.paidOn" type="date" required :max="today" class="input input-sm w-full"></label>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.payrolls.account') }}</span>
          <select v-model="form.bankAccountId" required class="select select-sm w-full" aria-describedby="payroll-account-help">
            <option value="" disabled>{{ t('accounting.payrolls.pickAccount') }}</option>
            <option v-for="a in accountOptions" :key="a.id" :value="a.id">{{ accountLabel(a, t(`accounting.accountKinds.${a.kind}`)) }}</option>
          </select>
          <span id="payroll-account-help" class="text-meta muted">{{ accountOptions.length ? t('accounting.payrolls.accountHelp') : t('accounting.payrolls.noAccount', { currency: entity.currency }) }}</span>
        </label>
      </div>
    </fieldset>
    <label class="form-control"><span class="label">{{ t('common.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
    <div class="flex gap-2">
      <button class="btn btn-primary btn-sm" :disabled="saving" :aria-busy="saving">{{ payroll ? t('common.save') : t('accounting.payrolls.record') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>
