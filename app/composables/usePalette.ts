// Shared state of the command palette and the shortcuts help, so keyboard shortcuts can open them from anywhere.
export type PaletteMode = 'search' | 'startTimer' | 'newTask' | 'planTask'

export function usePalette() {
  const open = useState('palette-open', () => false)
  const mode = useState<PaletteMode>('palette-mode', () => 'search')
  const help = useState('shortcuts-help', () => false)
  return {
    open, mode, help,
    show: (m: PaletteMode = 'search') => { mode.value = m; open.value = true },
    close: () => { open.value = false },
  }
}

/** `userName`: who `userId` is, so the dialog can say it before its own list of people has loaded. */
export interface PlanTarget { taskId?: string, title?: string, userId?: string, userName?: string, date?: string, time?: string, duration?: number }

/**
 * Plan a block from anywhere (a task row, Today, the palette): one shared dialog mounted in the layout. `saved` is the
 * last block it planned, so the page that opened it can show it (Planning gives it the focus).
 */
export function usePlanTask() {
  const target = useState<PlanTarget | null>('plan-task', () => null)
  const saved = useState<{ id: string, date: string } | null>('plan-task-saved', () => null)
  return { target, saved, plan: (t: PlanTarget = {}) => { target.value = { ...t } } }
}

/** Week navigation registered by the page that shows a week (Planning, Time), driven by ← / → / w. */
export function useWeekNav() {
  return useState<((delta: -1 | 0 | 1) => void) | null>('week-nav', () => null)
}

/** True when the keystroke belongs to a text field (shortcuts must never steal typing). */
export function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}
