// «La tasca actual» (keyboard-first, decision 03): the open sheet's task, else the active row of a list, else none.
// The sheet sets it while it is open and the lists set their active row; ⌘K reads it and shows its actions on top.
//
//   const { current, set, clear } = useCurrentTask()
//   set({ id, version, title, status, assigneeId, priority, dueDate, estimateMinutes })   // the values undo puts back
//   clear()
import type { TaskRef } from '~/composables/useTaskKeys'

export function useCurrentTask() {
  const current = useState<TaskRef | null>('current-task', () => null)
  return {
    current,
    set: (t: TaskRef | null) => { current.value = t },
    clear: () => { current.value = null },
  }
}
