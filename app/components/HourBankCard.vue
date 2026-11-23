<script setup lang="ts">
// An hour bank's balance (hour-bank 05): this month — included, carried over, used, left, over — and the months
// before, as the API computes them. Hours for anyone who sees the project; the fee and amounts with the finance
// permission (the API leaves them out otherwise).
interface Month { month: string, includedSeconds: number, carriedSeconds: number, usedSeconds: number, expiredSeconds: number, overSeconds: number, remainingSeconds: number, closed: boolean, fee?: string, overAmount?: string, complete?: boolean }
interface Bank { endMonth: string | null, terms: { validFrom: string }[], months: Month[] }

const props = defineProps<{ projectId: string, currency: string }>()
const { t, locale } = useI18n()
const { money } = useFormat()
const { data: bank, error, refresh } = await useFetch<Bank>(`/api/v1/projects/${props.projectId}/hour-bank`)
const label = (m: string) => formatMonth(m, locale.value, true)
const hours = (s: number) => formatDuration(s)
const available = (m: Month) => m.includedSeconds + m.carriedSeconds
/** Share of the month's available hours used (for the bar; the text says the same). */
const pct = (m: Month) => (available(m) ? Math.min(100, Math.round(m.usedSeconds / available(m) * 100)) : m.usedSeconds ? 100 : 0)
const current = computed(() => bank.value?.months[0] ?? null)
const before = computed(() => bank.value?.months.slice(1) ?? [])
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="hour-bank-title">
    <div class="card-body gap-3">
      <h2 id="hour-bank-title" class="card-title">{{ t('hourBank.title') }}</h2>
      <LoadError v-if="error" compact @retry="refresh()" />
      <p v-else-if="!current" class="text-sm muted">{{ bank?.terms.length ? t('hourBank.notThisMonth') : t('hourBank.noTerms') }}</p>
      <template v-else>
        <p class="text-sm"><span class="font-semibold">{{ label(current.month) }}</span><span v-if="current.closed" class="badge badge-sm ml-2">{{ t('hourBank.closed') }}</span></p>
        <div>
          <progress class="progress w-full" :class="current.overSeconds ? 'progress-error' : pct(current) >= 80 ? 'progress-warning' : 'progress-primary'" :value="pct(current)" max="100" :aria-label="t('hourBank.usedOf', { used: hours(current.usedSeconds), available: hours(available(current)) })" />
          <p class="text-sm mt-1">
            <template v-if="current.overSeconds">{{ t('hourBank.over', { hours: hours(current.overSeconds) }) }}</template>
            <template v-else>{{ t('hourBank.left', { hours: hours(current.remainingSeconds) }) }}</template>
            <span class="muted"> · {{ t('hourBank.usedOf', { used: hours(current.usedSeconds), available: hours(available(current)) }) }}</span>
          </p>
        </div>
        <dl class="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-sm">
          <div><dt class="muted">{{ t('hourBank.included') }}</dt><dd class="num font-semibold">{{ hours(current.includedSeconds) }}</dd></div>
          <div><dt class="muted">{{ t('hourBank.carried') }}</dt><dd class="num font-semibold">{{ hours(current.carriedSeconds) }}</dd></div>
          <div><dt class="muted">{{ t('hourBank.used') }}</dt><dd class="num font-semibold">{{ hours(current.usedSeconds) }}</dd></div>
          <div v-if="current.fee"><dt class="muted">{{ t('hourBank.fee') }}</dt><dd class="num font-semibold">{{ money(current.fee, currency) }}<template v-if="current.overSeconds"> + {{ money(current.overAmount, currency) }}<span v-if="current.complete === false" class="badge badge-sm badge-warning ml-1">{{ t('monthClose.incomplete') }}</span></template></dd></div>
        </dl>
        <details v-if="before.length" class="text-sm">
          <summary class="cursor-pointer font-medium">{{ t('hourBank.previous') }}</summary>
          <div class="overflow-x-auto mt-2" tabindex="0" role="region" :aria-label="t('hourBank.previous')">
            <table class="table table-sm">
              <thead><tr><th>{{ t('monthClose.month') }}</th><th class="text-right">{{ t('hourBank.included') }}</th><th class="text-right">{{ t('hourBank.carried') }}</th><th class="text-right">{{ t('hourBank.used') }}</th><th class="text-right">{{ t('hourBank.expired') }}</th><th class="text-right">{{ t('hourBank.overShort') }}</th></tr></thead>
              <tbody>
                <tr v-for="m in before" :key="m.month">
                  <td class="whitespace-nowrap">{{ label(m.month) }}<span v-if="m.closed" class="sr-only"> ({{ t('hourBank.closed') }})</span></td>
                  <td class="text-right num">{{ hours(m.includedSeconds) }}</td>
                  <td class="text-right num">{{ hours(m.carriedSeconds) }}</td>
                  <td class="text-right num">{{ hours(m.usedSeconds) }}</td>
                  <td class="text-right num">{{ hours(m.expiredSeconds) }}</td>
                  <td class="text-right num">{{ hours(m.overSeconds) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
        <p class="text-meta muted">{{ t('hourBank.help') }}</p>
      </template>
    </div>
  </section>
</template>
