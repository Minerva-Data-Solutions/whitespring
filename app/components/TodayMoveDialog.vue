<script setup lang="ts">
// «Mou» on Today (v0.31.0): day, start and duration for a block (or a task to schedule), with what it will collide with
// said before saving (`GET /planned-blocks/conflicts`). One span rule with the timeline: today from the current quarter
// hour to the end of the visible span; another day inside 8:00–19:00. A block that has started moves only its rest.
import type { TodayBlock, TodayDay, TodayTask } from '~/utils/today'
import type { MoveResult } from '~/composables/useTodayMoves'
type Moves = ReturnType<typeof useTodayMoves>
const props = defineProps<{ day: TodayDay, nowMs: number, moves: Moves }>()
const emit = defineEmits<{ done: [r: MoveResult & { id?: string }] }>()
const { t, locale } = useI18n()
const tz = useTz()
const dlg = ref<HTMLDialogElement | null>(null)
const time = (at: number | string) => hhmm(toZoned(new Date(at), tz.value).minutes)

type Target = { kind: 'block', block: TodayBlock } | { kind: 'task', task: Pick<TodayTask, 'id' | 'title'> }
const target = ref<Target | null>(null)
const started = computed(() => target.value?.kind === 'block' && ms(target.value.block.startsAt) < props.nowMs && props.nowMs < ms(target.value.block.endsAt))
const past = computed(() => target.value?.kind === 'block' && ms(target.value.block.endsAt) <= props.nowMs)
const title = computed(() => (target.value?.kind === 'block' ? target.value.block.taskTitle ?? t('common.hidden') : target.value?.task.title ?? ''))
const heading = computed(() => (target.value?.kind === 'task' ? t('today.move.scheduleTitle', { title: title.value }) : past.value ? t('today.move.rescheduleTitle', { title: title.value }) : started.value ? t('today.move.restTitle', { title: title.value }) : t('today.move.title', { title: title.value })))

// Days: today, then the next six working days (no weekend, no company holiday).
const holidays = ref<Set<string>>(new Set())
const days = computed(() => {
  const out: string[] = [props.day.today]
  for (let d = addDays(props.day.today, 1); out.length < 7; d = addDays(d, 1)) {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
    if (dow !== 0 && dow !== 6 && !holidays.value.has(d)) out.push(d)
  }
  return out
})
const dayLabel = (d: string) => (d === props.day.today ? t('today.move.today') : d === addDays(props.day.today, 1) ? t('today.move.tomorrow') : formatDay(d, locale.value, props.day.today))
const spanOf = (d: string) => props.moves.spanOn(d)

const date = ref('')
const start = ref(0) // ms
const dur = ref(60) // minutes; for a started block's rest, exact ms in `restMs`
// The rest is counted from the minute the server will cut at (`moveRemaining` cuts at the minute), live while the
// dialog stays open: what passed meanwhile stays on the original and never moves too.
const restMs = computed(() => (target.value?.kind === 'block' ? Math.max(0, ms(target.value.block.endsAt) - Math.floor(props.nowMs / 60_000) * 60_000) : 0))
const useRest = ref(false)
const durMs = computed(() => (useRest.value ? restMs.value : dur.value * 60_000))
const DURS = [15, 30, 45, 60, 90, 120, 180, 240]
const durations = computed(() => [...new Set([...DURS, ...(target.value?.kind === 'block' && !started.value ? [Math.round((ms(target.value.block.endsAt) - ms(target.value.block.startsAt)) / 60_000)] : [])])].sort((a, b) => a - b))
// Starts every 15 minutes from the original minute, inside the span (today: from the current quarter hour).
const starts = computed(() => {
  if (!date.value) return []
  const span = spanOf(date.value)
  const offset = target.value?.kind === 'block' ? toZoned(target.value.block.startsAt, tz.value).minutes % 15 : 0
  const out: number[] = []
  const first = date.value === props.day.today ? Math.max(span.from, ceilQuarter(props.nowMs)) : span.from
  for (let s = span.from + offset * 60_000; s + 15 * 60_000 <= span.to; s += QUARTER) if (s >= first) out.push(s)
  if (!out.includes(start.value) && start.value) out.push(start.value)
  return out.sort((a, b) => a - b)
})
const problemText = computed(() => (date.value ? props.moves.problemOn(date.value, start.value, start.value + durMs.value, props.nowMs) : ''))
const problem = computed(() => !!problemText.value)

