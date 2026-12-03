/**
 * The open tab of a page with tabs (accounting-treasury OR-1: Vendes and Despeses), remembered per browser under `key`.
 * `?tab=` opens that tab and `?clientId=` filters its list (the client page's links; the lists read it themselves). Both
 * apply now (server render) and again once the stored choice comes back; then they leave the address, so a reload keeps
 * what the person chose. Call it before the lists that read `?clientId=` are set up. `linkKeys`: the other filters the
 * page's lists take from the address (the accounting home's links, treasury OR-5b), taken out of it the same way.
 */
export function usePageTab<K extends string>(key: string, tabs: readonly K[], linkKeys: readonly string[] = []) {
  const first = tabs[0]!
  const tab = usePersistedRef<K>(key, first)
  const valid = () => { if (!tabs.includes(tab.value)) tab.value = first }
  valid()
  const route = useRoute()
  const asked = tabs.find(k => k === route.query.tab)
  const apply = () => { if (asked) tab.value = asked }
  apply()
  // Registered after usePersistedRef's own hook, so this runs once the stored tab is back.
  onMounted(() => {
    valid()
    apply()
    const drop = ['tab', 'clientId', ...linkKeys]
    if (drop.some(k => route.query[k] !== undefined)) {
      const query = { ...route.query }
      for (const k of drop) delete query[k]
      void navigateTo({ query }, { replace: true })
    }
  })
  return tab
}
