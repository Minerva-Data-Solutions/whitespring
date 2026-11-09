// UX only: the server enforces every permission. Loads the canonical user and settings once.
export default defineNuxtRouteMiddleware(async (to) => {
  const isPublic = to.path === '/' || to.path === '/login' || to.path.startsWith('/invite/')
  const me = useMe()
  const settings = useSettings()
  if (isPublic) return
  if (!me.value) {
    const api = useRequestFetch()
    try {
      const [m, s] = await Promise.all([api<Me>('/api/v1/me'), api<Settings>('/api/v1/settings')])
      me.value = m
      settings.value = s
    }
    catch (e) {
      console.error('[auth] session check failed', errorCode(e))
      return navigateTo('/login')
    }
  }
})
