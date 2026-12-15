<script setup lang="ts">
interface Block { id: string, userId: string, taskId: string, taskTitle: string | null, projectId: string | null, projectName: string | null, startsAt: string, endsAt: string, note: string | null, version: number, hasOverlap?: boolean }

const { t, locale } = useI18n()
const { sheetLink } = useTaskSheet()
useHead({ title: t('planning.title') })
const tz = useTz()
const me = useMe()
const toasts = useToasts()

const { weekStart, days, range } = useWeekRange('planning')
const who = usePersistedRef('planning.who', '')
const { data: users } = await useFetch('/api/v1/users')
const { data: blocks, refresh: refreshBlocks, error, status: blocksStatus } = await useFetch<Block[]>('/api/v1/planned-blocks', { query: computed(() => ({ ...range.value, userId: who.value || undefined })) })
interface Load { people: { userId: string, userName: string, days: { date: string, minutes: number }[] }[] }
const { data: load, refresh: refreshLoad, error: loadError } = await useFetch<Load>('/api/v1/planning/load', { query: computed(() => ({ from: weekStart.value, to: addDays(weekStart.value, 7) })) })
// Busy time of the viewed person's connected calendar (calendari-real 02): intervals only, never titles.
const { data: calendarBusy, refresh: refreshBusy, error: busyError, status: busyStatus } = await useFetch<{ startsAt: string, endsAt: string, tentative: boolean }[]>('/api/v1/planned-blocks/busy', { query: computed(() => ({ ...range.value, userId: who.value || undefined })), default: () => [] })
// planning-calendar 03: the sessions really worked (drawn beside the blocks) and the open tasks due each day (above
// the columns), both with the permissions of their own lists.
interface Session { id: string, startedAt: string, endedAt: string | null, taskTitle: string | null }
const { data: sessions, refresh: refreshSessions } = await useFetch<Session[]>('/api/v1/time-entries', { query: computed(() => ({ ...range.value, userId: who.value || undefined })), default: () => [] })
interface Due { id: string, title: string, dueDate: string | null, projectName: string }
const OPEN = 'pending,ready,in_progress,blocked,in_review'
const { data: dueTasks, refresh: refreshDue, status: dueStatus } = await useFetch<Due[]>('/api/v1/tasks', { query: computed(() => ({ dueFrom: weekStart.value, dueBefore: addDays(weekStart.value, 6), assigneeId: who.value || me.value?.id, status: OPEN })), default: () => [] })
const refresh = () => Promise.all([refreshBlocks(), refreshLoad(), refreshBusy(), refreshSessions(), refreshDue()])
const shownLoad = computed(() => load.value?.people.find(p => p.userId === (who.value || me.value?.id)))
const loadOf = (date: string) => shownLoad.value?.days.find(d => d.date === date)?.minutes ?? 0
// Unknown load (the request failed) is not «nothing planned»: it shows as «?» and the page says why.
const hours = (min: number) => (loadError.value ? '?' : min ? formatDuration(min * 60) : '—')

// A phone shows one day at a time (see `.plan` in main.css); wider screens show the week, or one day in the day view.
const todayIndex = computed(() => days.value.indexOf(todayInTz(tz.value)))
const focusDay = ref(Math.max(todayIndex.value, 0))
// A new week shows today (or Monday) unless a day of it was asked for (the day view crossing weeks, a shared link).
let wanted: string | null = null
watch(days, () => {
  const i = wanted ? days.value.indexOf(wanted) : -1
  focusDay.value = i >= 0 ? i : Math.max(todayIndex.value, 0)
  wanted = null
})
function showDay(date: string) {
  const monday = mondayOf(date)
  if (monday === weekStart.value) { focusDay.value = days.value.indexOf(date); return }
  wanted = date
  weekStart.value = monday
}

// Week or day (planning-calendar 03): in the address (`?view=day&date=…`) and remembered by the browser.
const route = useRoute()
const router = useRouter()
const savedView = usePersistedRef<'week' | 'day'>('planning.view', 'week')
const calView = computed<'week' | 'day'>(() => (route.query.view === 'day' || route.query.view === 'week' ? route.query.view : savedView.value))
// Capacity (v0.19.0): a third view, the team's next weeks; not remembered as the calendar's view.
const capacityMode = computed(() => route.query.view === 'capacity')
function toggleCapacity() {
  void router.replace({ query: { ...route.query, view: capacityMode.value ? savedView.value : 'capacity', date: undefined } })
}
function setView(v: 'week' | 'day') {
  savedView.value = v
  void router.replace({ query: { ...route.query, view: v, date: v === 'day' ? days.value[focusDay.value] : undefined } })
}
/** The day view moves one day at a time, across weeks. */
const stepDay = (n: number) => showDay(addDays(days.value[focusDay.value]!, n))
const goToday = () => showDay(todayInTz(tz.value))
// A shared link to a day opens that day.
if (typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date)) showDay(route.query.date)
// Today's «review the planning» on an overlap (ui-review v0.24.0): `?blocks=a,b` marks both blocks in words and with an
// outline, and the first one takes the focus, in view.
const marked = computed(() => new Set(typeof route.query.blocks === 'string' ? route.query.blocks.split(',').filter(Boolean) : []))
onMounted(() => {
  const first = [...marked.value][0]
  if (!first) return
  void nextTick(() => {
    const el = document.querySelector<HTMLElement>(`[data-block="${first}"]`)
    el?.scrollIntoView({ block: 'center' })
    el?.focus({ preventScroll: true })
  })
})
watch(focusDay, () => { if (calView.value === 'day') void router.replace({ query: { ...route.query, view: 'day', date: days.value[focusDay.value] } }) })

