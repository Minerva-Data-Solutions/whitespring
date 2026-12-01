<script setup lang="ts">
// Totals of a document exactly as the server computed them (OR-3): subtotal, global discount, base, one row per tax
// rate («0 %» included), one per «no tax» reason, taxes and total. While a line has no tax the total is unknown and
// shows as such, never 0. Nothing is added up here.
import type { DocumentTotals } from '~/utils/documents'

defineProps<{ totals: DocumentTotals | null, currency: string, state: 'idle' | 'pending' | 'invalid' | 'error', error?: string }>()
const { t, locale } = useI18n()
const { money } = useFormat()
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="h-totals">
    <div class="card-body gap-3">
      <h2 id="h-totals" class="section-title">{{ t('accounting.document.totals') }}</h2>
      <p class="text-meta muted min-h-5" role="status" aria-live="polite">
        <template v-if="state === 'pending'">{{ t('accounting.document.calculating') }}</template>
        <template v-else-if="state === 'invalid'">{{ t('accounting.document.calcPending') }}</template>
        <span v-else-if="state === 'error'" class="text-error">{{ error }}</span>
      </p>
      <dl v-if="totals" class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" :class="{ 'opacity-60': state !== 'idle' }">
        <dt>{{ t('accounting.document.subtotal') }}</dt><dd class="num text-right">{{ money(totals.subtotal, currency) }}</dd>
        <template v-if="totals.discountAmount !== '0.00'">
          <dt>{{ t('accounting.document.discountTotal') }}</dt><dd class="num text-right">−{{ money(totals.discountAmount.replace(/^-/, ''), currency) }}</dd>
        </template>
        <dt class="font-semibold">{{ t('accounting.document.net') }}</dt><dd class="num text-right font-semibold">{{ money(totals.netTotal, currency) }}</dd>
        <template v-for="(g, i) in totals.taxGroups" :key="i">
          <dt class="muted">
            <template v-if="g.kind === 'rate'">{{ t('accounting.document.taxGroup', { name: g.name ?? '—', percent: formatPercent(g.percent!, locale) }) }}</template>
            <template v-else-if="g.kind === 'exempt'">{{ t('accounting.document.exemptGroup', { name: g.name ?? '—' }) }}</template>
            <template v-else><span class="font-semibold"><AppIcon name="warn" :size="14" class="inline align-text-bottom" /> {{ t('accounting.document.missingGroup') }}</span></template>
            <span class="num"> · {{ money(g.base, currency) }}</span>
          </dt>
          <dd class="num text-right">{{ g.kind === 'rate' ? money(g.tax, currency) : '—' }}</dd>
        </template>
        <dt>{{ t('accounting.document.taxTotal') }}</dt><dd class="num text-right">{{ totals.taxTotal === null ? t('accounting.document.unknownTotal') : money(totals.taxTotal, currency) }}</dd>
        <dt class="text-lg font-semibold border-t border-base-300 pt-1">{{ t('accounting.document.total') }}</dt>
        <dd class="num text-right text-lg font-semibold border-t border-base-300 pt-1">{{ totals.total === null ? t('accounting.document.unknownTotal') : money(totals.total, currency) }}</dd>
      </dl>
      <p v-if="totals && !totals.complete" class="text-sm"><AppIcon name="warn" :size="16" class="inline align-text-bottom" /> {{ t('accounting.document.incompleteHelp') }}</p>
    </div>
  </section>
</template>
