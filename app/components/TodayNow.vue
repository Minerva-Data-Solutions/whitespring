<script setup lang="ts">
// «Ara» on Today (v0.31.0): what the server says is now (`now.kind`: running → block → busy → suggest → empty), the
// actions that fit it, the next commitment, and my hours with their own meaning each (planned of the workday, what is
// registered, the clock span of pending blocks). The clock and the timer are drawn from the server's time.
import type { TodayDay, TodayTask } from '~/utils/today'
const props = defineProps<{ day: TodayDay, nowMs: number }>()
const emit = defineEmits<{ changed: [], switchTask: [] }>()
const { t } = useI18n()
const tz = useTz()
const toasts = useToasts()
const timer = useTimer()
const { plan } = usePlanTask()
const { sheetLink } = useTaskSheet()
const time = (iso: string | number) => hhmm(toZoned(new Date(iso), tz.value).minutes)
const mins = (m: number) => shortDuration(Math.max(0, Math.round(m)))

const now = computed(() => props.day.now)
const running = computed(() => props.day.timer.current)
const block = computed(() => (now.value.blockId ? props.day.timeline.blocks.find(b => b.id === now.value.blockId) ?? null : null))
const task = computed<TodayTask | null>(() => props.day.tasks.find(x => x.id === now.value.taskId) ?? null)
// The title and project: the timer's, else the block's, else the task's.
const title = computed(() => (now.value.kind === 'running' ? running.value?.taskTitle : null) ?? block.value?.taskTitle ?? task.value?.title ?? null)
const project = computed(() => (now.value.kind === 'running' && running.value?.projectId ? { id: running.value.projectId, name: running.value.projectName } : block.value?.projectId ? { id: block.value.projectId, name: block.value.projectName } : task.value ? { id: task.value.projectId, name: task.value.projectName } : null))
const hasPendingBlock = computed(() => !!task.value?.blockId && !task.value.blockPast)

const pill = computed(() => {
  const n = now.value
  if (n.kind === 'running') return null // the running clock is drawn apart
  if (n.kind === 'block' && block.value) return t('today.now.blockNoTimer', { from: time(block.value.startsAt), to: time(block.value.endsAt) })
  if (n.kind === 'busy' && n.busyUntil) return t('today.now.busyUntil', { until: time(n.busyUntil) })
  if (n.kind === 'suggest') return props.day.next ? t('today.now.freeUntil', { free: mins((ms(props.day.next.startsAt) - props.nowMs) / 60_000), at: time(props.day.next.startsAt) }) : t('today.now.nothingLater')
  return null
})
const why = computed(() => {
  if (now.value.kind !== 'suggest' || !task.value) return ''
  return [task.value.due === 'overdue' ? t('today.dueTag.overdue') : task.value.due === 'today' ? t('today.dueTag.today') : '', hasPendingBlock.value ? '' : t('today.now.noBlock')].filter(Boolean).join(', ').toLowerCase()
})

const busyAct = ref(false)
async function act(fn: () => Promise<unknown>) {
  if (busyAct.value) return
  busyAct.value = true
  try { await fn() }
  finally { busyAct.value = false; emit('changed') }
}
const start = () => now.value.taskId && act(() => timer.start(now.value.taskId!))
const stop = () => act(() => timer.stop())
// «Complete and stop»: the task is marked done (with its version) and the timer stops; refused → nothing stops.
async function complete() {
  const tk = task.value
  if (!tk) return
  await act(async () => {
    try { await $fetch(`/api/v1/tasks/${tk.id}` as string, { method: 'PATCH', body: { version: tk.version, status: 'done' } }) }
    catch (e) { toasts.error(e); return }
    await timer.stop()
  })
}
const schedule = () => task.value && plan({ taskId: task.value.id, title: task.value.title, date: props.day.today })

const next = computed(() => {
  const n = props.day.next
  if (!n) return null
  const b = n.blockId ? props.day.timeline.blocks.find(x => x.id === n.blockId) : null
  return { in: mins((ms(n.startsAt) - props.nowMs) / 60_000), range: `${time(n.startsAt)}–${time(n.endsAt)}`, label: n.kind === 'busy' ? t('today.now.busyLabel') : t('today.now.blockLabel', { title: b?.taskTitle ?? t('common.hidden') }) }
})

