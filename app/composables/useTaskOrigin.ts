// The list the task sheet was opened from (keyboard-first OR-5, decision 03): J/K (↓/↑ outside the fields) in the sheet
// go to the next or previous task of that list, and when the sheet closes the list's active row becomes the last task
// seen there.
//
//   useTaskOrigin().provide({ ids: () => rows.map(r => r.id), returnTo: id => rows.setActive(id) })   // a list, in setup
//   const { neighbour, returnTo } = useTaskOrigin()                                                  // the sheet
//
// One list at a time: the last one mounted that provides it (a page shows one list of tasks with keys at a time); when
// it unmounts, the one before it (still mounted) takes over again — Tasks' list after its board view (OR-8). Module
// state filled only in the browser, as the shortcut registry.
export interface TaskOrigin {
  /** The ids in the order the list shows them now. */
  ids: () => readonly string[]
  /** The sheet closed on this task (one of `ids`) after moving with J/K: make it the active row and focus it. */
  returnTo?: (id: string) => void
}

const providers: TaskOrigin[] = []
const origin = shallowRef<TaskOrigin | null>(null)

export function useTaskOrigin() {
  function provide(o: TaskOrigin) {
    if (import.meta.server) return
    providers.push(o)
    origin.value = o
    if (getCurrentInstance()) {
      onBeforeUnmount(() => {
        const i = providers.indexOf(o)
        if (i >= 0) providers.splice(i, 1)
        origin.value = providers.at(-1) ?? null
      })
    }
  }
  /** The task next to `id` in the origin list (`delta` 1: the next one), or null at either end or outside the list. */
  function neighbour(id: string, delta: 1 | -1): string | null {
    const ids = origin.value?.ids() ?? []
    const i = ids.indexOf(id)
    return i < 0 ? null : ids[i + delta] ?? null
  }
  /** Hand the last task seen back to the list; false when the list does not show it (the caller restores the focus). */
  function returnTo(id: string) {
    const o = origin.value
    if (!o?.returnTo || !o.ids().includes(id)) return false
    o.returnTo(id)
    return true
  }
  return { origin, provide, neighbour, returnTo }
}
