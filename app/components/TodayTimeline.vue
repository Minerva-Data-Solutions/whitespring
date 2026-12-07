<script setup lang="ts">
// «El dia» on Today (v0.31.0): the day as a timeline in HTML/CSS (planned blocks in lanes, what was done, busy time of
// the connected calendar, «now», conflicts) and the same day as a list — the list is what screen readers and phones
// get. Pending blocks move by pointer (with the collision said live), by keyboard (← → 15 min, Shift+← → duration,
// Enter opens «Mou») or by the dialog; the tray schedules what has no block, and «→ Demà» passes a block to tomorrow.
// Every save goes through the planning API (see useTodayMoves); nothing here is kept as truth.
import type { TodayBlock, TodayDay, TodayTask } from '~/utils/today'
import type { MoveResult } from '~/composables/useTodayMoves'
type Moves = ReturnType<typeof useTodayMoves>
const props = defineProps<{ day: TodayDay, nowMs: number, moves: Moves }>()
const emit = defineEmits<{ open: [target: { kind: 'block', block: TodayBlock } | { kind: 'task', task: Pick<TodayTask, 'id' | 'title'> }], done: [r: MoveResult & { id?: string }], say: [text: string] }>()
const { t, locale } = useI18n()
const tz = useTz()
const { sheetLink } = useTaskSheet()
const time = (at: number | string) => hhmm(toZoned(new Date(at), tz.value).minutes)
const range = (s: number | string, e: number | string) => `${time(s)}–${time(e)}`

// ---- view: chart or list (remembered); a phone always gets the list
const view = ref<'chart' | 'list'>('chart')
onMounted(() => { if (localStorage.getItem('today-view') === 'list') view.value = 'list' })
watch(view, v => localStorage.setItem('today-view', v))

// ---- geometry
const span = computed(() => ({ from: ms(props.day.timeline.from), to: ms(props.day.timeline.to) }))
const total = computed(() => span.value.to - span.value.from)
const pct = (at: number) => Math.min(100, Math.max(0, (at - span.value.from) / total.value * 100))
const hours = computed(() => {
  const out: { label: string, left: number }[] = []
  for (let at = span.value.from; at <= span.value.to; at += 3_600_000) out.push({ label: String(Math.floor(toZoned(new Date(at), tz.value).minutes / 60)), left: pct(at) })
  return out
})
const area = ref<HTMLElement | null>(null)
const width = ref(800)
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => { if (e) width.value = e.contentRect.width })
  if (area.value) ro.observe(area.value)
})
onBeforeUnmount(() => ro?.disconnect())
const pxPerMs = computed(() => width.value / total.value)

// ---- state of each block
const blocks = computed(() => props.day.timeline.blocks)
const conflictIds = computed(() => new Set(props.day.conflicts.flatMap(c => c.blockIds)))
type State = 'done' | 'running' | 'past' | 'started' | 'pending'
function stateOf(b: TodayBlock): State {
  if (b.taskStatus === 'done') return 'done'
  if (ms(b.endsAt) <= props.nowMs) return 'past'
  if (ms(b.startsAt) <= props.nowMs) return props.day.timer.current?.taskId === b.taskId ? 'running' : 'started'
  return 'pending'
}
const glyph: Record<State, string> = { done: '✓', running: '●', past: '◌', started: '◐', pending: '○' }
// Tones by project, stable within the day.
const tones = computed(() => {
  const m = new Map<string, number>()
  for (const b of blocks.value) if (b.projectId && !m.has(b.projectId)) m.set(b.projectId, m.size % 6)
  return m
})
const tone = (b: TodayBlock) => (b.projectId ? `tone-${tones.value.get(b.projectId) ?? 0}` : 'tone-3')
const projects = computed(() => [...new Map(blocks.value.filter(b => b.projectId).map(b => [b.projectId!, b.projectName ?? ''])).entries()].map(([id, name]) => ({ id, name, tone: `tone-${tones.value.get(id) ?? 0}` })))

