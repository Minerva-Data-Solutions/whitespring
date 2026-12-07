<script setup lang="ts">
// A project's tasks as a list (the «Llista» view of the project page), filtered by the page's shared filters (search
// and person shared with the board; the status filter is the list's own — on the board the statuses are the columns).
// The rows switch to columns when the list itself is wide enough (a container query), not at a fixed screen width:
// narrower (a phone), the title runs across the row with «start» and «plan» at its end, and status, person and due date
// share one line under it — three short lines a task, so a phone shows several before scrolling. There the person reads
// as a name (no arrow, the room goes to the name; a tap still opens the list of people), as it does with a mouse.
// Under the title: high or urgent priority (in words), the hours logged against the estimate (over it, as on the board:
// an icon and «per sobre», from the server's `overEstimate`) and the subtasks done. A subtask goes right under its parent, indented, when the parent is listed
// too; otherwise it says whose subtask it is («↳ parent»). The keyboard walks the rows in the order shown.
// Filtering only chooses what to show of the API's answer; every change goes through `patch` / `setStatus`, or the
// task letters (keyboard-first OR-7, `useTaskList`): an active row (↑↓/J/K, one Tab stop), a selection (X, Maj+↑↓, ⌘A,
// Esc) and S A I D P E T L on them; Enter opens the sheet. What the letters change comes back through `merge`.
// «Selecciona» (the page's button, `toggleSelecting`) shows a box on each row for the pointer and the finger, as on
// Tasques; a selection made with the keys shows them too, and «Acaba» hides them and empties the selection.
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'
interface Row {
  id: string, title: string, status: string, assigneeId: string | null, assigneeName: string | null, dueDate: string | null, version: number,
  priority?: string, estimateMinutes?: number | null, parentId?: string | null, loggedMinutes?: number, overEstimate?: boolean, subtasks?: { done: number, total: number } | null
}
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

/** The shown rows with each subtask right after its parent (when the parent is shown too), and how deep it goes. */
const ordered = computed(() => {
  const list = shown.value
  const ids = new Set(list.map(x => x.id))
  const under = (x: Row) => !!x.parentId && x.parentId !== x.id && ids.has(x.parentId)
  const children = new Map<string, Row[]>()
  for (const x of list) if (under(x)) children.set(x.parentId!, [...(children.get(x.parentId!) ?? []), x])
  const out: { task: Row, depth: number }[] = []
  const seen = new Set<string>()
  const walk = (x: Row, depth: number) => {
    if (seen.has(x.id)) return
    seen.add(x.id)
    out.push({ task: x, depth })
    for (const c of children.get(x.id) ?? []) walk(c, depth + 1)
  }
  for (const x of list) if (!under(x)) walk(x, 0)
  for (const x of list) walk(x, 0) // a loop of parents, never expected: nothing is left out
  return out
})
const items = computed(() => ordered.value.map(o => o.task))
const titleOf = computed(() => new Map(props.tasks.map(x => [x.id, x.title])))
const isPriority = (p?: string) => p === 'high' || p === 'urgent'
const hours = (x: Row) => (x.estimateMinutes != null ? `${formatMinutes(x.loggedMinutes ?? 0)} / ${formatMinutes(x.estimateMinutes)}` : x.loggedMinutes ? formatMinutes(x.loggedMinutes) : null)

const router = useRouter()
const list = ref<HTMLElement>()
const tl = useTaskList({
  items, container: list,
  toRef: x => ({ id: x.id, version: x.version, title: x.title, status: x.status, assigneeId: x.assigneeId, dueDate: x.dueDate, priority: x.priority, estimateMinutes: x.estimateMinutes }),
  open: x => router.push(sheetLink(x.id)),
  merge: (tasks, change) => props.merge(tasks, change),
  reload: () => props.reload(),
})
const rows = tl.rows

