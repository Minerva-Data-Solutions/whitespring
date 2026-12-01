<script setup lang="ts">
// A quote's state (OR-8), as text: «Esborrany», «Enviat», «Acceptat», «Rebutjat», plus «Caducat» (with an icon) when the
// server says a sent quote is past its validity.
import type { QuoteStatus } from '~/utils/documents'

defineProps<{ status: QuoteStatus, expired: boolean, small?: boolean }>()
const { t } = useI18n()
const tone = { draft: 'pstatus-draft', sent: 'pstatus-on_hold', accepted: 'pstatus-active', rejected: 'pstatus-archived' } as const
</script>

<template>
  <span class="inline-flex gap-1">
    <span class="badge status-pill" :class="[tone[status], small ? 'badge-sm' : '']">{{ t(`accounting.quotes.status.${status}`) }}</span>
    <span v-if="expired" class="badge badge-warning" :class="small ? 'badge-sm' : ''"><AppIcon name="warn" :size="12" aria-hidden="true" />{{ t('accounting.quotes.status.expired') }}</span>
  </span>
</template>
