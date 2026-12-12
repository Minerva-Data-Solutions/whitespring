<script setup lang="ts">
// Economic overview of visible business projects (finance permission). Totals per currency: no conversion.
import type { ProjectFinance } from '~/components/FinanceSummary.vue'

const { t } = useI18n()
const { money } = useFormat()
/** Why a project's figures are incomplete, from the API's own counts (nothing is worked out here). */
function missing(p: ProjectFinance) {
  const out: string[] = []
  if (p.labour.unknown.sessions) out.push(t('finance.missingRate', { n: p.labour.unknown.sessions }, p.labour.unknown.sessions))
  if (p.billing?.unpriced.sessions) out.push(t('finance.missingPrice', { n: p.billing.unpriced.sessions }, p.billing.unpriced.sessions))
  if (p.openSessions) out.push(t('finance.missingOpen', { n: p.openSessions }, p.openSessions))
  if (!p.billing && p.agreedAmount == null) out.push(t('finance.missingAmount'))
  return out
}
const me = useMe()
useHead({ title: t('finance.title') })
if (!me.value?.canViewFinance) throw createError({ statusCode: 404, statusMessage: 'not_found' })

// «Resum» (the overview) and «Tancament» (month close). `?tab=close` opens the latter (links, notices).
const tab = usePersistedRef<'summary' | 'close'>('finance.tab', 'summary')
const tabs = ['summary', 'close'] as const
const route = useRoute()
if (route.query.tab === 'close' || route.query.tab === 'summary') tab.value = route.query.tab

const { data, refresh, error } = await useFetch<{ projects: ProjectFinance[], totals: { currency: string, agreedAmount: string, accruedAmount: string, operatingCost: string, margin: string, complete: boolean, unknownAmounts: number }[] }>('/api/v1/finance/summary')
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('finance.title')" :subtitle="tab === 'summary' ? t('finance.overviewHelp') : undefined" />

    <div v-more role="tablist" class="tabs tabs-border" @keydown="tabKeydown($event, tabs, tab, k => (tab = k))">
      <button v-for="k in tabs" :id="`finance-tab-${k}`" :key="k" role="tab" class="tab" :class="{ 'tab-active': tab === k }" :aria-selected="tab === k" :tabindex="tab === k ? 0 : -1" @click="tab = k">
        {{ k === 'summary' ? t('monthClose.summaryTab') : t('monthClose.tab') }}
      </button>
    </div>

    <div v-if="tab === 'close'" id="finance-panel-close" role="tabpanel" aria-labelledby="finance-tab-close">
      <MonthClose />
    </div>
    <div v-else id="finance-panel-summary" role="tabpanel" aria-labelledby="finance-tab-summary" class="flex flex-col gap-4 sm:gap-6">
      <section v-for="x in data?.totals" :key="x.currency" class="card bg-base-100" :aria-label="`${t('finance.totals')} ${x.currency}`">
        <div class="card-body gap-4">
          <dl class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
            <div>
              <dt class="muted text-sm font-semibold">{{ t('finance.margin') }}<span v-if="!x.complete" class="badge badge-sm badge-warning ml-2 align-middle">{{ t('finance.atMost') }}</span></dt>
              <dd class="num text-3xl font-extrabold tracking-tight">{{ money(x.margin, x.currency) }}</dd>
            </div>
            <div><dt class="muted text-sm font-semibold">{{ t('finance.agreed') }}</dt><dd class="num text-xl font-bold mt-1.5">{{ money(x.agreedAmount, x.currency) }}</dd></div>
            <div><dt class="muted text-sm font-semibold">{{ t('hourly.accrued') }}</dt><dd class="num text-xl font-bold mt-1.5">{{ money(x.accruedAmount, x.currency) }}</dd></div>
            <div>
              <dt class="muted text-sm font-semibold">{{ t('finance.operatingCost') }}<span v-if="!x.complete" class="badge badge-sm badge-warning ml-2 align-middle">{{ t('finance.known') }}</span></dt>
              <dd class="num text-xl font-bold mt-1.5">{{ money(x.operatingCost, x.currency) }}</dd>
            </div>
          </dl>
          <p v-if="!x.complete || x.unknownAmounts" class="flex items-start gap-2 text-sm rounded-field border border-(--edge) bg-[var(--tone-sand)] px-3 py-2">
            <AppIcon name="warn" :size="16" class="mt-0.5" />
            <span><template v-if="!x.complete">{{ t('finance.someIncomplete') }} {{ t('finance.marginIncomplete') }}{{ ' ' }}</template><template v-if="x.unknownAmounts">{{ t('finance.unknownAmounts', { n: x.unknownAmounts }, x.unknownAmounts) }}</template></span>
          </p>
        </div>
      </section>

      <div class="card bg-base-100 overflow-x-auto">
        <LoadError v-if="error" @retry="refresh()" />
        <EmptyState v-else-if="!data?.projects.length" icon="money" :title="t('finance.emptyTitle')" :text="t('finance.emptyText')" />
        <table v-else class="table">
          <thead><tr><th>{{ t('common.project') }}</th><th class="text-right">{{ t('finance.agreed') }} / {{ t('hourly.accrued') }}</th><th class="text-right">{{ t('finance.operatingCost') }}</th><th class="text-right">{{ t('finance.margin') }}</th><th class="text-right">{{ t('finance.effectiveRate') }}</th><th>{{ t('finance.costStatus') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in data?.projects" :key="p.id">
              <td class="min-w-56">
                <NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-semibold">{{ p.name }}</NuxtLink>
                <div v-if="p.billing" class="muted text-meta">{{ t('hourly.hourly') }}</div>
                <div v-if="p.hourBank" class="muted text-meta">{{ t('hourly.hour_bank') }} · {{ money(p.hourBank.fee, p.currency) }} · {{ p.hourBank.overSeconds ? t('hourBank.over', { hours: formatDuration(p.hourBank.overSeconds) }) : t('hourBank.left', { hours: formatDuration(p.hourBank.remainingSeconds) }) }}</div>
                <!-- What is missing, in words, and the way to the place where it is fixed (the project's «Economia» tab). -->
                <div v-if="missing(p).length" class="text-meta mt-0.5">{{ missing(p).join(' · ') }} · <NuxtLink :to="{ path: `/projects/${p.id}`, query: { tab: 'settings' } }" class="link font-medium">{{ t('finance.review') }}</NuxtLink></div>
              </td>
              <td class="text-right num whitespace-nowrap">{{ p.billing ? money(p.billing.accrued, p.currency) : money(p.agreedAmount, p.currency) }}</td>
              <td class="text-right num whitespace-nowrap">{{ money(p.operatingCost, p.currency) }}<div v-if="!p.complete" class="muted text-meta font-sans">{{ t('finance.known') }}</div></td>
              <td class="text-right num whitespace-nowrap font-semibold">{{ money(p.margin, p.currency) }}<div v-if="!p.complete && p.margin != null" class="muted text-meta font-normal font-sans">{{ t('finance.atMost') }}</div></td>
              <td class="text-right num whitespace-nowrap">{{ p.effectiveHourlyRate == null ? '—' : t('finance.perHour', { amount: money(p.effectiveHourlyRate, p.currency) }) }}</td>
              <td><span class="badge badge-sm whitespace-nowrap" :class="p.complete ? 'badge-ghost' : 'badge-warning'">{{ p.complete ? t('finance.completeLabel') : t('finance.incompleteLabel') }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
