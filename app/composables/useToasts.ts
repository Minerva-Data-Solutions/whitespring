/** A button on a toast (keyboard-first OR-3: «Desfés»). `keys`: its shortcut binding (`mod+z`), said with `aria-keyshortcuts`. */
export interface ToastAction { label: string, keys?: string, run: () => unknown }
export interface Toast { id: number, kind: 'success' | 'error' | 'warning' | 'info', text: string, action?: ToastAction }
export interface ToastOptions { action?: ToastAction, /** How long it stays (ms); a toast with an action stays 6 s. */ ms?: number }

// Timers live outside the state: a toast stays while the focus (or the pointer) is on it (`hold`/`release`).
const timers = new Map<number, ReturnType<typeof setTimeout>>()
const lengths = new Map<number, number>()

export function useToasts() {
  const toasts = useState<Toast[]>('toasts', () => [])
  const message = useErrorMessage()
  const dismiss = (id: number) => {
    clearTimeout(timers.get(id))
    timers.delete(id)
    lengths.delete(id)
    toasts.value = toasts.value.filter(t => t.id !== id)
  }
  const arm = (id: number) => {
    clearTimeout(timers.get(id))
    const ms = lengths.get(id)
    if (ms) timers.set(id, setTimeout(() => dismiss(id), ms))
  }
  function push(kind: Toast['kind'], text: string, opts: ToastOptions = {}) {
    const id = Date.now() + Math.random()
    toasts.value.push({ id, kind, text, ...(opts.action ? { action: opts.action } : {}) })
    lengths.set(id, opts.ms ?? (opts.action ? 6000 : kind === 'error' ? 8000 : 4000))
    arm(id)
    return id
  }
  return {
    toasts,
    success: (text: string, opts?: ToastOptions) => push('success', text, opts),
    warning: (text: string, opts?: ToastOptions) => push('warning', text, opts),
    error: (e: unknown) => {
      push('error', typeof e === 'string' ? e : message(e))
      // Session expired or access revoked (e.g. a client whose access was withdrawn): back to sign-in.
      if (typeof e !== 'string' && errorCode(e) === 'unauthenticated') {
        useMe().value = null
        void usePrivateNotes().forget()
        void navigateTo('/login')
      }
    },
    dismiss,
    /** Keep it on screen (the focus or the pointer is on it)… */
    hold: (id: number) => { clearTimeout(timers.get(id)); timers.delete(id) },
    /** …and let it go again, for its whole time. */
    release: (id: number) => { if (toasts.value.some(t => t.id === id)) arm(id) },
  }
}