const placed = ref('')
async function pickDay(d: string, keepTime = true) {
  date.value = d
  placed.value = ''
  const span = spanOf(d)
  const wantMin = keepTime && start.value ? toZoned(new Date(start.value), tz.value).minutes : 9 * 60
  let want = fromZoned(d, wantMin, tz.value).getTime()
  if (d === props.day.today) want = Math.max(want, ceilQuarter(props.nowMs))
  want = Math.max(want, span.from)
  if (d === props.day.today && keepTime && target.value?.kind === 'block' && !past.value) { start.value = started.value ? ceilQuarter(props.nowMs) : ms(target.value.block.startsAt); return }
  const f = firstFree(await props.moves.othersOn(d, target.value?.kind === 'block' ? target.value.block.id : null), durMs.value, want, span)
  start.value = f.at
  if (!f.free) placed.value = t('today.move.noGap')
}

// The preview: asked a moment after the last change; an older answer never overwrites a newer one.
const preview = ref<{ text: string, clash: boolean } | null>(null)
let seq = 0, timer: ReturnType<typeof setTimeout> | undefined
watch([date, start, durMs], () => {
  clearTimeout(timer)
  if (!target.value || !date.value || problem.value) { preview.value = null; return }
  timer = setTimeout(ask, 250)
})
async function ask() {
  const n = ++seq
  const s = new Date(start.value).toISOString(), e = new Date(start.value + durMs.value).toISOString()
  try {
    const r = await $fetch<{ overlaps: { blockId: string, startsAt: string, endsAt: string }[], hasOverlap: boolean, busy: { startsAt: string, endsAt: string }[] }>('/api/v1/planned-blocks/conflicts', { query: { startsAt: s, endsAt: e, ignoreId: target.value?.kind === 'block' ? target.value.block.id : undefined } })
    if (n !== seq) return
    const names = [
      ...r.overlaps.map(o => t('today.move.clashBlock', { range: `${time(o.startsAt)}–${time(o.endsAt)}`, title: props.day.timeline.blocks.find(b => b.id === o.blockId)?.taskTitle ?? t('today.move.otherBlock') })),
      ...r.busy.map(o => t('today.move.clashBusy', { range: `${time(o.startsAt)}–${time(o.endsAt)}` })),
    ]
    if (!names.length && r.hasOverlap) names.push(t('today.move.clashHidden'))
    const where = t('today.move.willBe', { day: dayLabel(date.value), range: `${time(s)}–${time(e)}` })
    preview.value = names.length ? { text: `${where} · ⚠ ${names.join(', ')}`, clash: true } : { text: `${where} · ${t('today.move.noClash')}`, clash: false }
  }
  catch { if (n === seq) preview.value = null }
}

let opener: HTMLElement | null = null
async function open(tg: Target) {
  opener = document.activeElement as HTMLElement | null
  target.value = tg
  preview.value = null
  useRest.value = false
  if (tg.kind === 'block') {
    const b = tg.block
    useRest.value = started.value
    dur.value = Math.round((ms(b.endsAt) - ms(b.startsAt)) / 60_000)
    start.value = ms(b.startsAt)
  }
  else { dur.value = 60; start.value = 0 }
  if (!holidays.value.size) {
    $fetch<{ date: string }[]>('/api/v1/holidays', { query: { from: props.day.today, to: addDays(props.day.today, 21) } }).then((h) => { holidays.value = new Set(h.map(x => x.date)) }).catch(() => {})
  }
  dlg.value?.showModal()
  // Past or started: the first place that fits from now (today, else tomorrow); otherwise where it is.
  const today = props.day.today
  const keep = tg.kind === 'block' && !past.value
  await pickDay(today, keep || tg.kind === 'block')
  if (problem.value) await pickDay(days.value[1]!, true)
}
function close() { dlg.value?.close() }
function onClose() { target.value = null; if (opener?.isConnected) opener.focus() }

