<script lang="ts">
export interface Tracking {
  projectId: string, version: number, contractType: 'hourly' | 'fixed_price' | 'hour_bank', currency: string, today: string, startDate: string | null, dueDate: string | null
  counter: { usedMinutes: number, runningMinutes: number, budgetMinutes: number | null, warnMinutes: number | null, percent: string | null, level: 'ok' | 'at_risk' | 'off_track' | null }
  weeks: { weekStart: string, minutes: number, cumulativeMinutes: number }[]
  people: { userId: string, name: string, minutes: number, running: boolean }[]
  budget: { revision: number, budgetMinutes: number | null, effectiveDate: string } | null
  hasSessions: boolean
  history: { revision: number, budgetMinutes: number | null, effectiveDate: string, createdAt: string, createdByName: string, current: boolean, agreedAmount?: string | null, hourlyAmount?: string | null, reason?: string | null }[]
  money: { hourlyAmount: string | null, inheritedFrom: 'company' | 'client' | null, agreedAmount: string | null, accrued: string | null, unpricedMinutes: number, available: { hourlyAmount: string, source: 'company' | 'client' } | null } | null
}
</script>

<script setup lang="ts">
// The project's «Seguiment» (visual-redesign 03, OR-4): the hours counter against the budget with the Avís mark (80 %)
// and the limit, the weekly accumulation, who put hours in, and the budget with its history and «Canvia el pressupost».
// Everything comes from GET /projects/{id}/tracking; amounts only arrive with the finance permission. Hours are never
// shown as progress.
const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t, locale } = useI18n()
const { day, money } = useFormat()
const { data, error, refresh, pending } = useFetch<Tracking>(() => `/api/v1/projects/${props.projectId}/tracking`)
const editing = ref(false)
const c = computed(() => data.value?.counter)
const pct = (v: string) => formatPercent(v, locale.value)
/** The bar: up to the larger of used and budget; the marks at 80 % and 100 % of the budget. */
const scale = computed(() => Math.max(c.value?.budgetMinutes ?? 0, c.value?.usedMinutes ?? 0) || 1)
const at = (m: number) => `${Math.min(100, (m / scale.value) * 100)}%`
async function saved() {
  editing.value = false
  await refresh()
  emit('changed')
  nextTick(() => document.getElementById(`budget-title-${props.projectId}`)?.focus())
}
function cancel() {
  editing.value = false
  nextTick(() => document.getElementById(`budget-title-${props.projectId}`)?.focus())
}
defineExpose({ refresh })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-5 max-w-4xl" data-tracking>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="!data && pending" class="skeleton h-40 w-full" />
    <template v-else-if="data && c">
      <section class="card bg-base-100" :aria-labelledby="`hours-title-${projectId}`">
        <div class="card-body gap-4">
          <h2 :id="`hours-title-${projectId}`" class="card-title">{{ t('tracking.hours') }}</h2>
          <div class="flex flex-col gap-1">
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span class="num text-2xl sm:text-3xl font-extrabold tracking-tight">{{ formatMinutes(c.usedMinutes) }}</span>
              <span v-if="c.budgetMinutes" class="muted num">{{ t('tracking.ofBudget', { budget: formatMinutes(c.budgetMinutes), pct: pct(c.percent!) }) }}</span>
              <span v-else class="muted">{{ t('tracking.noBudget') }}</span>
            </p>
            <p v-if="c.runningMinutes" class="text-sm"><span class="badge badge-sm status-pill gap-1"><AppIcon name="time" :size="12" />{{ t('tracking.running', { h: formatMinutes(c.runningMinutes) }) }}</span></p>
          </div>
          <!-- The bar: hours up to the Avís mark plain, from 80 % striped, over the budget in the incident colour. -->
          <div v-if="c.budgetMinutes" class="flex flex-col gap-1">
            <div class="relative h-4 rounded-full border border-(--edge) bg-base-200 overflow-hidden" role="meter" :aria-valuenow="Math.round(c.usedMinutes)" aria-valuemin="0" :aria-valuemax="c.budgetMinutes" :aria-valuetext="t('tracking.ofBudget', { budget: formatMinutes(c.budgetMinutes), pct: pct(c.percent!) })" :aria-label="t('tracking.hours')">
              <span class="absolute inset-y-0 left-0 bg-(--bar)" :style="{ width: at(Math.min(c.usedMinutes, c.warnMinutes!)) }" />
              <span v-if="c.usedMinutes > c.warnMinutes!" class="absolute inset-y-0 tracking-warn" :style="{ left: at(c.warnMinutes!), width: `calc(${at(Math.min(c.usedMinutes, c.budgetMinutes))} - ${at(c.warnMinutes!)})` }" />
              <span v-if="c.usedMinutes > c.budgetMinutes" class="absolute inset-y-0 tracking-over" :style="{ left: at(c.budgetMinutes), width: `calc(${at(c.usedMinutes)} - ${at(c.budgetMinutes)})` }" />
              <span class="absolute inset-y-0 border-l-2 border-dashed border-current opacity-60" :style="{ left: at(c.warnMinutes!) }" aria-hidden="true" />
              <span class="absolute inset-y-0 border-l-2 border-current" :style="{ left: at(c.budgetMinutes) }" aria-hidden="true" />
            </div>
            <div class="flex flex-wrap justify-between gap-x-3 text-meta muted">
              <span>{{ t('tracking.warnMark', { h: formatMinutes(c.warnMinutes!) }) }}</span>
              <span>{{ t('tracking.limitMark', { h: formatMinutes(c.budgetMinutes) }) }}</span>
            </div>
          </div>
          <p v-if="c.level === 'at_risk' || c.level === 'off_track'" class="text-sm flex items-center gap-1.5" :class="c.level === 'off_track' ? 'text-[var(--late)] font-semibold' : ''">
            <AppIcon name="warn" :size="16" />{{ t(`tracking.level.${c.level}`) }}
          </p>
          <TrackingChart v-if="data.weeks.length > 1" :weeks="data.weeks" :budget-minutes="c.budgetMinutes" :warn-minutes="c.warnMinutes" :due-date="data.dueDate" :today="data.today" />
          <div v-if="data.people.length">
            <h3 class="section-title mb-2">{{ t('tracking.people') }}</h3>
            <ul class="flex flex-col divide-y divide-[var(--line)] text-sm">
              <li v-for="p in data.people" :key="p.userId" class="flex flex-wrap items-center gap-x-3 py-1.5">
                <span class="flex-1 min-w-0 break-words">{{ p.name }}</span>
                <span v-if="p.running" class="badge badge-sm status-pill gap-1"><AppIcon name="time" :size="12" />{{ t('tracking.runningShort') }}</span>
                <span class="num font-semibold">{{ formatMinutes(p.minutes) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section class="card bg-base-100" :aria-labelledby="`budget-title-${projectId}`">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 :id="`budget-title-${projectId}`" class="card-title flex-1" tabindex="-1">{{ t('tracking.budget') }}</h2>
            <span class="badge badge-sm badge-ghost">{{ t(`tracking.mode.${data.contractType}`) }}</span>
          </div>
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt class="muted">{{ data.contractType === 'fixed_price' ? t('tracking.limit') : t('tracking.budgetHours') }}</dt>
            <dd class="num font-semibold">{{ data.budget?.budgetMinutes ? formatMinutes(data.budget.budgetMinutes) : t('tracking.none') }}</dd>
            <template v-if="data.money && data.contractType === 'hourly'">
              <dt class="muted">{{ t('tracking.price') }}</dt>
              <dd class="num">{{ data.money.hourlyAmount ? t('tracking.perHour', { price: money(data.money.hourlyAmount, data.currency) }) : t('common.unknown') }}<span v-if="data.money.inheritedFrom" class="muted"> · {{ t(`tracking.inherited.${data.money.inheritedFrom}`) }}</span></dd>
            </template>
            <template v-if="data.money && data.contractType !== 'hour_bank'">
              <dt class="muted">{{ t('tracking.amount') }}</dt>
              <dd class="num font-semibold">{{ data.money.agreedAmount ? money(data.money.agreedAmount, data.currency) : t('common.unknown') }}</dd>
            </template>
            <template v-if="data.money?.accrued != null">
              <dt class="muted">{{ t('tracking.accrued') }}</dt>
              <dd class="num">{{ data.money.agreedAmount ? t('tracking.accruedOf', { done: money(data.money.accrued, data.currency), of: money(data.money.agreedAmount, data.currency) }) : money(data.money.accrued, data.currency) }}<span v-if="data.money.unpricedMinutes" class="muted"> · {{ t('tracking.unpriced', { h: formatMinutes(data.money.unpricedMinutes) }) }}</span></dd>
            </template>
          </dl>
          <p v-if="data.money?.available && data.money.hourlyAmount" class="text-sm muted">
            {{ t(`tracking.newer_${data.money.available.source}`, { now: money(data.money.available.hourlyAmount, data.currency), kept: money(data.money.hourlyAmount, data.currency) }) }}
          </p>
          <p v-if="data.contractType === 'hour_bank'" class="text-sm muted">{{ t('tracking.bankTerms') }}</p>
          <div v-if="data.money && data.contractType !== 'hour_bank' && !editing">
            <button type="button" class="btn btn-sm" @click="editing = true">{{ data.budget?.budgetMinutes || data.money.agreedAmount ? t('tracking.change') : t('tracking.set') }}</button>
          </div>
          <BudgetEditor v-if="editing && data.money" :tracking="data" @saved="saved" @cancel="cancel" @stale="refresh()" />

          <div v-if="data.history.length">
            <h3 class="section-title mb-2">{{ t('tracking.history') }}</h3>
            <ol class="flex flex-col gap-2 text-sm">
              <li v-for="h in [...data.history].reverse()" :key="h.revision" class="flex flex-col">
                <span><span class="font-semibold">{{ t('tracking.revision', { n: h.revision }) }}</span> · {{ day(h.effectiveDate) }} · {{ h.createdByName }}<span v-if="h.current" class="badge badge-sm badge-ghost ml-1">{{ t('tracking.current') }}</span></span>
                <span class="num">{{ h.budgetMinutes ? formatMinutes(h.budgetMinutes) : t('tracking.none') }}<template v-if="h.hourlyAmount && data.contractType === 'hourly'"> · {{ t('tracking.perHour', { price: money(h.hourlyAmount, data.currency) }) }}</template><template v-if="h.agreedAmount"> · {{ money(h.agreedAmount, data.currency) }}</template></span>
                <span v-if="h.reason" class="muted">«{{ h.reason }}»</span>
              </li>
            </ol>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
