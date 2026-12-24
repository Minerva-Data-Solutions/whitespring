// UX only: the server enforces every permission. Loads the canonical user (and, for internal people, settings) once,
// and keeps each audience on its side: client users in /portal, internal people out of it.
export default defineNuxtRouteMiddleware(async (to) => {
  const isPublic = to.path === '/' || to.path === '/en' || to.path === '/login' || to.path === '/forgot' || to.path === '/legal' || to.path.startsWith('/invite/') || to.path.startsWith('/reset/')
  const me = useMe()
  const settings = useSettings()
  if (isPublic) return
  if (!me.value) {
    const api = useRequestFetch()
    try {
      // Asked together: only a client's account has no settings to read, and its answer is not looked at.
      const settingsRead = api<Settings>('/api/v1/settings')
      settingsRead.catch(() => {})
      const account = await api<Me>('/api/v1/me')
      if (account.role !== 'client') settings.value = await settingsRead
      me.value = account
    }
    catch (e) {
      console.error('[auth] session check failed', errorCode(e))
      // Come back after signing in (e.g. the OAuth consent page).
      return navigateTo({ path: '/login', query: to.fullPath !== '/' && to.path !== '/today' ? { next: to.fullPath } : {} })
    }
  }
  const inPortal = to.path === '/portal' || to.path.startsWith('/portal/')
  if (me.value.role === 'client' && !inPortal) return navigateTo('/portal')
  // The team sees a project's pages only as the preview of its Portal tab, which reads the team's own endpoint.
  const preview = !!to.query.preview && to.path.startsWith('/portal/projects/')
  if (me.value.role !== 'client' && inPortal && !preview) return navigateTo('/today')
})
