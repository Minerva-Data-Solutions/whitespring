<script setup lang="ts">
// Today, ordered for the first thing in the morning (ui-review v0.24.0): what needs attention (counted by the server),
// what to do now, the work that is due and the day's agenda, what waits on me (decisions, clients, blocked work), and
// then my goals and quick list. Everything comes from the API (today, assist/next-task, proposals, requests); nothing
// is computed here beyond formatting and grouping by the dates the server sent.
interface NextItem { id: string, title: string, projectId: string, projectName: string, dueDate: string | null, reasons: string[] }
interface NextTask { task: NextItem | null, alternatives: NextItem[] }
const { t, locale } = useI18n()
const { sheetLink } = useTaskSheet()
useHead({ title: t('today.title') })
const tz = useTz()
const { data, refresh, error } = await useFetch('/api/v1/today')
const { data: people } = await useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const { data: next, refresh: refreshNext, error: nextError } = await useFetch<NextTask>('/api/v1/assist/next-task', { default: () => ({ task: null, alternatives: [] }) })
const { data: proposals, refresh: refreshProposals, error: proposalsError } = await useFetch<{ id: string, title: string, proposedByName: string, projectName: string | null }[]>('/api/v1/proposals', { query: { mine: 'to_approve', limit: 3 }, default: () => [] })
// Only the first few are listed: the totals come with Today's summary.
const REQUESTS_LIMIT = 3
const { data: requests, refresh: refreshRequests, error: requestsError } = await useFetch<{ id: string, title: string, projectName: string, createdByName: string }[]>('/api/v1/requests', { query: { status: 'new', limit: REQUESTS_LIMIT }, default: () => [] })
const timer = useTimer()
const { plan } = usePlanTask()
watch(() => timer.state.value?.current?.id, () => { refresh(); refreshNext() })
const time = (iso: string | Date) => hhmm(toZoned(iso, tz.value).minutes)

const title = computed(() => (data.value?.today ? formatLongDay(data.value.today, locale.value) : t('today.title')))
const summary = computed(() => data.value?.summary)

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
const nowTaskId = computed(() => running.value?.taskId ?? blockNow.value?.taskId ?? next.value?.task?.id ?? null)
const nowProjectId = computed(() => running.value?.projectId ?? blockNow.value?.projectId ?? next.value?.task?.projectId ?? null)
const nowProjectName = computed(() => running.value?.projectName ?? blockNow.value?.projectName ?? next.value?.task?.projectName ?? null)
// Why the suggestion: the time it is planned for today, when that is the reason.
const nowPlannedAt = computed(() => {
  if (running.value || blockNow.value || !next.value?.task) return null
  const b = (data.value?.blocks ?? []).find(x => x.taskId === next.value!.task!.id && new Date(x.endsAt).getTime() > nowMs.value)
  return b ? t('today.plannedAt', { from: time(b.startsAt), to: time(b.endsAt) }) : null
})

// Due work by horizon (dates from the server against the server's today).
const due = computed(() => data.value?.due ?? [])
// Each horizon is its own sample from the server with its own total: a group shows whenever its total is not 0.
const dueGroups = computed(() => {
  const today = data.value?.today ?? ''
  const s = summary.value
  return [
    { key: 'overdue', items: due.value.filter(x => x.dueDate! < today), total: s?.overdue ?? 0 },
    { key: 'today', items: due.value.filter(x => x.dueDate === today), total: s?.dueToday ?? 0 },
    { key: 'upcoming', items: due.value.filter(x => x.dueDate! > today), total: s?.upcoming ?? 0 },
  ].filter(g => g.total > 0 || g.items.length)
})
// Each «N more» opens exactly its set on /tasks: mine, open, and that horizon's dates (from the server).
function groupLink(key: string) {
  const h = summary.value?.horizon
  const dates = !h ? {} : key === 'overdue' ? { dueBefore: h.yesterday } : key === 'today' ? { dueFrom: h.today, dueBefore: h.today } : { dueFrom: h.tomorrow, dueBefore: h.week }
  return { path: '/tasks', query: { mine: '1', ...dates } }
}
const blockedLink = { path: '/tasks', query: { involved: 'me', status: 'blocked' } }
const stepsLink = computed(() => ({ path: '/clients', query: { view: 'steps', who: 'me', to: summary.value?.horizon.week } }))
// Other suggestions: never one already shown as "now" or among the due work.
const others = computed(() => {
  const shown = new Set([nowTaskId.value, ...due.value.map(x => x.id)])
  return [next.value?.task, ...(next.value?.alternatives ?? [])].filter((x): x is NextItem => !!x && !shown.has(x.id)).slice(0, 3)
})

