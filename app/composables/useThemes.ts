// The themes a person can choose (themes OR-3): `GET /themes` under one key, so El meu compte › Aparença and the
// admin's «Tema per defecte» read the same list and one `refreshThemes()` after a change updates both.
export function useThemes() {
  return useFetch<Theme[]>('/api/v1/themes', { key: 'themes', default: () => [] })
}

/** My archived themes (only on demand: the «Arxivats» list). */
export function useArchivedThemes() {
  return useFetch<Theme[]>('/api/v1/themes', { key: 'themes-archived', query: { archived: 'true' }, default: () => [] })
}

/**
 * After creating, editing, sharing, archiving or restoring a theme: the lists, and `/me` when the theme the page is
 * drawn with may have changed (its CSS comes from the server), so the page shows it without a reload.
 */
export async function refreshThemes(changedId?: string) {
  const me = useMe()
  const settings = useSettings()
  const touches = (id: string | null | undefined) => !changedId || id === changedId
  await Promise.all([
    refreshNuxtData(['themes', 'themes-archived']),
    me.value && (touches(me.value.activeTheme?.id) || touches(me.value.theme)) ? $fetch<Me>('/api/v1/me').then((m) => { me.value = m }) : null,
    // Archiving (or un-sharing) the installation's default puts it back to `auto`.
    settings.value && touches(settings.value.defaultTheme) ? $fetch<Settings>('/api/v1/settings').then((s) => { settings.value = s }) : null,
  ])
}