const selecting = ref(false)
const checks = computed(() => selecting.value || tl.count.value > 0)
function toggleSelecting() {
  if (checks.value) {
    selecting.value = false
    rows.clearSelection()
  }
  else selecting.value = true
}
defineExpose({ shown, checks, toggleSelecting })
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
        <div class="@max-5xl:hidden grid gap-x-3 px-4 py-2.5 border-b border-base-300 text-[0.8125rem] font-semibold muted" :class="checks ? 'grid-cols-[2.25rem_2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem]' : 'grid-cols-[2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem]'" aria-hidden="true">
          <span v-if="checks" /><span /><span>{{ t('common.task') }}</span><span>{{ t('common.status') }}</span><span>{{ t('tasks.assignee') }}</span><span>{{ t('common.dueDate') }}</span><span />
        </div>
        <!-- An APG grid with row focus (useActiveRow): the list is one Tab stop, each task a row, its parts its cells. -->
        <div class="flex flex-col" v-bind="rows.gridProps.value" :aria-label="t('tasks.title')">
          <div
            v-for="{ task, depth } in ordered" :key="task.id" role="row" v-bind="rows.rowProps(task)"
            class="relative flex flex-wrap items-center gap-x-1.5 gap-y-1.5 px-3 py-2 @5xl:grid @5xl:gap-x-3 @5xl:px-4 border-t first:border-t-0 hover:bg-[var(--hover)]"
            :class="[depth ? 'border-dashed border-[var(--line)]' : 'border-[var(--line)]', checks ? '@max-5xl:ps-12 @5xl:grid-cols-[2.25rem_2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem]' : '@5xl:grid-cols-[2.25rem_minmax(12rem,1fr)_9.5rem_11rem_14rem_2.25rem]']"
          >
            <!-- Selecting: a box first (on a phone, a column of its own at the row's start). -->
            <span v-if="checks" role="gridcell" class="@max-5xl:absolute @max-5xl:left-1.5 @max-5xl:top-2">
              <label class="inline-flex items-center justify-center size-9 cursor-pointer">
                <input type="checkbox" class="checkbox checkbox-sm" :checked="rows.isSelected(task.id)" :aria-label="t('tasks.selectTask', { title: task.title })" @change="rows.toggle(task.id)">
              </label>
            </span>
            <span role="gridcell" class="order-2 @5xl:order-none"><StartButton :task-id="task.id" :label="task.title" /></span>
            <span role="gridcell" class="order-1 @5xl:order-none flex-1 basis-[calc(100%-5.5rem)] min-w-0 flex items-start gap-1.5" :style="depth ? { paddingInlineStart: `${(Math.min(depth, 3) - 1) * 1.25}rem` } : undefined">
              <span v-if="depth" class="muted leading-9 @5xl:leading-6 shrink-0" aria-hidden="true">↳</span>
              <span class="min-w-0 flex flex-col">
                <span class="flex flex-wrap items-center gap-x-2">
                  <span v-if="!checks && rows.isSelected(task.id)" class="row-check" aria-hidden="true"><AppIcon name="check" :size="14" /></span>
                  <NuxtLink :to="sheetLink(task.id)" class="link link-hover inline-flex items-center min-h-9 @5xl:min-h-6 font-semibold break-words min-w-0" :class="{ 'line-through muted font-normal': closed(task.status) }">
                    {{ task.title }}<span v-if="depth && task.parentId" class="sr-only">, {{ t('projectView.subtaskOf', { title: titleOf.get(task.parentId) ?? '' }) }}</span>
                  </NuxtLink>
                  <PriorityBadge v-if="!closed(task.status)" :priority="task.priority" class="@max-5xl:hidden" />
                </span>
                <!-- Narrow, the priority opens this line (after a long title it would take a line of its own). -->
                <span v-if="(!depth && task.parentId && titleOf.has(task.parentId)) || hours(task) || task.subtasks || (!closed(task.status) && isPriority(task.priority))" class="text-meta muted flex flex-wrap items-center gap-x-3 gap-y-0.5 pb-0.5">
                  <PriorityBadge v-if="!closed(task.status)" :priority="task.priority" class="@5xl:hidden" />
                  <NuxtLink v-if="!depth && task.parentId && titleOf.has(task.parentId)" :to="sheetLink(task.parentId)" class="link link-hover min-w-0 break-words">
                    <span aria-hidden="true">↳ </span><span class="sr-only">{{ t('projectView.parentLabel') }} </span>{{ titleOf.get(task.parentId) }}
                  </NuxtLink>
                  <span v-if="hours(task)" class="num whitespace-nowrap inline-flex items-center gap-1" :class="{ 'font-bold text-[var(--late)]': task.overEstimate }" :title="t('projectView.hoursHelp')">
                    <AppIcon :name="task.overEstimate ? 'warn' : 'time'" :size="12" />{{ hours(task) }}<span v-if="task.overEstimate">{{ t('board.overEstimate') }}</span><span class="sr-only"> ({{ t('projectView.hoursHelp') }})</span>
                  </span>
                  <span v-if="task.subtasks" class="num whitespace-nowrap">{{ t('projectView.subtasksDone', { done: task.subtasks.done, total: task.subtasks.total }) }}</span>
                </span>
              </span>
            </span>
            <span role="gridcell" class="order-4 @5xl:order-none"><StatusSelect :status="task.status" :label="task.title" :change="s => setStatus(task, s)" /></span>
            <span role="gridcell" class="order-4 @5xl:order-none min-w-0 @max-5xl:grow"><TaskFields class="w-full @max-5xl:field-sizing-content @max-5xl:bg-none @max-5xl:px-1.5" :task="task" :users="users" :who="who" :patch="fields => patch(task, fields)" /></span>
            <span role="gridcell" class="order-4 @5xl:order-none min-w-0 @max-5xl:shrink-0"><TaskFields class="@5xl:w-full" :task="task" due :closed="closed(task.status)" :patch="fields => patch(task, fields)" /></span>
            <span role="gridcell" class="order-3 @5xl:order-none @max-5xl:-ml-2"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /></span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
