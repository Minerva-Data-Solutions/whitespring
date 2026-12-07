<script setup lang="ts">
import type { TaskChange, TaskRef } from '~/composables/useTaskKeys'
import { TASK_LIST_LIMIT } from '#shared/utils/task-list'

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
// Comma-separated priorities (`high,urgent`), as the API takes them; empty = all.
const priority = usePersistedRef('tasks.priority', '')
const PRIORITY_CHOICES = ['high,urgent', 'urgent', 'high', 'normal', 'low'] as const
const priorityName = (v: string) => (v === 'high,urgent' ? t('tasks.highAndUrgent') : t(`tasks.priorities.${v}`))
// A link that says what it opens (Today: «my open tasks») wins over what was left here last time.
useLinkFilters(() => {
  if (useRoute().query.mine !== '1') return
  mine.value = true
  status.value = 'pending,ready,in_progress,blocked,in_review'
  q.value = ''
  projectId.value = ''
})
const statuses = TASK_STATUSES
const OPEN = 'pending,ready,in_progress,blocked,in_review'
// List or board (task-board 02): `?view=board` in the address, remembered for next time.
const route = useRoute()
const router = useRouter()
const savedView = usePersistedRef<'list' | 'board'>('tasks.view', 'list')
const view = computed<'list' | 'board'>(() => (route.query.view === 'board' || route.query.view === 'list' ? route.query.view : savedView.value))
function setView(v: 'list' | 'board') {
  savedView.value = v
  void router.replace({ query: { ...route.query, view: v } })
}
const { data: projects } = useLazyFetch<{ id: string, name: string, status: string }[]>('/api/v1/projects', { default: () => [] })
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
  priority.value = ''
  if (typeof route.query.status === 'string') status.value = route.query.status
})
// Any set Today opens (a due window too) is exactly that set: a remembered priority never narrows it.
useLinkFilters(() => { if (dueFrom.value || dueBefore.value || route.query.mine === '1') priority.value = '' })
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
// The list's filters, also for the CSV: the file holds what the screen shows (ui-review B).
const listQuery = computed(() => ({
  assigneeId: involved.value ? undefined : assignee.value, involved: involved.value ? 'me' as const : undefined,
  projectId: projectId.value || undefined, status: status.value || undefined, priority: priority.value || undefined, q: q.value || undefined,
  dueFrom: dueFrom.value, dueBefore: dueBefore.value,
}))
// A page at a time (ui-review B4): `total` is every match, «Carrega'n més» adds the next page below.
const { items: data, total, more, loadMore, loadingMore, refresh, error } = await useTaskPages('tasks', () => listQuery.value)
// On the board the file holds the board's set (open, and closed in its last two weeks: `set=board`, the server's window),
// not the list's status filter, which the board hides.
const csvHref = computed(() => {
  const query: Record<string, string | undefined> = view.value === 'board' ? { ...listQuery.value, status: undefined, set: 'board' } : listQuery.value
  const qs = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1])).toString()
  return `/api/v1/exports/tasks.csv${qs ? `?${qs}` : ''}`
})

// The filters behind «Filtres» on a phone (ui-review B): project, person, status (the list's) and priority. Wider, they
// sit on the toolbar. The active ones are counted on the button and shown as removable chips while the panel is closed.
const filtersOpen = ref(false)
const projectName = computed(() => projects.value.find(p => p.id === projectId.value)?.name ?? '')
const personName = computed(() => people.value.find(p => p.id === personId.value)?.name ?? '')
const chips = computed(() => [
  projectId.value && projectName.value ? { key: 'project', label: `${t('board.project')}: ${projectName.value}`, clear: () => { projectId.value = '' } } : null,
  personId.value && !mine.value && !involved.value && personName.value ? { key: 'person', label: `${t('board.person')}: ${personName.value}`, clear: () => { personId.value = '' } } : null,
  view.value === 'list' && status.value !== OPEN ? { key: 'status', label: `${t('common.status')}: ${status.value ? status.value.split(',').map(x => t(`tasks.status.${x}`)).join(', ') : t('common.all')}`, clear: () => { status.value = OPEN } } : null,
  priority.value ? { key: 'priority', label: `${t('tasks.priority')}: ${priorityName(priority.value)}`, clear: () => { priority.value = '' } } : null,
].filter(x => !!x))
const focusFiltersToggle = () => nextTick(() => document.getElementById('tasks-filters-toggle')?.focus())
function dropChip(c: { clear: () => void }) {
  c.clear()
  void focusFiltersToggle()
}
function closeFilters() {
  if (!filtersOpen.value) return
  filtersOpen.value = false
  void focusFiltersToggle()
}

