<script setup lang="ts">
// «Add time worked» (task-hours-by-day 06–08): forgotten time on one task, one row per day. A total is optional and
// only fills the rows («Spread»); the rows decide. Where each row goes is the server's answer (a preview, asked again
// as the rows change); saving adds every row or none. From the task sheet the task is given; from Time it is chosen,
// and with the permission it can be someone else's time, with a reason.
interface Row { key: number, date: string, duration: string, startTime: string }
interface Placed { index: number, startedAt: string | null, endedAt: string | null, error: { code: string, largestGapMinutes?: number } | null }
interface Batch { preview: boolean, totalMinutes: number, rows: Placed[], entries: unknown[] }
const props = defineProps<{ taskId?: string, taskTitle?: string, userId?: string, userName?: string }>()
const emit = defineEmits<{ saved: [] }>()
const { t, locale } = useI18n()
const tz = useTz()
const toasts = useToasts()
const dialog = ref<HTMLDialogElement>()
const isOpen = ref(false)
const form = reactive({ taskId: '', total: '', note: '', billable: true, reason: '' })
const rows = ref<Row[]>([])
const placed = ref<(Placed | null)[]>([])
const checking = ref(false)
const busy = ref(false)
let keySeq = 0
let idempotencyKey = ''

const forOther = computed(() => !!props.userId)
const minutesOf = (r: Row) => parseDuration(r.duration)
const totalMinutes = computed(() => (form.total.trim() ? parseDuration(form.total) : null))
const sum = computed(() => rows.value.reduce((n, r) => n + (minutesOf(r) ?? 0), 0))
const allValid = computed(() => !!form.taskId && rows.value.length > 0 && rows.value.every(r => r.date && (minutesOf(r) ?? 0) > 0))
const mismatch = computed(() => totalMinutes.value && allValid.value && sum.value !== totalMinutes.value)
const ready = computed(() => allValid.value && placed.value.length === rows.value.length && placed.value.every(p => p && !p.error))
const failing = computed(() => placed.value.filter(p => p?.error).length)