const saving = ref(false)
async function finish(p: Promise<MoveResult>, id?: string) {
  saving.value = true
  try {
    const r = await p
    if (r.ok) { opener = null; close() }
    emit('done', { ...r, id })
  }
  finally { saving.value = false }
}
function save() {
  const tg = target.value
  if (!tg || problem.value || saving.value) return
  const s = new Date(start.value).toISOString(), e = new Date(start.value + durMs.value).toISOString()
  if (tg.kind === 'task') return finish(props.moves.schedule(tg.task, s, e))
  if (started.value) return finish(props.moves.moveRest(tg.block, s, e), tg.block.id)
  return finish(props.moves.move(tg.block, s, e), tg.block.id)
}
function takeOff() {
  const tg = target.value
  if (tg?.kind !== 'block' || saving.value) return
  return finish(started.value ? props.moves.moveRest(tg.block, null, null) : props.moves.unplan(tg.block), tg.block.id)
}
const tomorrow = computed(() => days.value[1])
async function toTomorrow() {
  if (!tomorrow.value) return
  await pickDay(tomorrow.value, true)
}
defineExpose({ open })
</script>

<template>
  <dialog ref="dlg" class="modal" aria-labelledby="h-move" data-move-dialog @close="onClose">
    <div v-if="target" class="modal-box">
      <h2 id="h-move" class="font-bold text-lg break-words">{{ heading }}</h2>
      <p v-if="started" class="text-sm mt-1">{{ t('today.move.restSub', { at: time(nowMs) }) }}</p>
      <p v-else-if="past" class="text-sm mt-1">{{ t('today.move.pastSub') }}</p>
      <div class="flex flex-wrap gap-3 mt-3">
        <label class="form-control">
          <span class="label-text text-xs font-semibold">{{ t('today.move.day') }}</span>
          <select class="select select-sm" :value="date" @change="pickDay(($event.target as HTMLSelectElement).value)">
            <option v-for="d in days" :key="d" :value="d">{{ dayLabel(d) }}</option>
          </select>
        </label>
        <label class="form-control">
          <span class="label-text text-xs font-semibold">{{ t('today.move.start') }}</span>
          <select v-model.number="start" class="select select-sm num">
            <option v-for="s in starts" :key="s" :value="s">{{ time(s) }}</option>
          </select>
        </label>
        <label class="form-control">
          <span class="label-text text-xs font-semibold">{{ t('today.move.duration') }}</span>
          <select class="select select-sm" :value="useRest ? 'rest' : dur" @change="(e) => { const v = (e.target as HTMLSelectElement).value; useRest = v === 'rest'; if (v !== 'rest') dur = Number(v) }">
            <option v-if="started" value="rest">{{ t('today.move.rest', { d: shortDuration(Math.round(restMs / 60_000)) }) }}</option>
            <option v-for="d in durations" :key="d" :value="d">{{ shortDuration(d) }}</option>
          </select>
        </label>
      </div>
      <p class="text-sm mt-3 min-h-5" aria-live="polite">
        <template v-if="problem"><span aria-hidden="true">⚠</span> {{ problemText }}</template>
        <template v-else-if="preview"><span :class="{ 'font-semibold': preview.clash }">{{ preview.text }}</span></template>
        <template v-if="placed"> {{ placed }}</template>
      </p>
      <div class="modal-action flex-wrap justify-start">
        <button type="button" class="btn btn-primary" :disabled="!!problem || saving" @click="save">{{ t('common.save') }}</button>
        <button v-if="date === day.today && tomorrow" type="button" class="btn" :disabled="saving" @click="toTomorrow">{{ tomorrow === addDays(day.today, 1) ? t('today.move.toTomorrow') : t('today.move.toNext', { day: dayLabel(tomorrow) }) }}</button>
        <button v-if="target.kind === 'block' && !past" type="button" class="btn" :disabled="saving" @click="takeOff">{{ started ? t('today.move.dropRest') : t('today.move.unplan') }}</button>
        <button type="button" class="btn btn-ghost underline" @click="close">{{ t('common.cancel') }}</button>
      </div>
    </div>
  </dialog>
</template>
