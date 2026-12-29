/**
 * Signing out, for the team and for the portal. The private notes close first, whatever happens next. When the server
 * cannot end the session it says so and stays: looking signed out would leave the next person inside.
 */
export function useSignOut() {
  const { t } = useI18n()
  const me = useMe()
  const toasts = useToasts()
  const push = usePush()
  const privateNotes = usePrivateNotes()
  return async function signOut() {
    await privateNotes.forget()
    try { await $fetch<unknown>('/api/auth/sign-out' as string, { method: 'POST', body: {} }) }
    catch (error) {
      console.error('[auth] sign-out failed', errorCode(error))
      toasts.error(t('auth.signOutFailed'))
      return
    }
    // This browser stops receiving push for the person who leaves (the server's device went with the session).
    await push.forget()
    tellSessionChanged()
    me.value = null
    await navigateTo('/login')
    forgetAllReads()
    clearNuxtState('review-drafts')
  }
}
