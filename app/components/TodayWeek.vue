<script setup lang="ts">
// «La teva setmana» on Today (v0.31.0): planned hours per day, Monday to Friday, against the workday (Unovis, drawn in the
// browser only), the warning of every day over it in words, the full list for screen readers, and last week in a line.
// Decimals with a comma. Without a schedule, how much is too much is unknown and that is said.
import type { TodayDay } from '~/utils/today'
const props = defineProps<{ week: TodayDay['week'], today: string }>()
const { t, locale } = useI18n()
const name = (d: string) => cap(new Intl.DateTimeFormat(locale.value, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)))
const known = computed(() => props.week.days.some(d => d.workdayMinutes != null))
const over = computed(() => props.week.days.filter(d => d.workdayMinutes != null && d.plannedMinutes > d.workdayMinutes))
const dayText = (d: TodayDay['week']['days'][number]) => {
  const who = d.date === props.today ? t('today.week.todayName', { day: name(d.date) }) : name(d.date)
  if (d.holiday) return t('today.week.altHoliday', { day: who, name: d.holiday })
  if (d.absent) return t('today.week.altAbsent', { day: who, h: hoursLabel(d.plannedMinutes) })
  return d.workdayMinutes != null
    ? t(d.plannedMinutes > d.workdayMinutes ? 'today.week.altOver' : 'today.week.altOf', { day: who, h: hoursLabel(d.plannedMinutes), w: hoursLabel(d.workdayMinutes) })
    : t('today.week.alt', { day: who, h: hoursLabel(d.plannedMinutes) })
}
const ready = ref(false)
const painted = useAfterPaint()
</script>

<template>
  <section class="card today-card flex flex-col" aria-labelledby="h-week">
    <h2 id="h-week" class="font-bold">{{ t('today.week.title') }}</h2>
    <span class="text-xs muted">{{ known ? t('today.week.sub') : t('today.week.subUnknown') }}</span>
    <div class="relative mt-2 h-[140px]" aria-hidden="true">
      <div v-if="!ready" class="today-chart-ph absolute inset-0" />
      <LazyTodayWeekPlot v-if="painted" :days="week.days" :today="today" class="absolute inset-0" @ready="ready = true" />
    </div>
    <p class="text-xs mt-1.5">
      <template v-if="!known">{{ t('today.week.unknown') }}</template>
      <template v-else-if="over.length"><span v-for="(d, i) in over" :key="d.date"><template v-if="i"> · </template><span aria-hidden="true">⚠</span> {{ t('today.week.overDay', { day: name(d.date), h: hoursLabel(d.plannedMinutes), w: hoursLabel(d.workdayMinutes!), x: hoursLabel(d.plannedMinutes - d.workdayMinutes!) }) }}</span></template>
      <template v-else>{{ t('today.week.noneOver') }}</template>
    </p>
    <ul class="sr-only"><li v-for="d in week.days" :key="d.date">{{ dayText(d) }}</li></ul>
    <p v-if="week.lastWeek" class="text-xs muted mt-2">{{ t('today.week.last', { tasks: week.lastWeek.tasksDone, h: hoursLabel(week.lastWeek.registeredMinutes), goals: week.lastWeek.goalsClosed }) }}</p>
  </section>
</template>
