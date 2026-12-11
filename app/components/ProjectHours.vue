<script setup lang="ts">
// The «Hores» view of a project, compact: consumption against the budget (with the hours behind it) and the forecast
// with the estimate of hours left right beside it (editable here: it only feeds the forecast); the sessions one click
// away; secondary figures and the explanation on request. Numbers come from GET /projects/{id}/summary; unknown stays
// unknown — no budget means no consumption, no estimate means no forecast.
// Sessions: GET /projects/{id}/time-entries, newest first and limited (the reader sees how many and can load more);
// with the finance permission each one says whether its cost is known and, on an hourly project, whether it has a price.
// «Sense valorar» (unknown cost) and «Sense preu» (no hourly price) are separate filters, each where the matching
// warning on Economia sends the reader (`?sessions=unvalued|unpriced`); the choice is kept in the address.
// Each session opens in Temps on its person and week, filtered by this project and the same problem.
interface Summary {
  closedSeconds: number, provisional: { seconds: number, runningSessions: number }, budgetMinutes: number | null, initialBudgetMinutes: number | null
  consumption: number | null, deviationSeconds: number | null, initialDeviationSeconds: number | null, revisions: number
  estimatedRemainingMinutes: number | null, forecastSeconds: number | null
}
interface Session {
  id: string, userName: string, taskId: string | null, taskTitle: string | null, startedAt: string, endedAt: string | null, durationSeconds: number | null
  userId: string, needsReview: boolean, locked: boolean, cost?: { known: boolean, reason: string | null } | null, price?: { known: boolean } | null
}
type Which = 'all' | 'unvalued' | 'unpriced'
const props = defineProps<{
  project: { id: string, version: number, currency: string, contractType: string, status: string }
  summary: Summary
  agreedAmount?: string | null
  canFinance: boolean
  /** From the address (`?sessions=`): open the sessions, all of them or only those with one problem. */
  sessionsFilter?: Which | null
  /** «Seguiment» (visual-redesign 03) shows the counter itself: here only the hour bank and the sessions. */
  sessionsOnly?: boolean
}>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const { when, money } = useFormat()
const { sheetLink } = useTaskSheet()
// A session's day is the operator's local day (a Monday 00:30 here is still Sunday in UTC): its week comes from that.
const tz = useTz()
const pct = (x: number | null) => (x == null ? '—' : `${Math.round(x * 100)} %`)
const dur = (sec: number) => formatDuration(Math.abs(sec))
const s = computed(() => props.summary)
const forecastDelta = computed(() => (s.value.forecastSeconds == null || s.value.budgetMinutes == null ? null : s.value.forecastSeconds - s.value.budgetMinutes * 60))

