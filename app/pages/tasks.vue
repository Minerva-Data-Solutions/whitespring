<script setup lang="ts">
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'

const { t } = useI18n()
const { sheetLink } = useTaskSheet()
useHead({ title: t('tasks.title') })
const me = useMe()
const toasts = useToasts()
const timer = useTimer()
const mine = usePersistedRef('tasks.mine', true)
const status = usePersistedRef('tasks.status', 'pending,ready,in_progress,blocked,in_review')
const q = usePersistedRef('tasks.q', '')
const projectId = usePersistedRef('tasks.project', '')
const personId = usePersistedRef('tasks.person', '')
// A link that says what it opens (Today: «my open tasks») wins over what was left here last time.
useLinkFilters(() => {
  if (useRoute().query.mine !== '1') return
  mine.value = true
  status.value = 'pending,ready,in_progress,blocked,in_review'
  q.value = ''
  projectId.value = ''
})
const statuses = TASK_STATUSES
// List or board (task-board 02): `?view=board` in the address, remembered for next time.
const route = useRoute()
const router = useRouter()
const savedView = usePersistedRef<'list' | 'board'>('tasks.view', 'list')
const view = computed<'list' | 'board'>(() => (route.query.view === 'board' || route.query.view === 'list' ? route.query.view : savedView.value))
function setView(v: 'list' | 'board') {
  savedView.value = v
  void router.replace({ query: { ...route.query, view: v } })
}
const { data: projects } = useLazyFetch<{ id: string, name: string }[]>('/api/v1/projects', { default: () => [] })
const { data: people } = useLazyFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const assignee = computed(() => (mine.value ? me.value?.id : personId.value || undefined))
// A set opened from Today (due dates in a window, or «mine or on my projects»): in the address, never remembered, and
// shown as filters that can be taken away.
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const dueFrom = computed(() => (isDate(route.query.dueFrom) ? route.query.dueFrom : undefined))
const dueBefore = computed(() => (isDate(route.query.dueBefore) ? route.query.dueBefore : undefined))
const involved = computed(() => route.query.involved === 'me')
// Opening «mine or on my projects» (Today's blocked tasks) clears what was left here, so the set is exactly that.
useLinkFilters(() => {
  if (!involved.value) return
  q.value = ''
  projectId.value = ''
  if (typeof route.query.status === 'string') status.value = route.query.status
})
function dropQuery(...keys: string[]) {
  const next = { ...route.query }
  for (const k of keys) delete next[k]
  void router.replace({ query: next })
}
const { locale } = useI18n()
const windowLabel = computed(() => {
  if (dueFrom.value && dueBefore.value) return dueFrom.value === dueBefore.value ? t('tasks.dueOn', { day: formatDay(dueFrom.value, locale.value) }) : t('tasks.dueBetween', { from: formatDay(dueFrom.value, locale.value), to: formatDay(dueBefore.value, locale.value) })
  if (dueBefore.value) return t('tasks.dueUntil', { day: formatDay(dueBefore.value, locale.value) })
  if (dueFrom.value) return t('tasks.dueFrom', { day: formatDay(dueFrom.value, locale.value) })
  return null
})
const { data, refresh, error } = await useFetch('/api/v1/tasks', {
  query: computed(() => ({
    assigneeId: involved.value ? undefined : assignee.value, involved: involved.value ? 'me' as const : undefined,
    projectId: projectId.value || undefined, status: status.value || undefined, q: q.value || undefined,
    dueFrom: dueFrom.value, dueBefore: dueBefore.value,
  })),
})

async function setStatus(task: { id: string, version: number }, value: string) {
  let accepted = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, status: value } })
    accepted = true
  }
  catch (e) { toasts.error(e) }
  await refresh() // also puts the select back if the server said no
  // Offering to stop the timer only makes sense once the task really is done or cancelled.
  if (accepted) await timer.afterStatusChange(task.id, value)
}

