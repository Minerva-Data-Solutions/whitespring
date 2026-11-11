<script setup lang="ts">
interface Block { id: string, userId: string, taskId: string, taskTitle: string | null, projectId: string | null, projectName: string | null, startsAt: string, endsAt: string, note: string | null, version: number, hasOverlap?: boolean }

const { t, locale } = useI18n()
useHead({ title: t('planning.title') })
const tz = useTz()
const me = useMe()
const toasts = useToasts()
const PX = 0.8 // px per minute (48 px per hour)
const SNAP = 15

const { weekStart, days, range } = useWeekRange('planning')
const who = usePersistedRef('planning.who', '')
const { data: users } = await useFetch('/api/v1/users')
const { data: blocks, refresh: refreshBlocks } = await useFetch<Block[]>('/api/v1/planned-blocks', { query: computed(() => ({ ...range.value, userId: who.value || undefined })) })
interface Load { people: { userId: string, userName: string, days: { date: string, minutes: number }[] }[] }
const { data: load, refresh: refreshLoad } = await useFetch<Load>('/api/v1/planning/load', { query: computed(() => ({ from: weekStart.value, to: addDays(weekStart.value, 7) })) })
// Busy time of the viewed person's connected calendar (calendari-real 02): intervals only, never titles.
const { data: calendarBusy, refresh: refreshBusy } = await useFetch<{ startsAt: string, endsAt: string, tentative: boolean }[]>('/api/v1/planned-blocks/busy', { query: computed(() => ({ ...range.value, userId: who.value || undefined })), default: () => [] })
const refresh = () => Promise.all([refreshBlocks(), refreshLoad(), refreshBusy()])
const shownLoad = computed(() => load.value?.people.find(p => p.userId === (who.value || me.value?.id)))
const loadOf = (date: string) => shownLoad.value?.days.find(d => d.date === date)?.minutes ?? 0
const hours = (min: number) => (min ? formatDuration(min * 60) : '—')

const dayLabel = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const toneOf = computed(() => projectTones((blocks.value ?? []).map(b => b.projectId)))
const placed = computed(() => (blocks.value ?? []).map((b) => {
  const s = toZoned(b.startsAt, tz.value)
  const e = toZoned(b.endsAt, tz.value)
  const endMin = e.date === s.date ? e.minutes : 1440
  const overlap = (blocks.value ?? []).some(o => o.id !== b.id && o.userId === b.userId && o.startsAt < b.endsAt && o.endsAt > b.startsAt)
  return { ...b, day: days.value.indexOf(s.date), start: s.minutes, end: endMin, overlap }
}).filter(b => b.day >= 0))

/** Busy intervals cut per day column. */
const busyPlaced = computed(() => (calendarBusy.value ?? []).flatMap((b, i) => days.value.map((d, day) => {
  const s = toZoned(b.startsAt, tz.value)
  const e = toZoned(b.endsAt, tz.value)
  if (s.date > d || e.date < d || (e.date === d && e.minutes === 0)) return null
  const start = s.date === d ? s.minutes : 0
  const end = e.date === d ? e.minutes : 1440
  return end > start ? { key: `${i}-${day}`, day, start, end, tentative: b.tentative } : null
}).filter(x => x !== null)))

// ---- drag / resize (pointer). Everything is also possible through the form.
const grid = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const drag = ref<{ id: string, mode: 'move' | 'resize', x: number, y: number, dMin: number, dDay: number, moved: boolean } | null>(null)
onMounted(() => scroller.value?.scrollTo({ top: 8 * 60 * PX }))

function onDown(ev: PointerEvent, b: { id: string }, mode: 'move' | 'resize') {
  if (ev.button !== 0) return
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  drag.value = { id: b.id, mode, x: ev.clientX, y: ev.clientY, dMin: 0, dDay: 0, moved: false }
}
function onMove(ev: PointerEvent) {
  const d = drag.value
  if (!d) return
  const colW = (grid.value?.clientWidth ?? 700) / 7
  d.dMin = Math.round((ev.clientY - d.y) / PX / SNAP) * SNAP
  d.dDay = d.mode === 'move' ? Math.round((ev.clientX - d.x) / colW) : 0
  if (Math.abs(ev.clientY - d.y) > 3 || Math.abs(ev.clientX - d.x) > 3) d.moved = true
}
async function onUp(b: Block & { day: number, start: number, end: number }) {
  const d = drag.value
  drag.value = null
  if (!d) return
  if (!d.moved) return openEdit(b)
  // Duration comes from the stored instants, not the height clipped at midnight.
  const dDay = Math.min(Math.max(b.day + d.dDay, 0), 6) - b.day
  await save({ id: b.id, version: b.version }, movedBlock(b, d.mode, d.dMin, dDay, tz.value, SNAP))
}
const view = (b: { id: string, day: number, start: number, end: number }) => {
  const d = drag.value?.id === b.id ? drag.value : null
  const start = b.start + (d?.mode === 'move' ? d.dMin : 0)
  const end = b.end + (d ? d.dMin : 0)
  return { day: b.day + (d?.dDay ?? 0), top: start * PX, height: Math.max((end - start) * PX, SNAP * PX) }
}

