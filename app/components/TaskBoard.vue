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

/** Change a card's status (the select until task-board OR-3), with `version`; the board reloads either way. */
async function setStatus(card: BoardCard, status: string) {
  let ok = false
  try {
    await $fetch(`/api/v1/tasks/${card.id}` as string, { method: 'PATCH', body: { version: card.version, status } })
    ok = true
  }
  catch (e) { toasts.error(e) }
  await refresh()
  if (ok) await timer.afterStatusChange(card.id, status)
}
defineExpose({ refresh })
</script>

<template>
  <div class="flex flex-col gap-3">
    <LoadError v-if="error" @retry="refresh()" />
    <EmptyState v-else-if="empty" icon="tasks" :title="t('board.emptyTitle')" :text="t('board.emptyText')" />
    <div
      v-else-if="data" class="board grid gap-3 grid-flow-col auto-cols-max overflow-x-auto pb-2 focus-visible:outline-2" tabindex="0" role="region"
      :aria-label="t('board.label')" :aria-busy="loadState === 'pending'"
    >
      <section
        v-for="col in data.columns" :key="col.status" :aria-labelledby="`board-col-${col.status}`"
        class="rounded-box border border-base-300 bg-base-100 flex flex-col gap-3" :class="folded(col.status) ? 'w-14 p-1.5' : 'w-72 p-3'"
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
            <li v-for="card in col.tasks" :key="card.id">
              <TaskCard :card="card" :show-project="showProject">
                <template #actions>
                  <StartButton :task-id="card.id" :label="card.title" />
                  <PlanButton :task-id="card.id" :label="card.title" :assignee-id="card.assigneeId" />
                  <StatusSelect class="ml-auto" :status="card.status" :label="card.title" :change="s => setStatus(card, s)" />
                </template>
              </TaskCard>
            </li>
          </ul>
          <p v-if="col.truncated" class="text-meta muted">{{ t('board.truncated', { shown: col.tasks.length, n: col.count }) }}</p>
        </template>
      </section>
    </div>
  </div>
</template>
