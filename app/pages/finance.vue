<script setup lang="ts">
// Economic overview of visible business projects (finance permission). Totals per currency: no conversion.
import type { ProjectFinance } from '~/components/FinanceSummary.vue'

const { t } = useI18n()
const me = useMe()
useHead({ title: t('finance.title') })
if (!me.value?.canViewFinance) throw createError({ statusCode: 404, statusMessage: 'not_found' })

const { data } = await useFetch<{ projects: ProjectFinance[], totals: { currency: string, agreedAmount: string, accruedAmount: string, operatingCost: string, margin: string, complete: boolean, unknownAmounts: number }[] }>('/api/v1/finance/summary')
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-2xl font-semibold">{{ t('finance.title') }}</h1>
    <p class="text-sm opacity-70">{{ t('finance.overviewHelp') }}</p>

    <div v-if="data?.totals.length" class="stats stats-vertical sm:stats-horizontal bg-base-100 border border-base-300">
      <div v-for="x in data.totals" :key="x.currency" class="stat">
        <div class="stat-title">{{ x.currency }}</div>
        <div class="stat-value text-2xl">{{ x.margin }}</div>
        <div class="stat-desc">{{ t('finance.margin') }} · {{ t('finance.agreed') }} {{ x.agreedAmount }} · {{ t('hourly.accrued') }} {{ x.accruedAmount }} · {{ t('finance.operatingCost') }} {{ x.operatingCost }}</div>
        <div v-if="!x.complete || x.unknownAmounts" class="stat-desc font-medium"><span aria-hidden="true">⚠ </span>
          <span v-if="!x.complete">{{ t('finance.someIncomplete') }}</span>
          <span v-if="x.unknownAmounts"> {{ t('finance.unknownAmounts', { n: x.unknownAmounts }, x.unknownAmounts) }}</span>
        </div>
      </div>
    </div>

    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('common.project') }}</th><th class="text-right">{{ t('finance.agreed') }} / {{ t('hourly.accrued') }}</th><th class="text-right">{{ t('finance.operatingCost') }}</th><th class="text-right">{{ t('finance.margin') }}</th><th class="text-right">{{ t('finance.effectiveRate') }}</th><th>{{ t('common.status') }}</th></tr></thead>
        <tbody>
          <tr v-for="p in data?.projects" :key="p.id">
            <td><NuxtLink :to="`/projects/${p.id}`" class="link link-hover">{{ p.name }}</NuxtLink></td>
            <td class="text-right font-mono"><template v-if="p.billing">{{ p.billing.accrued }} {{ p.currency }} <span class="badge badge-xs badge-outline font-sans">{{ t('hourly.hourly') }}</span></template><template v-else>{{ p.agreedAmount ?? '—' }} {{ p.currency }}</template></td>
            <td class="text-right font-mono">{{ p.operatingCost }} {{ p.currency }}</td>
            <td class="text-right font-mono">{{ p.margin ?? '—' }}</td>
            <td class="text-right font-mono">{{ p.effectiveHourlyRate ?? '—' }}</td>
            <td><span class="badge badge-sm" :class="p.complete ? 'badge-ghost' : 'badge-warning'">{{ p.complete ? t('finance.completeLabel') : t('finance.incompleteLabel') }}</span></td>
          </tr>
          <tr v-if="!data?.projects.length"><td colspan="6" class="opacity-70">{{ t('common.empty') }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