// The estimate of what is left: one field, saved on its own (PATCH with the project's version).
const remaining = ref('')
const serverRemaining = () => (s.value.estimatedRemainingMinutes == null ? '' : String(s.value.estimatedRemainingMinutes / 60))
// The field keeps what was typed: it follows the server only while untouched or after a confirmed save, and saves
// against the version it was copied from. A conflict keeps the attempt and says what the server has now.
const base = ref({ value: serverRemaining(), version: props.project.version })
const remainingDirty = computed(() => remaining.value !== base.value.value)
// On a conflict the field keeps what was typed while the current version is read; the two choices open only once that
// version (value and number together) has arrived, and a failed read keeps the edit with a retry.
const conflict = ref<null | { state: 'loading' | 'failed' } | { state: 'ready', value: string, version: number }>(null)
remaining.value = base.value.value
watch(() => [s.value.estimatedRemainingMinutes, props.project.version] as const, () => {
  if (remainingDirty.value) return
  base.value = { value: serverRemaining(), version: props.project.version }
  remaining.value = base.value.value
})
useUnsavedForm(() => remainingDirty.value)
async function readCurrent() {
  conflict.value = { state: 'loading' }
  try {
    const p = await $fetch<{ version: number, estimatedRemainingMinutes: number | null }>(`/api/v1/projects/${props.project.id}` as string)
    conflict.value = { state: 'ready', value: p.estimatedRemainingMinutes == null ? '' : String(p.estimatedRemainingMinutes / 60), version: p.version }
  }
  catch { conflict.value = { state: 'failed' } }
}
async function saveRemaining() {
  try {
    await $fetch<unknown>(`/api/v1/projects/${props.project.id}` as string, {
      method: 'PATCH', body: { version: base.value.version, estimatedRemainingMinutes: remaining.value === '' ? null : Math.round(Number(remaining.value) * 60) },
    })
    conflict.value = null
    base.value = { value: remaining.value, version: base.value.version + 1 }
    toasts.success(t('common.saved'))
    emit('changed')
  }
  catch (e) {
    if (errorCode(e) === 'stale') { await readCurrent(); emit('changed') }
    else toasts.error(e)
  }
}
/** Take the current version's value, or keep mine and rebase it on that version (Save applies it). */
function loadServerRemaining() {
  const c = conflict.value
  if (c?.state !== 'ready') return
  remaining.value = c.value
  base.value = { value: c.value, version: c.version }
  conflict.value = null
}
function keepMine() {
  const c = conflict.value
  if (c?.state !== 'ready') return
  base.value = { value: c.value, version: c.version }
  conflict.value = null
}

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
    <section v-if="!sessionsOnly" class="card bg-base-100" aria-labelledby="hours-heading">
      <div class="card-body gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <h2 id="hours-heading" class="card-title flex-1">{{ t('projects.summary') }}</h2>
          <button type="button" class="btn btn-ghost btn-sm gap-1.5" aria-controls="project-sessions" @click="openSessions"><AppIcon name="time" :size="16" />{{ t('projectView.sessions') }}</button>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <!-- Consumption so far: the answer, then the hours behind it on one line. -->
          <div class="flex flex-col gap-1 min-w-0">
            <p class="text-sm muted">{{ t('projectView.consumptionVsBudget') }}</p>
            <p v-if="s.deviationSeconds == null" class="font-bold text-lg">{{ t('summary.noBudget') }}</p>
            <p v-else class="num font-bold text-lg inline-flex items-center gap-1.5" :class="{ 'text-[var(--late)]': s.deviationSeconds > 0 }">
              <AppIcon v-if="s.deviationSeconds > 0" name="warn" :size="16" />{{ s.deviationSeconds > 0 ? t('projectView.over', { h: dur(s.deviationSeconds), pct: pct(s.consumption) }) : t('projectView.left', { h: dur(s.deviationSeconds), pct: pct(s.consumption) }) }}
            </p>
            <p class="text-sm num">
              {{ s.budgetMinutes == null ? t('projectView.closedOnly', { closed: formatDuration(s.closedSeconds) }) : t('projectView.closedOf', { closed: formatDuration(s.closedSeconds), budget: formatDuration(s.budgetMinutes * 60) }) }}<template v-if="s.provisional.seconds"> · {{ t('summary.provisional') }} {{ formatDuration(s.provisional.seconds) }}</template>
            </p>
          </div>
          <!-- The forecast, with the estimate that feeds it right here. -->
          <div class="flex flex-col gap-1 min-w-0">
            <p class="text-sm muted">{{ t('projectView.forecastDeviation') }}</p>
            <p v-if="forecastDelta != null" class="num font-bold text-lg" :class="{ 'text-[var(--late)]': forecastDelta > 0 }">{{ forecastDelta > 0 ? t('projectView.forecastOver', { h: dur(forecastDelta) }) : t('projectView.forecastUnder', { h: dur(forecastDelta) }) }}</p>
            <p v-else class="text-sm font-medium">{{ s.estimatedRemainingMinutes == null ? t('projectView.forecastNeeds') : t('projectView.forecastNoBudget') }}</p>
            <form class="flex items-end gap-2 mt-1" v-submit="saveRemaining">
              <label class="form-control flex-1 min-w-0 max-w-48"><span class="label">{{ t('projects.estimatedRemaining') }}</span><input id="remaining-hours" v-model="remaining" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
              <button class="btn btn-sm" :class="{ 'btn-primary': remainingDirty }" :disabled="!remainingDirty">{{ t('projectView.saveRemaining') }}</button>
            </form>
            <div v-if="conflict" role="alert" class="text-sm rounded-[8px] bg-[var(--tone-rose)] px-2 py-1.5 mt-1 flex flex-col gap-1.5" :aria-busy="conflict.state === 'loading' || undefined">
              <p v-if="conflict.state === 'loading'">{{ t('projectView.remainingConflictLoading') }}</p>
              <template v-else-if="conflict.state === 'failed'">
                <p>{{ t('projectView.remainingConflictFailed') }}</p>
                <div><button type="button" class="btn btn-sm" @click="readCurrent">{{ t('common.retry') }}</button></div>
              </template>
              <template v-else>
                <p>{{ t('projectView.remainingConflict', { hours: (conflict.state === 'ready' && conflict.value) || '—' }) }}</p>
                <div class="flex flex-wrap gap-2">
                  <button type="button" class="btn btn-sm" @click="loadServerRemaining">{{ t('projectView.loadServer') }}</button>
                  <button type="button" class="btn btn-sm btn-ghost" @click="keepMine">{{ t('projectView.keepMine') }}</button>
                </div>
              </template>
            </div>
          </div>
        </div>
        <!-- Secondary: initial budget, deviation from it, the agreed amount, and how all this is calculated. -->
        <details class="group text-sm">
          <summary class="disclosure">{{ t('projectView.moreDetail') }}</summary>
          <dl class="grid gap-x-6 gap-y-2 mt-2 sm:grid-cols-[auto_1fr]">
            <template v-if="s.forecastSeconds != null"><dt class="muted">{{ t('summary.forecast') }}</dt><dd class="num">{{ formatDuration(s.forecastSeconds) }}</dd></template>
            <template v-if="s.initialBudgetMinutes != null && s.initialBudgetMinutes !== s.budgetMinutes"><dt class="muted">{{ t('summary.initialBudget') }}</dt><dd class="num">{{ formatDuration(s.initialBudgetMinutes * 60) }}</dd></template>
            <template v-if="s.revisions > 1 && s.initialDeviationSeconds != null"><dt class="muted">{{ t('summary.initialDeviation') }}</dt><dd class="num">{{ s.initialDeviationSeconds > 0 ? t('projectView.forecastOver', { h: dur(s.initialDeviationSeconds) }) : t('projectView.forecastUnder', { h: dur(s.initialDeviationSeconds) }) }}</dd></template>
            <template v-if="canFinance"><dt class="muted">{{ t('projects.agreedAmount') }}</dt><dd class="num">{{ agreedAmount ? money(agreedAmount, project.currency) : t('common.unknown') }}</dd></template>
          </dl>
          <p class="muted mt-2">{{ t('projectView.consumptionNote') }} {{ t('projectView.remainingHelp') }} {{ t('summary.note') }}</p>
        </details>
      </div>
    </section>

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