// Groups by horizon (ui-review B), over the server's order by due date: presentation only, like DueDate (the
// installation's today). A closed task with a past date is not overdue: it has its own group.
const tz = useTz()
const HORIZONS = ['overdue', 'past', 'today', 'week', 'later', 'none'] as const
type Horizon = typeof HORIZONS[number]
const isClosed = (s: string) => s === 'done' || s === 'cancelled'
const groups = computed(() => {
  const today = todayInTz(tz.value)
  const weekEnd = addDays(mondayOf(today), 6)
  const by = new Map<Horizon, Row[]>(HORIZONS.map(h => [h, []]))
  for (const x of data.value ?? []) {
    const h: Horizon = !x.dueDate ? 'none' : x.dueDate < today ? (isClosed(x.status) ? 'past' : 'overdue') : x.dueDate === today ? 'today' : x.dueDate <= weekEnd ? 'week' : 'later'
    by.get(h)!.push(x)
  }
  return HORIZONS.map(key => ({ key, rows: by.get(key)! })).filter(g => g.rows.length)
})
const ordered = computed(() => groups.value.flatMap(g => g.rows))
// Hours logged against the estimate (or just the hours, without one), as a project's list and the board's cards.
const hours = (x: { estimateMinutes: number | null, loggedMinutes: number }) => (x.estimateMinutes != null ? `${formatMinutes(x.loggedMinutes)} / ${formatMinutes(x.estimateMinutes)}` : x.loggedMinutes ? formatMinutes(x.loggedMinutes) : null)

async function setStatus(task: { id: string, version: number }, value: string) {
  let accepted = false
  try {
    await $fetch(`/api/v1/tasks/${task.id}` as string, { method: 'PATCH', body: { version: task.version, status: value } })
    accepted = true
  }
  catch (e) { toasts.error(e) }
  await refresh() // also puts the select back if the server said no
  // Offering to stop the timer only makes sense once the task really is done or cancelled.
  if (accepted) await timer.afterStatusChange(task.id, value)
}

// The keyboard (keyboard-first OR-4): an active row (↑↓/J/K, Home/End, one Tab stop), a selection (X, Maj+↑↓, ⌘A, Esc)
// and the task letters (S A I D P E T L) on the selection or the active row; Enter opens the sheet. Changes made with
// letters, ⌘K or the sheet update the rows in place with what the server answered (and its `version`).
type Row = NonNullable<typeof data.value>[number]
const list = ref<HTMLElement>()
const rowsData = computed<Row[]>(() => (view.value === 'list' && !error.value ? ordered.value : []))
const toTaskRef = (x: Row): TaskRef => ({ id: x.id, version: x.version, title: x.title, status: x.status, assigneeId: x.assigneeId, priority: x.priority, dueDate: x.dueDate, estimateMinutes: x.estimateMinutes })
/** New values (and versions) from a change made with the letters, into the rows, without reloading the list. */
function merge(tasks: readonly TaskRef[], change?: TaskChange) {
  if (!data.value) return
  const r = mergeTaskRows(data.value, tasks, { change, nameOf: id => people.value.find(p => p.id === id)?.name })
  if (r.rows !== data.value) data.value = r.rows
  // Title, status, person, due date and priority are what the filters and the order look at (and the estimate decides
  // «per sobre»): the list is read again so a task that no longer matches (done, renamed out of the search, given to
  // someone else, due outside the range) leaves the list and the selection. From the sheet the change comes without
  // `change`: what moved in the rows says it, and a task with no row here (an urgent made urgent again under «Urgent»)
  // may match the filters again.
  const read = ['title', 'status', 'assigneeId', 'dueDate', 'priority', 'estimateMinutes']
  if (r.nameUnknown || r.missing || (change && read.includes(change.field)) || read.some(f => r.changed.has(f))) void refresh()
}
const tl = useTaskList({ items: rowsData, container: list, toRef: toTaskRef, open: task => router.push(sheetLink(task.id)), merge, reload: () => refresh(), enabled: () => view.value === 'list' })
const rows = tl.rows
// The next page joins the list in its groups; the first new task becomes the active row (and takes the focus), so the
// keys carry on from there. The selection stays.
async function showMore() {
  const added = await loadMore()
  if (added[0]) rows.setActive(added[0].id)
}