// The agenda, with overlapping blocks marked (the server finds them) and each conflict said with its times.
const overlapping = computed(() => new Set((summary.value?.overlaps ?? []).flatMap(o => [o.firstId, o.secondId])))
const blockOf = (id: string) => data.value?.blocks.find(b => b.id === id)
const span = (id: string) => { const b = blockOf(id); return b ? `${time(b.startsAt)}–${time(b.endsAt)}` : '' }
const mins = (m: number) => (m < 60 ? `${m} min` : formatDuration(m * 60))
const conflicts = computed(() => (summary.value?.overlaps ?? []).map((o) => {
  const a = blockOf(o.firstId), b = blockOf(o.secondId)
  const ta = a?.taskTitle ?? t('common.hidden'), tb = b?.taskTitle ?? t('common.hidden')
  const text = ta === tb
    ? t('today.overlapSame', { title: ta, a: span(o.firstId), b: span(o.secondId), minutes: mins(o.minutes) })
    : t('today.overlap', { a: `${ta} (${span(o.firstId)})`, b: `${tb} (${span(o.secondId)})`, minutes: mins(o.minutes) })
  // The link opens that day with both blocks marked, the first one focused.
  return { key: `${o.firstId}-${o.secondId}`, text, to: { path: '/planning', query: { view: 'day', date: data.value?.today, blocks: `${o.firstId},${o.secondId}` } } }
}))
// After a next step changes, the focus stays with the steps: on it if it is still there, else on the first one,
// else on the section's title — never lost at the top of the page.
async function stepChanged(id: string) {
  await refresh()
  await nextTick()
  const box = document.getElementById('today-steps')
  const el = box?.querySelector<HTMLElement>(`[data-step="${id}"] [data-primary]`) ?? box?.querySelector<HTMLElement>('[data-primary]') ?? document.getElementById('h-today-steps')
  el?.focus()
}
/** «Apunta»: straight to the quick list's box, wherever it is on the page. */
function jot() {
  const box = document.getElementById('quick-new') as HTMLInputElement | null
  box?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  box?.focus({ preventScroll: true })
}
// The suggested task's own blocks overlap something: said on the card, before «Start».
const nowConflict = computed(() => !!nowTaskId.value && (data.value?.blocks ?? []).some(b => b.taskId === nowTaskId.value && overlapping.value.has(b.id)))

// Totals from the server (all of them); each group lists its first few.
const proposalsTotal = computed(() => summary.value?.proposalsToApprove ?? proposals.value.length)
const requestsTotal = computed(() => summary.value?.newRequests ?? requests.value.length)
const decisions = computed(() => proposalsTotal.value + requestsTotal.value)
const DECIDE_SHOWN = 3

