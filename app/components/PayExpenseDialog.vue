<script setup lang="ts">
// «Marca com a pagada» (accounting-expenses OR-3): the day (today by default, never in the future), the method, the
// account of the same company it was paid from and, optionally, what the bank actually charged. The server checks
// everything (account of the company, not paid yet, the version) and answers the expense as it now is; the dialog only
// shows what it says. An account is picked by its name and last digits, with the full IBAN under the select; if the
// accounts cannot be read the dialog says so and offers to try again (it can still be paid without an account).
import { bankOption, groupedIban } from '~/utils/documents'
import { PAYMENT_METHODS, type Expense, type PaymentMethod } from '~/utils/expenses'

interface BankAccount { id: string, name: string, iban: string | null, currency: string, isDefault: boolean, active: boolean }
const props = defineProps<{ expense: Expense }>()
const emit = defineEmits<{ saved: [expense: Expense] }>()

const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()
/** A refusal about one field is shown under it (and the focus goes there); any other, at the end of the form. */
const error = ref<{ field: 'paidOn' | 'bank' | null, message: string } | null>(null)
const FIELD_OF: Record<string, 'paidOn' | 'bank'> = { paid_on_future: 'paidOn', invalid_bank_account: 'bank' }
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, paidOn: '', method: 'transfer' as PaymentMethod, bankAccountId: '', chargedAmount: '', busy: false })
const accounts = ref<BankAccount[]>([])
const accountsState = ref<'loading' | 'ready' | 'error'>('loading')
const account = computed(() => accounts.value.find(a => a.id === form.bankAccountId) ?? null)
const name = computed(() => [props.expense.registerNumber, props.expense.supplier?.name ?? props.expense.description ?? props.expense.category.name].filter(Boolean).join(' · '))

defineExpose({ open })
async function open() {
  error.value = null
  Object.assign(form, { open: true, paidOn: todayInTz(tz.value), method: 'transfer', bankAccountId: '', chargedAmount: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
  await loadAccounts()
}
async function loadAccounts() {
  accountsState.value = 'loading'
  try {
    accounts.value = await $fetch<BankAccount[]>(`/api/v1/legal-entities/${props.expense.legalEntity.id}/bank-accounts` as string, { query: { active: 'true' } })
    form.bankAccountId = accounts.value.find(a => a.isDefault)?.id ?? ''
    accountsState.value = 'ready'
  }
  catch { accountsState.value = 'error' }
}

async function save() {
  form.busy = true
  error.value = null
  try {
    const charged = form.chargedAmount.trim().replace(',', '.')
    const saved = await $fetch<Expense>(`/api/v1/expenses/${props.expense.id}/pay` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { paidOn: form.paidOn || undefined, method: form.method, bankAccountId: form.bankAccountId || null, chargedAmount: charged || null, version: props.expense.version },
    })
    dialog.value?.close()
    toasts.success(t('accounting.expenses.payment.saved'))
    emit('saved', saved)
  }
  catch (e) {
    const field = FIELD_OF[errorCode(e)] ?? null
    error.value = { field, message: message(e) }
    if (field) void nextTick(() => document.getElementById(`pay-expense-${field}`)?.focus())
  }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="pay-expense-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="save">
        <h2 id="pay-expense-title" class="section-title">{{ t('accounting.expenses.payment.dialogTitle', { name }) }}</h2>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('accounting.expenses.payment.paidOn') }}</span>
            <input id="pay-expense-paidOn" v-model="form.paidOn" type="date" required :max="todayInTz(tz)" class="input input-sm w-full" :aria-invalid="error?.field === 'paidOn' || undefined" :aria-describedby="error?.field === 'paidOn' ? 'pay-expense-error' : undefined">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.expenses.payment.method') }}</span>
            <select v-model="form.method" class="select select-sm w-full">
              <option v-for="m in PAYMENT_METHODS" :key="m" :value="m">{{ t(`accounting.payments.methods.${m}`) }}</option>
            </select>
          </label>
        </div>
        <p v-if="error?.field === 'paidOn'" id="pay-expense-error" role="alert" class="text-sm text-error font-semibold -mt-2">{{ error.message }}</p>
        <div class="flex flex-col gap-1.5">
          <label class="form-control"><span class="label">{{ t('accounting.expenses.payment.bankAccount') }}</span>
            <select id="pay-expense-bank" v-model="form.bankAccountId" class="select select-sm w-full" :aria-invalid="error?.field === 'bank' || undefined" :aria-describedby="[account?.iban ? 'pay-expense-iban' : '', error?.field === 'bank' ? 'pay-expense-bank-error' : ''].filter(Boolean).join(' ') || undefined" :aria-busy="accountsState === 'loading' || undefined">
              <option value="">{{ accountsState === 'loading' ? t('app.loading') : t('accounting.expenses.payment.noBankAccount') }}</option>
              <option v-for="a in accounts" :key="a.id" :value="a.id">{{ bankOption(a) }}</option>
            </select>
          </label>
          <p v-if="account?.iban" id="pay-expense-iban" class="text-meta muted num break-all">{{ t('accounting.document.iban', { iban: groupedIban(account.iban) }) }}</p>
          <p v-if="error?.field === 'bank'" id="pay-expense-bank-error" role="alert" class="text-sm text-error font-semibold">{{ error.message }}</p>
          <LoadError v-if="accountsState === 'error'" compact :text="t('accounting.document.banksFailed')" @retry="loadAccounts" />
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.expenses.payment.chargedAmount', { currency: expense.companyCurrency }) }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input id="pay-expense-charged" v-model="form.chargedAmount" inputmode="decimal" pattern="\d{1,12}([.,]\d{1,2})?" class="input input-sm w-full num" aria-describedby="pay-expense-charged-help">
        </label>
        <p id="pay-expense-charged-help" class="text-meta muted -mt-2">{{ t('accounting.expenses.payment.chargedHelp', { payable: expense.complete ? money(expense.payable, expense.companyCurrency) : money(expense.documentTotal, expense.currency) }) }}</p>
        <p v-if="error && !error.field" role="alert" class="text-sm text-error font-semibold">{{ error.message }}</p>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy" :aria-busy="form.busy || undefined">{{ t('accounting.expenses.payment.pay') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
