<script setup lang="ts">
// A distribution to a partner, new or being edited (payroll-dividends 15–17): partner, kind, financial year, the day it
// was paid and the account or card it left from, the gross and the withholding if any. The server works out the net
// while the person types (POST /accounting/distribution-preview). It is never an expense: it only moves the account.
import type { PaymentAccount } from '~/composables/usePaymentAccounts'
import { accountLabel, choices, DISTRIBUTION_KINDS, type Choice, type Distribution, type PeopleEntity } from '~/utils/payroll'

const props = defineProps<{ entity: PeopleEntity, distribution: Distribution | null, partners: Choice[], accounts: (currentId?: string | null) => PaymentAccount[] }>()
const emit = defineEmits<{ saved: [distribution: Distribution], cancel: [] }>()
const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()
const tz = useTz()
const today = computed(() => todayInTz(tz.value))

const blank = () => ({
  partnerId: '', kind: 'dividend' as Distribution['kind'], fiscalYear: String(Number(today.value.slice(0, 4)) - 1), paidOn: today.value,
  gross: '', withholding: '', bankAccountId: '', notes: '',
})
const form = reactive(blank())
const d = props.distribution
if (d) {
  Object.assign(form, {
    partnerId: d.partner.id, kind: d.kind, fiscalYear: d.fiscalYear ? String(d.fiscalYear) : '', paidOn: d.paidOn,
    gross: plainDecimal(d.gross), withholding: amountSign(d.withholding) ? plainDecimal(d.withholding) : '', bankAccountId: d.bankAccount.id, notes: d.notes ?? '',
  })
}
const partnerOptions = computed(() => choices(props.partners, d?.partner.id))
const accountOptions = computed(() => props.accounts(d?.bankAccount.id))
watchEffect(() => {
  if (!form.partnerId && partnerOptions.value.length === 1) form.partnerId = partnerOptions.value[0]!.id
})

const amount = (typed: string) => (typed.trim() ? toApiAmount(typed) : '')
function amounts() {
  if (!AMOUNT_RE.test(form.gross.trim()) || (form.withholding.trim() && !AMOUNT_RE.test(form.withholding.trim()))) return null
  return { gross: amount(form.gross), withholding: amount(form.withholding) || '0' }
}
const calc = useServerCalc<{ gross: string, withholding: string, net: string }>('/api/v1/accounting/distribution-preview', () => {
  const a = amounts()
  return a && { legalEntityId: props.entity.id, ...a }
})
const m = (v: string) => money(v, props.entity.currency)

const formEl = ref<HTMLFormElement>()
onMounted(() => formEl.value?.querySelector<HTMLElement>('select, input')?.focus())
const saving = ref(false)
async function save() {
  const a = amounts()
  if (!a) return
  const body = {
    partnerId: form.partnerId, kind: form.kind, fiscalYear: form.fiscalYear ? Number(form.fiscalYear) : null, paidOn: form.paidOn,
    ...a, bankAccountId: form.bankAccountId, notes: form.notes.trim() || null,
  }
  saving.value = true
  try {
    const saved = d
      ? await $fetch<Distribution>(`/api/v1/distributions/${d.id}` as string, { method: 'PATCH', body: { ...body, version: d.version } })
      : await $fetch<Distribution>('/api/v1/distributions' as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body })
    emit('saved', saved)
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <form id="distribution-form" ref="formEl" class="flex flex-col gap-4 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-distribution-form" v-submit="save" @keydown.esc="emit('cancel')">
    <h3 id="h-distribution-form" class="font-semibold">{{ d ? t('accounting.distributions.edit', { name: d.partner.name }) : t('accounting.distributions.new') }}</h3>
    <div class="grid sm:grid-cols-3 gap-3">
      <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.distributions.partner') }}</span>
        <select v-model="form.partnerId" required class="select select-sm w-full">
          <option value="" disabled>{{ t('accounting.distributions.pickPartner') }}</option>
          <option v-for="p in partnerOptions" :key="p.id" :value="p.id">{{ p.name }}{{ p.active ? '' : ` (${t('accounting.archived')})` }}</option>
        </select>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.distributions.kind') }}</span>
        <select v-model="form.kind" class="select select-sm w-full"><option v-for="k in DISTRIBUTION_KINDS" :key="k" :value="k">{{ t(`accounting.distributions.kinds.${k}`) }}</option></select>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.distributions.fiscalYear') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.fiscalYear" inputmode="numeric" pattern="\d{4}" maxlength="4" class="input input-sm w-28 num" aria-describedby="distribution-year-help">
        <span id="distribution-year-help" class="text-meta muted">{{ t('accounting.distributions.fiscalYearHelp') }}</span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.distributions.paidOn') }}</span><input v-model="form.paidOn" type="date" required :max="today" class="input input-sm w-full"></label>
      <label class="form-control"><span class="label">{{ t('accounting.distributions.gross') }}</span>
        <span class="flex items-center gap-2"><input v-model="form.gross" required inputmode="decimal" :pattern="AMOUNT_PATTERN" class="input input-sm w-full num"><span aria-hidden="true">{{ entity.currency }}</span></span>
      </label>
      <label class="form-control"><span class="label">{{ t('accounting.distributions.withholding') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.withholding" inputmode="decimal" :pattern="AMOUNT_PATTERN" placeholder="0" class="input input-sm w-full num" aria-describedby="distribution-withholding-help">
        <span id="distribution-withholding-help" class="text-meta muted">{{ t('accounting.distributions.withholdingHelp') }}</span>
      </label>
      <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.distributions.account') }}</span>
        <select v-model="form.bankAccountId" required class="select select-sm w-full" aria-describedby="distribution-account-help">
          <option value="" disabled>{{ t('accounting.payrolls.pickAccount') }}</option>
          <option v-for="a in accountOptions" :key="a.id" :value="a.id">{{ accountLabel(a, t(`accounting.accountKinds.${a.kind}`)) }}</option>
        </select>
        <span id="distribution-account-help" class="text-meta muted">{{ accountOptions.length ? t('accounting.distributions.accountHelp') : t('accounting.payrolls.noAccount', { currency: entity.currency }) }}</span>
      </label>
    </div>

    <div class="rounded-box bg-base-200 p-3 text-sm" aria-live="polite" aria-atomic="true">
      <p v-if="calc.state.value === 'invalid'" class="muted">{{ t('accounting.distributions.calcWaiting') }}</p>
      <p v-else-if="calc.state.value === 'error'" class="font-semibold" role="alert">{{ message(calc.error.value) }}</p>
      <p v-else-if="calc.result.value" class="flex justify-between gap-4" :aria-busy="calc.state.value === 'pending'">
        <span class="font-semibold">{{ t('accounting.distributions.net') }}</span><span class="num font-semibold">{{ m(calc.result.value.net) }}</span>
      </p>
      <p class="text-meta muted mt-1">{{ t('accounting.distributions.notExpense') }}</p>
    </div>

    <label class="form-control"><span class="label">{{ t('common.notes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.notes" maxlength="5000" rows="2" class="textarea textarea-sm w-full" /></label>
    <div class="flex gap-2">
      <button class="btn btn-primary btn-sm" :disabled="saving" :aria-busy="saving">{{ d ? t('common.save') : t('accounting.distributions.record') }}</button>
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">{{ t('common.cancel') }}</button>
    </div>
  </form>
</template>
