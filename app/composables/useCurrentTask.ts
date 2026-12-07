// «The current task» (keyboard-first decision 03): the open sheet's task, else the Tasks list's active row, else none.
// The sheet sets it while open and clears it on close; the list sets it to its active row while it has the focus and
// clears it on unmount. ⌘K reads it to offer that task's actions first.
import type { TaskRef } from '~/composables/useTaskKeys'

export function useCurrentTask() {
  const current = useState<TaskRef | null>('current-task', () => null)
  const set = (t: TaskRef | null) => { current.value = t }
  const clear = () => { current.value = null }
  return { current, set, clear }
}
