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
// `links` (optional): where the reader fixes what is missing — the project's sessions, the rates, the hourly price.
// `open`: the project is still running, so a rate per hour is provisional.
const props = defineProps<{ f: ProjectFinance, open?: boolean, links?: { sessions?: string, unpriced?: string, rates?: string, price?: string } }>()
const { t } = useI18n()
const fmt = useFormat()
const money = (v: string | null) => (v == null ? t('common.unknown') : fmt.money(v, props.f.currency))
const income = computed(() => (props.f.billing ? props.f.billing.accrued : props.f.agreedAmount))
/** A rate reason a person can fix in Settings → Rates (not «personal area», which is a rule, not missing data). */
const ratesFixable = computed(() => Object.keys(props.f.labour.unknown.reasons).some(r => r !== 'personal'))
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="finance-heading">
    <div class="card-body gap-4">
      <h2 id="finance-heading" class="sr-only">{{ t('finance.tab') }}</h2>
      <div v-if="f.billing?.unpriced.sessions" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm">
        <p class="font-medium">{{ t('hourly.unpricedAlert', { n: f.billing.unpriced.sessions, hours: formatDuration(f.billing.unpriced.seconds) }, f.billing.unpriced.sessions) }}</p>
        <div v-if="links?.price || links?.unpriced" class="flex flex-wrap gap-2">
          <NuxtLink v-if="links?.price" :to="links.price" class="btn btn-sm">{{ t('projectView.setPrice') }}</NuxtLink>
          <NuxtLink v-if="links?.unpriced" :to="links.unpriced" class="btn btn-ghost btn-sm">{{ t('projectView.reviewUnpriced') }}</NuxtLink>
        </div>
      </div>
      <div v-if="f.labour.unknown.sessions" role="alert" class="alert alert-warning flex flex-col items-start gap-2 text-sm">
        <p class="font-medium">{{ t('finance.incomplete', { n: f.labour.unknown.sessions, hours: formatDuration(f.labour.unknown.seconds) }, f.labour.unknown.sessions) }}</p>
        <ul class="list-disc ml-5"><li v-for="(n, reason) in f.labour.unknown.reasons" :key="reason">{{ t(`finance.reason.${reason}`) }}: {{ n }}</li></ul>
        <div v-if="(links?.rates && ratesFixable) || links?.sessions" class="flex flex-wrap gap-2">
          <NuxtLink v-if="links?.rates && ratesFixable" :to="links.rates" class="btn btn-sm">{{ t('projectView.setRates') }}</NuxtLink>
          <NuxtLink v-if="links?.sessions" :to="links.sessions" class="btn btn-ghost btn-sm">{{ t('projectView.reviewSessions') }}</NuxtLink>
        </div>
      </div>
      <!-- The three results. While the cost is incomplete, the headline says so: the known part is detail, never the answer. -->
      <dl class="grid gap-px rounded-field border border-(--edge) bg-(--edge) overflow-hidden sm:grid-cols-3">
        <div class="bg-base-200 p-4 flex flex-col gap-1 min-w-0">
          <dt class="text-sm muted">{{ f.billing ? t('hourly.accrued') : t('finance.agreed') }}<span v-if="f.billing?.unpriced.sessions"> ({{ t('finance.known') }})</span></dt>
          <dd class="num font-extrabold text-2xl tracking-tight break-words">{{ money(income) }}</dd>
          <dd v-if="f.billing" class="text-sm muted">{{ t('hourly.accruedDesc', { billed: formatDuration(f.billing.billedSeconds), n: f.billing.incrementMinutes }) }}</dd>
          <dd v-else-if="f.initialAgreedAmount !== f.agreedAmount" class="text-sm muted">{{ t('budget.initial') }}: {{ money(f.initialAgreedAmount) }}</dd>
        </div>
        <div class="bg-base-200 p-4 flex flex-col gap-1 min-w-0">
          <dt class="text-sm muted">{{ t('finance.operatingCost') }}</dt>
          <template v-if="f.complete">
            <dd class="num font-extrabold text-2xl tracking-tight break-words">{{ money(f.operatingCost) }}</dd>
            <dd class="text-sm muted">{{ t('finance.labour') }} {{ money(f.labour.cost) }} · {{ t('finance.direct') }} {{ money(f.directCosts) }}</dd>
          </template>
          <template v-else>
            <dd class="font-extrabold text-2xl tracking-tight inline-flex items-center gap-2"><AppIcon name="warn" :size="20" />{{ t('projectView.costIncomplete') }}</dd>
            <dd class="text-sm">{{ t('projectView.knownSoFar', { amount: money(f.operatingCost) }) }}</dd>
            <dd class="text-sm muted">{{ t('finance.labour') }} {{ money(f.labour.cost) }} · {{ t('finance.direct') }} {{ money(f.directCosts) }}</dd>
          </template>
        </div>
        <div class="bg-base-200 p-4 flex flex-col gap-1 min-w-0">
          <dt class="text-sm muted">{{ t('finance.margin') }}</dt>
          <template v-if="f.complete">
            <dd class="num font-extrabold text-2xl tracking-tight break-words">{{ money(f.margin) }}</dd>
            <dd class="text-sm muted">{{ t('finance.estimate') }}</dd>
          </template>
          <template v-else>
            <dd class="font-extrabold text-2xl tracking-tight">{{ t('projectView.marginUnknown') }}</dd>
            <dd v-if="f.margin != null" class="text-sm">{{ t('projectView.partialDiff', { amount: money(f.margin) }) }}</dd>
          </template>
        </div>
      </dl>
      <!-- Always in sight: the effective rate and that it is provisional. The rest is the calculation's detail. -->
      <p class="text-sm flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span class="muted">{{ t('finance.effectiveRate') }}:</span>
        <span class="num font-semibold">{{ f.effectiveHourlyRate == null ? '—' : t('finance.perHour', { amount: money(f.effectiveHourlyRate) }) }}</span>
        <span v-if="f.effectiveHourlyRate != null && open" class="muted">· {{ t('projectView.rateProvisionalShort') }}</span>
      </p>
      <details class="text-sm">
        <summary class="disclosure">{{ t('projectView.calcDetail') }}</summary>
        <dl class="grid gap-x-6 gap-y-3 mt-2 sm:grid-cols-2">
          <div v-if="f.effectiveHourlyRate != null" class="flex flex-col gap-0.5 sm:col-span-2">
            <dt class="muted">{{ t('finance.effectiveRate') }}</dt>
            <dd>{{ f.billing ? t('projectView.rateHelpHourly', { hours: formatDuration(f.closedSeconds) }) : t('projectView.rateHelpFixed', { hours: formatDuration(f.closedSeconds) }) }}<template v-if="open"> {{ t('projectView.rateProvisional') }}</template></dd>
          </div>
          <template v-if="f.billing">
            <div class="flex flex-col gap-0.5"><dt class="muted">{{ t('hourly.billable') }}</dt><dd class="num font-medium">{{ formatDuration(f.billing.billableSeconds) }}</dd></div>
            <div class="flex flex-col gap-0.5"><dt class="muted">{{ t('hourly.currentPrice') }}</dt><dd class="num font-medium">{{ f.billing.currentRate == null ? t('hourly.noPriceShort') : t('finance.perHour', { amount: money(f.billing.currentRate) }) }}</dd></div>
          </template>
          <div class="flex flex-col gap-0.5"><dt class="muted">{{ t('finance.generalRate') }}</dt><dd class="num font-medium">{{ formatDuration(f.labour.generalRateSeconds) }}</dd></div>
          <div v-if="f.openSessions" class="flex flex-col gap-0.5"><dt class="muted">{{ t('finance.open') }}</dt><dd class="num font-medium">{{ t('finance.openNote', { n: f.openSessions }, f.openSessions) }}</dd></div>
        </dl>
        <p class="text-meta muted mt-2">{{ t('finance.note') }}</p>
      </details>
    </div>
  </section>
</template>
