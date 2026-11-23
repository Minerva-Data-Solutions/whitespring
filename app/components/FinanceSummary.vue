<script setup lang="ts">
// One project's economics. Every number is labelled honestly: unknown is shown as unknown with its reason, never 0.
export interface ProjectFinance {
  id: string, name: string, currency: string, personal: boolean, agreedAmount: string | null, initialAgreedAmount: string | null
  closedSeconds: number, openSessions: number, directCosts: string, operatingCost: string, complete: boolean
  margin: string | null, effectiveHourlyRate: string | null, contractType: 'fixed_price' | 'hourly' | 'hour_bank'
  hourBank?: { month: string, includedSeconds: number, carriedSeconds: number, usedSeconds: number, remainingSeconds: number, overSeconds: number, fee: string } | null
  billing: { incrementMinutes: number, accrued: string, billableSeconds: number, billedSeconds: number, unpriced: { sessions: number, seconds: number }, currentRate: string | null } | null
  labour: { cost: string, valuedSeconds: number, generalRateSeconds: number, unknown: { sessions: number, seconds: number, reasons: Record<string, number> } }
}
const props = defineProps<{ f: ProjectFinance }>()
const { t } = useI18n()
const fmt = useFormat()
const money = (v: string | null) => (v == null ? t('common.unknown') : fmt.money(v, props.f.currency))
</script>

<template>
  <section class="card bg-base-100">
    <div class="card-body gap-5">
      <div v-if="f.billing?.unpriced.sessions" role="alert" class="alert alert-warning block text-sm">
        <p class="font-medium">{{ t('hourly.unpricedAlert', { n: f.billing.unpriced.sessions, hours: formatDuration(f.billing.unpriced.seconds) }, f.billing.unpriced.sessions) }}</p>
      </div>
      <div v-if="f.labour.unknown.sessions" role="alert" class="alert alert-warning block text-sm">
        <p class="font-medium">{{ t('finance.incomplete', { n: f.labour.unknown.sessions, hours: formatDuration(f.labour.unknown.seconds) }, f.labour.unknown.sessions) }}</p>
        <ul class="list-disc ml-5"><li v-for="(n, reason) in f.labour.unknown.reasons" :key="reason">{{ t(`finance.reason.${reason}`) }}: {{ n }}</li></ul>
      </div>
      <div class="stats stats-vertical sm:stats-horizontal bg-base-200 border border-base-300">
        <div v-if="f.billing" class="stat">
          <div class="stat-title">{{ t('hourly.accrued') }}<span v-if="f.billing.unpriced.sessions"> ({{ t('finance.known') }})</span></div>
          <div class="stat-value text-2xl">{{ money(f.billing.accrued) }}</div>
          <div class="stat-desc">{{ t('hourly.accruedDesc', { billed: formatDuration(f.billing.billedSeconds), n: f.billing.incrementMinutes }) }}</div>
        </div>
        <div v-else class="stat">
          <div class="stat-title">{{ t('finance.agreed') }}</div>
          <div class="stat-value text-2xl">{{ money(f.agreedAmount) }}</div>
          <div v-if="f.initialAgreedAmount !== f.agreedAmount" class="stat-desc">{{ t('budget.initial') }}: {{ money(f.initialAgreedAmount) }}</div>
        </div>
        <div class="stat">
          <div class="stat-title">{{ t('finance.operatingCost') }}<span v-if="!f.complete"> ({{ t('finance.known') }})</span></div>
          <div class="stat-value text-2xl">{{ money(f.operatingCost) }}</div>
          <div class="stat-desc">{{ t('finance.labour') }} {{ money(f.labour.cost) }} · {{ t('finance.direct') }} {{ money(f.directCosts) }}</div>
        </div>
        <div class="stat">
          <div class="stat-title">{{ t('finance.margin') }}</div>
          <div class="stat-value text-2xl">{{ money(f.margin) }}</div>
          <div class="stat-desc">{{ f.complete ? t('finance.estimate') : t('finance.marginIncomplete') }}</div>
        </div>
      </div>
      <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt class="muted">{{ t('summary.closed') }}</dt><dd class="num font-medium">{{ formatDuration(f.closedSeconds) }}</dd>
        <template v-if="f.billing"><dt class="muted">{{ t('hourly.billable') }}</dt><dd class="num font-medium">{{ formatDuration(f.billing.billableSeconds) }}</dd>
          <dt class="muted">{{ t('hourly.currentPrice') }}</dt><dd class="num font-medium">{{ f.billing.currentRate == null ? t('hourly.noPriceShort') : t('finance.perHour', { amount: money(f.billing.currentRate) }) }}</dd></template>
        <dt class="muted">{{ t('finance.effectiveRate') }}</dt><dd class="num font-medium">{{ f.effectiveHourlyRate == null ? '—' : t('finance.perHour', { amount: money(f.effectiveHourlyRate) }) }}</dd>
        <dt class="muted">{{ t('finance.generalRate') }}</dt><dd class="num font-medium">{{ formatDuration(f.labour.generalRateSeconds) }}</dd>
        <template v-if="f.openSessions"><dt class="muted">{{ t('finance.open') }}</dt><dd class="num font-medium">{{ t('finance.openNote', { n: f.openSessions }, f.openSessions) }}</dd></template>
      </dl>
      <p class="text-meta muted">{{ t('finance.note') }}</p>
    </div>
  </section>
</template>
