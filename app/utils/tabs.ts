/**
 * WAI-ARIA tabs: ← → (wrapping), Home and End move between tabs and select them; only the selected tab is in the
 * Tab order (roving tabindex). Attach to the element with role="tablist".
 */
export function tabKeydown<T>(e: KeyboardEvent, keys: readonly T[], current: T, select: (k: T) => void) {
  const i = keys.indexOf(current)
  const next = e.key === 'ArrowRight' ? (i + 1) % keys.length
    : e.key === 'ArrowLeft' ? (i - 1 + keys.length) % keys.length
      : e.key === 'Home' ? 0
        : e.key === 'End' ? keys.length - 1
          : -1
  if (next < 0) return
  e.preventDefault()
  e.stopPropagation() // ← → also change weeks globally; inside a tablist they belong to the tabs
  const list = e.currentTarget as HTMLElement // reset to null once dispatch ends: keep it for the next tick
  select(keys[next]!)
  nextTick(() => list.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus())
}