// ---- dragging and keyboard: a local override until the server answers
const override = ref<{ id: string, s: number, e: number } | null>(null)
const pos = (b: TodayBlock) => (override.value?.id === b.id ? { s: override.value.s, e: override.value.e } : { s: ms(b.startsAt), e: ms(b.endsAt) })
const laid = computed(() => assignLanes(blocks.value.map(b => ({ ...b, startsAt: new Date(pos(b).s).toISOString(), endsAt: new Date(pos(b).e).toISOString() }))))
const lanes = computed(() => Math.max(1, ...laid.value.map(x => x.lane + 1)))
// Short blocks (< 64 px) get their label outside, on the labels row, when it fits without touching another.
const labels = computed(() => {
  const out: { id: string, text: string, left: number }[] = []
  const spill: string[] = []
  let lastEnd = -Infinity
  for (const { item } of [...laid.value].sort((a, b) => ms(a.item.startsAt) - ms(b.item.startsAt))) {
    const w = (ms(item.endsAt) - ms(item.startsAt)) * pxPerMs.value
    if (w >= 64) continue
    const text = `${item.taskTitle ?? t('common.hidden')} · ${shortDuration(Math.round((ms(item.endsAt) - ms(item.startsAt)) / 60_000))}`
    const x = (ms(item.startsAt) - span.value.from) * pxPerMs.value
    const tw = text.length * 6.4 + 8
    if (x >= lastEnd && x + tw <= width.value) { out.push({ id: item.id, text, left: x }); lastEnd = x + tw }
    else spill.push(text)
  }
  return { out, spill }
})
const sessions = computed(() => props.day.timeline.sessions.map(s => ({ ...s, e: s.endsAt ? ms(s.endsAt) : props.nowMs })))
const busy = computed(() => props.day.timeline.busy)
const nowIn = computed(() => props.nowMs >= span.value.from && props.nowMs <= span.value.to)

// The live check while dragging: what the new place would collide with.
const live = ref<{ ok: boolean, n: number } | null>(null)
let seq = 0, debounce: ReturnType<typeof setTimeout> | undefined
function check(b: { id?: string, taskId?: string | null }, s: number, e: number) {
  clearTimeout(debounce)
  live.value = null
  debounce = setTimeout(async () => {
    const n = ++seq
    try {
      const r = await $fetch<{ overlaps: unknown[], busy: unknown[], hasOverlap: boolean }>('/api/v1/planned-blocks/conflicts', { query: { startsAt: new Date(s).toISOString(), endsAt: new Date(e).toISOString(), ignoreId: b.id } })
      if (n === seq) live.value = { ok: !r.hasOverlap && !r.busy.length, n: Math.max(r.overlaps.length + r.busy.length, r.hasOverlap ? 1 : 0) }
    }
    catch { if (n === seq) live.value = null }
  }, 180)
}
const problemOf = (s: number, e: number) => spanProblem(s, e, span.value, props.nowMs)
// A started block's resize keeps its (past) start: only the new end must be inside the span, a quarter after now.
const endProblem = (s: number, e: number) => (e - s < QUARTER || e < ceilQuarter(props.nowMs) ? 'short' as const : e > span.value.to ? 'late' as const : null)
const resizeProblem = (s: number, e: number) => (s < props.nowMs ? endProblem(s, e) : problemOf(s, e))
const problemText = (s: number, e: number) => props.moves.problemOn(props.day.today, s, e, props.nowMs)