// Where the day starts (planning-calendar 03): the hours before it are dimmed, and the grid opens there. Another
// person's own start is not known to the page: theirs is the company's (INICIAL).
const settings = useSettings()
const workdayStart = computed(() => ((!who.value || who.value === me.value?.id) ? me.value?.workdayStart : null) ?? settings.value?.workdayStart ?? '09:00')
// The line for now on today's column, moved every minute.
const nowMinutes = ref(toZoned(new Date(), tz.value).minutes)
let nowTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => { nowTimer = setInterval(() => (nowMinutes.value = toZoned(new Date(), tz.value).minutes), 60_000) })
onBeforeUnmount(() => clearInterval(nowTimer))
const focusOn = (date: string) => { const i = days.value.indexOf(date); if (i >= 0) focusDay.value = i }
const weekdayShort = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const dayLabel = (d: string) => new Intl.DateTimeFormat(locale.value, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const toneOf = computed(() => projectTones((blocks.value ?? []).map(b => b.projectId)))
// One piece per day the block touches (see `blockPieces`): the first one (`main`) is dragged and moved with the
// keyboard; the others open the same block.
const placed = computed(() => blockPieces(blocks.value ?? [], days.value, tz.value))
/** Busy intervals cut per day column. */
const busyPlaced = computed(() => intervalPieces(calendarBusy.value ?? [], days.value, tz.value).map(p => ({ ...p, tentative: calendarBusy.value?.[p.index]?.tentative ?? false })))
const sessionPlaced = computed(() => intervalPieces((sessions.value ?? []).map(s => ({ startsAt: s.startedAt, endsAt: s.endedAt })), days.value, tz.value).map(p => ({ ...p, title: sessions.value?.[p.index]?.taskTitle ?? null })))
const dueOf = (date: string) => (dueTasks.value ?? []).filter(x => x.dueDate === date)
const dueOpen = ref<Record<string, boolean>>({})
/** A day column is drawn: always in the week view (a phone shows `focusDay`), only `focusDay` in the day view. */
const shown = (i: number) => calView.value === 'week' || i === focusDay.value

// ---- drag / resize (pointer). Everything is also possible through the form.
const grid = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const drag = ref<{ id: string, mode: 'move' | 'resize', x: number, y: number, dMin: number, dDay: number, moved: boolean } | null>(null)
onMounted(() => scroller.value?.scrollTo({ top: openingScroll(workdayStart.value) }))

const HOLD_MS = 350
const hold = ref<{ id: string, timer: ReturnType<typeof setTimeout>, x: number, y: number } | null>(null)
function cancelHold() {
  if (hold.value) clearTimeout(hold.value.timer)
  hold.value = null
}
function onDown(ev: PointerEvent, b: { id: string }, mode: 'move' | 'resize') {
  if (ev.button !== 0 || dueState.pressed || dueState.saving) return // one gesture at a time: a second finger does not start another
  const el = ev.currentTarget as HTMLElement
  const begin = () => {
    hold.value = null
    try { el.setPointerCapture(ev.pointerId) }
    catch { /* the pointer is already gone: nothing to capture */ }
    drag.value = { id: b.id, mode, x: ev.clientX, y: ev.clientY, dMin: 0, dDay: 0, moved: false }
  }
  if (ev.pointerType !== 'touch') return begin()
  // Touch: the page must stay scrollable with a finger on a block, so the drag starts only after a short hold.
  cancelHold()
  hold.value = { id: b.id, timer: setTimeout(begin, HOLD_MS), x: ev.clientX, y: ev.clientY }
}
// Once a touch drag has started, the finger moves the block and not the page (needs a non-passive listener).
const stopScroll = (ev: TouchEvent) => { if (drag.value || draft.value?.drawing) ev.preventDefault() }
onMounted(() => grid.value?.addEventListener('touchmove', stopScroll, { passive: false }))
onBeforeUnmount(() => { grid.value?.removeEventListener('touchmove', stopScroll); cancelHold(); cancelDrawHold() })
function onMove(ev: PointerEvent) {
  // Moving before the hold completes means the person is scrolling: let them.
  if (hold.value && (Math.abs(ev.clientX - hold.value.x) > 8 || Math.abs(ev.clientY - hold.value.y) > 8)) cancelHold()
  if (drawHold.value && (Math.abs(ev.clientX - drawHold.value.x) > 8 || Math.abs(ev.clientY - drawHold.value.y) > 8)) cancelDrawHold()
  if (draft.value?.drawing) return drawTo(ev)
  const d = drag.value
  if (!d) return
  // One column on a phone: a drag there only changes the time.
  const cols = Number(grid.value ? getComputedStyle(grid.value).getPropertyValue('--plan-cols') : 7) || 7
  const colW = (grid.value?.clientWidth ?? 700) / cols
  d.dMin = Math.round((ev.clientY - d.y) / PX / SNAP) * SNAP
  d.dDay = d.mode === 'move' && cols > 1 ? Math.round((ev.clientX - d.x) / colW) : 0
  if (Math.abs(ev.clientY - d.y) > 3 || Math.abs(ev.clientX - d.x) > 3) d.moved = true
}
async function onUp(b: Block & { day: number, start: number, end: number }) {
  const d = drag.value
  drag.value = null
  // A tap (touch released before the hold) opens the block, like a click.
  if (!d && hold.value?.id === b.id) { cancelHold(); return openEdit(b) }
  cancelHold()
  if (!d) return
  if (!d.moved) return openEdit(b)
  // Duration comes from the stored instants, not the height clipped at midnight.
  const dDay = Math.min(Math.max(b.day + d.dDay, 0), 6) - b.day
  await save({ id: b.id, version: b.version }, movedBlock(b, d.mode, d.dMin, dDay, tz.value, SNAP))
}
const pos = (b: { id: string, day: number, start: number, end: number }) => {
  const d = drag.value?.id === b.id ? drag.value : null
  const start = b.start + (d?.mode === 'move' ? d.dMin : 0)
  const end = b.end + (d ? d.dMin : 0)
  return { day: b.day + (d?.dDay ?? 0), top: start * PX, height: Math.max((end - start) * PX, SNAP * PX) }
}

// A click that does not come from a pointer (`detail === 0`: Space, Enter on a continuation piece, a screen reader's
// activation) opens the block. Pointer clicks are handled on release, where a drag is told apart from a tap.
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
    if (k === 'Delete' || k === 'Backspace') { if (await confirmDelete(b.taskTitle)) await removeBlock(b.id); return }
    if (k === 'd') { await copy(b.id, [1]); return }
    const vertical = k === 'ArrowUp' || k === 'ArrowDown'
    const sign = k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1
    if (!vertical && (b.day + sign < 0 || b.day + sign > 6)) return
    await save({ id: b.id, version: b.version }, movedBlock(b, vertical && ev.shiftKey ? 'resize' : 'move', vertical ? sign * SNAP : 0, vertical ? 0 : sign, tz.value, SNAP))
    if (!vertical) focusDay.value = b.day + sign // the day view follows the block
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
const saving = ref(false)
const form = reactive({ id: '', version: 0, taskId: '', originalTaskId: '', date: '', time: '09:00', duration: 60, note: '' })
// Counts openings of the dialog: a slow answer to an earlier one must not close the one open now.
let opening = 0
function openNew(date = todayInTz(tz.value), minutes = 9 * 60) {
  opening++
  Object.assign(form, { id: '', version: 0, taskId: '', originalTaskId: '', date, time: hhmm(minutes), duration: 60, note: '' })
  dialog.value?.showModal()
}
function openEdit(b: Block & { start: number, end: number }) {
  opening++
  const s = toZoned(b.startsAt, tz.value)
  Object.assign(form, { id: b.id, version: b.version, taskId: b.taskId, originalTaskId: b.taskId, date: s.date, time: hhmm(s.minutes), duration: Math.round((new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000), note: b.note ?? '' })
  dialog.value?.showModal()
}

// ---- create by dragging or clicking on empty slots (planning-calendar 04). Pressing on an empty slot and dragging
// draws a dashed draft in 15-minute slots; releasing opens «Nou bloc» beside it. A click (or a drag that stays in its
// slot) is one hour; on touch, hold and drag, or tap. Nothing is created until «Desa».
const draft = ref<{ day: number, anchor: number, start: number, end: number, drawing: boolean, moved: boolean, cols: number } | null>(null)
const drawHold = ref<{ timer: ReturnType<typeof setTimeout>, x: number, y: number, day: number, slot: number } | null>(null)
function cancelDrawHold() {
  if (drawHold.value) clearTimeout(drawHold.value.timer)
  drawHold.value = null
}
const gridCols = () => Number(grid.value ? getComputedStyle(grid.value).getPropertyValue('--plan-cols') : 7) || 7
const slotUnder = (ev: PointerEvent) => slotAt(ev.clientY - (grid.value?.getBoundingClientRect().top ?? 0))
function onDayDown(ev: PointerEvent, day: number) {
  if (ev.button !== 0 || dueState.pressed || dueState.saving || (ev.target as HTMLElement).closest('.plan-block')) return
  const el = ev.currentTarget as HTMLElement
  const slot = slotUnder(ev)
  const begin = () => {
    drawHold.value = null
    try { el.setPointerCapture(ev.pointerId) }
    catch { /* the pointer is already gone */ }
    draft.value = { day, anchor: slot, start: slot, end: slot + SNAP, drawing: true, moved: false, cols: gridCols() }
  }
  if (ev.pointerType !== 'touch') return begin()
  // Touch: the page keeps scrolling under a finger; drawing starts only after a short hold.
  cancelDrawHold()
  drawHold.value = { timer: setTimeout(begin, HOLD_MS), x: ev.clientX, y: ev.clientY, day, slot }
}
function drawTo(ev: PointerEvent) {
  const d = draft.value!
  const range = draftRange(d.anchor, slotUnder(ev))
  if (range) Object.assign(d, range, { moved: true })
  else Object.assign(d, { start: d.anchor, end: d.anchor + SNAP })
}
function onDayUp(day: number) {
  // A tap (touch released before the hold): one hour from that slot.
  if (drawHold.value && !draft.value) {
    const { slot } = drawHold.value
    cancelDrawHold()
    draft.value = { day, anchor: slot, ...clickRange(slot), drawing: false, moved: false, cols: gridCols() }
    return
  }
  const d = draft.value
  if (!d?.drawing) return
  Object.assign(d, d.moved ? {} : clickRange(d.anchor), { drawing: false })
}
function cancelDraw() {
  cancelDrawHold()
  if (draft.value?.drawing) draft.value = null
}
/** «Nou bloc» beside the draft (week on a wide screen), or under it when there is one column (phone, day view). */
const quickStyle = computed(() => {
  const d = draft.value
  if (!d) return {}
  const room = 1440 * PX - 400
  if (d.cols > 1) {
    const side = d.day <= 4 ? `calc((${d.day} + 1) * 100% / ${d.cols} + 4px)` : `calc(${d.day} * 100% / ${d.cols} - min(320px, 100% - 16px) - 4px)`
    return { top: `${Math.min(Math.max(d.start * PX, 0), room)}px`, left: side }
  }
  const below = d.end * PX + 8
  return { top: `${below <= room ? below : Math.max(d.start * PX - 408, 0)}px`, right: '8px' }
})
const ranges = (xs: { start: number, end: number }[]) => xs.map(x => `${hhmm(x.start)}–${hhmm(x.end % 1440)}`).join(', ')
/** Warned before saving: other blocks of the person, and busy time of their connected calendar. */
const draftWarnings = computed(() => {
  const d = draft.value
  if (!d || d.drawing) return []
  const own = overlapping(d, placed.value.filter(p => p.day === d.day))
  const taken = overlapping(d, busyPlaced.value.filter(p => p.day === d.day))
  return [own.length ? t('planning.overlapDraft', { ranges: ranges(own) }) : '', taken.length ? t('planning.busyDraft', { ranges: ranges(taken) }) : ''].filter(Boolean)
})
const shownName = computed(() => (who.value && who.value !== me.value?.id ? users.value?.find(u => u.id === who.value)?.name : me.value?.name) ?? '')
function closeQuick() {
  // The slot cursor takes the draft's place, so the keyboard carries on from there.
  const d = draft.value
  if (d) Object.assign(cursor, { day: d.day, start: d.start, len: d.end - d.start })
  draft.value = null
  cursorEl.value?.focus({ preventScroll: true })
}

// ---- slot cursor (planning-calendar 04): the grid is one Tab stop; arrows move a 15-minute cursor (↑↓ 15 min, ← → a
// day), Shift+↑↓ make it longer or shorter, Enter opens «Nou bloc» there (one hour when not made longer). Blocks keep their own Tab stops and keys.
// The cursor is a listbox whose only option is the slot, named «dijous, 19 de novembre, 13:00–13:15».
const cursorEl = ref<HTMLElement>()
const cursorUid = useId()
const cursor = reactive({ day: focusDay.value, start: parseHhmm(workdayStart.value), len: SNAP })
// On a phone and in the day view the cursor is on the day shown.
watch(focusDay, (d) => { cursor.day = d })
const cursorId = computed(() => `${cursorUid}-${cursor.day}-${cursor.start}-${cursor.len}`)
const cursorName = computed(() => {
  const date = days.value[cursor.day]
  if (!date) return ''
  const range = { start: cursor.start, end: cursor.start + cursor.len }
  const there = overlapping(range, placed.value.filter(p => p.day === cursor.day)).map(p => p.taskTitle ?? t('common.hidden'))
  return `${formatLongDay(date, locale.value)}, ${hhmm(range.start)}–${hhmm(range.end % 1440)}${there.length ? ` · ${t('planning.slotHas', { titles: there.join(', ') })}` : ''}`
})
async function onSlotKey(ev: KeyboardEvent) {
  const k = ev.key
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return
  if (k === 'Enter' || k === ' ') {
    ev.preventDefault()
    ev.stopPropagation()
    // Not made longer: one hour, as a click. Made longer with Shift+↓: what was chosen.
    const range = cursor.len === SNAP ? clickRange(cursor.start) : { start: cursor.start, end: cursor.start + cursor.len }
    draft.value = { day: cursor.day, anchor: cursor.start, ...range, drawing: false, moved: false, cols: gridCols() }
    return
  }
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) return
  ev.preventDefault()
  ev.stopPropagation() // ← → would change the week
  const sign = k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    if (ev.shiftKey) cursor.len = Math.min(Math.max(cursor.len + sign * SNAP, SNAP), 1440 - cursor.start)
    else Object.assign(cursor, { start: Math.min(Math.max(cursor.start + sign * SNAP, 0), 1440 - SNAP), len: SNAP })
  }
  else if (gridCols() === 1) {
    // One column (phone, day view): the next day, across weeks too; the cursor follows `focusDay`.
    const next = days.value.indexOf(addDays(days.value[cursor.day]!, sign))
    if (next >= 0) { cursor.day = next; focusDay.value = next } // at once: a quick second key starts from here
    else showDay(addDays(days.value[cursor.day]!, sign))
  }
  else {
    cursor.day = Math.min(Math.max(cursor.day + sign, 0), 6)
    focusDay.value = cursor.day
  }
  await nextTick()
  cursorEl.value?.scrollIntoView({ block: 'nearest' })
}
/** A block just created: the calendar reloads, shows its day and gives it the focus, unless the person has gone elsewhere meanwhile. */
/** What the calendar shows: a new block gets the focus only if this has not changed since it was asked for. */
const viewNow = () => [weekStart.value, who.value, focusDay.value, calView.value].join()
/**
 * A new block: the calendar reloads (unless it just did) and the block gets the focus, if the calendar still shows what
 * it showed when the block was asked for and the block's day is in it. Otherwise the focus stays where it is.
 */
