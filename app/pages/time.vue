<script setup lang="ts">
import type { Entry } from '~/composables/useTimer'
import type { EntryForm } from '~/utils/time-math'
const { t, locale } = useI18n()
useHead({ title: t('time.title') })
const tz = useTz()
const me = useMe()
const toasts = useToasts()
const { ask } = useConfirm()
const timer = useTimer()
const { weekStart, range } = useWeekRange('time')
// Reached from a project's sessions (Projecte → Hores): `?projectId=` narrows to that project, `?issue=unvalued|unpriced`
// to that problem, and `?userId=` / `?week=` open that person and week. The address wins while it says so, without
// overwriting the remembered person; without a query, the remembered choices work as always.
const route = useRoute()
const router = useRouter()
const qProject = computed(() => (typeof route.query.projectId === 'string' ? route.query.projectId : ''))
const qIssue = computed(() => (route.query.issue === 'unvalued' || route.query.issue === 'unpriced' ? route.query.issue : ''))
const rememberedWho = usePersistedRef('time.who', '')
const who = computed({
  get: () => (typeof route.query.userId === 'string' ? route.query.userId : rememberedWho.value),
  set: (v: string) => {
    rememberedWho.value = v
    if (typeof route.query.userId === 'string') void router.replace({ query: { ...route.query, userId: undefined } })
  },
})
watch(() => route.query.week, (w) => { if (typeof w === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w)) weekStart.value = mondayOf(w) }, { immediate: true })
const { data: filterProject } = useRead<{ name: string }>(() => `/api/v1/projects/${qProject.value}`, { lazy: true, immediate: !!qProject.value, watch: [qProject] })
const clearProjectFilter = () => router.replace({ query: { ...route.query, projectId: undefined, issue: undefined } })
const onlyReview = usePersistedRef('time.review', false)
const [{ data: users }, { data: entries, refresh, error }, { data: totals, refresh: refreshTotals, error: totalsError }] = await Promise.all([
  useRead('/api/v1/users'),
  useRead<Entry[]>('/api/v1/time-entries', {
    query: computed(() => ({
      ...range.value, userId: who.value || undefined, needsReview: onlyReview.value ? 'true' : undefined, projectId: qProject.value || undefined,
      unvalued: qIssue.value === 'unvalued' ? 'true' : undefined, unpriced: qIssue.value === 'unpriced' ? 'true' : undefined,
    })),
  }),
  // Totals come from the API (split at local midnight, clipped to the week) — the same numbers an agent gets.
  useRead('/api/v1/time-entries/totals', {
    query: computed(() => ({ fromDate: weekStart.value, toDate: addDays(weekStart.value, 7), userId: who.value || undefined })),
  }),
])
watch(() => timer.state.value?.current?.id, () => { refresh(); refreshTotals() })
const forOther = computed(() => !!who.value && who.value !== me.value?.id)

