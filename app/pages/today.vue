<script setup lang="ts">
// Today (v0.31.0, today-cockpit): the day at a glance, in the prototype's order — «Ara» | «Necessita atenció», then «El
// dia» full width, then columns that grow with their content (tasks and goals · my list and clients · week and team).
// Everything comes from `GET /api/v1/today` (and `/today/team` for an admin); the clock and the timer are drawn from
// the server's time; it reads again on entering, on coming back to the tab and after every action.
import type { TodayBlock, TodayDay, TodayTask } from '~/utils/today'
import type { MoveResult } from '~/composables/useTodayMoves'
import type { TaskRef } from '~/composables/useTaskKeys'
const { t, locale } = useI18n()
const tz = useTz()
const me = useMe()
useHead({ title: t('today.title') })
const [{ data, refresh, error }, { data: people }] = await Promise.all([
  useRead<TodayDay>('/api/v1/today'),
  useRead<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] }),
])
const timer = useTimer()
const { plan } = usePlanTask()
const isAdmin = computed(() => me.value?.role === 'admin')

// ---- the clock: the server's time plus what passed since it answered
const skew = ref(0)
watch(() => data.value?.serverNow, (s) => { if (s) skew.value = Date.now() - ms(s) }, { immediate: true })
const nowMs = ref(Date.now() - skew.value)
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick = setInterval(() => {
    nowMs.value = Date.now() - skew.value
    timer.tick()
    if (boundary.value != null && nowMs.value >= boundary.value && boundary.value !== triedAt && !busyUi()) { triedAt = boundary.value; reload() }
  }, 1000)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearInterval(tick)
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('keydown', onKey)
})
const clock = computed(() => hhmm(toZoned(new Date(nowMs.value), tz.value).minutes))
// The next moment «Ara», «Després» and what can move change: a block or busy time starting or ending, or midnight.
// Crossing it reads Today again (not under an open dialog or popover: the next tick tries again).
let triedAt: number | null = null // one read per moment, even if it fails
const boundary = computed(() => {
  const d = data.value
  if (!d) return null
  const at = ms(d.serverNow)
  const marks = [...d.timeline.blocks, ...d.timeline.busy].flatMap(x => [ms(x.startsAt), ms(x.endsAt)])
  marks.push(fromZoned(addDays(d.today, 1), 0, tz.value).getTime())
  return Math.min(...marks.filter(m => m > at))
})
const title = computed(() => (data.value?.today ? formatLongDay(data.value.today, locale.value) : t('today.title')))

// ---- reading again: never under an open dialog, menu or popover (it would move what the person is looking at)
const busyUi = () => !!document.querySelector('dialog[open], details[open].today-pop')
async function reload() {
  const id = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-bid],[data-task],[data-att],[data-move]')
  const sel = id ? ['data-bid', 'data-task', 'data-att', 'data-move'].map(a => (id.hasAttribute(a) ? `[${a}="${id.getAttribute(a)}"]` : '')).find(Boolean) : null
  await Promise.all([refresh(), timer.refresh(), isAdmin.value ? refreshNuxtData('today-team') : null])
  // Focus stays on the same thing (by identity), wherever it now is.
  if (sel) { await nextTick(); if (!document.activeElement || document.activeElement === document.body) focusVisible(sel) }
}
function onVisible() { if (document.visibilityState === 'visible' && !busyUi()) void Promise.all([reload(), refreshStrips()]) }
watch(() => timer.state.value?.current?.id, (a, b) => { if (a !== b) refresh() })

// ---- what was done, said once (polite), and where the focus goes after acting
const said = ref('')
function say(text: string) { said.value = ''; nextTick(() => { said.value = text }) }
const visible = (el: Element | null) => !!el && (el as HTMLElement).getClientRects().length > 0
function focusVisible(...sels: string[]) {
  for (const s of sels) {
    const el = [...document.querySelectorAll<HTMLElement>(s)].find(visible)
    if (el) { el.focus(); return true }
  }
  return false
}

