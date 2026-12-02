<script setup lang="ts">
// A new expense (accounting-expenses OR-2): the short form first (supplier, date, total, category, document kind),
// the tax breakdown and the rest on demand. «Registra» saves it with a register number and opens it; a possible
// duplicate (same date, supplier and total, without a number) is said after saving, with a link to the other one.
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
useLeaveGuard(() => dirty.value && !done.value)

async function save(body: Record<string, unknown>) {
  saving.value = true
  saveError.value = null
  try {
    const e = await $fetch<ExpenseSaved>('/api/v1/expenses' as string, { method: 'POST', body, headers: { 'Idempotency-Key': newKey() } })
    done.value = true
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
    <PageHeader :title="t('accounting.expenses.new')" :back="{ to: '/accounting?tab=expenses', label: t('accounting.expenses.backList') }" />
    <ExpenseForm :expense="null" :saving="saving" :save-error="saveError" :on-save="save" @dirty="dirty = $event" />
  </div>
</template>
