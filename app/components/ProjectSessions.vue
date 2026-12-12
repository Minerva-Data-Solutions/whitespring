<script setup lang="ts">
// The sessions of a project, under «Seguiment» (visual-redesign 03, which shows the counter itself), with the hour
// bank's card on top for a bank. GET /projects/{id}/time-entries, newest first and limited (the reader sees how many and
// can load more); with the finance permission each one says whether its cost is known and, on an hourly project,
// whether it has a price. «Sense valorar» (unknown cost) and «Sense preu» (no hourly price) are separate filters, each
// where the matching warning sends the reader (`?sessions=unvalued|unpriced`); the choice is kept in the address.
// Each session opens in Temps on its person and week, filtered by this project and the same problem.
interface Session {
  id: string, userName: string, taskId: string | null, taskTitle: string | null, startedAt: string, endedAt: string | null, durationSeconds: number | null
  userId: string, needsReview: boolean, locked: boolean, cost?: { known: boolean, reason: string | null } | null, price?: { known: boolean } | null
}
type Which = 'all' | 'unvalued' | 'unpriced'
const props = defineProps<{
  project: { id: string, currency: string, contractType: string }
  canFinance: boolean
  /** From the address (`?sessions=`): open the sessions, all of them or only those with one problem. */
  sessionsFilter?: Which | null
}>()
const { t } = useI18n()
const { when } = useFormat()
const { sheetLink } = useTaskSheet()
// A session's day is the operator's local day (a Monday 00:30 here is still Sunday in UTC): its week comes from that.
const tz = useTz()