type Drag = { id: string, mode: 'move' | 'resize', x0: number, s0: number, e0: number, moved: boolean, pointer: number, fixed: boolean }
const drag = ref<Drag | null>(null)
const overTomorrow = ref(false)
const dropZone = ref<HTMLElement | null>(null)
function down(ev: PointerEvent, b: TodayBlock, mode: 'move' | 'resize') {
  if (ev.button !== 0) return
  const st = stateOf(b)
  if (mode === 'resize' && !b.resizable) return
  if (st === 'done') return
  ev.preventDefault()
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  // A block that cannot be dragged (started or past) still opens «Mou» with a click: its rest moves or it is rescheduled.
  drag.value = { id: b.id, mode, x0: ev.clientX, s0: ms(b.startsAt), e0: ms(b.endsAt), moved: false, pointer: ev.pointerId, fixed: mode === 'move' && !b.movable }
}
function moveTo(ev: PointerEvent) {
  const d = drag.value
  if (!d || ev.pointerId !== d.pointer || d.fixed) return
  const dx = ev.clientX - d.x0
  if (Math.abs(dx) > 3) d.moved = true
  if (!d.moved) return
  const delta = Math.round(dx / pxPerMs.value / QUARTER) * QUARTER
  const s = d.mode === 'move' ? d.s0 + delta : d.s0
  const e = d.mode === 'move' ? d.e0 + delta : Math.max(d.s0 + QUARTER, d.e0 + delta)
  if (override.value?.s !== s || override.value?.e !== e) { override.value = { id: d.id, s, e }; check({ id: d.id }, s, e) }
  const z = dropZone.value?.getBoundingClientRect()
  overTomorrow.value = d.mode === 'move' && !!z && ev.clientX >= z.left && ev.clientX <= z.right && ev.clientY >= z.top && ev.clientY <= z.bottom
}
async function up(ev: PointerEvent, b: TodayBlock) {
  const d = drag.value
  if (!d || ev.pointerId !== d.pointer) return
  drag.value = null
  if (!d.moved) { override.value = null; return emit('open', { kind: 'block', block: b }) }
  if (overTomorrow.value) { overTomorrow.value = false; override.value = null; return toTomorrow(b) }
  const o = override.value
  if (!o || (o.s === d.s0 && o.e === d.e0)) { override.value = null; return }
  // A started block only changes its end: the start is in the past and stays.
  const p = d.mode === 'resize' ? resizeProblem(o.s, o.e) : problemOf(o.s, o.e)
  if (p) { override.value = null; emit('say', p === 'short' && d.mode === 'resize' ? t('today.move.tooShort') : problemText(o.s, o.e)); return }
  await save(b, o.s, o.e)
}
function cancelDrag() { drag.value = null; override.value = null; overTomorrow.value = false; live.value = null }
async function save(b: TodayBlock, s: number, e: number) {
  const r = await props.moves.move(b, new Date(s).toISOString(), new Date(e).toISOString())
  override.value = null
  live.value = null
  emit('done', { ...r, id: b.id })
}

// Keyboard: arrows accumulate a change shown live; it is saved a moment after the last key (or on leaving the block).
let kbTimer: ReturnType<typeof setTimeout> | undefined
const focused = ref<string | null>(null)
function key(ev: KeyboardEvent, b: TodayBlock) {
  if (ev.key === 'Enter') { ev.preventDefault(); return emit('open', { kind: 'block', block: b }) }
  if (ev.key === 'Escape' && override.value) { ev.preventDefault(); clearTimeout(kbTimer); override.value = null; live.value = null; return }
  if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return
  const step = ev.key === 'ArrowLeft' ? -QUARTER : QUARTER
  const cur = pos(b)
  let s = cur.s, e = cur.e
  if (ev.shiftKey) { if (!b.resizable) return; e = Math.max(s + QUARTER, e + step) }
  else { if (!b.movable) return; s += step; e += step }
  ev.preventDefault()
  const p = ev.shiftKey ? resizeProblem(s, e) : problemOf(s, e)
  if (p) { emit('say', p === 'short' && ev.shiftKey ? t('today.move.tooShort') : problemText(s, e)); return }
  override.value = { id: b.id, s, e }
  check({ id: b.id }, s, e)
  emit('say', `${range(s, e)}`)
  clearTimeout(kbTimer)
  kbTimer = setTimeout(() => commitKeys(b), 900)
}
function commitKeys(b: TodayBlock) {
  clearTimeout(kbTimer)
  const o = override.value
  if (!o || o.id !== b.id) return
  if (o.s === ms(b.startsAt) && o.e === ms(b.endsAt)) { override.value = null; return }
  save(b, o.s, o.e)
}

// ---- «→ Demà»: the next working day, same local time, else the first gap that fits, else the same time with the clash said
const nextWorkday = computed(() => props.moves.nextWorkday.value)
const dropLabel = computed(() => (nextWorkday.value === addDays(props.day.today, 1) ? t('today.day.dropTomorrow') : t('today.day.dropNext', { day: formatDay(nextWorkday.value, locale.value, props.day.today) })))
async function toTomorrow(b: TodayBlock) {
  const d = nextWorkday.value
  const dur = ms(b.endsAt) - Math.max(ms(b.startsAt), stateOf(b) === 'started' ? props.nowMs : ms(b.startsAt))
  const want = fromZoned(d, toZoned(b.startsAt, tz.value).minutes, tz.value).getTime()
  const daySpan = props.moves.spanOn(d)
  const others = await props.moves.othersOn(d, b.id)
  const f = firstFree(others, dur, Math.max(want, daySpan.from), daySpan)
  if (!f.free || props.moves.problemOn(d, f.at, f.at + dur, props.nowMs)) { emit('say', t('today.day.noFreeNext')); return emit('open', { kind: 'block', block: b }) }
  const s = new Date(f.at).toISOString(), e = new Date(f.at + dur).toISOString()
  const r = stateOf(b) === 'started' ? await props.moves.moveRest(b, s, e) : await props.moves.move(b, s, e)
  emit('done', { ...r, id: b.id })
}

