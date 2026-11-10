<script setup lang="ts">
import type { Entry } from '~/composables/useTimer'
import type { EntryForm } from '~/utils/time-math'
const { t, locale } = useI18n()
useHead({ title: t('time.title') })
const tz = useTz()
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const { weekStart, range } = useWeekRange('time')
const who = usePersistedRef('time.who', '')
const onlyReview = usePersistedRef('time.review', false)
const { data: users } = await useFetch('/api/v1/users')
const { data: entries, refresh } = await useFetch<Entry[]>('/api/v1/time-entries', {
  query: computed(() => ({ ...range.value, userId: who.value || undefined, needsReview: onlyReview.value ? 'true' : undefined })),
})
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
const seconds = (e: Entry) => e.durationSeconds ?? (Date.now() - new Date(e.startedAt).getTime()) / 1000
// Totals come from the API (split at local midnight, clipped to the week) — the same numbers an agent gets.
const { data: totals, refresh: refreshTotals } = await useFetch('/api/v1/time-entries/totals', {
  query: computed(() => ({ fromDate: weekStart.value, toDate: addDays(weekStart.value, 7), userId: who.value || undefined })),
})
const dailyTotals = computed(() => new Map((totals.value?.days ?? []).map(d => [d.date, d.seconds])))
const closedTotal = computed(() => totals.value?.totalSeconds ?? 0)
const dayLabel = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)