// ---- replanning and undo
const moves = useTodayMoves(data, reload)
const moveDlg = ref<{ open: (tg: { kind: 'block', block: TodayBlock } | { kind: 'task', task: Pick<TodayTask, 'id' | 'title'> }) => void } | null>(null)
const switchDlg = ref<{ open: () => void } | null>(null)
const openMove = (tg: { kind: 'block', block: TodayBlock } | { kind: 'task', task: Pick<TodayTask, 'id' | 'title'> }) => moveDlg.value?.open(tg)
function openBlock(id: string) {
  const b = data.value?.timeline.blocks.find(x => x.id === id)
  if (b) openMove({ kind: 'block', block: b })
}
async function done(r: MoveResult & { id?: string }) {
  if (!r.ok) return
  taskUndo.dismiss() // the move is the last change now: ⌘Z is its
  say(r.message)
  showUndo(r.message)
  await nextTick()
  const f = r.focus ?? r.id
  if (!(f && focusVisible(`[data-bid="${f}"]`, `[data-move="${f}"]`))) focusVisible('#h-day')
}

// The undo notice: there while something can be undone; compact after 9 s (unless it has the focus).
const notice = ref<string | null>(null)
const compact = ref(false)
let noticeTimer: ReturnType<typeof setTimeout> | undefined
function showUndo(text: string) {
  notice.value = text
  compact.value = false
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    if (!moves.undo.stack.value.length) { notice.value = null; return }
    if (!document.getElementById('today-undo')?.contains(document.activeElement)) compact.value = true
  }, 9000)
}
async function undoLast() {
  if (moves.undo.running.value) return
  const text = await moves.undoLast()
  if (text) say(text)
  if (moves.undo.stack.value.length) showUndo(text ?? '')
  else notice.value = null
}
// The task letters' undo (keyboard-first OR-7) has a toast of its own: while it is on screen ⌘Z is its (the shortcut
// registry runs it and marks the key handled), so one ⌘Z never undoes two things.
const taskUndo = useTaskUndo()
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || taskUndo.owns.value) return
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !isTyping(e) && moves.undo.stack.value.length && !busyUi()) {
    e.preventDefault()
    undoLast()
  }
}

async function changed(message?: string) {
  await reload()
  if (message) say(message)
}
// Read again, with the tree on the page or without it: left open for hours, it does not show a note as it was before
// another browser changed it.
const { state: notesState, load: loadNotes } = usePrivateNotes()
watch(() => data.value?.serverNow, () => { if (notesState.value === 'open') void loadNotes(data.value?.wellDone?.daily?.noteId) })
/** What hangs from my tree: read again only when I did something with a card, here or perhaps in another tab. */
const refreshStrips = () => refreshNuxtData('today-strips')
/** Something done with a card may take the button that had the focus away. */
async function cardChanged(id?: string) {
  await Promise.all([reload(), refreshStrips()])
  await nextTick()
  if (document.activeElement === document.body) focusVisible(...(id ? [`[data-card="${id}"]`, '#h-well-done-week'] : []), '.hung-tree canvas', '#h-day')
}
/** Friday's recap is gone, and its button with the focus. */
async function weekClosed() {
  await reload()
  await nextTick()
  focusVisible('#h-daily', '#h-day')
}
/** Tasks changed with the letters, ⌘K or the sheet: their new versions at once, then Today again (order, due, what is
 *  still mine and open). */
function tasksUpdated(changed: readonly TaskRef[]) {
  const d = data.value
  if (!d) return
  const r = mergeTaskRows(d.tasks, changed)
  if (r.rows === d.tasks) return
  data.value = { ...d, tasks: r.rows }
  void reload()
}

/** «Apunta»: straight to the quick list's box. */
function jot() {
  const box = document.getElementById('quick-new') as HTMLInputElement | null
  box?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  box?.focus({ preventScroll: true })
}
const stepDays = computed(() => (data.value?.stepDays ?? []) as unknown as import('~/components/NextStepItem.vue').NextStep[])
</script>

