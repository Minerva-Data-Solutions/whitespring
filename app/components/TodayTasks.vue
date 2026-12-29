<script setup lang="ts">
// «Tasques d'avui» (v0.31.0): my open tasks for today in the server's order (overdue → due today → by block time →
// no block; then priority), apart from the one «Ara» already names. Each row: complete, status, priority, its block
// today, and «Schedule» (no block) or «Reschedule» (its block passed). Every change goes to the API and reads again.
// The keyboard (keyboard-first OR-7, `useTaskList`): an active row (↑↓/J/K, one Tab stop), a selection (X, Maj+↑↓, ⌘A,
// Esc) and the task letters on them; Enter opens the sheet. Their own scope: the timeline's arrows are its blocks'.
// What the letters (⌘K, the sheet) change goes up as `updated` (the page merges it and reads Today again).
import type { TaskRef } from '~/composables/useTaskKeys'
import type { TodayDay, TodayTask, TodayUpcoming } from '~/utils/today'
const props = defineProps<{ day: TodayDay }>()
const emit = defineEmits<{ changed: [message: string], move: [blockId: string], updated: [tasks: readonly TaskRef[]] }>()
const { t } = useI18n()
const tz = useTz()
const toasts = useToasts()
const timer = useTimer()
const { plan } = usePlanTask()
const { sheetLink } = useTaskSheet()
const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)
// Closed here a moment ago: out of the list at once, without waiting for Today to be read again.
const closed = ref<string | null>(null)
watch(() => props.day, () => { closed.value = null })
const list = computed(() => props.day.tasks.filter(x => x.id !== props.day.now.taskId && x.id !== closed.value))
const asking = ref<string | null>(null)
/** Being completed: its box is ticked while the server is told. */
const ticked = ref<string | null>(null)