// ---- keyboard on a focused block: arrows move (15 min / 1 day), Shift+↑↓ resizes, d copies to the next day,
// Supr deletes, Retorn edits. Keys never reach the global shortcuts (← → would change the week).
const busy = ref(false)
async function onBlockKey(ev: KeyboardEvent, b: Block & { day: number, start: number, end: number }) {
  const k = ev.key
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Backspace', 'd', 'Enter'].includes(k) || ev.metaKey || ev.ctrlKey || ev.altKey) return
  ev.preventDefault()
  ev.stopPropagation()
  if (k === 'Enter') return openEdit(b)
  if (busy.value) return
  busy.value = true
  try {
    if (k === 'Delete' || k === 'Backspace') { if (confirm(t('common.confirmDelete'))) await removeBlock(b.id); return }
    if (k === 'd') { await copy(b.id, [1]); return }
    const vertical = k === 'ArrowUp' || k === 'ArrowDown'
    const sign = k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1
    if (!vertical && (b.day + sign < 0 || b.day + sign > 6)) return
    await save({ id: b.id, version: b.version }, movedBlock(b, vertical && ev.shiftKey ? 'resize' : 'move', vertical ? sign * SNAP : 0, vertical ? 0 : sign, tz.value, SNAP))
    await nextTick()
    document.querySelector<HTMLElement>(`[data-block="${b.id}"]`)?.focus()
  }
  finally { busy.value = false }
}

