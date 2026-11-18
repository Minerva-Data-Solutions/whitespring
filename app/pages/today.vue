<script setup lang="ts">
// Today: what is happening now, my quick list, what comes next, what needs a decision, then the day's blocks, due
// dates and blocked work. Everything comes from the API (today, assist/next-task, proposals, requests); nothing is computed here
// beyond formatting.
interface NextItem { id: string, title: string, projectId: string, projectName: string, dueDate: string | null, reasons: string[] }
interface NextTask { task: NextItem | null, alternatives: NextItem[] }
const { t, locale } = useI18n()
const { sheetLink } = useTaskSheet()
useHead({ title: t('today.title') })
const tz = useTz()
const { data, refresh, error } = await useFetch('/api/v1/today')
const { data: people } = await useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const { data: next, refresh: refreshNext, error: nextError } = await useFetch<NextTask>('/api/v1/assist/next-task', { default: () => ({ task: null, alternatives: [] }) })
const { data: proposals, refresh: refreshProposals, error: proposalsError } = await useFetch<{ id: string, title: string, proposedByName: string, projectName: string | null }[]>('/api/v1/proposals', { query: { mine: 'to_approve' }, default: () => [] })
const { data: requests, refresh: refreshRequests, error: requestsError } = await useFetch<{ id: string, title: string, projectName: string, createdByName: string }[]>('/api/v1/requests', { query: { status: 'new', limit: 5 }, default: () => [] })
const timer = useTimer()
const { plan } = usePlanTask()
watch(() => timer.state.value?.current?.id, () => { refresh(); refreshNext() })
const time = (iso: string | Date) => hhmm(toZoned(iso, tz.value).minutes)

