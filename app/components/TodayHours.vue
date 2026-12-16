<script setup lang="ts">
// «Les teves hores d'avui» (v0.31.0): planned of the workday, what is free or over, what is registered and the clock
// span of pending blocks. In «Ara» when the work tree is off; in the tree's detail when it is on (v0.43.0).
import type { TodayDay } from '~/utils/today'
const props = defineProps<{ hours: TodayDay['hours'], registered: number }>()
const { t } = useI18n()
const mins = (m: number) => shortDuration(Math.max(0, Math.round(m)))
const h = computed(() => props.hours)
const fill = computed(() => (h.value.workdayMinutes ? Math.min(100, h.value.plannedMinutes / h.value.workdayMinutes * 100) : 0))
const over = computed(() => h.value.workdayMinutes != null && h.value.plannedMinutes > h.value.workdayMinutes)
</script>

<template>
  <div class="rounded-[10px] bg-base-100 px-3 py-2.5 grid gap-1.5" role="group" :aria-label="t('today.hours.label')">
    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 text-sm">
      <div class="meter-track" :class="{ unknown: h.workdayMinutes == null }" aria-hidden="true">
        <div v-if="h.workdayMinutes" class="meter-fill" :class="{ over }" :style="{ width: `${fill}%` }" />
      </div>
      <span class="font-bold num">{{ h.workdayMinutes != null ? t('today.hours.plannedOf', { p: mins(h.plannedMinutes), w: mins(h.workdayMinutes) }) : t('today.hours.planned', { p: mins(h.plannedMinutes) }) }}</span>
    </div>
    <p v-if="h.workdayMinutes == null" class="text-xs">{{ t('today.hours.unknown') }} <NuxtLink :to="{ path: '/settings', query: { tab: 'time' } }" class="link">{{ t('today.hours.setIt') }}</NuxtLink></p>
    <p v-else-if="!over" class="text-xs">{{ t('today.hours.free', { d: mins(h.workdayMinutes - h.plannedMinutes) }) }}</p>
    <p v-else class="text-xs font-semibold"><span aria-hidden="true">⚠</span> {{ t('today.hours.over', { d: mins(h.plannedMinutes - h.workdayMinutes) }) }}</p>
    <p class="text-xs">{{ t('today.hours.registered') }} <strong class="num">{{ mins(registered) }}</strong> · {{ t('today.hours.pending') }} <strong class="num">{{ mins(h.pendingSpanMinutes) }}</strong> {{ t('today.hours.ofSpan') }}</p>
  </div>
</template>
