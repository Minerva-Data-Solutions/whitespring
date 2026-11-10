// Shared state of the command palette and the shortcuts help, so keyboard shortcuts can open them from anywhere.
export type PaletteMode = 'search' | 'startTimer' | 'newTask'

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

/** True when the keystroke belongs to a text field (shortcuts must never steal typing). */
export function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}