// Hours: what the server counted at `serverNow`, plus the minutes the open timer has run since.
const h = computed(() => props.day.hours)
const registered = computed(() => h.value.registeredMinutes + (running.value ? Math.max(0, Math.floor((props.nowMs - ms(props.day.serverNow)) / 60_000)) : 0))
const fill = computed(() => (h.value.workdayMinutes ? Math.min(100, h.value.plannedMinutes / h.value.workdayMinutes * 100) : 0))
const over = computed(() => h.value.workdayMinutes != null && h.value.plannedMinutes > h.value.workdayMinutes)
// L'arbre de la feina (v0.42.0), unless I hid it in my preferences.
const me = useMe()
const tree = computed(() => (me.value?.showWorkTree === false ? null : props.day.tree ?? null))
</script>

<template>
  <section id="today-now" class="card today-now flex flex-col gap-3 p-4" :class="{ running: now.kind === 'running' }" aria-labelledby="h-now">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="h-now" tabindex="-1" class="font-bold outline-none focus-visible:outline-2">{{ t('today.now.title') }}</h2>
      <span v-if="now.kind === 'running' && running" class="pill bg-base-100 num" data-running>
        <span aria-hidden="true">●</span> {{ t('today.now.running') }} <span class="font-bold">{{ formatClock(timer.elapsed.value) }}</span>
      </span>
      <span v-else-if="pill" class="pill bg-base-100 num">{{ pill }}</span>
    </div>

    <div v-if="title || now.kind !== 'empty'">
      <p v-if="now.kind === 'busy' && title" class="text-sm"><strong>{{ t('today.now.busyLead') }}</strong> {{ t('today.now.busyAfter', { at: now.busyUntil ? time(now.busyUntil) : '' }) }}</p>
      <p v-else-if="now.kind === 'suggest' && title" class="text-sm"><strong>{{ t('today.now.suggested') }}</strong><template v-if="why"> · {{ why }}</template></p>
      <p class="text-lg sm:text-xl font-bold leading-tight break-words">
        <NuxtLink v-if="now.taskId && title" :to="sheetLink(now.taskId)" class="link link-hover decoration-2">{{ title }}</NuxtLink>
        <template v-else>{{ title ?? t('today.now.nothing') }}</template>
      </p>
      <p v-if="project || task" class="text-sm flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
        <NuxtLink v-if="project?.id" :to="`/projects/${project.id}`" class="link link-hover">{{ project.name }}</NuxtLink>
        <TaskStatusBadge v-if="task" :status="task.status" />
        <span v-if="task" class="font-semibold">{{ t('today.priority', { p: t(`tasks.priorities.${task.priority}`) }) }}</span>
      </p>
    </div>
    <p v-else class="text-lg font-bold">{{ t('today.now.nothing') }}</p>

    <div class="flex flex-wrap gap-2">
      <template v-if="now.kind === 'running'">
        <button type="button" class="btn btn-primary btn-sm sm:btn-md" :disabled="busyAct" data-act="stop" @click="stop"><AppIcon name="pause" :size="16" />{{ t('today.now.stop') }}</button>
        <button type="button" class="btn btn-sm sm:btn-md" @click="emit('switchTask')">{{ t('today.now.switch') }}</button>
        <button v-if="task" type="button" class="btn btn-ghost btn-sm sm:btn-md underline" :disabled="busyAct" @click="complete">{{ t('today.now.completeStop') }}</button>
      </template>
      <template v-else-if="now.taskId">
        <button type="button" class="btn btn-sm sm:btn-md" :class="now.kind === 'busy' ? '' : 'btn-primary'" :disabled="busyAct" data-act="start" aria-keyshortcuts="t" @click="start"><AppIcon name="play" :size="16" />{{ now.kind === 'busy' ? t('today.now.startAnyway') : t('today.start') }}</button>
        <button v-if="task && !hasPendingBlock" type="button" class="btn btn-sm sm:btn-md" @click="schedule">{{ t('today.now.schedule') }}</button>
        <button type="button" class="btn btn-ghost btn-sm sm:btn-md underline" @click="emit('switchTask')">{{ now.kind === 'block' ? t('today.now.otherTask') : t('today.now.other') }}</button>
      </template>
    </div>

    <div v-if="next" class="border-t-[1.5px] border-dashed border-base-content pt-2.5 grid gap-0.5">
      <span class="text-sm"><strong>{{ t('today.now.after') }}</strong> · {{ t('today.now.inTime', { d: next.in }) }}</span>
      <span><strong class="num text-base">{{ next.range }}</strong> {{ next.label }}</span>
    </div>

    <LazyTodayTree v-if="tree" class="flex-1" :tree="tree" :now-ms="nowMs" :server-now="day.serverNow" />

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
  </section>
</template>
