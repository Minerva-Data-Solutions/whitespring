<script setup lang="ts">
// Today: what is happening now, what comes next, what needs a decision, then the day's blocks, due dates and
// blocked work. Everything comes from the API (today, assist/next-task, proposals, requests); nothing is computed here
// beyond formatting.
interface NextItem { id: string, title: string, projectId: string, projectName: string, dueDate: string | null, reasons: string[] }
interface NextTask { task: NextItem | null, alternatives: NextItem[] }
const { t, locale } = useI18n()
useHead({ title: t('today.title') })
const tz = useTz()
const { data, refresh } = await useFetch('/api/v1/today')
const { data: next, refresh: refreshNext } = await useFetch<NextTask>('/api/v1/assist/next-task', { default: () => ({ task: null, alternatives: [] }) })
const { data: proposals } = await useFetch<{ id: string, title: string, proposedByName: string, projectName: string | null }[]>('/api/v1/proposals', { query: { mine: 'to_approve' }, default: () => [] })
const { data: requests } = await useFetch<{ id: string, title: string, projectName: string, createdByName: string }[]>('/api/v1/requests', { query: { status: 'new', limit: 5 }, default: () => [] })
const timer = useTimer()
const { plan } = usePlanTask()
watch(() => timer.state.value?.current?.id, () => { refresh(); refreshNext() })
const time = (iso: string | Date) => hhmm(toZoned(iso, tz.value).minutes)

