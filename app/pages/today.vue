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
const { data, refresh, error } = await useFetch<TodayDay>('/api/v1/today')
const { data: people } = await useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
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
function onVisible() { if (document.visibilityState === 'visible' && !busyUi()) reload() }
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
const nextSteps = computed(() => (data.value?.nextSteps ?? []) as unknown as import('~/components/NextStepItem.vue').NextStep[])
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
        <TodayNow :day="data" :now-ms="nowMs" @changed="changed()" @switch-task="switchDlg?.open()" />
        <!-- Beside «Ara», my quick list, which scrolls inside a height that fits the screen; «Necessita atenció» is a button
             in the header (owner, 2026-12-07) -->
        <div class="today-side">
          <QuickList class="today-quick" />
        </div>
      </div>

      <TodayTimeline :day="data" :now-ms="nowMs" :moves="moves" @open="openMove" @done="done" @say="say" />

      <SummaryCard />

      <div class="today-flow">
        <div class="today-col">
          <TodayTasks :day="data" @changed="changed" @move="openBlock" @updated="tasksUpdated" />
          <GoalStrip />
        </div>
        <div class="today-col">
          <section class="card today-card" aria-labelledby="h-steps">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 id="h-steps" class="font-bold">{{ t('nextStep.mine') }} <span v-if="data.summary.stepsTotal" class="num font-normal text-sm">· {{ data.summary.stepsTotal }}</span></h2>
              <NuxtLink :to="{ path: '/clients', query: { view: 'steps', who: 'me' } }" class="link text-xs">{{ t('today.stepsAll') }}</NuxtLink>
            </div>
            <p v-if="!nextSteps.length" class="muted text-sm mt-2">{{ t('nextStep.noneMine') }}</p>
            <ul v-else class="rows mt-1">
              <NextStepItem v-for="s in nextSteps" :key="`${s.id}-${s.version}`" :step="s" :persons="people" show-client mine @changed="changed()" />
            </ul>
          </section>
        </div>
        <div class="today-col">
          <LazyTodayWeek :week="data.week" :today="data.today" />
          <LazyTodayTeam v-if="isAdmin" :today="data.today" />
        </div>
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