// The keyboard (keyboard-first OR-4): an active row (↑↓/J/K, Home/End, one Tab stop), a selection (X, Maj+↑↓, ⌘A, Esc)
// and the task letters (S A I D P E T L) on the selection or the active row; Enter opens the sheet. Changes made with
// letters update the rows in place with what the server answered (and its `version`).
type Row = NonNullable<typeof data.value>[number]
const list = ref<HTMLElement>()
const rowsData = computed<Row[]>(() => (view.value === 'list' && !error.value ? data.value ?? [] : []))
const openSheet = (id: string) => router.push(sheetLink(id))
const rows = useActiveRow({ items: rowsData, container: list, open: task => openSheet(task.id), enabled: () => view.value === 'list' })
const toTaskRef = (x: Row): TaskRef => ({ id: x.id, version: x.version, title: x.title, status: x.status, assigneeId: x.assigneeId, priority: x.priority, dueDate: x.dueDate, estimateMinutes: x.estimateMinutes })
const selectedRefs = () => rows.selected.value.map(toTaskRef)
/** What the letters act on: the selection, else the active row — only while the focus is in the list. */
function currentTasks(): TaskRef[] {
  if (!rows.engaged()) return []
  if (rows.selected.value.length) return selectedRefs()
  return rows.active.value ? [toTaskRef(rows.active.value)] : []
}
/** New values (and versions) from a change made with the letters, into the rows, without reloading the list. */
function merge(tasks: readonly TaskRef[], change?: TaskChange) {
  if (!data.value) return
  const byId = new Map(tasks.map(x => [x.id, x]))
  if (!data.value.some(r => byId.has(r.id))) return
  let nameUnknown = false
  data.value = data.value.map((row) => {
    const x = byId.get(row.id)
    if (!x) return row
    const next: Record<string, unknown> = { ...row }
    for (const [k, v] of Object.entries(x)) if (k !== 'id' && v !== undefined) next[k] = v
    if (x.assigneeId !== undefined && x.assigneeId !== row.assigneeId) {
      const said = change?.field === 'assigneeId' && change.value === x.assigneeId && change.label ? change.label : undefined
      const name = x.assigneeId ? people.value.find(p => p.id === x.assigneeId)?.name ?? said : null
      if (name === undefined) nameUnknown = true
      else next.assigneeName = name
    }
    return next as Row
  })
  if (nameUnknown) void refresh()
}
const keys = useTaskKeys({ scope: 'list', current: currentTasks, onUpdated: merge, reload: () => refresh() })
// Changes made from ⌘K or the sheet over this list: the rows take the new values and versions (no 409 on the next one).
useTaskUpdates().on(tasks => merge(tasks))
const BULK = ['status', 'assignee', 'assignMe', 'due', 'priority'] as const
const { aria, label: keyLabel } = useShortcutLabel()
const selectionCount = computed(() => rows.selected.value.length)
function clearSelection() {
  rows.clearSelection()
  rows.focusActive()
}
// The sheet's J/K walk this list, in this order; closing it there makes the last task seen the active row.
useTaskOrigin().provide({ ids: () => rowsData.value.map(x => x.id), returnTo: id => rows.setActive(id) })
// «The current task» for ⌘K: the active row while the list has the focus.
const currentTask = useCurrentTask()
function syncCurrent() {
  const a = rows.active.value
  if (a && rows.engaged()) currentTask.set(toTaskRef(a))
}
watch(() => rows.active.value, syncCurrent)
const onListFocus = () => nextTick(syncCurrent)
onBeforeUnmount(() => currentTask.clear())
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('tasks.title')">
      <template #actions><a href="/api/v1/exports/tasks.csv" class="btn btn-sm btn-ghost gap-2"><AppIcon name="download" :size="16" />{{ t('settings.csv') }}</a></template>
    </PageHeader>
    <div class="flex flex-wrap gap-3 items-center">
      <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <div class="join" role="group" :aria-label="t('board.view')">
        <button type="button" class="btn btn-sm join-item" :class="{ 'btn-active': view === 'list' }" :aria-pressed="view === 'list'" @click="setView('list')">{{ t('board.list') }}</button>
        <button type="button" class="btn btn-sm join-item" :class="{ 'btn-active': view === 'board' }" :aria-pressed="view === 'board'" @click="setView('board')">{{ t('board.board') }}</button>
      </div>
      <select v-model="projectId" class="select select-sm w-auto max-w-56" :aria-label="t('board.project')">
        <option value="">{{ t('board.allProjects') }}</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
      <select v-model="personId" class="select select-sm w-auto max-w-48" :aria-label="t('board.person')" :disabled="mine">
        <option value="">{{ t('board.everyone') }}</option><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
      </select>
      <select v-if="view === 'list'" v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="pending,ready,in_progress,blocked,in_review">{{ t('tasks.open') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
      </select>
      <label v-if="!involved" class="label cursor-pointer gap-2 text-sm text-base-content"><input v-model="mine" type="checkbox" class="toggle toggle-sm">{{ t('tasks.mine') }}</label>
      <span v-if="view === 'list'" class="muted text-sm sm:ml-auto num" aria-live="polite">{{ t('tasks.count', { n: data?.length ?? 0 }, data?.length ?? 0) }}</span>
    </div>
    <ul v-if="windowLabel || involved" class="flex flex-wrap gap-2 -mt-2" :aria-label="t('tasks.activeFilters')">
      <li v-if="windowLabel"><button type="button" class="badge badge-lg badge-outline gap-1.5 min-h-9 px-3" :aria-label="t('tasks.removeFilter', { what: windowLabel })" @click="dropQuery('dueFrom', 'dueBefore')">{{ windowLabel }}<AppIcon name="close" :size="14" /></button></li>
      <li v-if="involved"><button type="button" class="badge badge-lg badge-outline gap-1.5 min-h-9 px-3" :aria-label="t('tasks.removeFilter', { what: t('tasks.involvedMe') })" @click="dropQuery('involved', 'status')">{{ t('tasks.involvedMe') }}<AppIcon name="close" :size="14" /></button></li>
    </ul>
    <TaskBoard v-if="view === 'board'" :project-id="projectId || undefined" :assignee-id="personId || undefined" :mine="mine" :q="q" show-project />
    <div v-else ref="list" class="card bg-base-100 overflow-x-auto" v-on="rows.containerEvents" @focusin="onListFocus">
      <p class="sr-only" aria-live="polite">{{ selectionCount ? t('taskList.keys.selected', { n: selectionCount }, selectionCount) : '' }}</p>
      <div v-if="selectionCount" class="flex flex-wrap items-center gap-1 sm:gap-2 px-3 py-2 border-b border-[var(--line)]" role="group" :aria-label="t('taskList.keys.bar')">
        <span class="font-semibold text-sm num mr-1" aria-hidden="true">{{ t('taskList.keys.selected', { n: selectionCount }, selectionCount) }}</span>
        <button
          v-for="a in BULK" :key="a" type="button" class="btn btn-sm btn-ghost gap-1.5" :aria-keyshortcuts="aria(TASK_ACTION_KEYS[a])"
          :title="`${t(`taskKeys.actions.${a}`, selectionCount)} (${keyLabel(TASK_ACTION_KEYS[a])})`" :disabled="keys.busy.value" @click="keys.run(a, selectedRefs())"
        >
          {{ t(`taskKeys.actions.${a}`, selectionCount) }}<kbd class="kbd kbd-xs max-md:hidden" aria-hidden="true">{{ keyLabel(TASK_ACTION_KEYS[a]) }}</kbd>
        </button>
        <button type="button" class="btn btn-sm btn-ghost gap-1.5 sm:ml-auto" aria-keyshortcuts="Escape" @click="clearSelection">
          {{ t('shortcuts.selectClear') }}<kbd class="kbd kbd-xs max-md:hidden" aria-hidden="true">Esc</kbd>
        </button>
      </div>
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data?.length" icon="tasks" :title="t('tasks.emptyTitle')" :text="t('tasks.emptyText')" />
      <!-- Phone: fixed layout (start · task · status) so the table can never be wider than the card. -->
      <table v-else class="table max-md:table-fixed task-grid" v-bind="rows.gridProps.value" :aria-label="t('tasks.title')">
        <thead><tr><th class="w-12 max-md:w-14"><span class="sr-only">{{ t('timer.start') }}</span></th><th>{{ t('common.task') }}</th><th class="max-md:w-36">{{ t('common.status') }}</th><th class="max-md:hidden">{{ t('tasks.assignee') }}</th><th class="max-md:hidden">{{ t('common.dueDate') }}</th><th class="w-24 max-md:hidden"><span class="sr-only">{{ t('common.actions') }}</span></th></tr></thead>
        <tbody>
          <tr v-for="task in data" :key="task.id" v-bind="rows.rowProps(task)">
            <td class="pr-0"><StartButton :task-id="task.id" :label="task.title" /></td>
            <td class="md:min-w-56">
              <span v-if="rows.isSelected(task.id)" class="row-check" aria-hidden="true"><AppIcon name="check" :size="14" /></span>
              <NuxtLink :to="sheetLink(task.id)" class="font-semibold link link-hover inline-flex items-center min-h-6">{{ task.title }}</NuxtLink>
              <div class="muted text-meta flex flex-wrap gap-x-2">
                <NuxtLink :to="`/projects/${task.projectId}`" class="link link-hover inline-flex items-center min-h-6">{{ task.projectName }}</NuxtLink>
                <!-- Narrow screens: due date and assignee move under the title, the row actions under the status. -->
                <DueDate v-if="task.dueDate" class="md:hidden" :date="task.dueDate" :closed="task.status === 'done' || task.status === 'cancelled'" />
                <span v-if="task.assigneeName" class="md:hidden">{{ task.assigneeName }}</span>
              </div>
            </td>
            <td>
              <StatusSelect :status="task.status" :label="task.title" :change="status => setStatus(task, status)" />
              <div class="md:hidden flex justify-end mt-1 -mr-1.5"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" compact /></div>
            </td>
            <td class="whitespace-nowrap max-md:hidden">{{ task.assigneeName ?? '—' }}</td>
            <td class="max-md:hidden"><DueDate :date="task.dueDate" :closed="task.status === 'done' || task.status === 'cancelled'" /></td>
            <td class="whitespace-nowrap text-right max-md:hidden"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" compact /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