async function copy(id: string, days: number[]) {
  try {
    const res = await $fetch<{ hasOverlap: boolean }[]>(`/api/v1/planned-blocks/${id}/copies` as string, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { days } })
    toasts.success(t('planning.copied', { n: res.length }))
    if (res.some(r => r.hasOverlap)) toasts.warning(t('planning.overlapCopies'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
const copyPreset = ref('1')
/** Offsets in days for the copy presets, from the block's local date. */
function presetDays(preset: string, date: string) {
  const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7 // 0 = Monday
  if (preset === 'weekdays') return Array.from({ length: Math.max(4 - dow, 0) }, (_, i) => i + 1)
  if (preset === 'weeks4') return [7, 14, 21, 28]
  return [Number(preset)]
}
async function copyFromForm() {
  const days = presetDays(copyPreset.value, form.date)
  if (!days.length) return toasts.warning(t('planning.noWeekdaysLeft'))
  dialog.value?.close()
  await copy(form.id, days)
}

// ---- form (keyboard-accessible alternative)
const dialog = ref<HTMLDialogElement>()
const form = reactive({ id: '', version: 0, taskId: '', originalTaskId: '', date: '', time: '09:00', duration: 60, note: '' })
function openNew(date = todayInTz(tz.value), minutes = 9 * 60) {
  Object.assign(form, { id: '', version: 0, taskId: '', originalTaskId: '', date, time: hhmm(minutes), duration: 60, note: '' })
  dialog.value?.showModal()
}
function openEdit(b: Block & { start: number, end: number }) {
  const s = toZoned(b.startsAt, tz.value)
  Object.assign(form, { id: b.id, version: b.version, taskId: b.taskId, originalTaskId: b.taskId, date: s.date, time: hhmm(s.minutes), duration: Math.round((new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000), note: b.note ?? '' })
  dialog.value?.showModal()
}
function onGridClick(ev: MouseEvent, day: string) {
  if ((ev.target as HTMLElement).closest('[data-block]')) return
  const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect()
  openNew(day, Math.floor((ev.clientY - rect.top) / PX / 30) * 30)
}

async function save(target: { id?: string, version?: number }, body: Record<string, unknown>) {
  // Optimistic move: the block lands where it was dropped right away; the server's answer (or a refresh) corrects it.
  if (target.id && typeof body.startsAt === 'string' && typeof body.endsAt === 'string')
    blocks.value = (blocks.value ?? []).map(x => (x.id === target.id ? { ...x, startsAt: body.startsAt as string, endsAt: body.endsAt as string } : x))
  try {
    const res = target.id
      ? await $fetch<Block>(`/api/v1/planned-blocks/${target.id}`, { method: 'PATCH', body: { version: target.version, ...body } })
      : await $fetch<Block>('/api/v1/planned-blocks', { method: 'POST', body: { ...body, ...(who.value && who.value !== me.value?.id ? { userId: who.value } : {}) } })
    if (res.hasOverlap) toasts.warning(t('planning.overlap'))
    if ((res as { overlapsBusy?: boolean }).overlapsBusy) toasts.warning(t('planning.busyWarning'))
  }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function submitForm() {
  const start = fromZoned(form.date, parseHhmm(form.time), tz.value)
  const end = new Date(start.getTime() + form.duration * 60000)
  dialog.value?.close()
  await save(form.id ? { id: form.id, version: form.version } : {}, { ...(form.id && form.taskId === form.originalTaskId ? {} : { taskId: form.taskId }), startsAt: start.toISOString(), endsAt: end.toISOString(), note: form.note || null })
}
async function removeBlock(id: string) {
  try { await $fetch(`/api/v1/planned-blocks/${id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove() {
  if (!confirm(t('common.confirmDelete'))) return
  dialog.value?.close()
  await removeBlock(form.id)
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('planning.title') }}</h1>
      <WeekToolbar v-model:week="weekStart" v-model:who="who" :users="users" :person-label="t('planning.whose')" />
      <button class="btn btn-primary btn-sm" @click="openNew()">{{ t('planning.newBlock') }}</button>
    </div>
    <p class="text-xs opacity-70">{{ t('planning.keyboardHint') }} {{ t('planning.dueUnchanged') }}</p>

    <details v-if="(load?.people.length ?? 0) > 1" class="card bg-base-100 border border-base-300">
      <summary class="cursor-pointer px-4 py-2 text-sm font-medium">{{ t('planning.teamLoad') }}</summary>
      <div class="overflow-x-auto px-2 pb-2">
        <table class="table table-xs">
          <caption class="sr-only">{{ t('planning.teamLoad') }}</caption>
          <thead><tr><th scope="col">{{ t('planning.person') }}</th><th v-for="d in days" :key="d" scope="col" class="text-right">{{ dayLabel(d) }}</th><th scope="col" class="text-right">{{ t('planning.week') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in load!.people" :key="p.userId" :class="{ 'bg-base-200': p.userId === (who || me?.id) }">
              <th scope="row"><button type="button" class="link link-hover" @click="who = p.userId === me?.id ? '' : p.userId">{{ p.userName }}</button></th>
              <td v-for="d in p.days" :key="d.date" class="text-right tabular-nums">{{ hours(d.minutes) }}</td>
              <td class="text-right tabular-nums font-medium">{{ hours(p.days.reduce((a, d) => a + d.minutes, 0)) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="text-xs opacity-70 px-2">{{ t('planning.loadHelp') }}</p>
      </div>
    </details>

    <div class="card bg-base-100 border border-base-300 overflow-hidden">
      <div class="overflow-x-auto">
        <div class="min-w-[720px]">
          <div class="grid grid-cols-[3rem_repeat(7,1fr)] border-b border-base-300 text-xs font-medium">
            <div />
            <div v-for="d in days" :key="d" class="p-2 text-center" :class="{ 'font-bold underline decoration-primary decoration-2 underline-offset-4': d === todayInTz(tz) }" :aria-current="d === todayInTz(tz) ? 'date' : undefined">
              <div>{{ dayLabel(d) }}</div>
              <div class="font-normal opacity-70 tabular-nums"><span class="sr-only">{{ t('planning.planned') }}: </span>{{ hours(loadOf(d)) }}</div>
            </div>
          </div>
          <div ref="scroller" class="h-[calc(100vh-15rem)] min-h-96 overflow-y-auto">
            <div class="grid grid-cols-[3rem_1fr] relative" :style="{ height: `${1440 * PX}px` }">
              <div class="relative text-[10px] opacity-70">
                <div v-for="h in 24" :key="h" class="absolute right-1" :style="{ top: `${(h - 1) * 60 * PX}px` }">{{ hhmm((h - 1) * 60) }}</div>
              </div>
              <div ref="grid" class="grid grid-cols-7 relative" @pointermove="onMove">
                <div v-for="d in days" :key="d" class="relative border-l border-base-200 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_47px,var(--color-base-200)_47px,var(--color-base-200)_48px)]" @click="onGridClick($event, d)" />
                <!-- Busy time from the connected calendar: drawn under the blocks, not interactive, text says it (not only colour). -->
                <div
                  v-for="b in busyPlaced" :key="b.key"
                  class="absolute pointer-events-none rounded-sm border border-dashed border-base-content/40 bg-[repeating-linear-gradient(45deg,transparent_0,transparent_6px,color-mix(in_oklab,var(--color-base-content)_12%,transparent)_6px,color-mix(in_oklab,var(--color-base-content)_12%,transparent)_12px)] text-[10px] px-1 overflow-hidden"
                  :style="{ top: `${b.start * PX}px`, height: `${Math.max((b.end - b.start) * PX, 8)}px`, left: `calc(${b.day} * 100% / 7 + 1px)`, width: 'calc(100% / 7 - 2px)' }"
                >
                  <span class="opacity-80">{{ b.tentative ? t('planning.busyTentative') : t('planning.busy') }} {{ hhmm(b.start) }}–{{ hhmm(b.end % 1440) }}</span>
                </div>
                <button
                  v-for="b in placed" :key="b.id" :data-block="b.id" type="button" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown d Delete Enter"
                  class="absolute flex flex-col items-stretch justify-start rounded-md border-l-4 text-left text-xs leading-snug px-1.5 py-1 overflow-hidden touch-none cursor-grab focus-visible:ring-2"
                  :class="[toneOf(b.projectId), { 'ring-2 ring-warning': b.overlap, 'opacity-70': drag?.id === b.id }]"
                  :style="{ top: `${view(b).top}px`, height: `${view(b).height}px`, left: `calc(${view(b).day} * 100% / 7 + 2px)`, width: 'calc(100% / 7 - 6px)' }"
                  @pointerdown="onDown($event, b, 'move')" @pointerup="onUp(b)" @keydown="onBlockKey($event, b)"
                >
                  <div class="font-semibold truncate" :class="{ 'italic opacity-85': !b.taskTitle }">{{ b.taskTitle ?? t('common.hidden') }}</div>
                  <div class="truncate opacity-85">{{ b.projectName }}</div>
                  <span v-if="!(b.end - b.start >= 75 || b.overlap)" class="sr-only">{{ hhmm(b.start) }}–{{ hhmm(b.end % 1440) }}</span>
                  <div v-if="b.end - b.start >= 75 || b.overlap" class="opacity-85">{{ hhmm(b.start) }}–{{ hhmm(b.end % 1440) }} <span v-if="b.overlap" class="text-warning-content bg-warning rounded px-1">⚠ {{ t('planning.overlapBadge') }}</span></div>
                  <span class="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize" aria-hidden="true" @pointerdown.stop="onDown($event, b, 'resize')" @pointerup.stop="onUp(b)" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <dialog ref="dialog" class="modal" :aria-label="form.id ? t('planning.editBlock') : t('planning.newBlock')">
      <form class="modal-box flex flex-col gap-2" @submit.prevent="submitForm">
        <h2 class="font-semibold">{{ form.id ? t('planning.editBlock') : t('planning.newBlock') }}</h2>
        <label class="form-control"><span class="label text-sm">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" :required="!form.id" /></label>
        <div class="grid grid-cols-3 gap-2">
          <label class="form-control"><span class="label text-sm">{{ t('common.date') }}</span><input v-model="form.date" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('planning.start') }}</span><input v-model="form.time" type="time" step="900" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('planning.duration') }}</span><input v-model.number="form.duration" type="number" min="15" max="1440" step="15" required class="input input-sm w-full"></label>
        </div>
        <label class="form-control"><span class="label text-sm">{{ t('planning.note') }}</span><input v-model="form.note" maxlength="1000" class="input input-sm w-full"></label>
        <div v-if="form.id" class="flex items-end gap-2 border-t border-base-300 pt-2">
          <label class="form-control flex-1"><span class="label text-sm">{{ t('planning.copyTo') }}</span>
            <select v-model="copyPreset" class="select select-sm w-full">
              <option value="1">{{ t('planning.copyTomorrow') }}</option>
              <option value="7">{{ t('planning.copyNextWeek') }}</option>
              <option value="weekdays">{{ t('planning.copyWeekdays') }}</option>
              <option value="weeks4">{{ t('planning.copyWeeks4') }}</option>
            </select>
          </label>
          <button type="button" class="btn btn-sm" @click="copyFromForm">{{ t('planning.copy') }}</button>
        </div>
        <div class="modal-action">
          <button v-if="form.id" type="button" class="btn btn-ghost btn-sm mr-auto" @click="remove">{{ t('common.delete') }}</button>
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm">{{ t('common.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>