// ---- form
const dialog = ref<HTMLDialogElement>()
const form = reactive({ id: '', open: false, taskId: '', date: '', start: '09:00', endDate: '', end: '10:00', note: '', billable: true, reason: '' })
// Wall-clock fields as first shown: untouched fields are not re-derived (keeps seconds, multi-day ends, DST instants).
const original = ref<EntryForm | null>(null)
const originalTask = ref('')
// Repeated DST hour: which occurrence (0 = summer time, 1 = winter time). Asked only when the time is ambiguous.
const folds = reactive<{ start: 0 | 1, end: 0 | 1 }>({ start: 0, end: 0 })
const startAmbiguous = computed(() => isAmbiguous(form.date, form.start, tz.value))
const endAmbiguous = computed(() => !form.open && isAmbiguous(form.endDate, form.end, tz.value))
function openNew() {
  const today = todayInTz(tz.value)
  Object.assign(form, { id: '', open: false, taskId: '', date: today, start: '09:00', endDate: today, end: '10:00', note: '', billable: true, reason: '' })
  original.value = null
  Object.assign(folds, { start: 0, end: 0 })
  originalTask.value = ''
  dialog.value?.showModal()
}
function openEdit(e: Entry) {
  const fields = entryFormFields(e.startedAt, e.endedAt, tz.value)
  Object.assign(form, { id: e.id, open: !e.endedAt, taskId: e.taskId, ...fields, note: e.note ?? '', billable: e.billable, reason: '' })
  original.value = { ...fields }
  Object.assign(folds, { start: 0, end: 0 })
  originalTask.value = e.taskId
  dialog.value?.showModal()
}
watch(() => form.date, (d, prev) => { if (!form.id && form.endDate === prev) form.endDate = d })
async function submit() {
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
    if (form.id) await $fetch(`/api/v1/time-entries/${form.id}`, { method: 'PATCH', body })
    else await $fetch('/api/v1/time-entries', { method: 'POST', body: { ...body, ...(forOther.value ? { userId: who.value } : {}) } })
    dialog.value?.close()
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
  if (!confirm(t('common.confirmDelete'))) return
  const reason = e.userId !== me.value?.id ? prompt(t('time.reason')) ?? '' : ''
  try { await $fetch(`/api/v1/time-entries/${e.id}`, { method: 'DELETE', query: reason ? { reason } : {} }); await Promise.all([refresh(), refreshTotals()]) }
  catch (err) { toasts.error(err) }
}
const csvUrl = computed(() => `/api/v1/exports/time-entries.csv?${new URLSearchParams({ ...range.value, ...(who.value ? { userId: who.value } : {}) })}`)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('time.title') }}</h1>
      <WeekToolbar v-model:week="weekStart" v-model:who="who" :users="users" :person-label="t('time.ofPerson')" />
      <a :href="csvUrl" class="btn btn-ghost btn-sm">{{ t('time.export') }}</a>
      <button v-if="!forOther || me?.canEditOthersTime" class="btn btn-primary btn-sm" @click="openNew">{{ t('time.add') }}</button>
    </div>
    <div class="flex flex-wrap items-center gap-4 text-sm">
      <span>{{ weekStart }} → {{ addDays(weekStart, 6) }}</span>
      <span class="font-semibold">{{ t('time.total') }}: {{ formatDuration(closedTotal) }}</span>
      <label class="label cursor-pointer gap-2"><input v-model="onlyReview" type="checkbox" class="checkbox checkbox-sm">{{ t('time.onlyReview') }}</label>
    </div>

    <p v-if="!byDay.length" class="opacity-70">{{ t('common.empty') }}</p>
    <section v-for="[day, list] in byDay" :key="day" class="card bg-base-100 border border-base-300">
      <div class="card-body p-3">
        <h2 class="flex justify-between text-sm font-semibold"><span class="first-letter:uppercase">{{ dayLabel(day) }}</span><span>{{ t('time.dayTotal') }}: {{ formatDuration(dailyTotals.get(day) ?? 0) }}</span></h2>
        <ul class="divide-y divide-base-200">
          <li v-for="e in list" :key="e.id" class="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span class="font-mono tabular-nums w-32 whitespace-nowrap">{{ time(e.startedAt) }}–{{ e.endedAt ? time(e.endedAt) : t('time.running') }}</span>
            <span class="w-24 font-medium" :class="{ 'opacity-70': !e.endedAt }">{{ formatDuration(seconds(e)) }}</span>
            <span class="flex-1 min-w-40"><template v-if="e.projectId"><span class="font-medium">{{ e.taskTitle }}</span> <NuxtLink :to="`/projects/${e.projectId}`" class="opacity-70 link link-hover">· {{ e.projectName }}</NuxtLink></template><span v-else class="italic opacity-70">{{ t('common.hidden') }}</span></span>
            <span v-if="e.needsReview" class="badge badge-warning badge-sm">⚠ {{ t('time.needsReview') }}</span>
            <span v-if="!e.billable" class="badge badge-ghost badge-sm">no {{ t('time.billable').toLowerCase() }}</span>
            <span class="text-xs opacity-70">{{ t(`time.${e.source}`) }}</span>
            <span v-if="e.userId === me?.id || me?.canEditOthersTime" class="flex gap-1">
              <button class="btn btn-ghost btn-xs" @click="openEdit(e)">{{ t('common.edit') }}</button>
              <button v-if="e.endedAt" class="btn btn-ghost btn-xs" @click="remove(e)">{{ t('common.delete') }}</button>
            </span>
          </li>
        </ul>
      </div>
    </section>

    <dialog ref="dialog" class="modal" aria-labelledby="time-dialog-title">
      <form class="modal-box flex flex-col gap-2" @submit.prevent="submit">
        <h2 id="time-dialog-title" class="font-semibold">{{ form.id ? t('time.edit') : t('time.add') }}</h2>
        <label class="form-control"><span class="label text-sm">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" :required="!form.id" /></label>
        <div class="grid grid-cols-3 gap-2">
          <label class="form-control"><span class="label text-sm">{{ t('common.date') }}</span><input v-model="form.date" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('time.start') }}</span><input v-model="form.start" type="time" required class="input input-sm w-full"></label>
        </div>
        <label v-if="startAmbiguous" class="form-control"><span class="label text-sm">{{ t('time.repeatedHour', { time: form.start }) }}</span>
          <select v-model.number="folds.start" class="select select-sm w-full"><option :value="0">{{ t('time.summerTime') }}</option><option :value="1">{{ t('time.winterTime') }}</option></select>
        </label>
        <div v-if="!form.open" class="grid grid-cols-3 gap-2">
          <label class="form-control"><span class="label text-sm">{{ t('time.endDate') }}</span><input v-model="form.endDate" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('time.end') }}</span><input v-model="form.end" type="time" required class="input input-sm w-full"></label>
        </div>
        <label v-if="endAmbiguous" class="form-control"><span class="label text-sm">{{ t('time.repeatedHour', { time: form.end }) }}</span>
          <select v-model.number="folds.end" class="select select-sm w-full"><option :value="0">{{ t('time.summerTime') }}</option><option :value="1">{{ t('time.winterTime') }}</option></select>
        </label>
        <label class="form-control"><span class="label text-sm">{{ t('common.notes') }}</span><input v-model="form.note" maxlength="2000" class="input input-sm w-full"></label>
        <label class="label cursor-pointer gap-2 w-fit text-sm"><input v-model="form.billable" type="checkbox" class="checkbox checkbox-sm">{{ t('time.billable') }}</label>
        <label v-if="forOther" class="form-control"><span class="label text-sm">{{ t('time.reason') }}</span><input v-model="form.reason" required maxlength="500" class="input input-sm w-full" aria-describedby="reason-help"><span id="reason-help" class="text-xs opacity-70">{{ t('time.reasonHelp') }}</span></label>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm">{{ t('common.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>