const heading = computed(() => (data.value?.today
  ? new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${data.value.today}T00:00:00Z`))
  : ''))
const title = computed(() => heading.value.charAt(0).toUpperCase() + heading.value.slice(1))
const plannedMinutes = computed(() => (data.value?.blocks ?? []).reduce((a, b) => a + (new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000, 0))

// "Now": the running timer, else the block planned right now, else the suggested next task.
const nowMs = ref(Date.now())
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => { tick = setInterval(() => (nowMs.value = Date.now()), 30_000) })
onBeforeUnmount(() => clearInterval(tick))
const running = computed(() => timer.state.value?.current ?? null)
const blockNow = computed(() => (data.value?.blocks ?? []).find(b => new Date(b.startsAt).getTime() <= nowMs.value && new Date(b.endsAt).getTime() > nowMs.value) ?? null)
const progress = computed(() => {
  const b = blockNow.value
  if (!b) return null
  const s = new Date(b.startsAt).getTime(), e = new Date(b.endsAt).getTime()
  return Math.min(100, Math.max(0, Math.round((nowMs.value - s) / (e - s) * 100)))
})
const reason = (r: string) => t(`today.reason.${r}`)
const decisions = computed(() => proposals.value.length + requests.value.length)
// "After": the suggestions not already shown as "now".
const nowTaskId = computed(() => running.value?.taskId ?? blockNow.value?.taskId ?? next.value?.task?.id ?? null)
const after = computed(() => [next.value?.task, ...(next.value?.alternatives ?? [])].filter((x): x is NextItem => !!x && x.id !== nowTaskId.value).slice(0, 4))
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex flex-wrap items-end gap-3">
      <div class="mr-auto">
        <h1 class="text-3xl sm:text-4xl font-extrabold">{{ title }}</h1>
        <p class="opacity-80 mt-1">{{ t('today.summary', { planned: formatDuration(plannedMinutes * 60), due: data?.due.length ?? 0 }) }}</p>
      </div>
      <button type="button" class="btn gap-2" aria-keyshortcuts="l" @click="plan({ date: data?.today })"><AppIcon name="week" :size="16" />{{ t('planning.newBlock') }}<kbd class="kbd kbd-xs">L</kbd></button>
    </div>

    <!-- Now -->
    <section class="card bg-[var(--tone-sky)] border border-base-300 shadow-[6px_6px_0_var(--shadow-ink)]" aria-labelledby="h-now">
      <div class="card-body p-5 sm:p-6 gap-3">
        <div class="flex flex-wrap items-start gap-4">
          <div class="min-w-0 mr-auto">
            <p class="text-sm font-bold">
              <template v-if="running">{{ t('today.nowRunning') }}</template>
              <template v-else-if="blockNow">{{ t('today.nowPlanned', { until: time(blockNow.endsAt) }) }}</template>
              <template v-else>{{ t('today.nowSuggested') }}</template>
            </p>
            <h2 id="h-now" class="text-2xl sm:text-3xl font-extrabold tracking-tight break-words">
              {{ running?.taskTitle ?? blockNow?.taskTitle ?? next?.task?.title ?? t('today.nothingNow') }}
            </h2>
            <div class="flex flex-wrap gap-2 mt-2">
              <span v-if="running?.projectName ?? blockNow?.projectName ?? next?.task?.projectName" class="badge">{{ running?.projectName ?? blockNow?.projectName ?? next?.task?.projectName }}</span>
              <template v-if="!running && !blockNow && next?.task">
                <span v-for="r in next.task.reasons" :key="r" class="badge" :class="r === 'overdue' ? 'badge-error' : 'badge-ghost'">{{ reason(r) }}</span>
              </template>
            </div>
          </div>
          <div v-if="running" class="text-right">
            <div class="num text-4xl sm:text-5xl font-extrabold tracking-tight">{{ formatClock(timer.elapsed.value) }}</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <div v-if="progress !== null" class="flex-1 min-w-40 h-4 border-2 border-base-300 rounded-sm bg-base-100 overflow-hidden" role="progressbar" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100" :aria-label="t('today.blockProgress')">
            <div class="h-full bg-base-content" :style="{ width: `${progress}%` }" />
          </div>
          <div class="flex gap-2 ml-auto">
            <button v-if="running" type="button" class="btn gap-2" @click="timer.stop()"><AppIcon name="pause" :size="16" />{{ t('timer.pause') }}</button>
            <button v-else-if="nowTaskId && (blockNow?.projectId || next?.task)" type="button" class="btn btn-primary gap-2" aria-keyshortcuts="t" @click="timer.start(nowTaskId)"><AppIcon name="play" :size="16" />{{ t('today.start') }}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="grid gap-5 grid-cols-1 lg:grid-cols-3 [&>*]:min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-blocks">
        <div class="card-body p-4">
          <h2 id="h-blocks" class="card-title text-base">{{ t('today.blocks') }}</h2>
          <p v-if="!data?.blocks.length" class="opacity-80 text-sm">{{ t('today.noBlocks') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="b in data.blocks" :key="b.id" class="py-2 flex items-center gap-3 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <span class="num text-sm font-bold w-24 shrink-0">{{ time(b.startsAt) }}–{{ time(b.endsAt) }}</span>
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium" :class="{ 'italic opacity-80': !b.taskTitle }">{{ b.taskTitle ?? $t('common.hidden') }}</div>
                <NuxtLink v-if="b.projectId" :to="`/projects/${b.projectId}`" class="text-xs opacity-80 link link-hover">{{ b.projectName }}</NuxtLink>
              </div>
              <StartButton v-if="b.projectId && b.taskId" :task-id="b.taskId" :label="b.taskTitle ?? undefined" />
            </li>
          </ul>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-next">
        <div class="card-body p-4">
          <h2 id="h-next" class="card-title text-base">{{ t('today.next') }}</h2>
          <p v-if="!after.length" class="opacity-80 text-sm">{{ t('today.noNext') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="task in after" :key="task.id" class="py-2 flex items-center gap-2 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <div class="min-w-0 flex-1">
                <div class="truncate font-bold">{{ task.title }}</div>
                <div class="text-xs opacity-80 truncate">{{ task.projectName }}<template v-if="task.reasons.length"> · {{ task.reasons.map(reason).join(', ') }}</template></div>
              </div>
              <StartButton :task-id="task.id" :label="task.title" />
            </li>
          </ul>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-decide">
        <div class="card-body p-4">
          <h2 id="h-decide" class="card-title text-base">{{ t('today.decide') }} <span v-if="decisions" class="badge badge-error badge-sm num">{{ decisions }}</span></h2>
          <p v-if="!decisions" class="opacity-80 text-sm">{{ t('today.noDecide') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="p in proposals" :key="p.id" class="py-2 flex items-center gap-2 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <span class="badge badge-sm bg-base-content text-base-100 border-base-content">{{ t('today.proposal') }}</span>
              <NuxtLink :to="`/proposals/${p.id}`" class="min-w-0 flex-1 link link-hover"><span class="block truncate font-bold">{{ p.title }}</span><span class="block truncate text-xs opacity-80">{{ p.proposedByName }}<template v-if="p.projectName"> · {{ p.projectName }}</template></span></NuxtLink>
            </li>
            <li v-for="r in requests" :key="r.id" class="py-2 flex items-center gap-2 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <span class="badge badge-sm badge-info">{{ t('today.request') }}</span>
              <NuxtLink :to="`/requests/${r.id}`" class="min-w-0 flex-1 link link-hover"><span class="block truncate font-bold">{{ r.title }}</span><span class="block truncate text-xs opacity-80">{{ r.createdByName }} · {{ r.projectName }}</span></NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </div>

    <div class="grid gap-5 grid-cols-1 lg:grid-cols-2 [&>*]:min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-due">
        <div class="card-body p-4">
          <h2 id="h-due" class="card-title text-base">{{ t('today.due') }}</h2>
          <p v-if="!data?.due.length" class="opacity-80 text-sm">{{ t('today.noDue') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="task in data.due" :key="task.id" class="py-2 flex items-center gap-2 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <StartButton :task-id="task.id" :label="task.title" />
              <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
              <div class="min-w-0 flex-1">
                <div class="truncate">{{ task.title }}</div>
                <NuxtLink :to="`/projects/${task.projectId}`" class="text-xs opacity-80 link link-hover">{{ task.projectName }}</NuxtLink>
              </div>
              <span class="text-sm num font-bold">{{ task.dueDate }}</span>
              <TaskStatusBadge :status="task.status" />
            </li>
          </ul>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-blocked">
        <div class="card-body p-4">
          <h2 id="h-blocked" class="card-title text-base">{{ t('today.blocked') }}</h2>
          <p v-if="!data?.blocked.length" class="opacity-80 text-sm">{{ t('today.noBlocked') }}</p>
          <ul v-else class="flex flex-col">
            <li v-for="task in data.blocked" :key="task.id" class="py-2 border-t-2 border-dashed border-base-content/15 first:border-t-0">
              <div class="truncate">{{ task.title }}</div>
              <NuxtLink :to="`/projects/${task.projectId}`" class="text-xs opacity-80 link link-hover">{{ task.projectName }}</NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>