// ---- the tray: tasks with no block; drag one onto the timeline (1 h where it lands) or click (first free hour)
const toSchedule = computed(() => props.day.toSchedule.map(id => props.day.tasks.find(x => x.id === id)).filter((x): x is TodayTask => !!x))
const chipDrag = ref<{ task: TodayTask, x: number, y: number, moved: boolean, pointer: number, at: number | null } | null>(null)
function chipDown(ev: PointerEvent, task: TodayTask) {
  if (ev.button !== 0) return
  ;(ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId)
  chipDrag.value = { task, x: ev.clientX, y: ev.clientY, moved: false, pointer: ev.pointerId, at: null }
}
function chipMove(ev: PointerEvent) {
  const c = chipDrag.value
  if (!c || ev.pointerId !== c.pointer) return
  if (Math.hypot(ev.clientX - c.x, ev.clientY - c.y) > 4) c.moved = true
  c.x = ev.clientX; c.y = ev.clientY
  const r = area.value?.getBoundingClientRect()
  if (r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
    const at = span.value.from + Math.round((ev.clientX - r.left) / pxPerMs.value / QUARTER) * QUARTER
    if (at !== c.at) { c.at = at; check({ taskId: c.task.id }, at, at + 3_600_000) }
  }
  else c.at = null
}
async function chipUp(ev: PointerEvent) {
  const c = chipDrag.value
  if (!c || ev.pointerId !== c.pointer) return
  chipDrag.value = null
  live.value = null
  if (!c.moved) return scheduleFirst(c.task)
  if (c.at == null) return
  const p = problemOf(c.at, c.at + 3_600_000)
  if (p) { emit('say', problemText(c.at, c.at + 3_600_000)); return emit('open', { kind: 'task', task: c.task }) }
  const r = await props.moves.schedule(c.task, new Date(c.at).toISOString(), new Date(c.at + 3_600_000).toISOString())
  emit('done', r)
}
async function scheduleFirst(task: TodayTask) {
  const others = [...blocks.value, ...busy.value].map(x => ({ startsAt: ms(x.startsAt), endsAt: ms(x.endsAt) }))
  const from = Math.max(span.value.from, ceilQuarter(props.nowMs))
  const f = firstFree(others, 3_600_000, from, { from, to: span.value.to })
  if (!f.free || problemOf(f.at, f.at + 3_600_000)) { emit('say', t('today.day.noFreeHour')); return emit('open', { kind: 'task', task }) }
  const r = await props.moves.schedule(task, new Date(f.at).toISOString(), new Date(f.at + 3_600_000).toISOString())
  emit('done', r)
}

// ---- the list (agenda): blocks and busy time in order, with «now»; on a phone what passed is folded
const showPast = ref(false)
const agenda = computed(() => {
  const rows: { key: string, s: number, e: number, kind: 'block' | 'busy', block?: TodayBlock, state?: State }[] = [
    ...blocks.value.map(b => ({ key: b.id, s: ms(b.startsAt), e: ms(b.endsAt), kind: 'block' as const, block: b, state: stateOf(b) })),
    ...busy.value.map((x, i) => ({ key: `busy-${i}`, s: ms(x.startsAt), e: ms(x.endsAt), kind: 'busy' as const })),
  ]
  return rows.sort((a, b) => a.s - b.s || a.e - b.e)
})
const pastCount = computed(() => agenda.value.filter(r => r.e <= props.nowMs).length)
// «Ara» goes before the first thing that starts after now (what is going on now stays above it).
const nowIndex = computed(() => { const i = agenda.value.findIndex(r => r.s > props.nowMs); return i < 0 ? agenda.value.length : i })
const sessionsOf = (b: TodayBlock) => sessions.value.filter(s => s.taskId === b.taskId && s.e > ms(b.startsAt) && ms(s.startsAt) < ms(b.endsAt))

