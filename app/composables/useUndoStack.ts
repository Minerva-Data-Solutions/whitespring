// Undo on Today (v0.31.0): each replanning keeps its inverse as API calls (PATCH back with the new `version`, DELETE what
// was created, POST what was deleted). The stack lasts the visit. An inverse refused as `stale` means someone else
// changed it: that is said and the stack is emptied (never a guess over someone's change).
// keyboard-first OR-3: `key` shares one stack between the places that use it on a page (a list and the task sheet),
// and `undo` also hands back what the inverse answered (a bulk undo says how many it could put back).
export interface UndoEntry { message: string, undo: () => Promise<unknown> }

export function useUndoStack(key?: string) {
  const stack = key ? useState<UndoEntry[]>(`undo-${key}`, () => []) : ref<UndoEntry[]>([])
  const last = computed(() => stack.value[stack.value.length - 1] ?? null)
  const push = (e: UndoEntry) => { stack.value.push(e) }
  const clear = () => { stack.value = [] }
  /** Runs the last inverse. Returns what to say, and whether it worked. */
  // One at a time: a second click or ⌘Z while an inverse runs does nothing (the next inverse needs this one's answer:
  // the block's new version, or the id of a block it put back).
  const running = key ? useState(`undo-${key}-running`, () => false) : ref(false)
  async function undo(): Promise<{ ok: boolean, stale: boolean, message: string, value?: unknown } | null> {
    if (running.value) return null
    const e = stack.value.pop()
    if (!e) return null
    running.value = true
    try {
      const value = await e.undo()
      return { ok: true, stale: false, message: e.message, value }
    }
    catch (err) {
      const stale = errorCode(err) === 'stale' || errorCode(err) === 'not_found'
      if (stale) clear()
      else stack.value.push(e) // a failure that may pass: it can be tried again
      return { ok: false, stale, message: e.message }
    }
    finally { running.value = false }
  }
  return { stack, last, push, clear, undo, running }
}
