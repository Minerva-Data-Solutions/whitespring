<script setup lang="ts">
// A project's tasks as a list (the «Llista» view of the project page), filtered by the page's shared filters (search
// and person shared with the board; the status filter is the list's own — on the board the statuses are the columns).
// The rows switch to columns when the list itself is wide enough (a container query), not at a fixed screen width:
// narrower, the title runs across the whole width, then status, person, due date and «plan» on a second line.
// Filtering only chooses what to show of the API's answer; every change goes through `patch` / `setStatus`, or the
// task letters (keyboard-first OR-7, `useTaskList`): an active row (↑↓/J/K, one Tab stop), a selection (X, Maj+↑↓, ⌘A,
// Esc) and S A I D P E T L on them; Enter opens the sheet. What the letters change comes back through `merge`.
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'
interface Row { id: string, title: string, status: string, assigneeId: string | null, assigneeName: string | null, dueDate: string | null, version: number, priority?: string, estimateMinutes?: number | null }
const props = defineProps<{
  tasks: Row[]
  users: { id: string, name: string, kind?: string }[]
  who: (u: { name: string, kind?: string }) => string
  patch: (task: Row, fields: Record<string, unknown>) => unknown
  setStatus: (task: Row, status: string) => unknown
  /** Shared filters: words of the title, a person id or `none`, and `open` / `all` / one status. */
  filters: { q: string, person: string, status: string }
  /** New values and versions of tasks changed with the letters, ⌘K or the sheet: into the page's rows. */
  merge: (tasks: readonly TaskRef[], change?: TaskChange) => void
  reload: () => unknown
}>()
const emit = defineEmits<{ clear: [] }>()
const { t } = useI18n()
const { sheetLink } = useTaskSheet()
const closed = (s: string) => s === 'done' || s === 'cancelled'
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const shown = computed(() => {
  const { q, person, status } = props.filters
  const words = norm(q.trim()).split(/\s+/).filter(Boolean)
  return props.tasks.filter(x =>
    (status === 'all' || (status === 'open' ? !closed(x.status) : x.status === status))
    && (!person || (person === 'none' ? !x.assigneeId : x.assigneeId === person))
    && words.every(w => norm(x.title).includes(w)))
})
const filtered = computed(() => !!props.filters.q.trim() || !!props.filters.person || props.filters.status !== 'open')
defineExpose({ shown })

const router = useRouter()
const list = ref<HTMLElement>()
const tl = useTaskList({
  items: shown, container: list,
  toRef: x => ({ id: x.id, version: x.version, title: x.title, status: x.status, assigneeId: x.assigneeId, dueDate: x.dueDate, priority: x.priority, estimateMinutes: x.estimateMinutes }),
  open: x => router.push(sheetLink(x.id)),
  merge: (tasks, change) => props.merge(tasks, change),
  reload: () => props.reload(),
})
const rows = tl.rows
</script>

<template>
  <div class="flex flex-col gap-3">
    <p v-if="filtered" class="sr-only" role="status">{{ t('projectView.shown', { n: shown.length, total: tasks.length }) }}</p>
    <div ref="list" class="card bg-base-100 @container" v-on="rows.containerEvents" @focusin="tl.onFocusin">
      <TaskSelectionBar :count="tl.count.value" :busy="tl.keys.busy.value" class="px-3 py-2 border-b border-[var(--line)]" @run="tl.runOnSelection" @clear="tl.clearSelection" />
      <EmptyState v-if="!tasks.length" icon="tasks" :title="t('projects.noTasksTitle')" :text="t('projects.noTasksText')" />
      <div v-else-if="!shown.length" class="flex flex-col items-start gap-3 p-6">
        <EmptyState icon="tasks" :title="t('projectView.noMatchTitle')" :text="t('projectView.noMatchText')" />
        <button v-if="filtered" type="button" class="btn btn-sm self-center" @click="emit('clear')">{{ t('projectView.clearFilters') }}</button>
      </div>
      <template v-else>
        <!-- Column names for the wide layout only: every control in a row carries its own name for screen readers. -->
        <div class="@max-5xl:hidden grid grid-cols-[2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem] gap-x-3 px-4 py-3 border-b border-base-300 text-[0.8125rem] font-semibold muted" aria-hidden="true">
          <span /><span>{{ t('common.task') }}</span><span>{{ t('common.status') }}</span><span>{{ t('tasks.assignee') }}</span><span>{{ t('common.dueDate') }}</span><span />
        </div>
        <!-- An APG grid with row focus (useActiveRow): the list is one Tab stop, each task a row, its parts its cells. -->
        <div class="flex flex-col" v-bind="rows.gridProps.value" :aria-label="t('tasks.title')">
          <div
            v-for="task in shown" :key="task.id" role="row" v-bind="rows.rowProps(task)"
            class="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2.5 @5xl:grid @5xl:grid-cols-[2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem] @5xl:gap-x-3 @5xl:px-4 border-t border-[var(--line)] first:border-t-0 hover:bg-[var(--hover)]"
          >
            <span role="gridcell" class="order-2 @5xl:order-none"><StartButton :task-id="task.id" :label="task.title" /></span>
            <span role="gridcell" class="order-1 @5xl:order-none flex-1 basis-[calc(100%-3rem)] min-w-0 font-semibold break-words" :class="{ 'line-through muted font-normal': closed(task.status) }">
              <span v-if="rows.isSelected(task.id)" class="row-check" aria-hidden="true"><AppIcon name="check" :size="14" /></span>
              <NuxtLink :to="sheetLink(task.id)" class="link link-hover inline-flex items-center min-h-9 @5xl:min-h-6">{{ task.title }}</NuxtLink>
            </span>
            <span role="gridcell" class="order-3 @5xl:order-none"><StatusSelect :status="task.status" :label="task.title" :change="s => setStatus(task, s)" /></span>
            <span role="gridcell" class="order-3 @5xl:order-none min-w-0 @max-5xl:flex-1 @max-5xl:basis-32"><TaskFields class="w-full" :task="task" :users="users" :who="who" :patch="fields => patch(task, fields)" /></span>
            <span role="gridcell" class="order-3 @5xl:order-none min-w-0 @max-5xl:flex-1 @max-5xl:basis-36"><TaskFields class="w-full" :task="task" due :closed="closed(task.status)" :patch="fields => patch(task, fields)" /></span>
            <span role="gridcell" class="order-3 @5xl:order-none"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /></span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
