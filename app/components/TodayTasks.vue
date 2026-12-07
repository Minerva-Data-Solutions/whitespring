<script setup lang="ts">
// «Tasques d'avui» (v0.31.0): my open tasks for today in the server's order (overdue → due today → by block time →
// no block; then priority), apart from the one «Ara» already names. Each row: complete, status, priority, its block
// today, and «Schedule» (no block) or «Reschedule» (its block passed). Every change goes to the API and reads again.
import type { TodayDay, TodayTask } from '~/utils/today'
const props = defineProps<{ day: TodayDay }>()
const emit = defineEmits<{ changed: [message: string], move: [blockId: string] }>()
const { t } = useI18n()
const tz = useTz()
const toasts = useToasts()
const timer = useTimer()
const { plan } = usePlanTask()
const { sheetLink } = useTaskSheet()
const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)
const list = computed(() => props.day.tasks.filter(x => x.id !== props.day.now.taskId))
const asking = ref<string | null>(null)

async function setStatus(task: TodayTask, status: string) {
  if (asking.value) return
  asking.value = task.id
  let ok = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}` as string, { method: 'PATCH', body: { version: task.version, status } })
    ok = true
  }
  catch (e) { toasts.error(e) }
  finally { asking.value = null }
  if (ok) {
    emit('changed', status === 'done' ? t('today.tasks.doneSaid', { title: task.title }) : t('today.tasks.statusSaid', { title: task.title, status: t(`tasks.status.${status}`) }))
    await timer.afterStatusChange(task.id, status)
  }
  else emit('changed', '')
}
const when = (x: TodayTask) => (x.blockStartsAt ? (x.blockPast ? t('today.tasks.blockPast', { at: time(x.blockStartsAt) }) : t('today.tasks.blockAt', { at: time(x.blockStartsAt) })) : props.day.toSchedule.includes(x.id) ? t('today.tasks.noBlock') : t('today.tasks.blockLater'))
const schedule = (x: TodayTask) => plan({ taskId: x.id, title: x.title, date: props.day.today })
</script>

<template>
  <section class="card today-card flex flex-col" aria-labelledby="h-tasks">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="h-tasks" tabindex="-1" class="font-bold outline-none focus-visible:outline-2">{{ t('today.tasks.title') }}
        <span class="num font-normal text-sm">· {{ day.now.taskId && day.tasks.some(x => x.id === day.now.taskId) ? t('today.tasks.countBesides', { n: list.length }, list.length) : t('today.tasks.count', { n: list.length }, list.length) }}</span>
      </h2>
      <NuxtLink :to="{ path: '/tasks', query: { mine: '1' } }" class="link text-xs">{{ t('today.tasks.all') }}</NuxtLink>
    </div>
    <p v-if="!list.length" class="text-sm muted mt-2">{{ t('today.tasks.none') }}</p>
    <ul v-else class="today-items mt-1">
      <li v-for="x in list" :key="x.id" :data-task="x.id">
        <button type="button" role="checkbox" aria-checked="false" class="today-check" :disabled="asking === x.id" :aria-label="t('today.tasks.complete', { title: x.title })" @click="setStatus(x, 'done')"><span /></button>
        <div class="min-w-0">
          <NuxtLink :to="sheetLink(x.id)" class="font-semibold link link-hover break-words">{{ x.title }}</NuxtLink>
          <p class="text-xs muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span v-if="x.due === 'overdue'" class="badge badge-sm badge-error gap-1"><span aria-hidden="true">⚠</span>{{ t('today.dueTag.overdue') }}</span>
            <span v-else-if="x.due === 'today'" class="badge badge-sm badge-warning">{{ t('today.dueTag.today') }}</span>
            <span>{{ x.projectName }}</span><span aria-hidden="true">·</span>
            <span :class="{ 'font-semibold text-base-content': x.blockPast }">{{ when(x) }}</span><span aria-hidden="true">·</span>
            <span class="font-semibold text-base-content">{{ t('today.priority', { p: t(`tasks.priorities.${x.priority}`) }) }}</span>
          </p>
        </div>
        <div class="flex items-center gap-1 justify-end flex-wrap">
          <button v-if="x.blockPast && x.blockId" type="button" class="btn btn-sm" :aria-label="t('today.tasks.rescheduleOf', { title: x.title })" @click="emit('move', x.blockId)">{{ t('today.tasks.reschedule') }}</button>
          <button v-else-if="!x.blockId && day.toSchedule.includes(x.id)" type="button" class="btn btn-sm" :aria-label="t('today.tasks.scheduleOf', { title: x.title })" @click="schedule(x)">{{ t('today.tasks.schedule') }}</button>
          <StatusSelect :status="x.status" :label="x.title" :change="s => setStatus(x, s)" />
        </div>
      </li>
    </ul>
  </section>
</template>
