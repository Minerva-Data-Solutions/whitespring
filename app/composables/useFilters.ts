// Filters survive navigation and reloads (per browser) so returning to a view keeps them.
export function usePersistedRef<T>(key: string, initial: T) {
  const state = useState<T>(`filter:${key}`, () => initial)
  if (import.meta.client) {
    // Apply the stored value after hydration so the server-rendered markup matches the first client render.
    const restore = () => {
      try {
        const raw = localStorage.getItem(`ws:${key}`)
        if (raw) state.value = JSON.parse(raw) as T
      }
      catch (err) { console.error('[filters] read failed', key, err) }
    }
    if (getCurrentInstance() && !useNuxtApp().isHydrating) restore()
    else if (getCurrentInstance()) onMounted(restore)
    else restore()
    watch(state, (v) => {
      try { localStorage.setItem(`ws:${key}`, JSON.stringify(v)) }
      catch (err) { console.error('[filters] write failed', key, err) }
    }, { deep: true })
  }
  return state
}

/**
 * Filters a link asks for (`?mine=1`, `?filter=…`) win over the remembered ones: applied now and again once the
 * remembered values are restored after hydration (call it after the `usePersistedRef`s it overrides).
 */
export function useLinkFilters(apply: () => void) {
  apply()
  if (import.meta.client && getCurrentInstance()) onMounted(apply)
}

/**
 * Filters of a list given in its address (the accounting home's figures, a client page's links): shown with the other
 * filters cleared, over the remembered ones (`useLinkFilters`: now and once those are restored). The page takes them
 * out of the address afterwards (`usePageTab`, with the same keys). `asked`: what the address gave; `linked`: a filter
 * besides the search and the client (the list opens «Filtres», so the person sees why it is shorter).
 */
export function useAddressFilters<F extends Record<string, string>>(filters: Ref<F>, empty: () => F) {
  const route = useRoute()
  const asked = Object.fromEntries(Object.keys(empty()).map(k => [k, route.query[k]]).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '')) as Partial<F>
  useLinkFilters(() => { if (Object.keys(asked).length) filters.value = { ...empty(), ...asked } })
  return { asked, linked: Object.keys(asked).some(k => k !== 'q' && k !== 'clientId') }
}
