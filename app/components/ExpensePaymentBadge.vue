<script setup lang="ts">
// The payment state the server derived for an expense (accounting-expenses OR-3), as text: «Pendent de pagament»,
// «Pagada» or «Vençuda» (with a warning icon), never only a colour.
import type { ExpensePaymentStatus } from '~/utils/expenses'

defineProps<{ status: ExpensePaymentStatus, small?: boolean }>()
const { t } = useI18n()
const tone = { pending: 'status-pill pstatus-draft', paid: 'status-pill pstatus-active', overdue: 'badge-error' } as const
</script>

<template>
  <span class="badge" :class="[tone[status], small ? 'badge-sm' : '']">
    <AppIcon v-if="status === 'overdue'" name="warn" :size="12" aria-hidden="true" />{{ t(`accounting.expenses.payment.status.${status}`) }}
  </span>
</template>