function blockLabel(b: TodayBlock) {
  const st = stateOf(b)
  const p = pos(b)
  const parts = [b.taskTitle ?? t('common.hidden'), range(p.s, p.e), t(`today.day.state.${st}`)]
  if (conflictIds.value.has(b.id)) parts.push(t('today.day.inConflict'))
  if (b.movable) parts.push(t('today.day.keysMove'))
  else if (b.resizable) parts.push(t('today.day.keysResize'))
  else parts.push(t('today.day.keysOpen'))
  return parts.join(', ')
}
const hint = computed(() => {
  const b = blocks.value.find(x => x.id === focused.value)
  if (!b) return t('today.day.hint')
  return b.movable ? t('today.day.hintKeys') : b.resizable ? t('today.day.hintResize') : t('today.day.hintOpen')
})
const conflictRows = computed(() => props.day.conflicts.map((c, i) => {
  const names = c.blockIds.map(id => blocks.value.find(b => b.id === id)?.taskTitle ?? t('common.hidden'))
  return { key: `${i}`, text: c.kind === 'busy' ? t('today.day.clashBusy', { range: range(c.startsAt, c.endsAt), title: names[0] }) : t('today.day.clashBlocks', { range: range(c.startsAt, c.endsAt), a: names[0], b: names[1] ?? '' }), block: blocks.value.find(b => b.id === c.blockIds[0]) ?? null }
}))
</script>

