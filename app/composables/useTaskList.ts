// A list of tasks with the keyboard (keyboard-first OR-4, OR-7, decisions 03 and 04): the active row and the selection
// (`useActiveRow`), the task letters on the selection or the active row (`useTaskKeys`), the sheet's J/K along this
// list (`useTaskOrigin`), «the current task» for ⌘K while the list has the focus (`useCurrentTask`) and the changes made
// from ⌘K or the sheet (`useTaskUpdates`), and the rows' selection boxes («Selecciona»: `checks`, `toggleSelecting`).
// The same on Tasks, a project's task list and Today's tasks.
//
//   const list = ref<HTMLElement>()
//   const tl = useTaskList({
//     items: () => rows.value, container: list, toRef: row => ({ id: row.id, version: row.version, status: row.status }),
//     open: row => router.push(sheetLink(row.id)),
//     merge: (tasks, change) => { rows.value = mergeTaskRows(rows.value, tasks).rows },   // new values and versions
//     reload: () => refresh(),
//   })
//   <div ref="list" v-on="tl.rows.containerEvents" @focusin="tl.onFocusin">
//     <TaskSelectionBar :count="tl.count.value" :busy="tl.keys.busy.value" @run="tl.runOnSelection" @clear="tl.clearSelection" />
//     <table v-bind="tl.rows.gridProps.value"> … <tr v-for="x in rows" :key="x.id" v-bind="tl.rows.rowProps(x)">
//
// One list with keys per page (the sheet walks the last one mounted).
import type { TaskAction, TaskChange, TaskRef } from '~/composables/useTaskKeys'

export interface TaskListOptions<T extends { id: string }> {
  /** The rows, in the order shown. */
  items: MaybeRefOrGetter<readonly T[]>
  /** Holds the rows and the selection bar. */
  container: Ref<HTMLElement | null | undefined>
  /** A row as the letters see it: the values it carries are what undo puts back. */
  toRef: (row: T) => TaskRef
  /** Enter on the active row (the sheet). */
  open: (row: T) => void
  /** New values (and `version`) of tasks changed here, from ⌘K or from the sheet: into the rows, without reloading. */
  merge: (tasks: readonly TaskRef[], change?: TaskChange) => void
  /** After a clash or a bulk change that missed some. */
  reload: () => unknown
  /** Whether the list is on screen (default: while the container is mounted). */
  enabled?: () => boolean
}

export function useTaskList<T extends { id: string }>(opts: TaskListOptions<T>) {
  const rows = useActiveRow({ items: opts.items, container: opts.container, open: opts.open, enabled: opts.enabled })
  const selectedRefs = () => rows.selected.value.map(opts.toRef)
  /** What the letters act on: the selection, else the active row — only while the focus is in the list. */
  function current(): TaskRef[] {
    if (!rows.engaged()) return []
    if (rows.selected.value.length) return selectedRefs()
    return rows.active.value ? [opts.toRef(rows.active.value as T)] : []
  }
  const keys = useTaskKeys({ scope: 'list', current, onUpdated: (tasks, change) => opts.merge(tasks, change), reload: opts.reload })
  useTaskUpdates().on(tasks => opts.merge(tasks))
  // The sheet's J/K walk this list, in this order; closing it there makes the last task seen the active row.
  useTaskOrigin().provide({ ids: () => toValue(opts.items).map(x => x.id), returnTo: id => rows.setActive(id) })
  // «The current task» for ⌘K: the active row while the list has the focus.
  const currentTask = useCurrentTask()
  function syncCurrent() {
    const a = rows.active.value
    if (a && rows.engaged()) currentTask.set(opts.toRef(a as T))
  }
  watch(() => rows.active.value, syncCurrent)
  onBeforeUnmount(() => currentTask.clear())

  const count = computed(() => rows.selected.value.length)
  function clearSelection() {
    rows.clearSelection()
    rows.focusActive()
  }
  // A visible way into the selection (ui-review B), besides X and ⌘/Maj+click: «Selecciona» shows a box on each row;
  // «Acaba» hides them and empties the selection. A selection made with the keys shows the boxes too.
  const selecting = ref(false)
  /** Whether the rows show their selection boxes. */
  const checks = computed(() => selecting.value || count.value > 0)
  /** «Selecciona» / «Acaba». */
  function toggleSelecting() {
    if (checks.value) {
      selecting.value = false
      rows.clearSelection()
    }
    else selecting.value = true
  }
  return {
    rows, keys, count, selectedRefs, clearSelection, checks, toggleSelecting,
    /** A selection bar's button: the action on every selected task. */
    runOnSelection: (action: TaskAction) => keys.run(action, selectedRefs()),
    /** On the container's `focusin`: the list just got the focus, its active row becomes the current task. */
    onFocusin: () => nextTick(syncCurrent),
  }
}

/**
 * New values of `tasks` onto the rows that show them (only the fields a row has). A row showing the assignee's name
 * gets it from `nameOf` (or from the change's label, when it is that assignee); `nameUnknown` says one is missing and the
 * list should be read again. `rows` is the same array when no row matched.
 */
export function mergeTaskRows<R extends { id: string }>(list: R[], tasks: readonly TaskRef[], opts: { nameOf?: (id: string) => string | undefined, change?: TaskChange } = {}) {
  const byId = new Map(tasks.map(x => [x.id, x]))
  /** Fields whose value changed in some row: a change from the sheet comes without `change`, and still says what moved. */
  const changed = new Set<string>()
  /** A changed task with no row here: the change may have brought it back into the list's filters. */
  const missing = tasks.some(x => !list.some(r => r.id === x.id))
  if (!list.some(r => byId.has(r.id))) return { rows: list, nameUnknown: false, changed, missing }
  let nameUnknown = false
  const rows = list.map((row) => {
    const x = byId.get(row.id)
    if (!x) return row
    const was = row as Record<string, unknown>
    const next: Record<string, unknown> = { ...row }
    for (const [k, v] of Object.entries(x)) {
      if (k === 'id' || v === undefined || !(k in row)) continue
      if (k !== 'version' && v !== was[k]) changed.add(k)
      next[k] = v
    }
    if ('assigneeName' in row && x.assigneeId !== undefined && x.assigneeId !== was.assigneeId) {
      const { change } = opts
      const said = change?.field === 'assigneeId' && change.value === x.assigneeId && change.label ? change.label : undefined
      const name = x.assigneeId ? opts.nameOf?.(x.assigneeId) ?? said : null
      if (name === undefined) nameUnknown = true
      else next.assigneeName = name
    }
    return next as R
  })
  return { rows, nameUnknown, changed, missing }
}
