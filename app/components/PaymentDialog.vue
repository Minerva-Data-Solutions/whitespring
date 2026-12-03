<script setup lang="ts">
// «Registra un cobrament» (accounting-invoicing OR-6): date, amount (prefilled with what the server says is pending),
// method, the bank account it arrived to and a note. The server checks everything (never more than pending, the account
// of the issuing company in the invoice's currency); the dialog only shows what it answers. An account is picked by
// its name and last digits; the full IBAN shows under the select. If the accounts cannot be read, the dialog says so
// and offers to try again (a payment can still be registered without an account).
import { bankOption, groupedIban } from '~/utils/documents'

interface BankAccount { id: string, name: string, iban: string | null, currency: string, isDefault: boolean, active: boolean }
const props = defineProps<{ invoice: { id: string, number: string | null, currency: string, pendingTotal: string | null, bankAccountId: string | null, legalEntity: { id: string } } }>()
const emit = defineEmits<{ saved: [] }>()
const METHODS = ['transfer', 'card', 'cash', 'direct_debit', 'other'] as const

const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const message = useErrorMessage()
/** A refusal about one field is shown under it (and the focus goes there); any other, at the end of the form. */
const error = ref<{ field: 'amount' | 'paidOn' | 'bank' | null, message: string } | null>(null)
const FIELD_OF: Record<string, 'amount' | 'paidOn' | 'bank'> = { overpaid: 'amount', paid_on_future: 'paidOn', invalid_bank_account: 'bank', currency_mismatch: 'bank' }
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, paidOn: '', amount: '', method: 'transfer' as typeof METHODS[number], bankAccountId: '', note: '', busy: false })
const accounts = ref<BankAccount[]>([])
const accountsState = ref<'loading' | 'ready' | 'error'>('loading')
const account = computed(() => accounts.value.find(a => a.id === form.bankAccountId) ?? null)

defineExpose({ open })
async function open() {
  error.value = null
  Object.assign(form, { open: true, paidOn: todayInTz(tz.value), amount: props.invoice.pendingTotal ?? '', method: 'transfer', bankAccountId: '', note: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
  await loadAccounts()
}
async function loadAccounts() {
  accountsState.value = 'loading'
  try {
    const all = await $fetch<BankAccount[]>(`/api/v1/legal-entities/${props.invoice.legalEntity.id}/bank-accounts` as string, { query: { active: 'true' } })
    accounts.value = all.filter(a => a.currency === props.invoice.currency)
    // The account printed on the invoice is where a transfer most likely arrived.
    form.bankAccountId = accounts.value.find(a => a.id === props.invoice.bankAccountId)?.id ?? accounts.value.find(a => a.isDefault)?.id ?? ''
    accountsState.value = 'ready'
  }
  catch { accountsState.value = 'error' }
}

async function save() {
  form.busy = true
  error.value = null
  try {
    await $fetch<unknown>(`/api/v1/invoices/${props.invoice.id}/payments` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { paidOn: form.paidOn || undefined, amount: form.amount.trim().replace(',', '.'), method: form.method, bankAccountId: form.bankAccountId || null, note: form.note.trim() || null },
    })
    dialog.value?.close()
    toasts.success(t('accounting.payments.saved'))
    emit('saved')
  }
  catch (e) {
    const field = FIELD_OF[errorCode(e)] ?? null
    error.value = { field, message: message(e) }
    if (field) void nextTick(() => document.getElementById(`payment-${field}`)?.focus())
  }
  finally { form.busy = false }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="payment-title" @close="form.open = false">
      <form v-if="form.open" class="modal-box max-w-md flex flex-col gap-4" v-submit="save">
        <h2 id="payment-title" class="section-title">{{ t('accounting.payments.dialogTitle', { number: invoice.number ?? '' }) }}</h2>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('accounting.payments.paidOn') }}</span>
            <input id="payment-paidOn" v-model="form.paidOn" type="date" required :max="todayInTz(tz)" class="input input-sm w-full" :aria-invalid="error?.field === 'paidOn' || undefined" :aria-describedby="error?.field === 'paidOn' ? 'payment-error' : undefined">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.payments.amount') }} ({{ invoice.currency }})</span>
            <input id="payment-amount" v-model="form.amount" required inputmode="decimal" pattern="\d{1,12}([.,]\d{1,2})?" class="input input-sm w-full num" :aria-invalid="error?.field === 'amount' || undefined" :aria-describedby="error?.field === 'amount' ? 'payment-error payment-amount-help' : 'payment-amount-help'">
          </label>
        </div>
        <p v-if="error?.field === 'amount' || error?.field === 'paidOn'" id="payment-error" role="alert" class="text-sm text-error font-semibold -mt-2">{{ error.message }}</p>
        <p id="payment-amount-help" class="text-meta muted -mt-2">{{ t('accounting.payments.amountHelp', { pending: money(invoice.pendingTotal, invoice.currency) }) }}</p>
        <label class="form-control"><span class="label">{{ t('accounting.payments.method') }}</span>
          <select v-model="form.method" class="select select-sm w-full">
            <option v-for="m in METHODS" :key="m" :value="m">{{ t(`accounting.payments.methods.${m}`) }}</option>
          </select>
        </label>
        <div class="flex flex-col gap-1.5">
          <label class="form-control"><span class="label">{{ t('accounting.payments.bankAccount') }}</span>
            <select id="payment-bank" v-model="form.bankAccountId" class="select select-sm w-full" :aria-invalid="error?.field === 'bank' || undefined" :aria-describedby="[account?.iban ? 'payment-iban' : '', error?.field === 'bank' ? 'payment-bank-error' : ''].filter(Boolean).join(' ') || undefined" :aria-busy="accountsState === 'loading' || undefined">
              <option value="">{{ accountsState === 'loading' ? t('app.loading') : t('accounting.payments.noBankAccount') }}</option>
              <option v-for="a in accounts" :key="a.id" :value="a.id">{{ bankOption(a) }}</option>
            </select>
          </label>
          <p v-if="account?.iban" id="payment-iban" class="text-meta muted num break-all">{{ t('accounting.document.iban', { iban: groupedIban(account.iban) }) }}</p>
          <p v-if="error?.field === 'bank'" id="payment-bank-error" role="alert" class="text-sm text-error font-semibold">{{ error.message }}</p>
          <LoadError v-if="accountsState === 'error'" compact :text="t('accounting.document.banksFailed')" @retry="loadAccounts" />
        </div>
        <label class="form-control"><span class="label">{{ t('accounting.payments.note') }}</span>
          <textarea v-model="form.note" maxlength="1000" rows="2" class="textarea textarea-sm w-full" />
        </label>
        <p v-if="error && !error.field" role="alert" class="text-sm text-error font-semibold">{{ error.message }}</p>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy">{{ t('accounting.payments.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