async function setStatus(task: TodayTask, status: string) {
  if (asking.value) return
  asking.value = task.id
  ticked.value = status === 'done' ? task.id : null
  let ok = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}` as string, { method: 'PATCH', body: { version: task.version, status } })
    ok = true
    if (status === 'done' || status === 'cancelled') closed.value = task.id
  }
  catch (e) { toasts.error(e); ticked.value = null }
  finally { asking.value = null }
  if (ok) {
    emit('changed', status === 'done' ? t('today.tasks.doneSaid', { title: task.title }) : t('today.tasks.statusSaid', { title: task.title, status: t(`tasks.status.${status}`) }))
    await timer.afterStatusChange(task.id, status)
  }
  else emit('changed', '')
}
const when = (x: TodayTask) => (x.blockStartsAt ? (x.blockPast ? t('today.tasks.blockPast', { at: time(x.blockStartsAt) }) : t('today.tasks.blockAt', { at: time(x.blockStartsAt) })) : props.day.toSchedule.includes(x.id) ? t('today.tasks.noBlock') : t('today.tasks.blockLater'))
const schedule = (x: TodayTask) => plan({ taskId: x.id, title: x.title, date: props.day.today })

const me = useMe()
const router = useRouter()
const box = ref<HTMLElement>()
const tl = useTaskList({
  items: list, container: box,
  // Today's tasks are mine: undoing «assign to someone» gives it back to me.
  toRef: x => ({ id: x.id, version: x.version, title: x.title, status: x.status, priority: x.priority, dueDate: x.dueDate, assigneeId: me.value?.id }),
  open: x => router.push(sheetLink(x.id)),
  merge: tasks => emit('updated', tasks),
  reload: () => emit('changed', ''),
})
const rows = tl.rows

// The coming days (visual-redesign 02): my tasks due tomorrow to 14 days ahead, a group per day, in their own zone.
const ahead = computed(() => {
  const by = new Map<string, TodayUpcoming[]>()
  for (const x of props.day.upcoming ?? []) if (x.dueDate) by.set(x.dueDate, [...(by.get(x.dueDate) ?? []), x])
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({ date, items }))
})
</script>

<template>
  <section class="card today-card flex flex-col" aria-labelledby="h-tasks">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="h-tasks" tabindex="-1" class="font-bold outline-none focus-visible:outline-2">{{ t('today.tasks.title') }}
        <span class="num font-normal text-sm">· {{ day.now.taskId && day.tasks.some(x => x.id === day.now.taskId) ? t('today.tasks.countBesides', { n: list.length }, list.length) : t('today.tasks.count', { n: list.length }, list.length) }}</span>
      </h2>
      <NuxtLink :to="{ path: '/tasks', query: { mine: '1', view: 'board' } }" class="link text-xs">{{ t('today.tasks.all') }}</NuxtLink>
    </div>
    <p v-if="!list.length" class="text-sm muted mt-2">{{ t('today.tasks.none') }}</p>
    <div v-else ref="box" class="mt-1" v-on="rows.containerEvents" @focusin="tl.onFocusin">
      <TaskSelectionBar :count="tl.count.value" :busy="tl.keys.busy.value" class="py-2 border-b border-[var(--line)]" @run="tl.runOnSelection" @clear="tl.clearSelection" />
      <!-- An APG grid with row focus (useActiveRow): the list is one Tab stop, each task a row, its parts its cells. -->
      <TransitionGroup tag="div" name="fold" class="today-items" v-bind="rows.gridProps.value" :aria-label="t('today.tasks.title')" @before-leave="foldRow">
        <div v-for="x in list" :key="x.id" :data-task="x.id" role="row" v-bind="rows.rowProps(x)">
          <span role="gridcell"><button type="button" role="checkbox" :aria-checked="ticked === x.id" class="today-check" :disabled="asking === x.id" :aria-label="t('today.tasks.complete', { title: x.title })" @click="setStatus(x, 'done')"><span /></button></span>
          <div role="gridcell" class="min-w-0">
            <span v-if="rows.isSelected(x.id)" class="row-check" aria-hidden="true"><AppIcon name="check" :size="14" /></span>
            <NuxtLink :to="sheetLink(x.id)" class="font-semibold link link-hover break-words">{{ x.title }}</NuxtLink>
            <p class="text-xs muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span v-if="x.due === 'overdue'" class="badge badge-sm badge-error gap-1"><span aria-hidden="true">⚠</span>{{ t('today.dueTag.overdue') }}</span>
              <span v-else-if="x.due === 'today'" class="badge badge-sm badge-warning">{{ t('today.dueTag.today') }}</span>
              <NuxtLink :to="`/projects/${x.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ x.projectName }}</NuxtLink><span aria-hidden="true">·</span>
              <span :class="{ 'font-semibold text-base-content': x.blockPast }">{{ when(x) }}</span><span aria-hidden="true">·</span>
              <span class="font-semibold text-base-content">{{ t('today.priority', { p: t(`tasks.priorities.${x.priority}`) }) }}</span>
            </p>
          </div>
          <div role="gridcell" class="flex items-center gap-1 justify-end flex-wrap">
            <button v-if="x.blockPast && x.blockId" type="button" class="btn btn-sm" :aria-label="t('today.tasks.rescheduleOf', { title: x.title })" @click="emit('move', x.blockId)">{{ t('today.tasks.reschedule') }}</button>
            <button v-else-if="!x.blockId && day.toSchedule.includes(x.id)" type="button" class="btn btn-sm" :aria-label="t('today.tasks.scheduleOf', { title: x.title })" @click="schedule(x)">{{ t('today.tasks.schedule') }}</button>
            <StatusSelect :status="x.status" :label="x.title" :change="s => setStatus(x, s)" />
          </div>
        </div>
      </TransitionGroup>
    </div>
    <TodayAhead :days="ahead" :today="day.today" noun="tasks" :all-to="{ path: '/tasks', query: { mine: '1' } }" :unloaded="Math.max(0, day.summary.upcomingTotal - day.upcoming.length)">
      <template #item="{ item: x }">
        <div class="py-1.5 border-b border-[var(--line)]">
          <NuxtLink :to="sheetLink(x.id)" class="inline-block min-h-6 font-semibold link link-hover break-words">{{ x.title }}</NuxtLink>
          <p class="text-xs muted flex flex-wrap items-center gap-x-1.5">
            <span v-if="x.status !== 'pending'" class="font-semibold text-base-content">{{ t(`tasks.status.${x.status}`) }}</span>
            <NuxtLink :to="`/projects/${x.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ x.projectName }}</NuxtLink>
          </p>
        </div>
      </template>
    </TodayAhead>
  </section>
</template>
