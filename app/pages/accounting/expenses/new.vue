<script setup lang="ts">
// A new expense (accounting-expenses OR-2): the short form first (supplier, date, total, category, document kind),
// the tax breakdown and the rest on demand. «Registra» saves it with a register number and opens it; a possible
// duplicate (same date, supplier and total, without a number) is said after saving, with a link to the other one.
// «Justificant» (OR-10, optional; `accept="image/*,application/pdf"` so a phone offers the camera) is uploaded once the
// expense exists (POST /expenses/{id}/files, origin automatic). If that upload fails the expense stays recorded: its page
// says the receipt is missing and why (useState `expense-receipt-failed`), next to «Justificants».
// Only with the accounting flag; anyone else gets a 404, like /accounting.
import type { ExpenseSaved } from '~/utils/expenses'

const { t } = useI18n()
const me = useMe()
const toasts = useToasts()
const message = useErrorMessage()
if (!me.value?.canManageAccounting) throw createError({ statusCode: 404, statusMessage: 'not_found' })
useHead({ title: t('accounting.expenses.new') })

const dirty = ref(false)
const done = ref(false)
const saving = ref(false)
const saveError = shallowRef<{ code: string, message: string, data?: { position?: number, month?: string } } | null>(null)
const receipt = ref<File | null>(null)
const receiptFailed = useState<{ expenseId: string, message: string } | null>('expense-receipt-failed', () => null)
useLeaveGuard(() => (dirty.value || !!receipt.value) && !done.value)

async function save(body: Record<string, unknown>) {
  saving.value = true
  saveError.value = null
  try {
    const e = await $fetch<ExpenseSaved>('/api/v1/expenses' as string, { method: 'POST', body, headers: { 'Idempotency-Key': newKey() } })
    done.value = true
    const file = receipt.value
    if (file) {
      const form = new FormData()
      form.append('file', file)
      try { await $fetch(`/api/v1/expenses/${e.id}/files` as string, { method: 'POST', body: form }) }
      catch (err) { receiptFailed.value = { expenseId: e.id, message: message(err) } }
    }
    toasts.success(t('accounting.expenses.recorded', { number: e.registerNumber ?? '' }))
    if (e.warnings.length) toasts.warning(t('accounting.expenses.possibleDuplicate'))
    await navigateTo(`/accounting/expenses/${e.id}`)
  }
  catch (e) {
    saveError.value = { code: errorCode(e), message: message(e), data: (e as { data?: { data?: { position?: number, month?: string } } }).data?.data }
  }
  finally { saving.value = false }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('accounting.expenses.new')" :back="{ to: '/accounting/expenses?tab=expenses', label: t('accounting.expenses.backList') }" />
    <ExpenseForm :expense="null" :saving="saving" :save-error="saveError" :on-save="save" @dirty="dirty = $event">
      <template #first>
        <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.expenses.receipts.newFile') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
          <input type="file" name="receipt" accept="image/*,application/pdf" class="file-input file-input-sm w-full" aria-describedby="new-receipt-help" @change="receipt = ($event.target as HTMLInputElement).files?.[0] ?? null">
          <span id="new-receipt-help" class="text-meta muted">{{ t('accounting.expenses.receipts.newHelp') }} {{ t('accounting.expenses.receipts.allowed') }}</span>
        </label>
      </template>
    </ExpenseForm>
  </div>
</template>
