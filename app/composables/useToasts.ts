export interface Toast { id: number, kind: 'success' | 'error' | 'warning' | 'info', text: string }

export function useToasts() {
  const toasts = useState<Toast[]>('toasts', () => [])
  const message = useErrorMessage()
  function push(kind: Toast['kind'], text: string) {
    const id = Date.now() + Math.random()
    toasts.value.push({ id, kind, text })
    setTimeout(() => (toasts.value = toasts.value.filter(t => t.id !== id)), kind === 'error' ? 8000 : 4000)
  }
  return {
    toasts,
    success: (text: string) => push('success', text),
    warning: (text: string) => push('warning', text),
    error: (e: unknown) => {
      push('error', typeof e === 'string' ? e : message(e))
      // Session expired or access revoked (e.g. a client whose access was withdrawn): back to sign-in.
      if (typeof e !== 'string' && errorCode(e) === 'unauthenticated') {
        useMe().value = null
        void navigateTo('/login')
      }
    },
  }
}