// Sessions: loaded when opened, 100 at a time (up to the API's 500).
const PAGE = 100
const sessions = ref<Session[] | null>(null)
const sessionsError = ref(false)
const loading = ref(false)
const limit = ref(PAGE)
const which = ref<Which>(props.canFinance && (props.sessionsFilter === 'unvalued' || props.sessionsFilter === 'unpriced') ? props.sessionsFilter : 'all')
const route = useRoute()
const router = useRouter()
const filters = computed<Which[]>(() => ['all', 'unvalued', ...(props.project.contractType === 'hourly' ? ['unpriced' as const] : [])])
// Each load has a number: an answer that arrives after a newer request (a filter changed meanwhile) is ignored.
let loadSeq = 0
async function loadSessions() {
  const mine = ++loadSeq
  sessionsError.value = false
  loading.value = true
  try {
    const got = await $fetch<Session[]>(`/api/v1/projects/${props.project.id}/time-entries` as string, { query: { limit: limit.value, unvalued: which.value === 'unvalued' ? 'true' : undefined, unpriced: which.value === 'unpriced' ? 'true' : undefined } })
    if (mine === loadSeq) sessions.value = got
  }
  catch { if (mine === loadSeq) sessionsError.value = true }
  finally { if (mine === loadSeq) loading.value = false }
}
const full = computed(() => !!sessions.value && sessions.value.length >= limit.value)
const maybeMore = computed(() => full.value && limit.value < 500)
function more() { limit.value = Math.min(500, limit.value + PAGE); void loadSessions() }
watch(which, (w) => {
  limit.value = PAGE
  void loadSessions()
  // The address says what is on screen (replace: choosing a filter is not a new page in the history).
  const q = w === 'all' ? 'open' : w
  if (route.query.sessions !== q) void router.replace({ query: { ...route.query, sessions: q } })
})
// And the other way round: «back»/«forward» (or a link) changing `?sessions=` changes the filter on screen.
watch(() => props.sessionsFilter, (f) => {
  const next: Which = props.canFinance && (f === 'unvalued' || f === 'unpriced') ? f : 'all'
  // A missing `?sessions=` (back to the plain page) also puts the filter back to «all».
  if (next !== which.value) which.value = next
  if (f && !details.value?.open) openSessions()
})
/** Temps on this session's person and week, filtered by the project and the current problem. */
function timeLink(e?: Session) {
  return { path: '/time', query: { projectId: props.project.id, ...(which.value !== 'all' ? { issue: which.value } : {}), ...(e ? { userId: e.userId, week: toZoned(e.startedAt, tz.value).date } : {}) } }
}
function onToggle(e: Event) { if ((e.target as HTMLDetailsElement).open && !sessions.value) void loadSessions() }
const details = ref<HTMLDetailsElement | null>(null)
function openSessions() {
  if (!details.value) return
  details.value.open = true
  if (!sessions.value) void loadSessions()
  nextTick(() => { details.value?.scrollIntoView({ block: 'start' }); details.value?.querySelector('summary')?.focus() })
}
onMounted(() => { if (props.sessionsFilter) openSessions() })
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-5">
    <HourBankCard v-if="project.contractType === 'hour_bank'" :project-id="project.id" :currency="project.currency" />
    <details id="project-sessions" ref="details" class="card bg-base-100 group" @toggle="onToggle">
      <summary class="card-body py-4 cursor-pointer flex-row items-center gap-2 list-none [&::-webkit-details-marker]:hidden">
        <AppIcon name="right" :size="16" class="transition-transform group-open:rotate-90" />
        <h2 class="card-title flex-1">{{ t('projectView.sessions') }}</h2>
      </summary>
      <div class="px-[1.125rem] sm:px-6 pb-5 flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <p class="text-sm muted flex-1 basis-60">{{ t('projectView.sessionsHelp') }}</p>
          <div v-if="canFinance" class="join" role="group" :aria-label="t('projectView.sessionsWhich')">
            <button v-for="w in filters" :key="w" type="button" class="btn btn-sm join-item" :class="{ 'pick-on': which === w }" :aria-pressed="which === w" @click="which = w">{{ t(`projectView.sessionsFilter.${w}`) }}</button>
          </div>
        </div>
        <p v-if="loading" class="text-sm muted" role="status">{{ t('projectView.loading') }}</p>
        <LoadError v-else-if="sessionsError" compact @retry="loadSessions()" />
        <p v-else-if="sessions && !sessions.length" class="text-sm muted">{{ which === 'unvalued' ? t('projectView.sessionsNoneUnvalued') : which === 'unpriced' ? t('projectView.sessionsNoneUnpriced') : t('projectView.sessionsEmpty') }}</p>
        <template v-else-if="sessions">
          <p class="text-sm muted num" role="status">{{ full ? (maybeMore ? t('projectView.sessionsShownMore', { n: sessions.length }) : t('projectView.sessionsLimit', { n: sessions.length })) : t('projectView.sessionsShown', { n: sessions.length }, sessions.length) }}</p>
          <ul class="rows">
            <li v-for="e in sessions" :key="e.id" class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
              <span class="num whitespace-nowrap muted w-32 shrink-0">{{ when(e.startedAt) }}</span>
              <span class="font-medium">{{ e.userName }}</span>
              <span class="flex-1 basis-40 min-w-0 break-words"><NuxtLink v-if="e.taskId && e.taskTitle" :to="sheetLink(e.taskId)" class="link link-hover">{{ e.taskTitle }}</NuxtLink><span v-else class="italic muted">{{ t('common.hidden') }}</span></span>
              <span class="num font-semibold whitespace-nowrap">{{ e.endedAt ? formatDuration(e.durationSeconds) : t('projectView.sessionRunning') }}</span>
              <span v-if="e.cost && !e.cost.known" class="badge badge-sm badge-warning gap-1"><AppIcon name="warn" :size="12" />{{ t('projectView.unvalued') }}<template v-if="e.cost.reason">: {{ t(`finance.reason.${e.cost.reason}`) }}</template></span>
              <span v-if="e.needsReview" class="badge badge-sm badge-warning">{{ t('projectView.sessionReview') }}</span>
              <span v-if="e.price && !e.price.known" class="badge badge-sm badge-warning gap-1"><AppIcon name="warn" :size="12" />{{ t('projectView.unpriced') }}</span>
              <span v-if="e.locked" class="badge badge-sm badge-ghost gap-1"><AppIcon name="lock" :size="12" />{{ t('projectView.sessionLocked') }}</span>
              <NuxtLink :to="timeLink(e)" class="link link-hover text-meta" :aria-label="t('projectView.openInTimeOf', { name: e.userName, when: when(e.startedAt) })">{{ t('projectView.openInTime') }}</NuxtLink>
            </li>
          </ul>
          <button v-if="maybeMore" type="button" class="btn btn-sm self-start" @click="more">{{ t('projectView.sessionsMore') }}</button>
          <p v-else-if="full" class="text-sm">{{ t('projectView.sessionsLimitHelp') }}</p>
        </template>
        <div class="flex flex-wrap gap-2">
          <NuxtLink v-if="canFinance && which === 'unvalued'" to="/settings?tab=rates" class="btn btn-sm">{{ t('projectView.setRates') }}</NuxtLink>
          <NuxtLink v-if="canFinance && which === 'unpriced'" :to="`/projects/${project.id}?tab=settings`" class="btn btn-sm">{{ t('projectView.setPrice') }}</NuxtLink>
          <NuxtLink :to="timeLink()" class="btn btn-ghost btn-sm">{{ t('projectView.goToTime') }}</NuxtLink>
          <a :href="`/api/v1/exports/time-entries.csv?projectId=${project.id}`" class="btn btn-ghost btn-sm gap-2"><AppIcon name="download" :size="16" />{{ t('time.export') }}</a>
          <a :href="`/api/v1/exports/tasks.csv?projectId=${project.id}`" class="btn btn-ghost btn-sm gap-2"><AppIcon name="download" :size="16" />{{ t('tasks.title') }} CSV</a>
        </div>
      </div>
    </details>
  </div>
</template>
