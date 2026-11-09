<script setup lang="ts">
interface Block { id: string, userId: string, taskId: string, taskTitle: string | null, projectName: string | null, startsAt: string, endsAt: string, note: string | null, version: number, hasOverlap?: boolean }

const { t, locale } = useI18n()
useHead({ title: t('planning.title') })
const tz = useTz()
const me = useMe()
const toasts = useToasts()
const PX = 0.8 // px per minute (48 px per hour)
const SNAP = 15

const weekStart = useState('planning.week', () => mondayOf(todayInTz(tz.value)))
const who = usePersistedRef('planning.who', '')
const days = computed(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart.value, i)))
const range = computed(() => ({ from: fromZoned(weekStart.value, 0, tz.value).toISOString(), to: fromZoned(addDays(weekStart.value, 7), 0, tz.value).toISOString() }))
const { data: users } = await useFetch('/api/v1/users')
const { data: blocks, refresh } = await useFetch<Block[]>('/api/v1/planned-blocks', { query: computed(() => ({ ...range.value, userId: who.value || undefined })) })

const dayLabel = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const placed = computed(() => (blocks.value ?? []).map((b) => {
  const s = toZoned(b.startsAt, tz.value)
  const e = toZoned(b.endsAt, tz.value)
  const endMin = e.date === s.date ? e.minutes : 1440
  const overlap = (blocks.value ?? []).some(o => o.id !== b.id && o.userId === b.userId && o.startsAt < b.endsAt && o.endsAt > b.startsAt)
  return { ...b, day: days.value.indexOf(s.date), start: s.minutes, end: endMin, overlap }
}).filter(b => b.day >= 0))

// ---- drag / resize (pointer). Everything is also possible through the form.
const grid = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const drag = ref<{ id: string, mode: 'move' | 'resize', x: number, y: number, dMin: number, dDay: number, moved: boolean } | null>(null)
onMounted(() => scroller.value?.scrollTo({ top: 7 * 60 * PX }))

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
  try {
    const res = target.id
      ? await $fetch<Block>(`/api/v1/planned-blocks/${target.id}`, { method: 'PATCH', body: { version: target.version, ...body } })
      : await $fetch<Block>('/api/v1/planned-blocks', { method: 'POST', body: { ...body, ...(who.value && who.value !== me.value?.id ? { userId: who.value } : {}) } })
    if (res.hasOverlap) toasts.warning(t('planning.overlap'))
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
async function remove() {
  if (!confirm(t('common.confirmDelete'))) return
  dialog.value?.close()
  try { await $fetch(`/api/v1/planned-blocks/${form.id}`, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('planning.title') }}</h1>
      <select v-if="(users?.length ?? 0) > 1" v-model="who" class="select select-sm w-auto" :aria-label="t('planning.whose')">
        <option value="">{{ me?.name }}</option>
        <option v-for="u in users?.filter(x => x.id !== me?.id)" :key="u.id" :value="u.id">{{ u.name }}</option>
      </select>
      <div class="join">
        <button class="btn btn-sm join-item" :aria-label="t('common.previous')" @click="weekStart = addDays(weekStart, -7)">‹</button>
        <button class="btn btn-sm join-item" @click="weekStart = mondayOf(todayInTz(tz))">{{ t('common.thisWeek') }}</button>
        <button class="btn btn-sm join-item" :aria-label="t('common.next')" @click="weekStart = addDays(weekStart, 7)">›</button>
      </div>
      <button class="btn btn-primary btn-sm" @click="openNew()">{{ t('planning.newBlock') }}</button>
    </div>
    <p class="text-xs opacity-70">{{ t('planning.keyboardHint') }} {{ t('planning.dueUnchanged') }}</p>

    <div class="card bg-base-100 border border-base-300 overflow-hidden">
      <div class="overflow-x-auto">
        <div class="min-w-[720px]">
          <div class="grid grid-cols-[3rem_repeat(7,1fr)] border-b border-base-300 text-xs font-medium">
            <div />
            <div v-for="d in days" :key="d" class="p-2 text-center" :class="{ 'text-primary font-bold': d === todayInTz(tz) }">{{ dayLabel(d) }}</div>
          </div>
          <div ref="scroller" class="h-[60vh] overflow-y-auto">
            <div class="grid grid-cols-[3rem_1fr] relative" :style="{ height: `${1440 * PX}px` }">
              <div class="relative text-[10px] opacity-60">
                <div v-for="h in 24" :key="h" class="absolute right-1" :style="{ top: `${(h - 1) * 60 * PX}px` }">{{ hhmm((h - 1) * 60) }}</div>
              </div>
              <div ref="grid" class="grid grid-cols-7 relative" @pointermove="onMove">
                <div v-for="d in days" :key="d" class="relative border-l border-base-200 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_47px,var(--color-base-200)_47px,var(--color-base-200)_48px)]" @click="onGridClick($event, d)" />
                <button
                  v-for="b in placed" :key="b.id" data-block type="button"
                  class="absolute rounded-md bg-primary/15 border-l-4 border-primary text-left text-xs p-1 overflow-hidden touch-none cursor-grab focus-visible:ring-2"
                  :class="{ 'ring-2 ring-warning': b.overlap, 'opacity-70': drag?.id === b.id }"
                  :style="{ top: `${view(b).top}px`, height: `${view(b).height}px`, left: `calc(${view(b).day} * 100% / 7 + 2px)`, width: 'calc(100% / 7 - 6px)' }"
                  :aria-label="`${b.taskTitle ?? t('common.hidden')}, ${b.projectName ?? ''}, ${hhmm(b.start)}–${hhmm(b.end % 1440)}${b.overlap ? `, ${t('planning.overlapBadge')}` : ''}`"
                  @pointerdown="onDown($event, b, 'move')" @pointerup="onUp(b)" @keydown.enter.prevent="openEdit(b)"
                >
                  <div class="font-semibold truncate" :class="{ 'italic opacity-70': !b.taskTitle }">{{ b.taskTitle ?? t('common.hidden') }}</div>
                  <div class="truncate opacity-70">{{ b.projectName }}</div>
                  <div class="opacity-70">{{ hhmm(b.start) }}–{{ hhmm(b.end % 1440) }} <span v-if="b.overlap" class="text-warning-content bg-warning rounded px-1">⚠ {{ t('planning.overlapBadge') }}</span></div>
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
        <div class="modal-action">
          <button v-if="form.id" type="button" class="btn btn-ghost btn-sm mr-auto" @click="remove">{{ t('common.delete') }}</button>
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm">{{ t('common.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button>{{ t('common.close') }}</button></form>
    </dialog>
  </div>
</template>
