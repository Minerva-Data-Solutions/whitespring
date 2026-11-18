<script setup lang="ts">
// The task board (task-board 02): one component for a project's «Tauler» tab and the «Tauler» view of Tasks. Columns
// and cards come from GET /task-board (permissions, order, counts and hours on the server). Five open columns; done and
// cancelled are narrow and folded (the last two weeks) until opened. The board is a focusable region that scrolls
// sideways inside itself, never the page.
import type { BoardCard } from './TaskCard.vue'

interface Column { status: string, count: number, truncated: boolean, tasks: BoardCard[] }
const props = defineProps<{ projectId?: string, assigneeId?: string, mine?: boolean, q?: string, showProject?: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const timer = useTimer()
const query = computed(() => ({ projectId: props.projectId, assigneeId: props.mine ? undefined : props.assigneeId || undefined, mine: props.mine ? 'true' : undefined, q: props.q || undefined }))
const { data, error, refresh, status: loadState } = useFetch<{ columns: Column[] }>('/api/v1/task-board', { query })
const openClosed = usePersistedRef<string[]>('board.openClosed', [])
const CLOSED = ['done', 'cancelled']
const folded = (s: string) => CLOSED.includes(s) && !openClosed.value.includes(s)
const toggle = (s: string) => { openClosed.value = openClosed.value.includes(s) ? openClosed.value.filter(x => x !== s) : [...openClosed.value, s] }
const empty = computed(() => !!data.value && data.value.columns.every(c => !c.count))

// ---- moving (task-board 03): drag with a mouse, or «Mou…» (keyboard, touch). Same PATCH with `version`; the move is
// announced, the focus follows the card, and a refusal (409 stale…) reloads so the card is back where it really is.
const announce = ref('')
const openMenu = ref<string | null>(null)
const undo = ref<{ card: BoardCard, from: string, version: number } | null>(null)
const statusName = (s: string) => t(`tasks.status.${s}`)
async function focusCard(id: string, status: string) {
  await nextTick()
  const el = document.getElementById(`board-card-${id}`) ?? document.getElementById(`board-col-${status}`)
  el?.focus()
}
async function move(card: BoardCard, status: string, opts: { undoing?: boolean } = {}) {
  openMenu.value = null
  if (status === card.status) return
  const from = card.status
  try {
    const r = await $fetch<{ version: number }>(`/api/v1/tasks/${card.id}` as string, { method: 'PATCH', body: { version: card.version, status } })
    announce.value = t('board.moved', { title: card.title, from: statusName(from), to: statusName(status) })
    undo.value = status === 'cancelled' && !opts.undoing ? { card: { ...card, status, version: r.version }, from, version: r.version } : null
    await refresh()
    await focusCard(card.id, status)
    await timer.afterStatusChange(card.id, status)
  }
  catch (e) {
    toasts.error(e)
    await refresh()
    await focusCard(card.id, from)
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
defineExpose({ refresh })
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="sr-only" role="status" aria-live="polite">{{ announce }}</p>
    <div v-if="undo" class="alert alert-sm py-2 flex flex-wrap items-center gap-2 text-sm">
      <span>{{ t('board.cancelled', { title: undo.card.title }) }}</span>
      <button type="button" class="btn btn-xs" @click="undoCancel">{{ t('board.undo') }}</button>
      <button type="button" class="btn btn-ghost btn-xs" :aria-label="t('common.close')" @click="undo = null"><AppIcon name="close" :size="14" /></button>
    </div>
    <LoadError v-if="error" @retry="refresh()" />
    <EmptyState v-else-if="empty" icon="tasks" :title="t('board.emptyTitle')" :text="t('board.emptyText')" />
    <div
      v-else-if="data" class="board grid gap-3 grid-flow-col auto-cols-max overflow-x-auto pb-2 focus-visible:outline-2" tabindex="0" role="region"
      :aria-label="t('board.label')" :aria-busy="loadState === 'pending'"
    >
      <section
        v-for="col in data.columns" :key="col.status" :aria-labelledby="`board-col-${col.status}`"
        class="rounded-box border border-base-300 bg-base-100 flex flex-col gap-3" :class="[folded(col.status) ? 'w-14 p-1.5' : 'w-72 p-3', { 'outline outline-2 outline-dashed outline-[var(--focus)]': over === col.status }]"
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
          <h2 :id="`board-col-${col.status}`" tabindex="-1" class="flex justify-between items-center gap-2 outline-none focus-visible:outline-2">
            <span class="badge badge-sm status-pill" :class="`status-${col.status}`">{{ t(`tasks.status.${col.status}`) }}</span>
            <span class="muted text-sm num">{{ CLOSED.includes(col.status) ? t('board.recent', { n: col.count }) : col.count }}</span>
          </h2>
          <button v-if="CLOSED.includes(col.status)" type="button" class="btn btn-ghost btn-xs self-start" :aria-expanded="true" @click="toggle(col.status)">{{ t('board.fold', { status: t(`tasks.status.${col.status}`) }) }}</button>
          <p v-if="!col.tasks.length" class="muted text-sm">{{ t('board.emptyColumn') }}</p>
          <ul v-else class="flex flex-col gap-2">
            <li
              v-for="card in col.tasks" :key="card.id" class="relative" :class="{ 'opacity-50': dragging?.id === card.id }" :draggable="fine"
              @dragstart="dragging = card" @dragend="dragging = null; over = null"
            >
              <TaskCard :card="card" :show-project="showProject">
                <template #actions>
                  <StartButton :task-id="card.id" :label="card.title" />
                  <PlanButton :task-id="card.id" :label="card.title" :assignee-id="card.assigneeId" />
                  <button
                    :id="`board-move-${card.id}`" type="button" class="btn btn-ghost btn-xs ml-auto" aria-haspopup="true" :aria-expanded="openMenu === card.id"
                    :aria-controls="`board-menu-${card.id}`" :aria-label="`${t('board.move')} ${card.title}`" @click="openMenu = openMenu === card.id ? null : card.id"
                  >{{ t('board.move') }}</button>
                </template>
              </TaskCard>
              <ul
                v-if="openMenu === card.id" :id="`board-menu-${card.id}`" class="menu menu-sm bg-base-100 border border-base-300 rounded-box shadow mt-1"
                :aria-label="t('board.moveTo', { title: card.title })" @keydown="menuKey($event, card)"
              >
                <li v-for="s in TASK_STATUSES.filter(x => x !== card.status)" :key="s"><button type="button" class="min-h-6" @click="move(card, s)">{{ statusName(s) }}</button></li>
              </ul>
            </li>
          </ul>
          <p v-if="col.truncated" class="text-meta muted">{{ t('board.truncated', { shown: col.tasks.length, n: col.count }) }}</p>
        </template>
      </section>
    </div>
  </div>
</template>
