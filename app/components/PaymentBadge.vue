<script setup lang="ts">
// The payment state the server derived for an issued invoice (OR-6), as text: «Pendent de cobrament», «Cobrada en
// part», «Cobrada», plus «Vençuda» when something is pending past its due date. Nothing for drafts, cancelled invoices
// and credit notes (no state).
defineProps<{ status: 'unpaid' | 'partial' | 'paid' | null, overdue: boolean, small?: boolean }>()
const { t } = useI18n()
const tone = { unpaid: 'pstatus-draft', partial: 'pstatus-on_hold', paid: 'pstatus-active' } as const
</script>

<template>
  <template v-if="status">
    <span class="badge status-pill" :class="[tone[status], small ? 'badge-sm' : '']">{{ t(`accounting.payments.status.${status}`) }}</span>
    <span v-if="overdue" class="badge badge-error" :class="small ? 'badge-sm' : ''"><AppIcon name="warn" :size="12" aria-hidden="true" />{{ t('accounting.payments.status.overdue') }}</span>
  </template>
</template>
