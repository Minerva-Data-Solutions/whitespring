<script setup lang="ts">
// «Registra un cobrament» (accounting-invoicing OR-6): date, amount (prefilled with what the server says is pending),
// method, the bank account it arrived to and a note. The server checks everything (never more than pending, the account
// of the issuing company in the invoice's currency); the dialog only shows what it answers.
interface BankAccount { id: string, name: string, iban: string, currency: string, isDefault: boolean, active: boolean }
const props = defineProps<{ invoice: { id: string, number: string | null, currency: string, pendingTotal: string | null, bankAccountId: string | null, legalEntity: { id: string } } }>()
const emit = defineEmits<{ saved: [] }>()
const METHODS = ['transfer', 'card', 'cash', 'direct_debit', 'other'] as const

const { t } = useI18n()
const { money } = useFormat()
const toasts = useToasts()
const tz = useTz()

const dialog = ref<HTMLDialogElement>()
const form = reactive({ open: false, paidOn: '', amount: '', method: 'transfer' as typeof METHODS[number], bankAccountId: '', note: '', busy: false })
const accounts = ref<BankAccount[]>([])

defineExpose({ open })
async function open() {
  Object.assign(form, { open: true, paidOn: todayInTz(tz.value), amount: props.invoice.pendingTotal ?? '', method: 'transfer', bankAccountId: '', note: '', busy: false })
  void nextTick(() => dialog.value?.showModal())
  try {
    const all = await $fetch<BankAccount[]>(`/api/v1/legal-entities/${props.invoice.legalEntity.id}/bank-accounts` as string, { query: { active: 'true' } })
    accounts.value = all.filter(a => a.currency === props.invoice.currency)
    // The account printed on the invoice is where a transfer most likely arrived.
    form.bankAccountId = accounts.value.find(a => a.id === props.invoice.bankAccountId)?.id ?? accounts.value.find(a => a.isDefault)?.id ?? ''
  }
  catch (e) { toasts.error(e) }
}

async function save() {
  form.busy = true
  try {
    await $fetch<unknown>(`/api/v1/invoices/${props.invoice.id}/payments` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() },
      body: { paidOn: form.paidOn || undefined, amount: form.amount.trim().replace(',', '.'), method: form.method, bankAccountId: form.bankAccountId || null, note: form.note.trim() || null },
    })
    dialog.value?.close()
    toasts.success(t('accounting.payments.saved'))
    emit('saved')
  }
  catch (e) { toasts.error(e) }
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
            <input v-model="form.paidOn" type="date" required :max="todayInTz(tz)" class="input input-sm w-full">
          </label>
          <label class="form-control"><span class="label">{{ t('accounting.payments.amount') }} ({{ invoice.currency }})</span>
            <input v-model="form.amount" required inputmode="decimal" pattern="\d{1,12}([.,]\d{1,2})?" class="input input-sm w-full num" aria-describedby="payment-amount-help">
          </label>
        </div>
        <p id="payment-amount-help" class="text-meta muted -mt-2">{{ t('accounting.payments.amountHelp', { pending: money(invoice.pendingTotal, invoice.currency) }) }}</p>
        <label class="form-control"><span class="label">{{ t('accounting.payments.method') }}</span>
          <select v-model="form.method" class="select select-sm w-full">
            <option v-for="m in METHODS" :key="m" :value="m">{{ t(`accounting.payments.methods.${m}`) }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.payments.bankAccount') }}</span>
          <select v-model="form.bankAccountId" class="select select-sm w-full">
            <option value="">{{ t('accounting.payments.noBankAccount') }}</option>
            <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }} · {{ a.iban }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label">{{ t('accounting.payments.note') }}</span>
          <textarea v-model="form.note" maxlength="1000" rows="2" class="textarea textarea-sm w-full" />
        </label>
        <div class="modal-action mt-1">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="form.busy">{{ t('accounting.payments.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
