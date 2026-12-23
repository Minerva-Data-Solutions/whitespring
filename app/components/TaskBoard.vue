<script setup lang="ts">
// The task board (task-board 02): one component for a project's «Tauler» tab and the «Tauler» view of Tasks. Columns
// and cards come from GET /task-board (permissions, order, counts and hours on the server). Five open columns; done and
// cancelled are narrow and folded (the last two weeks) until opened. The board is a focusable region that scrolls
// sideways inside itself, never the page.
import type { BoardCard } from './TaskCard.vue'

interface Column { status: string, count: number, truncated: boolean, tasks: BoardCard[] }
// `filtered`: the page applies filters, so an empty board means «nothing matches» and offers to clear them (`clear`).
// `involved`, `dueFrom` and `dueBefore`: a set opened from Today (as the list applies it); `involved` wins over the person.
// `priority`: comma-separated priorities (`high,urgent`), as the list's filter.
const props = defineProps<{ projectId?: string, assigneeId?: string, mine?: boolean, involved?: boolean, q?: string, dueFrom?: string, dueBefore?: string, priority?: string, showProject?: boolean, filtered?: boolean }>()
// `changed`: a move was accepted — the page reloads what depends on it (the list, the project's counters).
const emit = defineEmits<{ changed: [], clear: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const timer = useTimer()
const query = computed(() => ({
  projectId: props.projectId, involved: props.involved ? 'me' as const : undefined,
  assigneeId: props.involved || props.mine ? undefined : props.assigneeId || undefined, mine: props.mine && !props.involved ? 'true' : undefined,
  q: props.q || undefined, dueFrom: props.dueFrom, dueBefore: props.dueBefore, priority: props.priority || undefined,
}))
const { data, error, refresh, status: loadState } = useRead<{ columns: Column[] }>('/api/v1/task-board', { query })
const openClosed = usePersistedRef<string[]>('board.openClosed', [])
const CLOSED = ['done', 'cancelled']
const folded = (s: string) => !narrow.value && CLOSED.includes(s) && !openClosed.value.includes(s)
const toggle = (s: string) => { openClosed.value = openClosed.value.includes(s) ? openClosed.value.filter(x => x !== s) : [...openClosed.value, s] }
const empty = computed(() => !!data.value && data.value.columns.every(c => !c.count))

const narrow = ref(false)
let media: MediaQueryList | null = null
const onMedia = () => { narrow.value = !!media?.matches }
onMounted(() => { media = window.matchMedia('(max-width: 767px)'); onMedia(); media.addEventListener('change', onMedia) })
onBeforeUnmount(() => media?.removeEventListener('change', onMedia))
const current = usePersistedRef('board.current', 'pending')
// ---- moving (task-board 03): drag with a mouse, or «Mou…» (keyboard, touch). Same PATCH with `version`; the move is
// shown at once with the focus on the card, announced when the server accepts it, and a refusal (409 stale…) reloads so
// the card is back where it really is.
const announce = ref('')
const openMenu = ref<string | null>(null)
const undo = ref<{ card: BoardCard, from: string, version: number } | null>(null)
const statusName = (s: string) => t(`tasks.status.${s}`)
async function focusCard(id: string, status: string) {
  await nextTick()
  const el = document.getElementById(`board-card-${id}`) ?? document.getElementById(`board-col-${status}`)
  el?.focus()
}
/** The new reading moved the card again (a refusal, a fold): follow it, unless the person has gone on to something else. */
const keepFocus = (id: string, status: string) => (document.activeElement === document.body ? focusCard(id, status) : undefined)
const BY_STATUS = { key: (c: Column) => c.status, items: (c: Column) => c.tasks, with: (c: Column, tasks: BoardCard[]) => ({ ...c, tasks, count: c.count + tasks.length - c.tasks.length }) }
async function move(card: BoardCard, status: string, opts: { undoing?: boolean } = {}) {
  openMenu.value = null
  if (status === card.status) return
  const from = card.status
  if (data.value) data.value = { ...data.value, columns: moveBetween(data.value.columns, BY_STATUS, card.id, status, { status }) }
  if (narrow.value) current.value = status // on a phone the view follows the card
  void focusCard(card.id, status)
  try {
    const r = await $fetch<{ version: number }>(`/api/v1/tasks/${card.id}` as string, { method: 'PATCH', body: { version: card.version, status } })
    announce.value = t('board.moved', { title: card.title, from: statusName(from), to: statusName(status) })
    undo.value = status === 'cancelled' && !opts.undoing ? { card: { ...card, status, version: r.version }, from, version: r.version } : null
    emit('changed')
    await refresh()
    await keepFocus(card.id, status)
    await timer.afterStatusChange(card.id, status)
  }
  catch (e) {
    toasts.error(e)
    if (narrow.value) current.value = from
    await refresh()
    await keepFocus(card.id, from)
  }
}
async function undoCancel() {
  const u = undo.value
  undo.value = null
  if (u) await move(u.card, u.from, { undoing: true })
}
function menuKey(e: KeyboardEvent, card: BoardCard) {
  if (e.key === 'Escape') { e.stopPropagation(); openMenu.value = null; document.getElementById(`board-move-${card.id}`)?.focus() }
}
// Mouse only: a finger scrolls the board, and the menu is the touch path.
const fine = ref(false)
onMounted(() => { fine.value = window.matchMedia('(pointer: fine)').matches })
const dragging = ref<BoardCard | null>(null)
const over = ref<string | null>(null)
function drop(status: string) {
  const c = dragging.value
  dragging.value = null
  over.value = null
  if (c) void move(c, status)
}
// ---- column navigation (wide screens) and one column at a time with a status picker (phones), task-board 04 revised:
// readable buttons above the board instead of a minimap; on a phone, a select with counts and «previous»/«next».
const scroller = ref<HTMLElement | null>(null)
const overflow = ref(false)
// Which edges have more board behind them: a soft shade there says the board goes on (ui-review B).
const more = reactive({ start: false, end: false })
// The column in sight (ui-review B): its «Ves a la columna» button is marked. The first column at least half visible
// (or half the board wide) from the left edge; a jump or the keyboard's focus names it outright, and holds it while
// the scroll they cause settles (a column at the end cannot reach the left edge).
const inSight = ref<string | null>(null)
let heldUntil = 0
function hold(status: string) {
  inSight.value = status
  heldUntil = performance.now() + 700
}
const measure = () => {
  const el = scroller.value
  overflow.value = !!el && el.scrollWidth > el.clientWidth + 1
  more.start = !!el && overflow.value && el.scrollLeft > 1
  more.end = !!el && overflow.value && el.scrollLeft + el.clientWidth < el.scrollWidth - 1
  if (!el || !overflow.value || performance.now() < heldUntil) return
  const left = el.getBoundingClientRect().left
  const cols = [...el.querySelectorAll<HTMLElement>('section[data-column]')]
  const seen = cols.find((c) => {
    const r = c.getBoundingClientRect()
    return r.right - Math.max(left, r.left) >= Math.min(r.width, el.clientWidth) / 2
  })
  inSight.value = seen?.dataset.column ?? null
}
let ro: ResizeObserver | null = null
watch(scroller, (el) => { ro?.disconnect(); if (el) { ro = new ResizeObserver(measure); ro.observe(el); measure() } }, { flush: 'post' })
watch([data, openClosed], () => nextTick(measure))
onBeforeUnmount(() => ro?.disconnect())
async function jump(status: string) {
  hold(status)
  if (folded(status)) toggle(status)
  await nextTick()
  const head = document.getElementById(`board-col-${status}`)
  const still = reducedMotion()
  head?.closest('section')?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  head?.focus({ preventScroll: true })
}
const shown = computed(() => (data.value?.columns ?? []).filter(c => !narrow.value || c.status === current.value))
/** On a phone, the other columns that have tasks: where to go when the one shown is empty. */
const elsewhere = computed(() => (data.value?.columns ?? []).filter(c => c.status !== current.value && c.count > 0))
const statusIndex = computed(() => (data.value?.columns ?? []).findIndex(c => c.status === current.value))
function step(by: number) {
  const list = data.value?.columns ?? []
  if (!list.length) return
  current.value = list[(Math.max(0, statusIndex.value) + by + list.length) % list.length]!.status
}

// ---- the keyboard (keyboard-first OR-8, decision 04): the cards are one Tab stop; ↑↓ within a column, ←→ between
// columns (the same index or the nearest), Home/End, Enter opens the sheet, and the task letters (S A I D P E T L) act on
// the active card. S is the keyboard's way to change the status (as dragging is the mouse's, and «Mou…» the touch
// one): the card moves to its column and keeps the focus. Folded columns and columns without cards are skipped.
const router = useRouter()
const { sheetLink } = useTaskSheet()
const openSheet = (id: string) => router.push(sheetLink(id))
const walkable = computed(() => (data.value?.columns ?? []).filter(c => !folded(c.status)))
const cardColumns = computed(() => walkable.value.map(c => ({ key: c.status, ids: c.tasks.map(x => x.id), shown: !narrow.value || c.status === current.value })))
const shownCards = computed(() => cardColumns.value.reduce((n, c) => n + (c.shown ? c.ids.length : 0), 0))
const cards = useActiveCard({ columns: cardColumns, container: scroller, open: openSheet, show: (s) => { if (narrow.value) current.value = s } })
/** A column's name with its count on a phone; done and cancelled say theirs is the last 2 weeks (as the server counts). */
const columnName = (status: string, n: number) => (CLOSED.includes(status)
  ? t('projectView.statusCountRecent', { status: t(`tasks.status.${status}`), n })
  : t('projectView.statusCount', { status: t(`tasks.status.${status}`), n }))
/** «N'hi ha a:» on a phone: that column, with its first card active and focused (Enter opens it, the keys go on). */
function goToColumn(status: string) {
  current.value = status
  const id = data.value?.columns.find(c => c.status === status)?.tasks[0]?.id
  if (id) cards.setActive(id)
}
const activeCard = computed(() => walkable.value.flatMap(c => c.tasks).find(x => x.id === cards.activeId.value) ?? null)
/** After a change made with the letters (or its undo): the board is read again; the active card keeps the focus. */
async function afterKeys() {
  emit('changed')
  await refresh()
}
useTaskKeys({
  scope: 'list',
  current: () => (cards.engaged() && activeCard.value && !openMenu.value ? [toTaskRef(activeCard.value)] : []),
  onUpdated: () => afterKeys(),
  reload: () => afterKeys(),
})
// Changes made from ⌘K or the sheet over the board: read it again, so its cards keep the new versions — also when the
// task has no card here, since the change may bring it back into the board's filters (an urgent made urgent again).
useTaskUpdates().on(() => { void refresh() })
// The sheet's J/K walk the board in reading order — down a column, then on to the next one; closing the sheet there
// makes the last task seen the active card.
useTaskOrigin().provide({ ids: () => cardColumns.value.flatMap(c => c.ids), returnTo: id => cards.setActive(id) })
// «The current task» for ⌘K: the active card while the board has the focus.
const currentTask = useCurrentTask()
function syncCurrent() {
  const a = activeCard.value
  if (a && cards.engaged()) currentTask.set(toTaskRef(a))
}
watch(activeCard, syncCurrent)
function onBoardFocus(e: FocusEvent) {
  const col = (e.target as HTMLElement | null)?.closest<HTMLElement>('section[data-column]')?.dataset.column
  if (col && !narrow.value) hold(col)
  void nextTick(syncCurrent)
}
onBeforeUnmount(() => { if (currentTask.current.value && walkable.value.some(c => c.tasks.some(x => x.id === currentTask.current.value!.id))) currentTask.clear() })
const columnLabel = (col: Column) => t('taskBoard.keys.column', { status: statusName(col.status), n: col.count }, col.count)
defineExpose({ refresh })
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
    <p id="board-keys-hint" class="sr-only">{{ t('taskBoard.keys.hint') }}</p>
    <div v-if="undo" class="alert alert-sm py-2 flex flex-wrap items-center gap-2 text-sm">
      <span>{{ t('board.cancelled', { title: undo.card.title }) }}</span>
      <button type="button" class="btn btn-sm" @click="undoCancel">{{ t('board.undo') }}</button>
      <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="t('common.close')" @click="undo = null"><AppIcon name="close" :size="16" /></button>
    </div>
    <LoadError v-if="error" @retry="refresh()" />
    <div v-else-if="empty && filtered" class="card bg-base-100 flex flex-col items-center gap-3 p-6">
      <EmptyState icon="tasks" :title="t('projectView.noMatchTitle')" :text="t('projectView.noMatchText')" />
      <button type="button" class="btn btn-sm" @click="emit('clear')">{{ t('projectView.clearFilters') }}</button>
    </div>
    <EmptyState v-else-if="empty" icon="tasks" :title="t('board.emptyTitle')" :text="t('board.emptyText')" />
    <!-- Phone: one status at a time — a select that names it with its count, and the statuses before and after. -->
    <div v-if="data && !error && !empty && narrow" class="flex items-center gap-2">
      <button type="button" class="btn btn-sm btn-square" :aria-label="t('projectView.prevStatus')" @click="step(-1)"><AppIcon name="left" :size="16" /></button>
      <select v-model="current" class="select select-sm flex-1 min-w-0 font-semibold" :aria-label="t('projectView.statusShown')" aria-controls="board-panel">
        <option v-for="col in data.columns" :key="col.status" :value="col.status">{{ columnName(col.status, col.count) }}</option>
      </select>
      <button type="button" class="btn btn-sm btn-square" :aria-label="t('projectView.nextStatus')" @click="step(1)"><AppIcon name="right" :size="16" /></button>
    </div>
    <!-- Wide board that does not fit: readable buttons to reach any column (keyboard and pointer alike). -->
    <nav v-if="data && !error && !empty && !narrow && overflow" :aria-label="t('projectView.columns')" class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span class="text-sm font-semibold muted" aria-hidden="true">{{ t('board.goToColumn') }}</span>
      <ul class="flex flex-wrap gap-1">
        <li v-for="col in data.columns" :key="col.status">
          <!-- The column in sight is filled in ink, as the view in use (Llista/Tauler), and says so (`aria-current`). -->
          <button
            type="button" class="btn btn-sm gap-1.5" :class="inSight === col.status ? 'pick-on' : 'btn-ghost'"
            :aria-current="inSight === col.status ? 'true' : undefined" :aria-label="t('board.goTo', { status: t(`tasks.status.${col.status}`), n: col.count }, col.count)" @click="jump(col.status)"
          >
            <span class="inline-block w-2.5 h-2.5 rounded-full border border-(--edge) status-pill" :class="`status-${col.status}`" aria-hidden="true" />{{ t(`tasks.status.${col.status}`) }} <span class="num" :class="{ muted: inSight !== col.status }">{{ col.count }}</span>
          </button>
        </li>
      </ul>
    </nav>
    <div v-if="data && !error && !empty" class="relative">
      <div
        id="board-panel" ref="scroller" class="board grid gap-3 grid-flow-col items-start overflow-x-auto pb-2 focus-visible:outline-2"
        :class="narrow ? 'auto-cols-[100%]' : 'auto-cols-max'" :tabindex="shownCards ? undefined : 0" role="region"
        :aria-label="narrow ? columnName(current, data.columns[statusIndex]?.count ?? 0) : t('board.label')" :aria-busy="loadState === 'pending'"
        v-on="cards.containerEvents" @focusin="onBoardFocus" @scroll.passive="measure"
      >
        <section
          v-for="col in shown" :key="col.status" :aria-labelledby="`board-col-${col.status}`" :data-column="col.status"
          class="rounded-box border border-(--edge) bg-base-100 flex flex-col gap-3" :class="[folded(col.status) ? 'w-14 p-1.5' : narrow ? 'w-full p-3' : 'w-72 p-3', { 'outline outline-2 outline-dashed outline-[var(--focus)]': over === col.status }]"
          @dragover.prevent="dragging && (over = col.status)" @dragleave="over === col.status && (over = null)" @drop.prevent="drop(col.status)"
        >
          <template v-if="folded(col.status)">
            <button
              :id="`board-col-${col.status}`" type="button" class="btn btn-ghost btn-sm h-auto min-h-24 py-3 px-1 flex-col gap-2" :aria-expanded="false"
              :aria-label="t('board.openColumn', { status: t(`tasks.status.${col.status}`), n: col.count })" @click="toggle(col.status)"
            >
              <span class="[writing-mode:vertical-rl] rotate-180 text-sm">{{ t(`tasks.status.${col.status}`) }}</span>{{ ' ' }}<span class="num font-semibold">{{ col.count }}</span>
            </button>
          </template>
          <template v-else>
            <!-- On a phone the select above already names the column and its count: the heading stays for screen readers. -->
            <h2 :id="`board-col-${col.status}`" tabindex="-1" class="flex justify-between items-center gap-2 outline-none focus-visible:outline-2" :class="{ 'sr-only': narrow }">
              <span class="badge badge-sm status-pill" :class="`status-${col.status}`">{{ t(`tasks.status.${col.status}`) }}</span>
              <span class="muted text-sm num">{{ CLOSED.includes(col.status) ? t('board.recent', { n: col.count }) : col.count }}</span>
            </h2>
            <button v-if="CLOSED.includes(col.status) && !narrow" type="button" class="btn btn-ghost btn-sm self-start" :aria-expanded="true" @click="toggle(col.status)">{{ t('board.fold', { status: t(`tasks.status.${col.status}`) }) }}</button>
            <template v-if="!col.tasks.length">
              <p class="muted text-sm">{{ t('board.emptyColumn') }}</p>
              <!-- Phone: one column at a time, so a search that empties it says where its tasks are, one tap away. -->
              <div v-if="narrow && elsewhere.length" class="flex flex-wrap items-center gap-1">
                <span class="text-sm">{{ t('board.elsewhere') }}</span>
                <button
                  v-for="c in elsewhere" :key="c.status" type="button" class="btn btn-sm gap-1.5"
                  :aria-label="t('board.goTo', { status: t(`tasks.status.${c.status}`), n: c.count }, c.count)" @click="goToColumn(c.status)"
                >
                  {{ t(`tasks.status.${c.status}`) }} <span class="num">{{ c.count }}</span>
                </button>
              </div>
            </template>
            <TransitionGroup v-else tag="ul" name="board" :css="false" class="flex flex-col gap-2" :aria-label="columnLabel(col)">
              <li
                v-for="card in col.tasks" :key="card.id" class="relative" :class="{ 'opacity-50': dragging?.id === card.id }" :draggable="fine"
                @dragstart="dragging = card" @dragend="dragging = null; over = null"
              >
                <TaskCard :card="card" :show-project="showProject" v-bind="cards.cardProps(card.id)" aria-describedby="board-keys-hint">
                  <template #actions>
                    <StartButton :task-id="card.id" :label="card.title" />
                    <PlanButton :task-id="card.id" :label="card.title" :assignee-id="card.assigneeId" />
                    <button
                      :id="`board-move-${card.id}`" type="button" class="btn btn-ghost btn-sm btn-circle ml-auto" aria-haspopup="true" :aria-expanded="openMenu === card.id"
                      :aria-controls="`board-menu-${card.id}`" :aria-label="`${t('board.move')} ${card.title}`" :title="t('board.moveHelp')" @click="openMenu = openMenu === card.id ? null : card.id"
                    ><AppIcon name="swap" :size="16" /></button>
                  </template>
                </TaskCard>
                <ul
                  v-if="openMenu === card.id" :id="`board-menu-${card.id}`" data-board-menu class="menu menu-sm bg-base-100 border border-(--edge) rounded-box shadow mt-1"
                  :aria-label="t('board.moveTo', { title: card.title })" @keydown="menuKey($event, card)"
                >
                  <li class="menu-title text-base-content!" aria-hidden="true">{{ t('board.moveMenu') }}</li>
                  <li v-for="s in TASK_STATUSES.filter(x => x !== card.status)" :key="s"><button type="button" class="min-h-9" @click="move(card, s)">{{ statusName(s) }}</button></li>
                </ul>
              </li>
            </TransitionGroup>
            <p v-if="col.truncated" class="text-meta muted">{{ t('board.truncated', { shown: col.tasks.length, n: col.count }) }}</p>
          </template>
        </section>
      </div>
      <!-- The board goes on past this edge: a shade over the cut column (decorative; the column buttons say it in words). -->
      <div class="board-edge board-edge-start" :class="{ 'is-on': more.start }" aria-hidden="true" />
      <div class="board-edge board-edge-end" :class="{ 'is-on': more.end }" aria-hidden="true" />
    </div>
  </div>
</template>

<style scoped>
.board-edge { position: absolute; top: 0; bottom: 0.5rem; width: 3rem; pointer-events: none; opacity: 0; transition: opacity 150ms ease; }
.board-edge-start { left: 0; background: linear-gradient(to right, var(--color-base-200), transparent); }
.board-edge-end { right: 0; background: linear-gradient(to left, var(--color-base-200), transparent); }
.board-edge.is-on { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .board-edge { transition: none; } }
</style>