<template>
  <section id="today-day" class="card today-card flex flex-col" :class="{ 'is-list': view === 'list' }" aria-labelledby="h-day" @pointermove="moveTo($event); chipMove($event)" @keydown.esc="drag && cancelDrag()">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="h-day" tabindex="-1" class="font-bold outline-none focus-visible:outline-2">{{ t('today.day.title') }}</h2>
      <div class="flex flex-wrap items-center gap-2">
        <details v-if="conflictRows.length" class="today-pop relative" data-conflicts>
          <summary class="badge badge-error gap-1 min-h-8 px-3 cursor-pointer list-none"><span aria-hidden="true">⚠</span>{{ t('today.day.conflicts', { n: conflictRows.length }, conflictRows.length) }}</summary>
          <div class="today-popover">
            <div v-for="c in conflictRows" :key="c.key" class="flex items-center justify-between gap-2">
              <span>{{ c.text }}</span>
              <button v-if="c.block && c.block.movable" type="button" class="btn btn-xs" @click="emit('open', { kind: 'block', block: c.block })">{{ t('today.day.move') }}</button>
            </div>
          </div>
        </details>
        <span v-else class="text-xs muted"><span aria-hidden="true">✓</span> {{ t('today.day.noConflicts') }}</span>
        <div class="join max-sm:hidden" role="group" :aria-label="t('today.day.viewLabel')">
          <button type="button" class="btn btn-xs join-item" :class="{ 'btn-active': view === 'chart' }" :aria-pressed="view === 'chart'" @click="view = 'chart'">{{ t('today.day.chart') }}</button>
          <button type="button" class="btn btn-xs join-item" :class="{ 'btn-active': view === 'list' }" :aria-pressed="view === 'list'" @click="view = 'list'">{{ t('today.day.list') }}</button>
        </div>
      </div>
    </div>

    <!-- The chart: for the eye and the pointer; the same day, in words and with every action, is the list below. -->
    <div class="tl" :style="{ '--planh': `${lanes * 30 + 4}px` }">
      <div class="tl-labs" aria-hidden="true"><span /><span>{{ t('today.day.planned') }}</span><span /><span>{{ t('today.day.done') }}</span><span>{{ t('today.day.calendar') }}</span></div>
      <div ref="area" class="tl-area">
        <div class="tl-hours" aria-hidden="true"><span v-for="h in hours" :key="h.left" :style="{ left: `${h.left}%` }">{{ h.label }}</span></div>
        <div class="tl-lane" role="group" :aria-label="t('today.day.plannedBlocks')">
          <button
            v-for="{ item, lane } in laid" :key="item.id" type="button"
            class="tl-b tone" :class="[tone(item), `st-${stateOf(blocks.find(b => b.id === item.id)!)}`, { movable: item.movable, dragging: drag?.id === item.id, short: (ms(item.endsAt) - ms(item.startsAt)) * pxPerMs < 64, clash: conflictIds.has(item.id) }]"
            :style="{ left: `${pct(ms(item.startsAt))}%`, width: `${pct(ms(item.endsAt)) - pct(ms(item.startsAt))}%`, top: `${lane * 30 + 3}px` }"
            :data-bid="item.id" :aria-label="blockLabel(blocks.find(b => b.id === item.id)!)" aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Enter"
            @pointerdown="down($event, blocks.find(b => b.id === item.id)!, 'move')" @pointerup="up($event, blocks.find(b => b.id === item.id)!)" @pointercancel="cancelDrag" @lostpointercapture="drag?.id === item.id && cancelDrag()"
            @keydown="key($event, blocks.find(b => b.id === item.id)!)" @focus="focused = item.id" @blur="focused = null; commitKeys(blocks.find(b => b.id === item.id)!)"
          >
            <span aria-hidden="true">{{ glyph[stateOf(blocks.find(b => b.id === item.id)!)] }}</span>
            <span v-if="(ms(item.endsAt) - ms(item.startsAt)) * pxPerMs >= 64" class="truncate" aria-hidden="true">{{ item.taskTitle ?? t('common.hidden') }}</span>
            <span v-if="item.resizable" class="tl-grip" aria-hidden="true" @pointerdown.stop="down($event, blocks.find(b => b.id === item.id)!, 'resize')" @pointerup.stop="up($event, blocks.find(b => b.id === item.id)!)" />
            <span v-if="override?.id === item.id" class="tl-tag" aria-hidden="true">{{ range(override.s, override.e) }} {{ live ? (live.ok ? '✓' : `⚠ ${live.n}`) : '…' }}</span>
          </button>
        </div>
        <div class="tl-labrow" aria-hidden="true"><span v-for="l in labels.out" :key="l.id" :style="{ left: `${l.left}px` }">{{ l.text }}</span></div>
        <div class="tl-lane" aria-hidden="true">
          <span v-for="(s, i) in sessions" :key="i" class="tl-b session" :class="{ open: !s.endsAt }" :style="{ left: `${pct(ms(s.startsAt))}%`, width: `${Math.max(0.3, pct(s.e) - pct(ms(s.startsAt)))}%`, top: '4px' }"><span class="truncate">{{ s.taskTitle }}</span></span>
        </div>
        <div class="tl-lane cal" aria-hidden="true">
          <span v-for="(b, i) in busy" :key="i" class="tl-b busy" :style="{ left: `${pct(ms(b.startsAt))}%`, width: `${pct(ms(b.endsAt)) - pct(ms(b.startsAt))}%`, top: '4px' }"><span class="truncate">{{ t('today.day.busy') }}</span></span>
        </div>
        <div aria-hidden="true">
          <span v-for="c in day.conflicts" :key="`${c.startsAt}-${c.blockIds.join()}`" class="tl-clash" :class="{ bb: c.kind === 'block' }" :style="{ left: `${pct(ms(c.startsAt))}%`, width: `${pct(ms(c.endsAt)) - pct(ms(c.startsAt))}%` }" />
          <template v-if="nowIn">
            <span class="tl-now" :style="{ left: `${pct(nowMs)}%` }" />
            <span class="tl-nowtag num" :style="{ left: `${pct(nowMs)}%` }">{{ time(nowMs) }}</span>
          </template>
        </div>
      </div>
    </div>
    <p v-if="labels.spill.length && view === 'chart'" class="text-xs mt-1 max-sm:hidden" aria-hidden="true">{{ t('today.day.spill', { list: labels.spill.join(', ') }) }}</p>

    <div class="tl-tray">
      <template v-if="toSchedule.length">
        <span class="text-xs font-semibold">{{ t('today.day.toSchedule') }}</span>
        <button
          v-for="x in toSchedule" :key="x.id" type="button" class="tl-chip" :aria-label="t('today.day.scheduleChip', { title: x.title })"
          @pointerdown="chipDown($event, x)" @pointerup="chipUp" @pointercancel="chipDrag = null" @keydown.enter.prevent="scheduleFirst(x)"
        >{{ x.title }}</button>
      </template>
      <span v-else class="text-xs muted">{{ t('today.day.nothingToSchedule') }}</span>
      <span ref="dropZone" class="tl-drop max-sm:hidden" :class="{ over: overTomorrow }" aria-hidden="true">{{ dropLabel }}</span>
    </div>
    <div v-if="chipDrag?.moved" class="tl-ghost" :style="{ left: `${chipDrag.x}px`, top: `${chipDrag.y}px` }" aria-hidden="true">
      <span class="tl-chip">{{ chipDrag.task.title }}<template v-if="chipDrag.at != null"> · {{ range(chipDrag.at, chipDrag.at + 3_600_000) }} {{ live ? (live.ok ? '✓' : `⚠ ${live.n}`) : '' }}</template></span>
    </div>

    <div class="tl-legend" aria-hidden="true">
      <span v-for="p in projects" :key="p.id"><i class="sw tone" :class="p.tone" />{{ p.name }}</span>
      <span>{{ t('today.day.glyphs') }}</span>
      <span><i class="sw sw-done" />{{ t('today.day.done') }}</span>
      <span><i class="sw sw-busy" />{{ t('today.day.busy') }}</span>
      <span class="muted" :class="{ 'font-bold text-base-content': focused }">· {{ hint }}</span>
    </div>

    <!-- The list: always there for screen readers; shown in the list view and on a phone. -->
    <button v-if="pastCount" type="button" class="btn btn-sm mt-2 self-start sm:hidden" :aria-expanded="showPast" aria-controls="today-agenda" @click="showPast = !showPast">{{ showPast ? t('today.day.hidePast') : t('today.day.showPast', { n: pastCount }) }}</button>
    <ol id="today-agenda" class="tl-agenda" :class="{ 'show-past': showPast }" :aria-label="t('today.day.inOrder')">
      <template v-for="(r, i) in agenda" :key="r.key">
        <li v-if="i === nowIndex && nowIn" class="nowrow"><span class="num">{{ time(nowMs) }}</span><span>{{ t('today.day.nowRow') }}</span></li>
        <li :class="{ ispast: r.e <= nowMs, cur: r.state === 'running' || r.state === 'started', clash: r.block && conflictIds.has(r.block.id) }">
          <span class="num font-bold">{{ range(r.s, r.e) }}</span>
          <span class="text-xs font-semibold">{{ r.kind === 'busy' ? t('today.day.busy') : `${glyph[r.state!]} ${t(`today.day.state.${r.state}`)}` }}<template v-if="r.block && conflictIds.has(r.block.id)"> · ⚠ {{ t('today.day.inConflict') }}</template></span>
          <span class="min-w-0">
            <template v-if="r.block">
              <NuxtLink v-if="r.block.taskId && r.block.taskTitle" :to="sheetLink(r.block.taskId)" class="link link-hover font-semibold break-words">{{ r.block.taskTitle }}</NuxtLink>
              <span v-else class="italic">{{ t('common.hidden') }}</span>
              <span v-if="r.block.projectName" class="block text-xs muted">{{ r.block.projectName }}<template v-for="s in sessionsOf(r.block)" :key="s.startsAt"> · {{ t('today.day.sessionLine', { range: range(s.startsAt, s.e) }) }}</template></span>
            </template>
            <span v-else class="muted">{{ t('today.day.busyNote') }}</span>
          </span>
          <span>
            <button v-if="r.block && r.block.taskTitle && r.state !== 'done' && (r.block.movable || r.block.resizable || r.state === 'past')" type="button" class="btn btn-xs" :data-move="r.block.id" :aria-label="t(r.state === 'past' ? 'today.day.rescheduleOf' : 'today.day.moveOf', { title: r.block.taskTitle })" @click="emit('open', { kind: 'block', block: r.block })">{{ r.state === 'past' ? t('today.tasks.reschedule') : t('today.day.move') }}</button>
          </span>
        </li>
      </template>
      <li v-if="nowIn && nowIndex === agenda.length && agenda.length" class="nowrow"><span class="num">{{ time(nowMs) }}</span><span>{{ t('today.day.nowRow') }}</span></li>
      <li v-if="!agenda.length" class="muted">{{ t('today.day.empty') }}</li>
    </ol>
  </section>
</template>