async function showCreated(id: string, date: string, view: string, reloaded = false) {
  if (!reloaded) await refresh()
  if (viewNow() !== view || !days.value.includes(date)) return
  focusOn(date)
  await nextTick()
  document.querySelector<HTMLElement>(`[data-block="${id}"]`)?.focus()
}
async function onQuickSaved(id: string) {
  const date = days.value[draft.value!.day]!
  draft.value = null
  await showCreated(id, date, viewNow())
}
const { plan, target: planTarget, saved: planSaved } = usePlanTask()
// Another week or person: the draft belonged to the calendar that was shown.
watch([weekStart, who], () => { cancelDrawHold(); draft.value = null })
/** The view a plan dialog was opened from (its block gets the focus there). */
let planView = ''
function onQuickMore(task: { id: string, title: string } | null) {
  const d = draft.value!
  draft.value = null
  planView = viewNow()
  plan({ taskId: task?.id, title: task?.title, userId: who.value || undefined, userName: shownName.value, date: days.value[d.day], time: hhmm(d.start), duration: d.end - d.start })
}

// ---- due tasks onto the calendar (plan-due-tasks). A chip of «Vencen» dragged onto a slot makes a one-hour block of
// that task there at once, for the person shown; its due date never changes (the gesture: `useDueDrag`). «Planifica»
// beside it does the same through the plan dialog. Nothing starts while the person's data is still loading: a list of
// the person shown before must not plan for the one shown now.
const calendarReady = computed(() => [blocksStatus, busyStatus, dueStatus].every(x => x.value !== 'pending'))
const gridGesture = () => !!(drag.value || hold.value || drawHold.value || draft.value?.drawing)
const dueDrag = useDueDrag({ grid, scroller, focusDay, columns: gridCols, canStart: () => calendarReady.value && !gridGesture(), drop: dropDue })
const { state: dueState, ghost: dueGhost } = dueDrag
// Another week, person or view: a gesture or a «Planifica» still waiting belonged to what was shown.
let planAsked = 0
watch([weekStart, who, capacityMode, calView], () => { dueDrag.cancel(); planAsked++ })
onBeforeUnmount(() => planAsked++)
/** «11:00–12:00»: where a dragged due task would land. */
const dueSlot = computed(() => `${hhmm(dueState.start)}–${hhmm(clickRange(dueState.start).end % 1440)}`)
const announceCreated = useBlockCreatedToast()
async function dropDue(task: { id: string, title: string }, day: number, start: number) {
  const date = days.value[day]!
  const slot = clickRange(start)
  const startsAt = fromZoned(date, slot.start, tz.value)
  const endsAt = new Date(startsAt.getTime() + (slot.end - slot.start) * 60000)
  const other = who.value && who.value !== me.value?.id ? who.value : null
  const name = shownName.value
  const view = viewNow()
  try {
    const res = await $fetch<{ id: string, startsAt: string, hasOverlap: boolean, overlapsBusy?: boolean }>('/api/v1/planned-blocks', { method: 'POST', body: { taskId: task.id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), ...(other ? { userId: other } : {}) } })
    // The time the server kept (a slot that does not exist on a clock-change night moves).
    const kept = toZoned(res.startsAt, tz.value)
    const when = { title: task.title, day: formatLongDay(kept.date, locale.value).toLowerCase(), time: hhmm(kept.minutes), name }
    announceCreated(t(other ? 'planning.dueDroppedFor' : 'planning.dueDropped', when), res)
    await showCreated(res.id, kept.date, view)
  }
  catch (e) {
    console.error('planning: due task drop failed', errorCode(e)) // the code only: no task, person or time
    toasts.error(e)
  }
}
/** When each due task is planned (its first block this week), for the chip and its tooltip. */
const dueMarks = computed(() => new Map((dueTasks.value ?? []).map((x) => {
  const m = plannedMark(x.id, blocks.value ?? [], tz.value)
  if (!m) return [x.id, null]
  const time = hhmm(m.minutes)
  return [x.id, m.date === x.dueDate
    ? { short: time, long: t('planning.dueBlockAt', { time }) }
    : { short: `${weekdayShort(m.date)} ${time}`, long: t('planning.dueBlockOn', { day: formatLongDay(m.date, locale.value).toLowerCase(), time }) }]
})))
/** A due task of an earlier day (the copy in hand keeps «Vençuda»). */
const dueLate = (id?: string) => (dueTasks.value ?? []).some(x => x.id === id && !!x.dueDate && x.dueDate < todayInTz(tz.value))
const dueTitle = (x: Due) => [x.title, x.projectName, dueMarks.value.get(x.id)?.long].filter(Boolean).join(' · ')
/** A day's blocks and busy time, in minutes: from the week shown, or asked for when the day is in another week. */
async function takenOn(date: string) {
  const i = days.value.indexOf(date)
  if (i >= 0) return [...placed.value, ...busyPlaced.value].filter(p => p.day === i)
  const query = { from: fromZoned(date, 0, tz.value).toISOString(), to: fromZoned(addDays(date, 1), 0, tz.value).toISOString(), userId: who.value || undefined }
  const [own, busy] = await Promise.all([
    $fetch<Block[]>('/api/v1/planned-blocks', { query }),
    $fetch<{ startsAt: string, endsAt: string }[]>('/api/v1/planned-blocks/busy', { query }),
  ])
  return [...blockPieces(own, [date], tz.value), ...intervalPieces(busy, [date], tz.value)]
}
/** «Planifica»: the plan dialog with the task, its due day (today when overdue) and the first free hour of that day. */
async function planDue(x: Due) {
  if (!calendarReady.value) return // the person's data is loading (the button stays focusable, it only waits)
  const today = todayInTz(tz.value)
  const date = !x.dueDate || x.dueDate < today ? today : x.dueDate
  const ask = ++planAsked
  // Not known (the request failed): the workday start, and saving says if it overlaps.
  const taken = await takenOn(date).catch(() => [])
  // Only the last press counts, on the calendar it was made on, and never over a plan dialog already open.
  if (ask !== planAsked || planTarget.value) return
  const now = date === today ? toZoned(new Date(), tz.value).minutes : null
  planView = viewNow()
  plan({ taskId: x.id, title: x.title, userId: who.value || undefined, userName: shownName.value, date, time: hhmm(freeHour(taken, parseHhmm(workdayStart.value), now)), duration: 60 })
}
// A block planned through the dialog from this page gets the focus, as a dropped one does, if the calendar still shows
// what it showed when the dialog was opened (`planView`; empty: opened from elsewhere, the palette or a shortcut).
watch(planSaved, (v) => { if (v && planView) void showCreated(v.id, v.date, planView, true) })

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
  catch (e) {
    toasts.error(e)
    await refresh()
    // `stale` (changed by someone else) and `not_found` (deleted) come from the server; anything else is a failure.
    const code = errorCode(e)
    return code === 'stale' || code === 'not_found' ? 'gone' as const : 'failed' as const
  }
  await refresh()
  return 'saved' as const
}
async function submitForm() {
  const start = fromZoned(form.date, parseHhmm(form.time), tz.value)
  const end = new Date(start.getTime() + form.duration * 60000)
  // The dialog closes only once the server has accepted the block: on error it stays, with what was typed.
  const mine = opening
  saving.value = true
  const result = await save(form.id ? { id: form.id, version: form.version } : {}, { ...(form.id && form.taskId === form.originalTaskId ? {} : { taskId: form.taskId }), startsAt: start.toISOString(), endsAt: end.toISOString(), note: form.note || null })
  saving.value = false
  // A failure (validation, network, server error) leaves the dialog open with what was typed, to fix or retry.
  if (result === 'failed' || mine !== opening) return
  // Saved — or the server said the block changed or is gone: the calendar, just reloaded, is the truth.
  dialog.value?.close()
  if (result === 'gone') return
  focusOn(form.date)
}
const { confirm } = useConfirm()
const confirmDelete = (title: string | null | undefined) => confirm({ title: t('planning.deleteTitle'), text: title ?? undefined, confirmLabel: t('common.delete'), danger: true })
async function removeBlock(id: string) {
  try { await $fetch(`/api/v1/planned-blocks/${id}` as string, { method: 'DELETE' }) }
  catch (e) { toasts.error(e) }
  await refresh()
}
async function remove() {
  if (!await confirmDelete(form.id ? placed.value.find(b => b.id === form.id)?.taskTitle : null)) return
  dialog.value?.close()
  await removeBlock(form.id)
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('planning.title')" :subtitle="formatDayRange(weekStart, addDays(weekStart, 6), locale)">
      <template #actions>
        <WeekToolbar v-if="!capacityMode" v-model:week="weekStart" v-model:who="who" :users="users" :person-label="t('planning.whose')" />
        <div class="join" role="group" :aria-label="t('planning.view')">
          <button v-for="v in (['week', 'day'] as const)" :key="v" type="button" class="btn btn-sm join-item max-md:hidden" :class="!capacityMode && calView === v ? 'pick-on font-bold' : ''" :aria-pressed="!capacityMode && calView === v" @click="setView(v)">{{ t(`planning.views.${v}`) }}</button>
          <button type="button" class="btn btn-sm join-item" :class="capacityMode ? 'pick-on font-bold' : ''" :aria-pressed="capacityMode" @click="toggleCapacity">{{ t('planning.views.capacity') }}</button>
        </div>
        <button v-if="!capacityMode" class="btn btn-primary btn-sm gap-2 max-sm:btn-square" :aria-label="t('planning.newBlock')" @click="openNew()"><AppIcon name="plus" :size="16" /><span class="max-sm:hidden">{{ t('planning.newBlock') }}</span></button>
      </template>
    </PageHeader>
    <CapacityView v-if="capacityMode" />
    <details v-if="!capacityMode" class="text-sm -mt-2 max-md:order-last max-md:mt-0">
      <summary class="cursor-pointer w-fit inline-flex items-center gap-2 font-medium muted hover:text-base-content"><AppIcon name="help" :size="16" />{{ t('planning.howTo') }}</summary>
      <p class="mt-2 max-w-3xl">{{ t('planning.createHint') }} {{ t('planning.dueDragHint') }} {{ t('planning.keyboardHint') }} {{ t('planning.touchHint') }} {{ t('planning.dueUnchanged') }}</p>
    </details>

    <details v-if="!capacityMode && (load?.people.length ?? 0) > 1" class="card bg-base-100 max-md:order-last">
      <summary class="cursor-pointer px-5 py-3 text-sm font-semibold">{{ t('planning.teamLoad') }}</summary>
      <div class="overflow-x-auto px-2 pb-2">
        <table class="table">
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
        <p class="text-meta muted px-2">{{ t('planning.loadHelp') }}</p>
      </div>
    </details>

    <!-- The calendar is drawn from three requests. If the load or the connected calendar's busy time is missing, say it:
         an empty column must not pass for a free day. -->
    <div v-if="!capacityMode && !error && (busyError || loadError)" class="rounded-box border border-(--edge) bg-[var(--tone-sand)] px-4 py-3 flex flex-col gap-2">
      <LoadError v-if="busyError" compact :text="t('planning.busyFailed')" @retry="refreshBusy()" />
      <LoadError v-if="loadError" compact :text="t('planning.loadFailed')" @retry="refreshLoad()" />
    </div>
    <div v-if="error && !capacityMode" class="card bg-base-100"><LoadError @retry="refreshBlocks()" /></div>
    <div v-else-if="!capacityMode" class="card bg-base-100 overflow-hidden plan" :style="{ '--plan-focus': focusDay, ...(calView === 'day' ? { '--plan-cols': 1, '--plan-first': focusDay } : {}) }">
      <!-- Day view on a wide screen: one day, stepped one at a time (a phone has its own day picker below). -->
      <div v-if="calView === 'day'" class="max-md:hidden flex items-center gap-2 px-4 py-2.5 border-b border-(--edge)">
        <button type="button" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('planning.prevDay')" :title="t('planning.prevDay')" @click="stepDay(-1)"><AppIcon name="left" :size="16" /></button>
        <button type="button" class="btn btn-sm" @click="goToday">{{ t('planning.today') }}</button>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" :aria-label="t('planning.nextDay')" :title="t('planning.nextDay')" @click="stepDay(1)"><AppIcon name="right" :size="16" /></button>
        <h2 class="font-semibold ml-2" aria-live="polite">{{ formatLongDay(days[focusDay]!, locale) }}</h2>
        <span class="ml-auto muted text-sm num">{{ t('planning.planned') }}: {{ hours(loadOf(days[focusDay]!)) }}</span>
      </div>
      <!-- Phone: pick a day; the grid below shows only that one, at full width. -->
      <div class="md:hidden border-b border-(--edge)">
        <div class="grid grid-cols-7" role="group" :aria-label="t('planning.pickDay')">
          <!-- The accessible name starts with the visible text (weekday and day) and then says the full date and the load. -->
          <button v-for="(d, i) in days" :key="d" type="button" class="pick-bar-bottom py-2 flex flex-col items-center gap-0.5 text-xs" :class="i === focusDay ? 'pick-on font-bold' : ''" :aria-pressed="i === focusDay" :aria-current="i === todayIndex ? 'date' : undefined" @click="focusDay = i">
            <span>{{ weekdayShort(d) }}</span>
            <span class="num text-sm font-bold" :class="{ 'underline underline-offset-4 decoration-2': i === todayIndex }">{{ Number(d.slice(8)) }}</span>
            <span class="size-1.5 rounded-full" :class="loadOf(d) ? 'bg-current' : ''" aria-hidden="true" />
            <span class="sr-only">{{ formatLongDay(d, locale) }} · {{ t('planning.planned') }}: {{ hours(loadOf(d)) }}</span>
          </button>
        </div>
        <p class="px-4 py-2.5 text-sm border-t border-[var(--line)] flex flex-wrap justify-between gap-x-3"><span class="font-semibold">{{ formatLongDay(days[focusDay]!, locale) }}</span><span class="muted num">{{ t('planning.planned') }}: {{ hours(loadOf(days[focusDay]!)) }}</span></p>
      </div>
      <div class="md:overflow-x-auto">
        <div :class="{ 'md:min-w-[720px]': calView === 'week' }">
          <div v-if="calView === 'week'" class="max-md:hidden grid grid-cols-[3rem_repeat(7,1fr)] border-b border-(--edge) text-meta font-medium">
            <div />
            <div v-for="d in days" :key="d" class="pick-bar-bottom px-2 py-2.5 text-center" :class="{ 'font-bold pick-on': d === todayInTz(tz) }" :aria-current="d === todayInTz(tz) ? 'date' : undefined">
              <div>{{ dayLabel(d) }}</div>
              <div class="font-normal opacity-70 tabular-nums"><span class="sr-only">{{ t('planning.planned') }}: </span>{{ hours(loadOf(d)) }}</div>
            </div>
          </div>
          <!-- Open tasks due each day (planning-calendar 03): a due date is not a block and does not add to the load. -->
          <div v-if="dueTasks?.length" class="grid grid-cols-[3rem_1fr] border-b border-(--edge)" :class="{ 'md:grid-cols-[3rem_repeat(7,1fr)]': calView === 'week' }">
            <div class="text-xs muted self-center pl-1.5">{{ t('planning.due') }}</div>
            <ul v-for="(d, i) in days" :key="d" class="plan-due-list min-w-0 flex flex-col gap-1 p-1.5 border-l border-base-200" :class="{ 'max-md:hidden': i !== focusDay, 'md:hidden': !shown(i) }" :aria-label="`${t('planning.due')} · ${formatLongDay(d, locale)}`" @click.capture="dueDrag.onClick">
              <!-- plan-due-tasks: a chip is dragged onto the hours (a click still opens the task); «Planifica» beside it does the same without dragging.
                   The name keeps its line; «Vençuda» and the planned time go under it when the column is narrow (main.css). -->
              <li v-for="x in (dueOpen[d] ? dueOf(d) : dueOf(d).slice(0, 3))" :key="x.id" class="min-w-0 flex items-start gap-0.5">
                <NuxtLink
                  :to="sheetLink(x.id)" draggable="false" class="plan-due plan-due-drag flex-1 min-w-0 touch-pan-y select-none" :class="{ late: d < todayInTz(tz), 'plan-due-lifted': dueState.task?.id === x.id }" :title="dueTitle(x)"
                  @pointerdown="dueDrag.onDown($event, x)" @touchmove="dueDrag.holdPage" @dragstart.prevent @contextmenu="dueState.active && $event.preventDefault()"
                >
                  <span class="plan-due-flag" aria-hidden="true" /><span class="plan-due-name truncate">{{ x.title }}</span>
                  <span v-if="d < todayInTz(tz) || dueMarks.get(x.id)" class="plan-due-meta">
                    <span v-if="d < todayInTz(tz)">{{ t('planning.overdue') }}</span>
                    <template v-if="dueMarks.get(x.id)"><span class="num" aria-hidden="true">{{ dueMarks.get(x.id)!.short }}</span><span class="sr-only">, {{ dueMarks.get(x.id)!.long }}</span></template>
                  </span>
                </NuxtLink>
                <button type="button" class="btn btn-ghost btn-xs btn-square shrink-0 muted" :aria-disabled="!calendarReady || undefined" :aria-label="`${t('planning.planTask')}: ${x.title}`" :title="t('planning.planTask')" @click="planDue(x)"><AppIcon name="plan" :size="14" /></button>
              </li>
              <li v-if="dueOf(d).length > 3 && !dueOpen[d]"><button type="button" class="link link-hover text-xs muted inline-flex items-center min-h-6" @click="dueOpen[d] = true">{{ t('planning.dueMore', { n: dueOf(d).length - 3 }) }}</button></li>
            </ul>
          </div>
          <div ref="scroller" class="h-[calc(100vh-15rem)] min-h-96 overflow-y-auto" role="region" :aria-label="t('planning.title')">
            <div class="grid grid-cols-[3rem_1fr] relative" :style="{ height: `${1440 * PX}px` }">
              <div class="relative text-xs muted num">
                <div v-for="h in 23" :key="h" class="absolute right-1.5 -translate-y-1/2" :style="{ top: `${h * 60 * PX}px` }">{{ hhmm(h * 60) }}</div>
                <!-- Now: the time in the hours' margin, so it never covers a block's title (the line is on today's column). -->
                <div
                  v-if="days.includes(todayInTz(tz))" class="plan-now-label absolute right-1 -translate-y-1/2" aria-hidden="true"
                  :class="{ 'max-md:hidden': days.indexOf(todayInTz(tz)) !== focusDay, 'md:hidden': !shown(days.indexOf(todayInTz(tz))) }" :style="{ top: `${nowMinutes * PX}px` }"
                >{{ hhmm(nowMinutes) }}</div>
              </div>
              <div ref="grid" class="grid grid-cols-1 relative" :class="{ 'md:grid-cols-7': calView === 'week' }" @pointermove="onMove">
                <div v-for="(d, i) in days" :key="d" :data-date="d" class="plan-day relative border-l border-base-200" :class="{ 'max-md:hidden': i !== focusDay, 'md:hidden': !shown(i) }" @pointerdown="onDayDown($event, i)" @pointerup="onDayUp(i)" @pointercancel="cancelDraw">
                  <!-- Before the workday start: dimmed, still usable. -->
                  <div class="plan-off absolute inset-x-0 top-0 pointer-events-none" :style="{ height: `${parseHhmm(workdayStart) * PX}px` }" aria-hidden="true" />
                  <!-- Now, on today's column: a line with the time (said in text too). -->
                  <div v-if="d === todayInTz(tz)" class="plan-now absolute inset-x-0 pointer-events-none" :style="{ top: `${nowMinutes * PX}px` }">
                    <span class="sr-only">{{ t('planning.now', { time: hhmm(nowMinutes) }) }}</span>
                  </div>
                </div>
                <!-- The slot cursor: first in Tab order inside the grid, seen only while it has the keyboard focus. -->
                <div
                  ref="cursorEl" role="listbox" tabindex="0" :aria-label="t('planning.slots')" :aria-activedescendant="cursorId"
                  aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Enter"
                  class="plan-cursor absolute pointer-events-none" :class="{ 'max-md:hidden': cursor.day !== focusDay, 'md:hidden': !shown(cursor.day) }"
                  :style="{ top: `${cursor.start * PX}px`, height: `${cursor.len * PX - 2}px`, left: `calc((${cursor.day} - var(--plan-first)) * 100% / var(--plan-cols) + 3px)`, width: 'calc(100% / var(--plan-cols) - 18px)' }"
                  @keydown="onSlotKey"
                >
                  <div :id="cursorId" role="option" aria-selected="true" class="sr-only">{{ cursorName }}</div>
                  <span class="plan-cursor-label num" aria-hidden="true">{{ hhmm(cursor.start) }}–{{ hhmm((cursor.start + cursor.len) % 1440) }}</span>
                </div>
                <!-- Busy time from the connected calendar: drawn under the blocks, not interactive, text says it (not only colour). -->
                <div
                  v-for="b in busyPlaced" :key="b.key"
                  class="absolute pointer-events-none rounded-sm busy-hatch text-xs font-bold px-1 overflow-hidden" :class="{ 'max-md:hidden': b.day !== focusDay, 'md:hidden': !shown(b.day) }"
                  :style="{ top: `${b.start * PX}px`, height: `${Math.max((b.end - b.start) * PX, 8)}px`, left: `calc((${b.day} - var(--plan-first)) * 100% / var(--plan-cols) + 1px)`, width: 'calc(100% / var(--plan-cols) - 2px)' }"
                >
                  <span class="opacity-80">{{ b.tentative ? t('planning.busyTentative') : t('planning.busy') }} {{ hhmm(b.start) }}–{{ hhmm(b.end % 1440) }}</span>
                </div>
                <!-- Sessions really worked: a hatched strip at the right edge, never dragged (they are corrected on Time). -->
                <div
                  v-for="s in sessionPlaced" :key="`s-${s.key}`"
                  class="plan-done absolute pointer-events-none" :class="{ 'max-md:hidden': s.day !== focusDay, 'md:hidden': !shown(s.day) }"
                  :style="{ top: `${s.start * PX}px`, height: `${Math.max((s.end - s.start) * PX, 4)}px`, left: `calc((${s.day} - var(--plan-first) + 1) * 100% / var(--plan-cols) - 12px)` }"
                ><span class="sr-only">{{ t('planning.done', { from: hhmm(s.start), to: hhmm(s.end % 1440), task: s.title ?? t('common.hidden') }) }}</span></div>
                <button
                  v-for="b in placed" :key="b.key" :data-block="b.main ? b.id : undefined" :data-block-rest="b.main ? undefined : b.id" type="button" :aria-keyshortcuts="b.main ? 'ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown d Delete Enter' : undefined"
                  class="plan-block absolute flex flex-col items-stretch justify-start rounded-lg text-left text-xs leading-snug px-2 overflow-hidden touch-pan-y select-none"
                  :class="[toneOf(b.projectId), b.main ? 'cursor-grab' : 'cursor-pointer', blockLayout(pos(b).height) > 1 ? 'py-1' : 'py-0.5', { 'opacity-70 raised': drag?.id === b.id, 'max-md:hidden': b.day !== focusDay, 'md:hidden': !shown(b.day), 'outline outline-[3px] outline-offset-1 outline-error': marked.has(b.id) }]"
                  :style="{ top: `${pos(b).top}px`, height: `${pos(b).height - 2}px`, left: `calc((${pos(b).day} - var(--plan-first)) * 100% / var(--plan-cols) + 3px)`, width: 'calc(100% / var(--plan-cols) - 18px)' }"
                  @pointerdown="b.main && onDown($event, b, 'move')" @pointerup="b.main ? onUp(b) : openEdit(b)" @pointercancel="cancelHold(); drag = null" @contextmenu.prevent @click="$event.detail === 0 && openEdit(b)" @keydown="b.main && onBlockKey($event, b)"
                >
                  <!-- What fits by height (planning-calendar 05): title and time on one line; then title, time; then the project. -->
                  <div :class="blockLayout(pos(b).height) === 1 ? 'flex items-baseline gap-1.5 min-w-0' : 'contents'">
                    <div class="font-bold truncate min-w-0" :class="{ 'italic opacity-85': !b.taskTitle }">{{ b.taskTitle ?? t('common.hidden') }}</div>
                    <div class="num whitespace-nowrap truncate" :class="{ 'shrink-0': blockLayout(pos(b).height) === 1 }">{{ hhmm(b.from) }}–{{ hhmm(b.to) }}<template v-if="blockLayout(pos(b).height) > 1"> · {{ durationLabel(Math.round((new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000)) }}</template><template v-if="!b.main"> · {{ t('planning.continues') }}</template></div>
                  </div>
                  <div v-if="blockLayout(pos(b).height) === 3" class="truncate opacity-80">{{ b.projectName }}</div>
                  <span v-if="marked.has(b.id)" class="sr-only">{{ t('planning.markedOverlap') }}</span>
                  <span v-if="b.overlap" class="plan-overlap" :title="t('planning.overlapBadge')"><span aria-hidden="true">!</span><span class="sr-only">{{ t('planning.overlapBadge') }}</span></span>
                  <span v-if="b.main" class="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize" aria-hidden="true" @pointerdown.stop="onDown($event, b, 'resize')" @pointerup.stop="onUp(b)" />
                </button>
                <!-- The draft being drawn (or waiting for «Nou bloc»): dashed, described by the dialog. -->
                <div
                  v-if="draft" class="plan-draft absolute pointer-events-none z-20" :class="{ 'max-md:hidden': draft.day !== focusDay, 'md:hidden': !shown(draft.day) }" aria-hidden="true"
                  :style="{ top: `${draft.start * PX}px`, height: `${(draft.end - draft.start) * PX - 2}px`, left: `calc((${draft.day} - var(--plan-first)) * 100% / var(--plan-cols) + 3px)`, width: 'calc(100% / var(--plan-cols) - 18px)' }"
                >{{ hhmm(draft.start) }}–{{ hhmm(draft.end % 1440) }} · {{ durationLabel(draft.end - draft.start) }}</div>
                <!-- Where a dragged due task will land: one hour from the slot under the pointer (and there while it is saved). -->
                <div
                  v-if="dueState.task && dueState.day !== null" class="plan-draft absolute pointer-events-none z-20" :class="{ 'max-md:hidden': dueState.day !== focusDay, 'md:hidden': !shown(dueState.day) }" aria-hidden="true"
                  :style="{ top: `${dueState.start * PX}px`, height: `${(clickRange(dueState.start).end - dueState.start) * PX - 2}px`, left: `calc((${dueState.day} - var(--plan-first)) * 100% / var(--plan-cols) + 3px)`, width: 'calc(100% / var(--plan-cols) - 18px)' }"
                >{{ dueSlot }} · {{ dueState.task.title }}</div>
                <QuickBlock
                  v-if="draft && !draft.drawing" :key="`${draft.day}-${draft.start}-${draft.end}`" :style="quickStyle" :date="days[draft.day]!" :start="draft.start" :end="draft.end"
                  :user-id="who || me?.id || ''" :person-name="shownName" :warnings="draftWarnings" @close="closeQuick" @saved="onQuickSaved" @more="onQuickMore"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <dialog ref="dialog" class="modal" :aria-label="form.id ? t('planning.editBlock') : t('planning.newBlock')">
      <form class="modal-box flex flex-col gap-4" @submit.prevent="submitForm">
        <h2 class="section-title">{{ form.id ? t('planning.editBlock') : t('planning.newBlock') }}</h2>
        <label class="form-control"><span class="label">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" :required="!form.id" /></label>
        <NuxtLink v-if="form.id && form.originalTaskId && placed.find(b => b.id === form.id)?.taskTitle" :to="sheetLink(form.originalTaskId)" class="link link-hover text-sm w-fit inline-flex items-center min-h-6" @click="dialog?.close()">{{ t('taskSheet.open') }}</NuxtLink>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
          <label class="form-control col-span-2 sm:col-span-1"><span class="label">{{ t('common.date') }}</span><input v-model="form.date" type="date" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('planning.start') }}</span><input v-model="form.time" type="time" step="900" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('planning.duration') }}</span><input v-model.number="form.duration" type="number" min="15" max="1440" step="15" required class="input input-sm w-full"></label>
        </div>
        <label class="form-control"><span class="label">{{ t('planning.note') }}</span><input v-model="form.note" maxlength="1000" class="input input-sm w-full"></label>
        <div v-if="form.id" class="flex items-end gap-2 border-t border-(--edge) pt-2">
          <label class="form-control flex-1"><span class="label">{{ t('planning.copyTo') }}</span>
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
          <button class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
    <!-- The due task being dragged follows the pointer, off it so the slot stays readable, and says where it would land
         (in the body: nothing above it may move a fixed element; `useDueDrag` places it). -->
    <Teleport to="body">
      <div v-if="dueState.active" ref="dueGhost" class="plan-due plan-due-ghost" :class="{ 'opacity-60': dueState.day === null, touch: dueState.touch, late: dueLate(dueState.task?.id) }" aria-hidden="true">
        <span class="plan-due-flag" /><span v-if="dueState.day !== null" class="num font-bold">{{ dueSlot }}</span><span class="truncate">{{ dueState.task?.title }}</span><span v-if="dueLate(dueState.task?.id)" class="font-bold">{{ t('planning.overdue') }}</span>
      </div>
    </Teleport>
  </div>
</template>
