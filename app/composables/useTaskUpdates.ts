// Tasks changed from somewhere else on the page (keyboard-first OR-6): ⌘K acts on a task that a list or the open sheet
// shows, with its own `useTaskKeys`. It tells them here, with the new values and `version` of each task, so they can
// merge them (or read them again) instead of keeping a stale version.
//
//   const { emit, on } = useTaskUpdates()
//   on(tasks => tasks.some(x => x.id === task.value?.id) && reload())   // in setup: gone when the component unmounts
//   emit(tasks)                                                         // after a change
import type { TaskRef } from '~/composables/useTaskKeys'

type Listener = (tasks: readonly TaskRef[]) => void
const listeners = new Set<Listener>()

export function useTaskUpdates() {
  function on(fn: Listener) {
    if (import.meta.server) return () => {}
    listeners.add(fn)
    const off = () => { listeners.delete(fn) }
    if (getCurrentInstance()) onBeforeUnmount(off)
    return off
  }
  const emit = (tasks: readonly TaskRef[]) => { for (const fn of [...listeners]) fn(tasks) }
  return { on, emit }
}