const title = computed(() => (data.value?.today ? formatLongDay(data.value.today, locale.value) : t('today.title')))
const plannedMinutes = computed(() => (data.value?.blocks ?? []).reduce((a, b) => a + (new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000, 0))

// "Now": the running timer, else the block planned right now, else the suggested next task.
const nowMs = ref(Date.now())
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => { tick = setInterval(() => (nowMs.value = Date.now()), 30_000) })
onBeforeUnmount(() => clearInterval(tick))
const running = computed(() => timer.state.value?.current ?? null)
const blockNow = computed(() => (data.value?.blocks ?? []).find(b => new Date(b.startsAt).getTime() <= nowMs.value && new Date(b.endsAt).getTime() > nowMs.value) ?? null)
// The block whose progress the card may show: the one planned now, unless the timer runs on a different task.
const blockOfNow = computed(() => (blockNow.value && (!running.value || running.value.taskId === blockNow.value.taskId) ? blockNow.value : null))
const progress = computed(() => {
  const b = blockOfNow.value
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
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="title" :subtitle="t('today.summary', { planned: formatDuration(plannedMinutes * 60), due: data?.due.length ?? 0 })">
      <template #actions><button type="button" class="btn btn-sm gap-2" aria-keyshortcuts="l" @click="plan({ date: data?.today })"><AppIcon name="week" :size="16" />{{ t('planning.newBlock') }}<kbd class="kbd kbd-xs">L</kbd></button></template>
    </PageHeader>

    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh(); refreshNext()" /></div>

    <!-- Now: what is running, else the block planned for this moment, else the suggested task. The clock and Pause
         live in the top bar on every page, so this card does not repeat them: it says what and until when. -->
    <section v-if="!error" class="card raised bg-[var(--tone-now)]" aria-labelledby="h-now">
      <div class="card-body gap-4">
        <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div class="min-w-0 flex-1 basis-72">
            <p class="text-sm font-semibold">
              <template v-if="running">{{ t('today.nowRunningSince', { since: time(running.startedAt) }) }}</template>
              <template v-else-if="blockNow">{{ t('today.nowPlanned', { until: time(blockNow.endsAt) }) }}</template>
              <template v-else>{{ t('today.nowSuggested') }}</template>
            </p>
            <h2 id="h-now" class="text-2xl sm:text-3xl font-extrabold tracking-tight break-words mt-0.5">
              {{ running?.taskTitle ?? blockNow?.taskTitle ?? next?.task?.title ?? t('today.nothingNow') }}
            </h2>
            <div class="flex flex-wrap gap-2 mt-2.5">
              <span v-if="running?.projectName ?? blockNow?.projectName ?? next?.task?.projectName" class="badge">{{ running?.projectName ?? blockNow?.projectName ?? next?.task?.projectName }}</span>
              <template v-if="!running && !blockNow && next?.task">
                <span v-for="r in next.task.reasons" :key="r" class="badge" :class="r === 'overdue' ? 'badge-error' : 'badge-ghost'">{{ reason(r) }}</span>
              </template>
            </div>
          </div>
          <button v-if="!running && nowTaskId && (blockNow?.projectId || next?.task)" type="button" class="btn btn-primary gap-2 self-center" aria-keyshortcuts="t" @click="timer.start(nowTaskId)"><AppIcon name="play" :size="16" />{{ t('today.start') }}</button>
        </div>
        <!-- The bar is the planned block's time, shown only when it is the block of what the card names. -->
        <div v-if="blockOfNow && progress !== null" class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span class="font-medium">{{ t('today.blockRange', { from: time(blockOfNow.startsAt), to: time(blockOfNow.endsAt) }) }}</span>
          <div class="flex-1 min-w-40 h-3 border border-base-300 rounded-full bg-base-100 overflow-hidden" role="progressbar" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100" :aria-label="t('today.blockProgress')">
            <div class="h-full bg-base-content" :style="{ width: `${progress}%` }" />
          </div>
          <span class="num font-semibold">{{ progress }} %</span>
        </div>
      </div>
    </section>

    <!-- My goals and my quick list (v0.11.0): each loaded on its own so a failure here never hides the rest of Today. -->
    <SummaryCard />
    <GoalStrip />
    <QuickList />

    <div v-if="!error" class="grid gap-6 grid-cols-1 lg:grid-cols-3 [&>*]:min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-blocks">
        <div class="card-body">
          <h2 id="h-blocks" class="card-title">{{ t('today.blocks') }}</h2>
          <p v-if="!data?.blocks.length" class="muted text-sm">{{ t('today.noBlocks') }}</p>
          <ul v-else class="rows">
            <li v-for="b in data.blocks" :key="b.id" class="flex items-center gap-3">
              <span class="num text-sm font-semibold w-24 shrink-0">{{ time(b.startsAt) }}–{{ time(b.endsAt) }}</span>
              <div class="min-w-0 flex-1">
                <NuxtLink v-if="b.taskTitle && b.taskId" :to="sheetLink(b.taskId)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ b.taskTitle }}</NuxtLink>
                <div v-else class="line-clamp-2 font-semibold italic opacity-80">{{ $t('common.hidden') }}</div>
                <NuxtLink v-if="b.projectId" :to="`/projects/${b.projectId}`" class="text-meta muted link link-hover inline-flex items-center min-h-6">{{ b.projectName }}</NuxtLink>
              </div>
              <StartButton v-if="b.projectId && b.taskId" :task-id="b.taskId" :label="b.taskTitle ?? undefined" />
            </li>
          </ul>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-next">
        <div class="card-body">
          <h2 id="h-next" class="card-title">{{ t('today.next') }}</h2>
          <LoadError v-if="nextError" compact @retry="refreshNext()" />
          <p v-else-if="!after.length" class="muted text-sm">{{ t('today.noNext') }}</p>
          <ul v-else class="rows">
            <li v-for="task in after" :key="task.id" class="flex items-center gap-2">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
                <div class="text-meta muted truncate">{{ task.projectName }}<template v-if="task.reasons.length"> · {{ task.reasons.map(reason).join(', ') }}</template></div>
              </div>
              <StartButton :task-id="task.id" :label="task.title" />
            </li>
          </ul>
        </div>
      </section>

      <section class="card bg-base-100" aria-labelledby="h-decide">
        <div class="card-body">
          <h2 id="h-decide" class="card-title">{{ t('today.decide') }} <span v-if="decisions" class="badge badge-error badge-sm num">{{ decisions }}</span></h2>
          <!-- Proposals and requests are two requests: if either failed, «nothing to decide» would be a guess. -->
          <LoadError v-if="proposalsError || requestsError" compact @retry="refreshProposals(); refreshRequests()" />
          <p v-if="!decisions && !proposalsError && !requestsError" class="muted text-sm">{{ t('today.noDecide') }}</p>
          <ul v-if="decisions" class="rows">
            <li v-for="p in proposals" :key="p.id" class="flex items-center gap-2">
              <span class="badge badge-sm bg-base-content text-base-100 border-base-content">{{ t('today.proposal') }}</span>
              <NuxtLink :to="`/proposals/${p.id}`" class="min-w-0 flex-1 link link-hover"><span class="block line-clamp-2 font-semibold">{{ p.title }}</span><span class="block truncate text-meta muted">{{ p.proposedByName }}<template v-if="p.projectName"> · {{ p.projectName }}</template></span></NuxtLink>
            </li>
            <li v-for="r in requests" :key="r.id" class="flex items-center gap-2">
              <span class="badge badge-sm badge-info">{{ t('today.request') }}</span>
              <NuxtLink :to="`/requests/${r.id}`" class="min-w-0 flex-1 link link-hover"><span class="block line-clamp-2 font-semibold">{{ r.title }}</span><span class="block truncate text-meta muted">{{ r.createdByName }} · {{ r.projectName }}</span></NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </div>

    <div v-if="!error" class="grid gap-6 grid-cols-1 lg:grid-cols-2 [&>*]:min-w-0">
      <section class="card bg-base-100" aria-labelledby="h-due">
        <div class="card-body">
          <h2 id="h-due" class="card-title">{{ t('today.due') }}</h2>
          <p v-if="!data?.due.length" class="muted text-sm">{{ t('today.noDue') }}</p>
          <ul v-else class="rows">
            <li v-for="task in data.due" :key="task.id" class="flex items-center gap-2">
              <StartButton :task-id="task.id" :label="task.title" />
              <div class="min-w-0 flex-1">
                <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
                <NuxtLink :to="`/projects/${task.projectId}`" class="text-meta muted link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
              </div>
              <TaskStatusBadge :status="task.status" class="max-sm:hidden" />
              <DueDate :date="task.dueDate" class="text-sm" />
              <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
            </li>
          </ul>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-today-steps">
        <div class="card-body">
          <h2 id="h-today-steps" class="card-title">{{ t('nextStep.mine') }}</h2>
          <p v-if="!data?.nextSteps.length" class="muted text-sm">{{ t('nextStep.noneMine') }}</p>
          <ul v-else class="rows">
            <NextStepItem v-for="s in data.nextSteps" :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client @changed="refresh()" />
          </ul>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-blocked">
        <div class="card-body">
          <h2 id="h-blocked" class="card-title">{{ t('today.blocked') }}</h2>
          <p v-if="!data?.blocked.length" class="muted text-sm">{{ t('today.noBlocked') }}</p>
          <ul v-else class="rows">
            <li v-for="task in data.blocked" :key="task.id">
              <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
              <NuxtLink :to="`/projects/${task.projectId}`" class="text-meta muted link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>