<template>
  <div class="today flex flex-col gap-3 sm:gap-4">
    <p class="sr-only" aria-live="polite">{{ said }}</p>
    <PageHeader :title="title" keep>
      <template #title-extra><span class="today-clock num" role="timer" aria-live="off" :aria-label="t('today.clock', { time: clock })">{{ clock }}</span></template>
      <template #actions>
        <TodayAttention v-if="data" :items="data.attention" :total="data.attentionTotal" :at-risk="data.summary.projectsAtRisk" />
        <button type="button" class="btn btn-sm gap-2" @click="jot"><AppIcon name="plus" :size="16" />{{ t('today.jot') }}</button>
        <button type="button" class="btn btn-sm gap-2" aria-keyshortcuts="l" @click="plan({ date: data?.today })"><AppIcon name="week" :size="16" />{{ t('planning.newBlock') }}<kbd class="kbd kbd-xs max-sm:hidden">L</kbd></button>
      </template>
    </PageHeader>

    <div v-if="error" class="card bg-base-100"><LoadError @retry="refresh()" /></div>

    <template v-else-if="data">
      <nav class="today-jump sm:hidden" :aria-label="t('today.jump')">
        <a href="#h-quick">{{ t('quickList.title') }}</a><a href="#h-day">{{ t('today.day.title') }}</a><a href="#h-tasks">{{ t('today.tasks.title') }}</a>
      </nav>

      <div class="today-top">
        <TodayNow :day="data" :now-ms="nowMs" @changed="changed()" @card-changed="cardChanged()" @switch-task="switchDlg?.open()" />
        <!-- Beside «Ara», my quick list, which scrolls inside a height that fits the screen; «Necessita atenció» is a button
             in the header (owner, 2026-12-07) -->
        <div class="today-side">
          <QuickList class="today-quick" />
        </div>
      </div>

      <TodayTimeline :day="data" :now-ms="nowMs" :moves="moves" @open="openMove" @done="done" @say="say" />

      <TodayWellDone v-if="data.wellDone" :daily="data.wellDone.daily" :week="data.wellDone.week" @changed="cardChanged" @closed="weekClosed" />
      <SummaryCard />

      <!-- Tasks | next steps, the same height (at most 600 px, the coming days scroll inside each); goals across; then
           my week | the team (visual-redesign 02). -->
      <div class="today-pair">
        <TodayTasks :day="data" @changed="changed" @move="openBlock" @updated="tasksUpdated" />
        <TodaySteps :steps="stepDays" :today="data.today" :people="people ?? []" :total="data.summary.stepDaysTotal" :ahead-total="data.summary.stepDaysAheadTotal" :late-total="data.summary.stepsOverdue" @changed="changed()" />
      </div>
      <GoalStrip />
      <div class="today-pair">
        <LazyTodayWeek :week="data.week" :today="data.today" />
        <LazyTodayTeam v-if="isAdmin" :today="data.today" />
      </div>
    </template>

    <TodaySwitch v-if="data" ref="switchDlg" :tasks="data.tasks" :current="data.timer.current?.taskId ?? null" @changed="changed()" />
    <TodayMoveDialog v-if="data" ref="moveDlg" :day="data" :now-ms="nowMs" :moves="moves" @done="done" />

    <div v-if="notice !== null && moves.undo.stack.value.length" id="today-undo" class="today-undo" :class="{ compact }">
      <span v-if="!compact" class="min-w-0">{{ notice }}</span>
      <button type="button" class="btn btn-sm" :aria-label="t('today.undoOf', { what: moves.undo.last.value?.message ?? '' })" aria-keyshortcuts="Meta+Z Control+Z" :aria-disabled="moves.undo.running.value" @click="undoLast">
        <span v-if="compact" class="truncate max-w-64">↶ {{ t('today.undoOf', { what: moves.undo.last.value?.message ?? '' }) }}</span><template v-else>{{ t('today.undo') }}</template>
      </button>
    </div>
  </div>
</template>