/** The working day before `date` (Monday → Friday). */
function workdayBefore(date: string) {
  let d = addDays(date, -1)
  while ([0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) d = addDays(d, -1)
  return d
}
const newRow = (date: string): Row => ({ key: ++keySeq, date, duration: '', startTime: '' })

function open() {
  Object.assign(form, { taskId: props.taskId ?? '', total: '', note: '', billable: true, reason: '' })
  rows.value = [newRow(todayInTz(tz.value))]
  placed.value = []
  idempotencyKey = crypto.randomUUID()
  isOpen.value = true
  nextTick(() => dialog.value?.showModal())
}
defineExpose({ open })
function closeDialog() { dialog.value?.close() }

async function addDay() {
  const last = rows.value.at(-1)?.date ?? todayInTz(tz.value)
  rows.value.push(newRow(workdayBefore(last)))
  await nextTick()
  document.getElementById(`worked-duration-${rows.value.at(-1)!.key}`)?.focus()
}
async function removeRow(i: number) {
  rows.value.splice(i, 1)
  await nextTick()
  document.getElementById(`worked-duration-${rows.value[Math.min(i, rows.value.length - 1)]!.key}`)?.focus()
}
function spread() {
  const total = totalMinutes.value
  if (!total) return
  spreadMinutes(total, rows.value.length).forEach((m, i) => { rows.value[i]!.duration = hhmm(m) })
}

function body(preview: boolean) {
  return {
    taskId: form.taskId, preview, note: form.note.trim() || null, billable: form.billable,
    ...(forOther.value ? { userId: props.userId, reason: form.reason.trim() } : {}),
    rows: rows.value.map(r => ({ date: r.date, minutes: minutesOf(r)!, ...(r.startTime ? { startTime: r.startTime } : {}) })),
  }
}

// The preview follows the rows, a moment after the last change; an older answer never overwrites a newer one.
let asked = 0
let timer: ReturnType<typeof setTimeout> | undefined
watch([rows, () => form.taskId], () => {
  placed.value = []
  clearTimeout(timer)
  if (!isOpen.value || !allValid.value) return
  timer = setTimeout(previewNow, 350)
}, { deep: true })
async function previewNow() {
  const mine = ++asked
  checking.value = true
  try {
    const res = await $fetch<Batch>('/api/v1/time-entries/batch' as string, { method: 'POST', body: body(true) })
    if (mine === asked) placed.value = res.rows
  }
  catch (e) { if (mine === asked) toasts.error(e) }
  finally { if (mine === asked) checking.value = false }
}

const time = (iso: string) => hhmm(toZoned(iso, tz.value).minutes)
function rowNote(i: number) {
  const r = rows.value[i]!
  if (r.duration.trim() && !minutesOf(r)) return { error: true, text: t('worked.badDuration') }
  const p = placed.value[i]
  if (!p) return null
  if (!p.error) return { error: false, text: t('worked.placed', { from: time(p.startedAt!), to: time(p.endedAt!) }) }
  if (p.error.code === 'no_gap') return { error: true, text: t('errors.no_gap', { gap: formatMinutes(p.error.largestGapMinutes ?? 0) }) }
  return { error: true, text: t(`errors.${p.error.code}`) }
}
const dayLabel = (date: string) => formatDay(date, locale.value, todayInTz(tz.value))

async function save() {
  if (!allValid.value || busy.value) return
  busy.value = true
  try {
    const res = await $fetch<Batch>('/api/v1/time-entries/batch' as string, { method: 'POST', body: body(false), headers: { 'idempotency-key': idempotencyKey } })
    toasts.success(t('worked.saved', { n: res.entries.length, total: formatMinutes(res.totalMinutes) }, res.entries.length))
    closeDialog()
    emit('saved')
  }
  catch (e) {
    const data = (e as { data?: { data?: { code?: string, rows?: Placed[] } } }).data?.data
    if (data?.code === 'batch_rejected' && data.rows) {
      placed.value = data.rows
      idempotencyKey = crypto.randomUUID() // a new try is a new request
    }
    toasts.error(e)
  }
  finally { busy.value = false }
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save() }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="worked-title" @close="isOpen = false">
      <form v-if="isOpen" class="modal-box flex flex-col gap-4 max-w-2xl" v-submit="save" @keydown="onKeydown">
        <div>
          <h2 id="worked-title" class="section-title">{{ t('worked.title') }}<span v-if="taskTitle" class="font-normal">: {{ taskTitle }}</span></h2>
          <p class="text-sm muted mt-1">{{ t('worked.intro') }}</p>
          <p v-if="userName" class="text-sm mt-1">{{ t('worked.forPerson', { name: userName }) }}</p>
        </div>
        <label v-if="!taskId" class="form-control"><span class="label">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" required /></label>

        <div class="flex flex-wrap items-end gap-2">
          <label class="form-control"><span class="label">{{ t('worked.total') }}</span><input v-model="form.total" inputmode="decimal" class="input input-sm w-32" aria-describedby="worked-total-help"></label>
          <button type="button" class="btn btn-sm" :disabled="!totalMinutes" @click="spread">{{ t('worked.spread') }}</button>
          <span id="worked-total-help" class="text-meta muted basis-full">{{ t('worked.totalHelp') }}</span>
        </div>

        <ol class="flex flex-col gap-3" :aria-label="t('worked.days')">
          <li v-for="(r, i) in rows" :key="r.key" class="grid grid-cols-2 sm:grid-cols-[1fr_7rem_7rem_auto] gap-x-3 gap-y-1 items-end border-t border-[var(--line)] pt-3 first:border-0 first:pt-0">
            <label class="form-control col-span-2 sm:col-span-1"><span class="label">{{ t('worked.day') }}</span><input :id="`worked-date-${r.key}`" v-model="r.date" type="date" required class="input input-sm w-full" :max="todayInTz(tz)"></label>
            <label class="form-control"><span class="label">{{ t('worked.duration') }}</span><input :id="`worked-duration-${r.key}`" v-model="r.duration" required inputmode="decimal" placeholder="2:30" class="input input-sm w-full" :aria-invalid="rowNote(i)?.error || undefined" :aria-describedby="`worked-note-${r.key}`"></label>
            <label class="form-control"><span class="label">{{ t('worked.start') }}</span><input :id="`worked-start-${r.key}`" v-model="r.startTime" type="time" class="input input-sm w-full" :aria-describedby="`worked-note-${r.key}`"></label>
            <button v-if="rows.length > 1" type="button" class="btn btn-ghost btn-sm btn-circle max-sm:col-span-2 max-sm:justify-self-end" :aria-label="t('worked.remove', { day: dayLabel(r.date) })" :title="t('worked.remove', { day: dayLabel(r.date) })" @click="removeRow(i)"><AppIcon name="trash" :size="16" /></button>
            <p :id="`worked-note-${r.key}`" class="col-span-2 sm:col-span-4 text-meta min-h-5" :class="rowNote(i)?.error ? 'text-error font-semibold' : 'muted'">
              <template v-if="rowNote(i)"><AppIcon v-if="rowNote(i)!.error" name="warn" :size="12" class="inline align-[-1px] mr-1" />{{ rowNote(i)!.text }}</template>
            </p>
          </li>
        </ol>
        <div><button type="button" class="btn btn-sm gap-2" @click="addDay"><AppIcon name="plus" :size="16" />{{ t('worked.addDay') }}</button></div>

        <p class="text-sm num">{{ t('worked.sum', { sum: formatMinutes(sum) }) }}</p>
        <p v-if="mismatch" class="text-sm font-semibold"><AppIcon name="warn" :size="14" class="inline align-[-2px] mr-1" />{{ t('worked.mismatch', { sum: formatMinutes(sum), total: formatMinutes(totalMinutes!) }) }}</p>

        <label class="form-control"><span class="label">{{ t('common.notes') }}</span><input v-model="form.note" maxlength="2000" class="input input-sm w-full"></label>
        <label class="label cursor-pointer gap-2 w-fit text-sm"><input v-model="form.billable" type="checkbox" class="checkbox checkbox-sm">{{ t('time.billable') }}</label>
        <label v-if="forOther" class="form-control"><span class="label">{{ t('time.reason') }}</span><input v-model="form.reason" required maxlength="500" class="input input-sm w-full" aria-describedby="worked-reason-help"><span id="worked-reason-help" class="text-meta muted">{{ t('time.reasonHelp') }}</span></label>

        <p class="text-sm" role="status">
          <template v-if="checking">{{ t('worked.checking') }}</template>
          <template v-else-if="failing">{{ t('worked.notReady', failing) }}</template>
          <template v-else-if="ready">{{ t('worked.ready', rows.length) }}</template>
        </p>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="closeDialog">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="busy || !ready" :aria-keyshortcuts="'Control+Enter Meta+Enter'">{{ t('worked.save', { total: formatMinutes(sum) }) }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>
