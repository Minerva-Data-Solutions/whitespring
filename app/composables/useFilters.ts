// Filters survive navigation and reloads (per browser) so returning to a view keeps them.
export function usePersistedRef<T>(key: string, initial: T) {
  const state = useState<T>(`filter:${key}`, () => initial)
  if (import.meta.client) {
    try {
      const raw = localStorage.getItem(`ws:${key}`)
      if (raw) state.value = JSON.parse(raw) as T
    }
    catch (err) { console.error('[filters] read failed', key, err) }
    watch(state, (v) => {
      try { localStorage.setItem(`ws:${key}`, JSON.stringify(v)) }
      catch (err) { console.error('[filters] write failed', key, err) }
    }, { deep: true })
  }
  return state
}