// The chips at the top: only what needs attention, each a link to its section.
const chips = computed(() => {
  const s = summary.value
  if (!s) return []
  return [
    { key: 'overdue', n: s.overdue, href: '#due-overdue', urgent: true },
    { key: 'dueToday', n: s.dueToday, href: '#due-today', urgent: false },
    { key: 'stepsOverdue', n: s.stepsOverdue, href: '#h-today-steps', urgent: true },
    { key: 'decide', n: decisions.value, href: '#h-decide', urgent: false },
    { key: 'overlap', n: s.overlaps.length, href: '#h-blocks', urgent: true },
    { key: 'blocked', n: s.blockedTotal, href: '#h-blocked', urgent: false },
  ].filter(c => c.n > 0).map(c => ({ ...c, label: t(`today.chip.${c.key}`, { n: c.n }, c.n), short: t(`today.chipShort.${c.key}`, { n: c.n }, c.n) }))
})
const plannedLine = computed(() => {
  const s = summary.value
  if (!s || !s.plannedMinutes) return t('today.noPlannedLine')
  return s.coveredMinutes < s.plannedMinutes
    ? t('today.plannedOverlap', { planned: mins(s.plannedMinutes), covered: mins(s.coveredMinutes) })
    : t('today.plannedLine', { planned: mins(s.plannedMinutes) })
})
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="title">
      <template #actions>
        <button type="button" class="btn btn-sm gap-2" @click="jot"><AppIcon name="plus" :size="16" />{{ t('today.jot') }}</button>
        <button type="button" class="btn btn-sm gap-2" aria-keyshortcuts="l" @click="plan({ date: data?.today })"><AppIcon name="week" :size="16" />{{ t('planning.newBlock') }}<kbd class="kbd kbd-xs max-sm:hidden">L</kbd></button>
      </template>
    </PageHeader>

    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh(); refreshNext()" /></div>

    <!-- The day in one line and what needs attention, counted by the server: each chip goes to its group. -->
    <div v-if="!error" class="-mt-2 sm:-mt-3 flex flex-col gap-2">
      <p class="text-sm muted">{{ plannedLine }}</p>
      <nav v-if="chips.length" :aria-label="t('today.attention')">
        <!-- Two columns on a phone with short words (the name is what shows: never a label that differs from it). -->
        <ul class="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <li v-for="c in chips" :key="c.key" class="min-w-0">
            <a :href="c.href" class="badge badge-lg h-auto w-full sm:w-auto justify-start gap-1.5 min-h-9 px-3 py-1 link-hover text-left" :class="c.urgent ? 'badge-error' : 'badge-outline'">
              <AppIcon v-if="c.urgent" name="warn" :size="14" class="shrink-0" /><span class="num sm:hidden">{{ c.short }}</span><span class="num max-sm:hidden">{{ c.label }}</span>
            </a>
          </li>
        </ul>
      </nav>
    </div>

    <!-- Now: what is running, else the block planned for this moment, else the suggested task. The clock and Pause
         live in the top bar on every page, so this card does not repeat them: it says what, why and until when. -->
    <section v-if="!error" class="card bg-[var(--tone-now)] border-[1.5px] border-[var(--ink)]" aria-labelledby="h-now">
      <div class="card-body gap-4">
        <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div class="min-w-0 flex-1 basis-72">
            <p class="text-sm font-semibold">
              <template v-if="running">{{ t('today.nowRunningSince', { since: time(running.startedAt) }) }}</template>
              <template v-else-if="blockNow">{{ t('today.nowPlanned', { until: time(blockNow.endsAt) }) }}</template>
              <template v-else>{{ t('today.nowSuggested') }}</template>
            </p>
            <h2 id="h-now" class="text-2xl sm:text-3xl font-extrabold tracking-tight break-words mt-0.5">
              <NuxtLink v-if="nowTaskId" :to="sheetLink(nowTaskId)" class="link link-hover decoration-2">{{ running?.taskTitle ?? blockNow?.taskTitle ?? next?.task?.title }}</NuxtLink>
              <template v-else-if="nextError">{{ t('today.nowUnknown') }}</template>
              <template v-else>{{ t('today.nothingNow') }}</template>
            </h2>
            <!-- The suggestion failed to load: say so here, never «nothing to do». -->
            <LoadError v-if="!nowTaskId && nextError" compact class="mt-2" @retry="refreshNext()" />
            <div class="flex flex-wrap items-center gap-2 mt-2.5">
              <NuxtLink v-if="nowProjectId && nowProjectName" :to="`/projects/${nowProjectId}`" class="badge min-h-9 px-3 link-hover">{{ nowProjectName }}</NuxtLink>
              <span v-if="nowPlannedAt" class="badge badge-ghost gap-1"><AppIcon name="week" :size="12" />{{ nowPlannedAt }}</span>
              <template v-if="!running && !blockNow && next?.task">
                <span v-for="r in next.task.reasons.filter(r => !(nowPlannedAt && r === 'planned_today'))" :key="r" class="badge gap-1" :class="r === 'overdue' ? 'badge-error' : 'badge-ghost'"><AppIcon v-if="r === 'overdue'" name="warn" :size="12" />{{ reason(r) }}</span>
              </template>
              <a v-if="nowConflict" href="#h-blocks" class="badge badge-error gap-1 min-h-9 px-3 link-hover"><AppIcon name="warn" :size="12" />{{ t('today.nowConflict') }}</a>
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
          <span class="num font-semibold" aria-hidden="true">{{ t('today.blockElapsed', { n: progress }) }}</span>
        </div>
      </div>
    </section>

    <SummaryCard />

    <!-- The order in the page is the order of the morning (also on a phone): due work, the agenda, clients; then what
         waits on me (decisions, blocked). On a wide screen the last two sit on the right. -->
    <div v-if="!error" class="grid gap-4 sm:gap-6 grid-cols-1 lg:grid-cols-5 items-start [&>*]:min-w-0">
      <div class="lg:col-span-3 flex flex-col gap-4 sm:gap-6 min-w-0">
        <section class="card bg-base-100" aria-labelledby="h-due">
          <div class="card-body">
            <h2 id="h-due" class="card-title scroll-mt-24">{{ t('today.due') }}</h2>
            <p v-if="!dueGroups.length" class="muted text-sm">{{ t('today.noDue') }}</p>
            <div v-for="g in dueGroups" :key="g.key" class="flex flex-col">
              <h3 :id="`due-${g.key}`" class="text-sm font-semibold mt-2 flex items-center gap-1.5 scroll-mt-24" :class="{ 'text-error': g.key === 'overdue' }">
                <AppIcon v-if="g.key === 'overdue'" name="warn" :size="14" />{{ t(`today.dueGroup.${g.key}`) }} <span class="badge badge-sm num">{{ g.total }}</span>
              </h3>
              <ul class="rows">
                <li v-for="task in g.items" :key="task.id" class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <div class="min-w-0 flex-1 basis-full sm:basis-0">
                    <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
                    <p class="text-meta muted flex flex-wrap items-center gap-x-2">
                      <NuxtLink :to="`/projects/${task.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
                      <TaskStatusBadge :status="task.status" />
                    </p>
                  </div>
                  <DueDate :date="task.dueDate" class="text-sm shrink-0 max-sm:mr-auto" />
                  <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
                  <StartButton :task-id="task.id" :label="task.title" />
                </li>
              </ul>
              <NuxtLink v-if="g.total > g.items.length" :to="groupLink(g.key)" class="link text-sm mt-1 inline-flex items-center min-h-9">{{ t('today.dueMore', { n: g.total - g.items.length }) }}</NuxtLink>
            </div>
            <!-- One error only: when there is no task now, the card above already says the suggestion failed. -->
            <template v-if="others.length || (nextError && nowTaskId)">
              <h3 class="text-sm font-semibold mt-4">{{ t('today.others') }}</h3>
              <LoadError v-if="nextError" compact @retry="refreshNext()" />
              <ul v-else class="rows">
                <li v-for="task in others" :key="task.id" class="flex items-center gap-2">
                  <div class="min-w-0 flex-1">
                    <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
                    <p class="text-meta muted">{{ task.projectName }}<template v-if="task.reasons.length"> · {{ task.reasons.map(reason).join(', ') }}</template></p>
                  </div>
                  <StartButton :task-id="task.id" :label="task.title" />
                </li>
              </ul>
            </template>
          </div>
        </section>

        <!-- The day's agenda: overlaps said in words with their times, never shown as a normal day. -->
        <section class="card bg-base-100" aria-labelledby="h-blocks">
          <div class="card-body">
            <h2 id="h-blocks" class="card-title scroll-mt-24">{{ t('today.blocks') }}</h2>
            <div v-for="c in conflicts" :key="c.key" class="text-sm flex items-start gap-1.5 rounded-[8px] bg-[var(--tone-rose)] px-2 py-1.5" role="note">
              <AppIcon name="warn" :size="16" class="mt-0.5 shrink-0" />
              <span>{{ c.text }} <NuxtLink :to="c.to" class="link">{{ t('today.reviewPlanning') }}</NuxtLink></span>
            </div>
            <p v-if="!data?.blocks.length" class="muted text-sm">{{ t('today.noBlocks') }}</p>
            <ul v-else class="rows">
              <li v-for="b in data.blocks" :key="b.id" class="flex items-center gap-3">
                <span class="num text-sm font-semibold w-24 shrink-0">{{ time(b.startsAt) }}–{{ time(b.endsAt) }}</span>
                <div class="min-w-0 flex-1">
                  <NuxtLink v-if="b.taskTitle && b.taskId" :to="sheetLink(b.taskId)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ b.taskTitle }}</NuxtLink>
                  <div v-else class="line-clamp-2 font-semibold italic opacity-80">{{ $t('common.hidden') }}</div>
                  <p class="text-meta muted flex flex-wrap items-center gap-x-2">
                    <NuxtLink v-if="b.projectId" :to="`/projects/${b.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ b.projectName }}</NuxtLink>
                    <span v-if="overlapping.has(b.id)" class="inline-flex items-center gap-1 font-semibold text-base-content"><AppIcon name="warn" :size="12" />{{ t('today.overlaps') }}</span>
                  </p>
                </div>
                <StartButton v-if="b.projectId && b.taskId" :task-id="b.taskId" :label="b.taskTitle ?? undefined" />
              </li>
            </ul>
          </div>
        </section>

        <section class="card bg-base-100" aria-labelledby="h-today-steps">
          <div class="card-body">
            <h2 id="h-today-steps" tabindex="-1" class="card-title scroll-mt-24 outline-none focus-visible:outline-2">{{ t('nextStep.mine') }} <span v-if="summary?.stepsTotal" class="badge badge-sm num">{{ summary.stepsTotal }}</span></h2>
            <p v-if="!data?.nextSteps.length" class="muted text-sm">{{ t('nextStep.noneMine') }}</p>
            <ul v-else id="today-steps" class="rows">
              <NextStepItem v-for="s in data.nextSteps" :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client mine @changed="stepChanged(s.id)" />
            </ul>
            <NuxtLink v-if="summary && summary.stepsTotal > (data?.nextSteps.length ?? 0)" :to="stepsLink" class="link text-sm mt-1">{{ t('today.stepsMore', { n: summary.stepsTotal - (data?.nextSteps.length ?? 0) }) }}</NuxtLink>
          </div>
        </section>
      </div>

      <div class="lg:col-span-2 flex flex-col gap-4 sm:gap-6 min-w-0">
        <section class="card bg-base-100" aria-labelledby="h-decide">
          <div class="card-body">
            <h2 id="h-decide" class="card-title scroll-mt-24">{{ t('today.decide') }} <span v-if="decisions" class="badge badge-sm num">{{ decisions }}</span></h2>
            <!-- Proposals and requests are two requests: if either failed, «nothing to decide» would be a guess. -->
            <LoadError v-if="proposalsError || requestsError" compact @retry="refreshProposals(); refreshRequests()" />
            <p v-if="!decisions && !proposalsError && !requestsError" class="muted text-sm">{{ t('today.noDecide') }}</p>
            <!-- Each kind with its own total and its first few: proposals never push the requests out. -->
            <div v-if="proposalsTotal" class="flex flex-col">
              <h3 class="text-sm font-semibold mt-2">{{ t('today.proposals') }} <span class="badge badge-sm num">{{ proposalsTotal }}</span></h3>
              <ul class="rows">
                <li v-for="p in proposals.slice(0, DECIDE_SHOWN)" :key="p.id">
                  <NuxtLink :to="`/proposals/${p.id}`" class="block line-clamp-2 font-semibold link link-hover">{{ p.title }}</NuxtLink>
                  <p class="text-meta muted truncate">{{ [p.proposedByName, p.projectName].filter(Boolean).join(' · ') }}</p>
                </li>
              </ul>
              <NuxtLink v-if="proposalsTotal > DECIDE_SHOWN" :to="{ path: '/proposals', query: { filter: 'to_approve' } }" class="link text-sm mt-1">{{ t('today.allProposals', { n: proposalsTotal }) }}</NuxtLink>
            </div>
            <div v-if="requestsTotal" class="flex flex-col">
              <h3 class="text-sm font-semibold mt-3">{{ t('today.requests') }} <span class="badge badge-sm num">{{ requestsTotal }}</span></h3>
              <ul class="rows">
                <li v-for="r in requests.slice(0, DECIDE_SHOWN)" :key="r.id">
                  <NuxtLink :to="`/requests/${r.id}`" class="block line-clamp-2 font-semibold link link-hover">{{ r.title }}</NuxtLink>
                  <p class="text-meta muted truncate">{{ r.createdByName }} · {{ r.projectName }}</p>
                </li>
              </ul>
              <NuxtLink v-if="requestsTotal > DECIDE_SHOWN" :to="{ path: '/requests', query: { status: 'new' } }" class="link text-sm mt-1">{{ t('today.allRequests', { n: requestsTotal }) }}</NuxtLink>
            </div>
          </div>
        </section>

        <section class="card bg-base-100" aria-labelledby="h-blocked">
          <div class="card-body">
            <h2 id="h-blocked" class="card-title scroll-mt-24">{{ t('today.blocked') }} <span v-if="summary?.blockedTotal" class="badge badge-sm num">{{ summary.blockedTotal }}</span></h2>
            <p v-if="!data?.blocked.length" class="muted text-sm">{{ t('today.noBlocked') }}</p>
            <ul v-else class="rows">
              <li v-for="task in data.blocked" :key="task.id" class="flex items-center gap-2">
                <div class="min-w-0 flex-1">
                  <NuxtLink :to="sheetLink(task.id)" class="line-clamp-2 min-h-6 font-semibold link link-hover">{{ task.title }}</NuxtLink>
                  <p class="text-meta muted flex flex-wrap gap-x-2">
                    <NuxtLink :to="`/projects/${task.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
                    <span class="inline-flex items-center min-h-6">{{ t('today.noReason') }}</span>
                  </p>
                </div>
                <NuxtLink :to="sheetLink(task.id)" class="btn btn-sm shrink-0" :aria-label="t('today.reviewBlockedOf', { title: task.title })">{{ t('today.reviewBlocked') }}</NuxtLink>
              </li>
            </ul>
            <NuxtLink v-if="summary && summary.blockedTotal > (data?.blocked.length ?? 0)" :to="blockedLink" class="link text-sm mt-1">{{ t('today.blockedMore', { n: summary.blockedTotal - (data?.blocked.length ?? 0) }) }}</NuxtLink>
          </div>
        </section>
      </div>
    </div>

    <!-- My goals and my quick list (v0.11.0): each loaded on its own so a failure here never hides the rest of Today. -->
    <GoalStrip />
    <QuickList />
  </div>
</template>