// A visible way into the selection (ui-review B), besides X and ⌘/Maj+click: «Selecciona» shows a box on each row;
// «Acaba» hides them and empties the selection. A selection made with the keys shows the boxes too.
const selecting = ref(false)
const checks = computed(() => selecting.value || tl.count.value > 0)
function toggleSelecting() {
  if (checks.value) {
    selecting.value = false
    rows.clearSelection()
  }
  else selecting.value = true
}

// «Nova tasca»: the board and the list are read again, and the toast offers to open it.
const board = ref<{ refresh: () => unknown }>()
async function created(task: { id: string, title: string }) {
  toasts.success(t('tasks.created', { title: task.title }), { action: { label: t('tasks.openCreated'), run: () => router.push(sheetLink(task.id)) } })
  await Promise.all([refresh(), board.value?.refresh()])
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('tasks.title')">
      <template #actions>
        <a :href="csvHref" class="btn btn-sm btn-ghost gap-2" :title="view === 'board' ? t('tasks.exportBoardHelp') : t('tasks.exportHelp')"><AppIcon name="download" :size="16" />{{ t('tasks.exportCsv') }}</a>
        <NewTaskDialog :projects="projects" :people="people" :project-id="projectId || undefined" :assignee-id="mine ? me?.id : personId || undefined" @created="created" />
      </template>
    </PageHeader>
    <!-- A phone: the search with «Filtres», then the view and «mine»; the other filters open below (and leave chips). -->
    <div class="flex flex-wrap gap-3 items-center">
      <div class="flex items-center gap-2 w-full sm:w-72">
        <label class="input input-sm flex-1 min-w-0"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
        <button id="tasks-filters-toggle" type="button" class="btn btn-sm gap-1.5 shrink-0 min-h-9 sm:hidden" :aria-expanded="filtersOpen" aria-controls="tasks-filters" @click="filtersOpen = !filtersOpen" @keydown.esc="closeFilters">
          <AppIcon name="sliders" :size="16" />{{ t('projectView.filters') }}<span v-if="chips.length" class="badge badge-sm num">{{ chips.length }}<span class="sr-only"> {{ t('projectView.activeFilters') }}</span></span>
        </button>
      </div>
      <!-- The view in use is filled in ink (as a project's sub-tabs), in light and dark alike; the pressed state says it too. -->
      <div class="join" role="group" :aria-label="t('board.view')">
        <button v-for="v in (['list', 'board'] as const)" :key="v" type="button" class="btn btn-sm join-item gap-1.5" :class="view === v ? 'bg-base-content! text-base-100! border-base-content!' : ''" :aria-pressed="view === v" @click="setView(v)">
          <AppIcon :name="v === 'list' ? 'list' : 'grid'" :size="14" />{{ t(`board.${v}`) }}
        </button>
      </div>
      <label v-if="!involved" class="label cursor-pointer gap-2 text-sm text-base-content min-h-9 max-sm:ml-auto sm:order-1"><input v-model="mine" type="checkbox" class="toggle toggle-sm">{{ t('tasks.mine') }}</label>
      <!-- Each select's name is its label: on a phone shown above it, wider only for screen readers (the first option says it). -->
      <div
        id="tasks-filters" class="gap-3 max-sm:w-full max-sm:flex-wrap max-sm:items-end max-sm:order-1 sm:contents" :class="filtersOpen ? 'max-sm:flex' : 'max-sm:hidden'"
        @keydown.esc="closeFilters"
      >
        <label class="flex flex-col gap-1 max-sm:flex-1 max-sm:basis-40"><span class="text-sm font-semibold sm:sr-only">{{ t('board.project') }}</span>
          <select v-model="projectId" class="select select-sm w-full sm:w-auto sm:max-w-56">
            <option value="">{{ t('board.allProjects') }}</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 max-sm:flex-1 max-sm:basis-40"><span class="text-sm font-semibold sm:sr-only">{{ t('board.person') }}</span>
          <select v-model="personId" class="select select-sm w-full sm:w-auto sm:max-w-48" :disabled="mine || involved">
            <option value="">{{ t('board.everyone') }}</option><option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
          </select>
        </label>
        <label v-if="view === 'list'" class="flex flex-col gap-1 max-sm:flex-1 max-sm:basis-40"><span class="text-sm font-semibold sm:sr-only">{{ t('common.status') }}</span>
          <select v-model="status" class="select select-sm w-full sm:w-auto">
            <option :value="OPEN">{{ t('tasks.open') }}</option>
            <option value="">{{ t('common.all') }}</option>
            <option v-for="s in statuses" :key="s" :value="s">{{ t(`tasks.status.${s}`) }}</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 max-sm:flex-1 max-sm:basis-40"><span class="text-sm font-semibold sm:sr-only">{{ t('tasks.priority') }}</span>
          <select v-model="priority" class="select select-sm w-full sm:w-auto">
            <option value="">{{ t('tasks.allPriorities') }}</option>
            <option v-for="p in PRIORITY_CHOICES" :key="p" :value="p">{{ priorityName(p) }}</option>
          </select>
        </label>
      </div>
      <div v-if="view === 'list'" class="flex items-center gap-2 sm:ml-auto max-sm:w-full max-sm:justify-between max-sm:order-2 sm:order-1">
        <span class="muted text-sm num" aria-live="polite">{{ more ? t('tasks.countOf', { shown: data.length, n: total }) : t('tasks.count', { n: data.length }, data.length) }}</span>
        <button v-if="data.length" type="button" class="btn btn-sm btn-ghost gap-1.5 min-h-9" @click="toggleSelecting">
          <AppIcon :name="checks ? 'close' : 'check'" :size="14" />{{ checks ? t('tasks.selectDone') : t('tasks.select') }}
        </button>
      </div>
    </div>
    <!-- Today's sets everywhere; the toolbar's filters only on a phone, where their selects are folded away. -->
    <ul v-if="windowLabel || involved || (chips.length && !filtersOpen)" class="flex-wrap gap-2 -mt-2" :class="windowLabel || involved ? 'flex' : 'flex sm:hidden'" :aria-label="t('tasks.activeFilters')">
      <li v-for="c in filtersOpen ? [] : chips" :key="c.key" class="sm:hidden"><button type="button" class="badge badge-lg badge-outline gap-1.5 min-h-9 px-3 h-auto text-left" :aria-label="t('tasks.removeFilter', { what: c.label })" @click="dropChip(c)">{{ c.label }}<AppIcon name="close" :size="14" /></button></li>
      <li v-if="windowLabel"><button type="button" class="badge badge-lg badge-outline gap-1.5 min-h-9 px-3" :aria-label="t('tasks.removeFilter', { what: windowLabel })" @click="dropQuery('dueFrom', 'dueBefore')">{{ windowLabel }}<AppIcon name="close" :size="14" /></button></li>
      <li v-if="involved"><button type="button" class="badge badge-lg badge-outline gap-1.5 min-h-9 px-3" :aria-label="t('tasks.removeFilter', { what: t('tasks.involvedMe') })" @click="dropQuery('involved', 'status')">{{ t('tasks.involvedMe') }}<AppIcon name="close" :size="14" /></button></li>
    </ul>
    <TaskBoard
      v-if="view === 'board'" ref="board" :project-id="projectId || undefined" :assignee-id="personId || undefined" :mine="mine" :involved="involved"
      :q="q" :due-from="dueFrom" :due-before="dueBefore" :priority="priority || undefined" show-project @changed="refresh()"
    />
    <div v-else ref="list" class="card bg-base-100 @container" v-on="rows.containerEvents" @focusin="tl.onFocusin">
      <TaskSelectionBar :count="tl.count.value" :busy="tl.keys.busy.value" class="px-3 py-2 border-b border-[var(--line)]" @run="tl.runOnSelection" @clear="tl.clearSelection" />
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data.length" icon="tasks" :title="t('tasks.emptyTitle')" :text="t('tasks.emptyText')" />
      <div v-else class="task-rows" :class="{ 'with-checks': checks }">
        <!-- Column names for the wide layout only: every control in a row carries its own name for screen readers. -->
        <div class="tl-head" aria-hidden="true">
          <span v-if="checks" /><span /><span>{{ t('common.task') }}</span><span>{{ t('common.status') }}</span><span>{{ t('common.dueDate') }}</span><span>{{ t('tasks.assignee') }}</span><span />
        </div>
        <!-- An APG grid with row focus (useActiveRow): one Tab stop, ↑↓/J/K walk the tasks across the groups. Each horizon is
             a named row group; its visible heading is not a row, so the keys never stop on it. -->
        <div v-bind="rows.gridProps.value" :aria-label="t('tasks.title')">
          <div v-for="g in groups" :key="g.key" role="rowgroup" :aria-labelledby="`tasks-group-${g.key}`">
            <span :id="`tasks-group-${g.key}`" hidden>{{ t('tasks.groups.label', { group: t(`tasks.groups.${g.key}`), n: g.rows.length }, g.rows.length) }}</span>
            <div class="tl-group" :class="{ 'is-late': g.key === 'overdue' }" aria-hidden="true">
              <AppIcon v-if="g.key === 'overdue'" name="warn" :size="14" />{{ t(`tasks.groups.${g.key}`) }} <span class="num muted font-normal">{{ g.rows.length }}</span>
            </div>
            <div
              v-for="(task, i) in g.rows" :key="task.id" role="row" class="tl-row" v-bind="rows.rowProps(task)"
              :aria-describedby="i === 0 ? `tasks-group-${g.key}` : undefined"
            >
              <span v-if="checks" role="gridcell" class="tl-check">
                <label class="inline-flex items-center justify-center size-9 cursor-pointer">
                  <input type="checkbox" class="checkbox checkbox-sm" :checked="rows.isSelected(task.id)" :aria-label="t('tasks.selectTask', { title: task.title })" @change="rows.toggle(task.id)">
                </label>
              </span>
              <span role="gridcell" class="tl-start"><StartButton :task-id="task.id" :label="task.title" /></span>
              <span role="gridcell" class="tl-title">
                <span v-if="!checks && rows.isSelected(task.id)" class="row-check" aria-hidden="true"><AppIcon name="check" :size="14" /></span>
                <NuxtLink :to="sheetLink(task.id)" class="font-semibold link link-hover inline-flex items-center min-h-6 break-words min-w-0">{{ task.title }}</NuxtLink>
                <PriorityBadge :priority="task.priority" class="mt-0.5" />
              </span>
              <!-- The project, then the hours against the estimate and the subtasks done (only when there are any). -->
              <span role="gridcell" class="tl-project text-meta">
                <NuxtLink :to="`/projects/${task.projectId}`" class="muted link link-hover inline-flex items-center min-h-6 break-words">{{ task.projectName }}</NuxtLink>
                <span v-if="hours(task)" class="num inline-flex flex-wrap items-center gap-x-1" :class="task.overEstimate ? 'font-bold text-[var(--late)]' : 'muted'" :title="t('board.hoursHelp')">
                  <AppIcon :name="task.overEstimate ? 'warn' : 'time'" :size="12" /><span class="sr-only">{{ t('board.hours') }}: </span><span class="whitespace-nowrap">{{ hours(task) }}</span><span v-if="task.overEstimate">{{ t('board.overEstimate') }}</span>
                </span>
                <span v-if="task.subtasks" class="num muted whitespace-nowrap">{{ t('board.subtasks', { done: task.subtasks.done, total: task.subtasks.total }) }}</span>
              </span>
              <!-- A phone: status, due date and person on one line of their own (a wide list: each in its column). -->
              <div class="tl-meta">
                <span role="gridcell" class="tl-status"><StatusSelect :status="task.status" :label="task.title" :change="s => setStatus(task, s)" /></span>
                <span role="gridcell" class="tl-due text-sm"><DueDate :date="task.dueDate" :closed="isClosed(task.status)" /></span>
                <span role="gridcell" class="tl-person text-sm" :class="{ muted: !task.assigneeName }"><span class="tl-narrow-only" aria-hidden="true"><AppIcon name="user" :size="12" /></span>{{ task.assigneeName ?? t('tasks.unassigned') }}</span>
              </div>
              <span role="gridcell" class="tl-actions"><PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" /><TalkToAgent type="task" :id="task.id" :label="task.title" compact /></span>
            </div>
          </div>
        </div>
      </div>
      <!-- More than a page match (ui-review B4): the count above says how many; the rest come a page at a time. -->
      <div v-if="more && !error" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:px-4 border-t border-[var(--line)]">
        <button type="button" class="btn btn-sm min-h-9" :disabled="loadingMore" :aria-busy="loadingMore" @click="showMore">
          {{ t('tasks.loadMore', { n: Math.min(more, TASK_LIST_LIMIT) }) }}
        </button>
        <span class="text-meta muted num">{{ t('tasks.countOf', { shown: data.length, n: total }) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Narrow (a phone, or a narrow list): the title across the row with the timer at its end; the project under it with
   «plan» and «talk to an agent» at its end; then status, due date and person on a line of their own. From 56rem of list
   width the rows become columns (a container query, as a project's list). */
.tl-head { display: none; }
.tl-group { display: flex; align-items: center; gap: 0.375rem; padding: 0.5rem 0.75rem; font-size: 0.8125rem; font-weight: 700; background: var(--hover); border-top: 1px solid var(--line); }
.tl-group.is-late { color: var(--late); }
[role="rowgroup"]:first-child .tl-group { border-top: 0; }
.tl-row {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title start" "project actions" "meta meta";
  align-items: center; column-gap: 0.5rem; row-gap: 0.25rem; padding: 0.625rem 0.75rem; border-top: 1px solid var(--line);
}
.with-checks .tl-row { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "check title start" "check project actions" "check meta meta"; }
.tl-row:hover { background: var(--hover); }
.tl-check { grid-area: check; margin-left: -0.375rem; }
.tl-start { grid-area: start; justify-self: end; }
.tl-title { grid-area: title; display: flex; align-items: flex-start; gap: 0.5rem; min-width: 0; }
.tl-project { grid-area: project; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; column-gap: 0.75rem; }
.tl-meta { grid-area: meta; display: flex; flex-wrap: wrap; align-items: center; column-gap: 0.75rem; row-gap: 0.25rem; margin-top: 0.25rem; }
.tl-status { grid-area: status; }
.tl-due { grid-area: due; }
.tl-person { grid-area: person; display: inline-flex; align-items: center; gap: 0.25rem; min-width: 0; }
.tl-actions { grid-area: actions; display: flex; justify-content: flex-end; }
@container (min-width: 56rem) {
  .tl-head, .tl-row { grid-template-columns: 2.25rem minmax(14rem, 1fr) 9.5rem 9.5rem 10rem 5rem; column-gap: 0.75rem; padding-inline: 1rem; }
  .with-checks .tl-head, .with-checks .tl-row { grid-template-columns: 2.25rem 2.25rem minmax(14rem, 1fr) 9.5rem 9.5rem 10rem 5rem; }
  .tl-row { grid-template-areas: "start title status due person actions" "start project status due person actions"; row-gap: 0; }
  .with-checks .tl-row { grid-template-areas: "check start title status due person actions" "check start project status due person actions"; }
  .tl-head { display: grid; padding-block: 0.75rem; border-bottom: 1px solid var(--line); font-size: 0.8125rem; font-weight: 600; color: var(--muted); }
  .tl-group { padding-inline: 1rem; }
  .tl-meta { display: contents; }
  .tl-title { align-self: end; }
  .tl-project { align-self: start; }
  .tl-check { margin-left: 0; }
  .tl-start { justify-self: start; }
  .tl-narrow-only { display: none; }
}
</style>