const byDay = computed(() => {
  const groups = new Map<string, Entry[]>()
  for (const e of entries.value ?? []) {
    const d = toZoned(e.startedAt, tz.value).date
    groups.set(d, [...(groups.get(d) ?? []), e])
  }
  return [...groups.entries()].sort(([a], [b]) => b.localeCompare(a))
})
// An open session ticks with the top bar's clock (server-corrected): the same second, never a frozen number.
const tickNow = useState('timer-now', () => Date.now())
const clockSkew = useState('timer-skew', () => 0)
const seconds = (e: Entry) => e.durationSeconds ?? Math.max(0, (tickNow.value - clockSkew.value - new Date(e.startedAt).getTime()) / 1000)
const dailyTotals = computed(() => new Map((totals.value?.days ?? []).map(d => [d.date, d.seconds])))
const closedTotal = computed(() => totals.value?.totalSeconds ?? 0)
const hasOpen = computed(() => (entries.value ?? []).some(e => !e.endedAt))
// One bar per day of the week, scaled to the busiest day. Drawing only: the seconds are the API's.
const hours = (sec: number) => `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}`
const weekDays = computed(() => {
  const today = todayInTz(tz.value)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart.value, i)).map(date => ({ date, seconds: dailyTotals.value.get(date) ?? 0 }))
  const max = Math.max(...days.map(d => d.seconds), 1)
  return days.map(d => ({ ...d, pct: Math.round(d.seconds / max * 100), today: d.date === today, label: new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d.date}T00:00:00Z`)) }))
})
const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)

// ---- form
const worked = ref<{ open: () => void } | null>(null)
const dialog = ref<HTMLDialogElement>()
const form = reactive({ id: '', open: false, taskId: '', date: '', start: '09:00', endDate: '', end: '10:00', note: '', billable: true, reason: '' })
// Wall-clock fields as first shown: untouched fields are not re-derived (keeps seconds, multi-day ends, DST instants).
const original = ref<EntryForm | null>(null)
const originalTask = ref('')
// Repeated DST hour: which occurrence (0 = summer time, 1 = winter time). Asked only when the time is ambiguous.
const folds = reactive<{ start: 0 | 1, end: 0 | 1 }>({ start: 0, end: 0 })
const startAmbiguous = computed(() => isAmbiguous(form.date, form.start, tz.value))
const endAmbiguous = computed(() => !form.open && isAmbiguous(form.endDate, form.end, tz.value))
// Counts openings of the dialog: a slow answer to an earlier one must not close (or touch) the one open now.
let opening = 0
function openNew() {
  opening++
  const today = todayInTz(tz.value)
  Object.assign(form, { id: '', open: false, taskId: '', date: today, start: '09:00', endDate: today, end: '10:00', note: '', billable: true, reason: '' })
  original.value = null
  Object.assign(folds, { start: 0, end: 0 })
  originalTask.value = ''
  dialog.value?.showModal()
}
function openEdit(e: Entry) {
  opening++
  const fields = entryFormFields(e.startedAt, e.endedAt, tz.value)
  Object.assign(form, { id: e.id, open: !e.endedAt, taskId: e.taskId, ...fields, note: e.note ?? '', billable: e.billable, reason: '' })
  original.value = { ...fields }
  Object.assign(folds, { start: 0, end: 0 })
  originalTask.value = e.taskId
  dialog.value?.showModal()
}
watch(() => form.date, (d, prev) => { if (!form.id && form.endDate === prev) form.endDate = d })
async function submit() {
  const mine = opening
  let instants: ReturnType<typeof entryInstants>
  try { instants = entryInstants(form, original.value, tz.value, form.open, folds) }
  catch (e) {
    if (e instanceof NonexistentTimeError) return toasts.error(t('time.nonexistent'))
    throw e
  }
  const body = {
    // Unchanged task is not resent: it may be a task the person can no longer see.
    ...(form.id && form.taskId === originalTask.value ? {} : { taskId: form.taskId }), ...instants,
    note: form.note || null, billable: form.billable, ...(form.reason ? { reason: form.reason } : {}),
  }
  try {
    if (form.id) await $fetch(`/api/v1/time-entries/${form.id}` as string, { method: 'PATCH', body })
    else await $fetch('/api/v1/time-entries', { method: 'POST', body: { ...body, ...(forOther.value ? { userId: who.value } : {}) } })
    if (mine === opening) dialog.value?.close()
    await Promise.all([refresh(), refreshTotals()])
  }
  catch (e) {
    const conflicts = (e as { data?: { data?: { conflicts?: { startedAt: string, endedAt: string | null }[] } } }).data?.data?.conflicts
    if (errorCode(e) === 'overlap' && conflicts?.length) {
      toasts.error(t('time.overlap', { ranges: conflicts.map(c => `${time(c.startedAt)}–${c.endedAt ? time(c.endedAt) : '…'}`).join(', ') }))
    }
    else if (errorCode(e) === 'overlap') toasts.error(t('errors.overlap_hidden'))
    else toasts.error(e)
  }
}
async function remove(e: Entry) {
  const other = e.userId !== me.value?.id
  const { ok, reason } = await ask({ title: t('time.deleteTitle'), text: `${e.taskTitle ?? t('common.hidden')} · ${time(e.startedAt)}–${e.endedAt ? time(e.endedAt) : ''}`, confirmLabel: t('common.delete'), danger: true, ...(other ? { reason: { label: t('time.reason'), help: t('time.reasonHelp'), required: true } } : {}) })
  if (!ok) return
  try { await $fetch(`/api/v1/time-entries/${e.id}` as string, { method: 'DELETE', query: reason ? { reason } : {} }); await Promise.all([refresh(), refreshTotals()]) }
  catch (err) { toasts.error(err) }
}
const csvUrl = computed(() => `/api/v1/exports/time-entries.csv?${new URLSearchParams({ ...range.value, ...(who.value ? { userId: who.value } : {}) })}`)
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('time.title')" :subtitle="formatDayRange(weekStart, addDays(weekStart, 6), locale)">
      <template #actions>
        <WeekToolbar v-model:week="weekStart" v-model:who="who" :users="users" :person-label="t('time.ofPerson')" />
        <a :href="csvUrl" class="btn btn-ghost btn-sm gap-2 max-sm:btn-circle" :aria-label="t('time.export')" :title="t('time.export')"><AppIcon name="download" :size="16" /><span class="max-sm:hidden">{{ t('time.export') }}</span></a>
        <button v-if="!forOther || me?.canEditOthersTime" class="btn btn-sm gap-2" @click="worked?.open()"><AppIcon name="plus" :size="16" />{{ t('worked.open') }}</button>
        <button v-if="!forOther || me?.canEditOthersTime" class="btn btn-primary btn-sm gap-2" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('time.add') }}</button>
      </template>
    </PageHeader>

    <!-- The week at a glance: total and one bar per day (the API's totals, drawn). -->
    <section class="card bg-base-100" :aria-label="t('time.week')">
      <div v-if="totalsError" class="card-body"><LoadError compact @retry="refreshTotals()" /></div>
      <div v-else class="card-body sm:flex-row sm:items-end gap-6">
        <div class="shrink-0">
          <div class="muted text-sm font-semibold">{{ t('time.totalClosed') }}</div>
          <div class="num text-3xl font-extrabold tracking-tight">{{ formatDuration(closedTotal) }}</div>
          <!-- The API's total counts closed sessions of the whole week: say so next to the number. -->
          <p class="muted text-meta mt-1 max-w-56">{{ hasOpen ? t('time.totalNoteOpen') : t('time.totalNote') }}</p>
        </div>
        <!-- No bars for a week with nothing closed: seven empty boxes say nothing. -->
        <ol v-if="closedTotal > 0" class="grid grid-cols-7 gap-2 flex-1 min-w-0">
          <li v-for="d in weekDays" :key="d.date" class="flex flex-col items-center gap-1.5 min-w-0">
            <div class="h-10 sm:h-16 w-full max-w-12 flex items-end rounded-md bg-base-200 overflow-hidden" aria-hidden="true">
              <div v-if="d.seconds" class="w-full rounded-md bg-[var(--tone-running)] border border-(--edge)" :style="{ height: `${Math.max(d.pct, 8)}%` }" />
            </div>
            <div class="text-xs text-center leading-tight" :class="{ 'font-bold': d.today }"><span class="block first-letter:uppercase">{{ d.label }}</span><span class="num muted block">{{ d.seconds ? hours(d.seconds) : '—' }}</span></div>
          </li>
        </ol>
      </div>
    </section>

    <!-- A project filter from the address, always visible and removable (the week's total above is of every project). -->
    <div v-if="qProject" class="flex flex-wrap items-center gap-2 text-sm" role="status">
      <span class="badge gap-1 h-auto py-0.5">{{ t('time.filterProject', { name: filterProject?.name ?? '…' }) }}<template v-if="qIssue"> · {{ t(`projectView.sessionsFilter.${qIssue}`) }}</template></span>
      <button type="button" class="btn btn-ghost btn-sm" @click="clearProjectFilter">{{ t('time.filterClear') }}</button>
      <NuxtLink :to="{ path: `/projects/${qProject}`, query: { tab: 'tracking', sessions: qIssue || 'open' } }" class="link link-hover">{{ t('time.backToProject') }}</NuxtLink>
    </div>
    <label class="label cursor-pointer gap-2 text-sm text-base-content w-fit"><input v-model="onlyReview" type="checkbox" class="checkbox checkbox-sm">{{ t('time.onlyReview') }}</label>

    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh(); refreshTotals()" /></div>
    <div v-else-if="!byDay.length" class="card bg-base-100">
      <!-- With the filter on, «nothing» only means nothing needs review: the week may well have sessions. -->
      <EmptyState v-if="onlyReview" icon="check" :title="t('time.noReviewTitle')" :text="t('time.noReviewText')">
        <button type="button" class="btn btn-sm" @click="onlyReview = false">{{ t('time.showAll') }}</button>
      </EmptyState>
      <EmptyState v-else icon="time" :title="t('time.emptyTitle')" :text="t('time.emptyText')">
        <button v-if="!forOther || me?.canEditOthersTime" class="btn btn-sm gap-2" @click="openNew"><AppIcon name="plus" :size="16" />{{ t('time.add') }}</button>
      </EmptyState>
    </div>
    <section v-for="[day, list] in byDay" :key="day" class="card bg-base-100">
      <div class="card-body">
        <h2 class="flex flex-wrap justify-between gap-x-4 items-baseline"><span class="section-title">{{ formatLongDay(day, locale) }}</span><span v-if="!totalsError" class="muted text-sm num">{{ t('time.dayTotal') }}: <span class="font-bold text-base-content">{{ formatDuration(dailyTotals.get(day) ?? 0) }}</span></span></h2>
        <ul class="rows">
          <li v-for="e in list" :key="e.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span class="num text-sm w-28 whitespace-nowrap max-sm:flex-1">{{ time(e.startedAt) }}–{{ e.endedAt ? time(e.endedAt) : t('time.running') }}</span>
            <span class="flex-1 min-w-40 max-sm:order-3"><template v-if="e.projectId"><span class="font-semibold block">{{ e.taskTitle }}</span><NuxtLink :to="`/projects/${e.projectId}`" class="muted text-meta link link-hover">{{ e.projectName }}</NuxtLink></template><span v-else class="italic muted">{{ t('common.hidden') }}</span></span>
            <span v-if="e.needsReview" class="badge badge-warning badge-sm gap-1 max-sm:order-3"><AppIcon name="warn" :size="12" />{{ t('time.needsReview') }}</span>
            <span v-if="!e.billable" class="badge badge-ghost badge-sm max-sm:order-3">{{ t('time.notBillable') }}</span>
            <!-- A closed month (month close): it can no longer be changed here; the reason, in words, for whoever asks. -->
            <span v-if="e.locked" class="badge badge-sm gap-1 max-sm:order-3" :title="t('time.lockedHelp')"><AppIcon name="lock" :size="12" />{{ t('time.locked') }}<span class="sr-only">. {{ t('time.lockedHelp') }}</span></span>
            <span class="text-xs muted max-sm:hidden">{{ t(`time.${e.source}`) }}</span>
            <span class="num font-bold w-24 text-right max-sm:order-2 max-sm:w-auto" :class="{ muted: !e.endedAt }">{{ formatDuration(seconds(e)) }}</span>
            <span class="flex w-[4.75rem] justify-end max-sm:order-4 max-sm:w-auto">
              <template v-if="!e.locked && (e.userId === me?.id || me?.canEditOthersTime)">
                <button class="btn btn-ghost btn-sm btn-circle" :aria-label="`${t('common.edit')}: ${e.taskTitle ?? ''} ${time(e.startedAt)}`" :title="t('common.edit')" @click="openEdit(e)"><AppIcon name="edit" :size="16" /></button>
                <button v-if="e.endedAt" class="btn btn-ghost btn-sm btn-circle" :aria-label="`${t('common.delete')}: ${e.taskTitle ?? ''} ${time(e.startedAt)}`" :title="t('common.delete')" @click="remove(e)"><AppIcon name="trash" :size="16" /></button>
              </template>
            </span>
          </li>
        </ul>
      </div>
    </section>

    <AddWorkedTime ref="worked" :user-id="forOther ? who : undefined" :user-name="forOther ? users?.find(u => u.id === who)?.name : undefined" @saved="refresh(); refreshTotals()" />
    <dialog ref="dialog" class="modal" aria-labelledby="time-dialog-title">
      <form class="modal-box flex flex-col gap-4" v-submit="submit">
        <h2 id="time-dialog-title" class="font-semibold">{{ form.id ? t('time.edit') : t('time.add') }}</h2>
        <label class="form-control"><span class="label">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" :required="!form.id" /></label>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('common.date') }}</span><input v-model="form.date" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('time.start') }}</span><input v-model="form.start" type="time" required class="input input-sm w-full"></label>
        </div>
        <label v-if="startAmbiguous" class="form-control"><span class="label">{{ t('time.repeatedHour', { time: form.start }) }}</span>
          <select v-model.number="folds.start" class="select select-sm w-full"><option :value="0">{{ t('time.summerTime') }}</option><option :value="1">{{ t('time.winterTime') }}</option></select>
        </label>
        <div v-if="!form.open" class="grid grid-cols-2 gap-3">
          <label class="form-control"><span class="label">{{ t('time.endDate') }}</span><input v-model="form.endDate" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('time.end') }}</span><input v-model="form.end" type="time" required class="input input-sm w-full"></label>
        </div>
        <label v-if="endAmbiguous" class="form-control"><span class="label">{{ t('time.repeatedHour', { time: form.end }) }}</span>
          <select v-model.number="folds.end" class="select select-sm w-full"><option :value="0">{{ t('time.summerTime') }}</option><option :value="1">{{ t('time.winterTime') }}</option></select>
        </label>
        <label class="form-control"><span class="label">{{ t('common.notes') }}</span><input v-model="form.note" maxlength="2000" class="input input-sm w-full"></label>
        <label class="label cursor-pointer gap-2 w-fit text-sm"><input v-model="form.billable" type="checkbox" class="checkbox checkbox-sm">{{ t('time.billable') }}</label>
        <label v-if="forOther" class="form-control"><span class="label">{{ t('time.reason') }}</span><input v-model="form.reason" required maxlength="500" class="input input-sm w-full" aria-describedby="reason-help"><span id="reason-help" class="text-meta muted">{{ t('time.reasonHelp') }}</span></label>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm">{{ t('common.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>
