<script setup lang="ts">
// Totals of a document exactly as the server computed them (OR-3): subtotal and global discount (only when there is
// one), base, one row per tax rate («0 %» included) and per «no tax» reason with the base each applies to, taxes and the
// total. While a line has no tax the total is unknown and shows as such, never 0. Nothing is added up here. The state of
// the calculation is announced politely next to the heading, without reserving an empty band.
import type { DocumentTotals } from '~/utils/documents'

defineProps<{ totals: DocumentTotals | null, currency: string, state?: 'idle' | 'pending' | 'invalid' | 'error', error?: string, flat?: boolean }>()
const { t, locale } = useI18n()
const { money } = useFormat()
</script>

<template>
  <section :class="flat ? '' : 'card bg-base-100'" aria-labelledby="h-totals">
    <div :class="flat ? 'flex flex-col gap-3' : 'card-body gap-3'">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="h-totals" class="section-title">{{ t('accounting.document.totals') }}</h2>
        <p class="text-meta" :class="state === 'error' ? 'text-error font-semibold' : 'muted'" role="status" aria-live="polite">
          <template v-if="state === 'pending'">{{ t('accounting.document.calculating') }}</template>
          <template v-else-if="state === 'invalid'">{{ t('accounting.document.calcPending') }}</template>
          <template v-else-if="state === 'error'">{{ error }}</template>
        </p>
      </div>
      <dl v-if="totals" class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm" :class="{ 'opacity-60': state && state !== 'idle' }">
        <template v-if="totals.discountAmount !== '0.00'">
          <dt class="muted">{{ t('accounting.document.subtotal') }}</dt><dd class="num text-right muted">{{ money(totals.subtotal, currency) }}</dd>
          <dt class="muted">{{ t('accounting.document.discountTotal') }}</dt><dd class="num text-right muted">−{{ money(totals.discountAmount.replace(/^-/, ''), currency) }}</dd>
        </template>
        <dt>{{ t('accounting.document.net') }}</dt><dd class="num text-right">{{ money(totals.netTotal, currency) }}</dd>
        <template v-for="(g, i) in totals.taxGroups" :key="i">
          <dt class="text-meta muted pl-3">
            <template v-if="g.kind === 'rate'">{{ t('accounting.document.taxGroup', { name: g.name ?? '—', percent: formatPercent(g.percent!, locale) }) }}</template>
            <template v-else-if="g.kind === 'exempt'">{{ t('accounting.document.exemptGroup', { name: g.name ?? '—' }) }}</template>
            <span v-else class="font-semibold text-base-content"><AppIcon name="warn" :size="14" class="inline align-text-bottom" /> {{ t('accounting.document.missingGroup') }}</span>
            <span class="block num">{{ t('accounting.document.groupBase', { amount: money(g.base, currency) }) }}</span>
          </dt>
          <dd class="text-meta muted num text-right">{{ g.kind === 'rate' ? money(g.tax, currency) : '—' }}</dd>
        </template>
        <dt>{{ t('accounting.document.taxTotal') }}</dt><dd class="num text-right">{{ totals.taxTotal === null ? t('accounting.document.unknownTotal') : money(totals.taxTotal, currency) }}</dd>
        <div class="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-t border-base-content pt-2 mt-1">
          <dt class="text-lg font-bold">{{ t('accounting.document.total') }}</dt>
          <dd class="num text-right text-xl font-bold" data-total>{{ totals.total === null ? t('accounting.document.unknownTotal') : money(totals.total, currency) }}</dd>
        </div>
      </dl>
      <p v-if="totals && !totals.complete" class="text-sm"><AppIcon name="warn" :size="16" class="inline align-text-bottom" /> {{ t('accounting.document.incompleteHelp') }}</p>
    </div>
  </section>
</template>
